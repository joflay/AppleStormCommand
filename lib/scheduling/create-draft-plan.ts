import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import { getDatabaseEnvironment } from "@/lib/env";
import {
  generateSchedulingRecommendations,
} from "@/lib/scheduling/engine";
import type {
  DraftPlanRecommendation,
  DraftResponsePlan,
  ResponsePlanMetrics,
} from "@/lib/scheduling/plan-types";
import type {
  SchedulingAppointment,
  SchedulingInspector,
  SchedulingRequest,
  SchedulingWindow,
} from "@/lib/scheduling/types";
import type { Urgency } from "@/lib/domain/schemas";
import {
  addCalendarDays,
  dateKeyInTimeZone,
  zonedLocalDateTimeToIso,
} from "@/lib/domain/time";
import { quotePostgresIdentifier } from "@/lib/utils";

type StormRow = {
  id: string;
  timezone: string;
};

type RequestRow = {
  id: string;
  confirmation_number: string;
  full_name: string;
  neighborhood: string;
  neighborhood_zone_id: string;
  owner_inspector_id: string | null;
  urgency: Urgency;
  priority_score: number;
  created_at: Date;
  latitude: number;
  longitude: number;
  estimated_inspection_minutes: number;
  required_capabilities: string[];
  availability_preference: "custom" | "next_available";
  adjuster_appointment_at: Date | null;
  essential_information_complete: boolean;
};

type AvailabilityRow = {
  request_id: string;
  start_at: Date;
  end_at: Date;
};

type InspectorRow = {
  id: string;
  full_name: string;
  base_latitude: number;
  base_longitude: number;
  capabilities: string[];
  max_daily_appointments: number;
};

type InspectorZoneRow = {
  inspector_id: string;
  neighborhood_zone_id: string;
};

type WorkingWindowRow = {
  inspector_id: string;
  start_at: Date;
  end_at: Date;
};

type ExistingAssignmentRow = {
  inspector_id: string;
  request_id: string;
  start_at: Date;
  end_at: Date;
  latitude: number;
  longitude: number;
};

function groupWindows<Row extends { start_at: Date; end_at: Date }>(
  rows: Row[],
  key: (row: Row) => string,
): Map<string, SchedulingWindow[]> {
  const grouped = new Map<string, SchedulingWindow[]>();

  for (const row of rows) {
    const id = key(row);
    const windows = grouped.get(id) ?? [];
    windows.push({ startAt: row.start_at, endAt: row.end_at });
    grouped.set(id, windows);
  }

  return grouped;
}

function calculateMetrics(
  requests: RequestRow[],
  inspectors: SchedulingInspector[],
  recommendations: DraftPlanRecommendation[],
  now: Date,
): ResponsePlanMetrics {
  const scheduled = recommendations.filter(
    (recommendation) => recommendation.status === "recommended",
  );
  const exceptions = recommendations.filter(
    (recommendation) => recommendation.status === "exception",
  );
  const highPriorityIds = new Set(
    requests
      .filter(({ urgency }) => urgency === "high")
      .map(({ id }) => id),
  );
  const projectedHours = scheduled
    .filter(
      (recommendation): recommendation is DraftPlanRecommendation & {
        startAt: string;
      } => Boolean(recommendation.startAt),
    )
    .map(
      ({ startAt }) =>
        (new Date(startAt).getTime() - now.getTime()) / 3_600_000,
    );
  const horizonDays = 3;
  const totalCapacity =
    inspectors.reduce(
      (sum, inspector) => sum + inspector.maxDailyAppointments,
      0,
    ) * horizonDays;
  const existingAppointments = inspectors.reduce(
    (sum, inspector) => sum + inspector.existingAppointments.length,
    0,
  );

  return {
    unscheduledBefore: requests.length,
    unscheduledAfterApproval: exceptions.length,
    highPriorityScheduled: scheduled.filter(({ requestId }) =>
      highPriorityIds.has(requestId),
    ).length,
    averageInspectionsPerInspector:
      inspectors.length === 0
        ? 0
        : Number((scheduled.length / inspectors.length).toFixed(1)),
    approximateTravelMiles: Number(
      scheduled
        .reduce(
          (sum, recommendation) =>
            sum + (recommendation.incrementalMiles ?? 0),
          0,
        )
        .toFixed(1),
    ),
    averageProjectedHoursToInspection:
      projectedHours.length === 0
        ? 0
        : Number(
            (
              projectedHours.reduce((sum, hours) => sum + hours, 0) /
              projectedHours.length
            ).toFixed(1),
          ),
    projectedInspectorUtilizationPercent:
      totalCapacity === 0
        ? 0
        : Math.round(
            ((existingAppointments + scheduled.length) / totalCapacity) *
              100,
          ),
    requestsRequiringAdditionalInformation: exceptions.filter(
      ({ exceptionReason }) =>
        exceptionReason?.toLowerCase().includes("information") ||
        exceptionReason?.toLowerCase().includes("availability"),
    ).length,
  };
}

export async function createDraftResponsePlan(
  client: PoolClient,
  now = new Date(),
): Promise<DraftResponsePlan> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const stormResult = await client.query<StormRow>(
    `
      SELECT id, timezone
      FROM ${schema}.storm_events
      WHERE status = 'active'
      ORDER BY created_at DESC
      LIMIT 1
      FOR SHARE
    `,
  );
  const storm = stormResult.rows[0];

  if (!storm) {
    throw new Error("No active storm event exists.");
  }

  const today = dateKeyInTimeZone(now, storm.timezone);
  const horizonEnd = new Date(
    zonedLocalDateTimeToIso(
      addCalendarDays(today, 3),
      "00:00",
      storm.timezone,
    ),
  );
  const requestResult = await client.query<RequestRow>(
    `
        SELECT
          request.id,
          request.confirmation_number,
          request.full_name,
          request.neighborhood,
          zone.id AS neighborhood_zone_id,
          owner.id AS owner_inspector_id,
          analysis.urgency,
          request.priority_score,
          request.created_at,
          request.latitude,
          request.longitude,
          analysis.estimated_inspection_minutes,
          analysis.required_capabilities,
          request.adjuster_appointment_at,
          request.essential_information_complete,
          request.availability_preference
        FROM ${schema}.storm_requests AS request
        INNER JOIN ${schema}.request_analyses AS analysis
          ON analysis.request_id = request.id
         AND analysis.is_current = true
        INNER JOIN ${schema}.neighborhood_zones AS zone
          ON zone.storm_event_id = request.storm_event_id
         AND zone.name = request.neighborhood
         AND zone.active = true
        LEFT JOIN ${schema}.inspector_zone_assignments AS ownership
          ON ownership.neighborhood_zone_id = zone.id
         AND ownership.is_primary = true
        LEFT JOIN ${schema}.inspectors AS owner
          ON owner.id = ownership.inspector_id
         AND owner.active = true
        WHERE request.storm_event_id = $1
          AND request.stage IN ('intake_received', 'additional_information_needed')
          AND NOT EXISTS (
            SELECT 1
            FROM ${schema}.assignments AS assignment
            WHERE assignment.request_id = request.id
              AND assignment.status IN ('approved', 'overridden')
          )
        ORDER BY request.priority_score DESC, request.created_at ASC
    `,
    [storm.id],
  );
  const availabilityResult = await client.query<AvailabilityRow>(
    `
        SELECT availability.request_id, availability.start_at, availability.end_at
        FROM ${schema}.request_availability_windows AS availability
        INNER JOIN ${schema}.storm_requests AS request
          ON request.id = availability.request_id
        WHERE request.storm_event_id = $1
          AND availability.end_at > $2
          AND availability.start_at < $3
        ORDER BY availability.start_at
    `,
    [storm.id, now, horizonEnd],
  );
  const inspectorResult = await client.query<InspectorRow>(
    `
        SELECT
          id, full_name, base_latitude, base_longitude,
          capabilities, max_daily_appointments
        FROM ${schema}.inspectors
        WHERE active = true
        ORDER BY full_name
    `,
  );
  const inspectorZoneResult = await client.query<InspectorZoneRow>(
    `
      SELECT
        coverage.inspector_id,
        coverage.neighborhood_zone_id
      FROM ${schema}.inspector_zone_assignments AS coverage
      INNER JOIN ${schema}.inspectors AS inspector
        ON inspector.id = coverage.inspector_id
       AND inspector.active = true
      INNER JOIN ${schema}.neighborhood_zones AS zone
        ON zone.id = coverage.neighborhood_zone_id
       AND zone.active = true
      WHERE zone.storm_event_id = $1
      ORDER BY coverage.inspector_id, zone.sort_order
    `,
    [storm.id],
  );
  const workingWindowResult = await client.query<WorkingWindowRow>(
    `
        SELECT working.inspector_id, working.start_at, working.end_at
        FROM ${schema}.inspector_working_windows AS working
        INNER JOIN ${schema}.inspectors AS inspector
          ON inspector.id = working.inspector_id
        WHERE inspector.active = true
          AND working.end_at > $1
          AND working.start_at < $2
        ORDER BY working.start_at
    `,
    [now, horizonEnd],
  );
  const assignmentResult = await client.query<ExistingAssignmentRow>(
    `
        SELECT
          assignment.inspector_id,
          assignment.request_id,
          assignment.start_at,
          assignment.end_at,
          request.latitude,
          request.longitude
        FROM ${schema}.assignments AS assignment
        INNER JOIN ${schema}.storm_requests AS request
          ON request.id = assignment.request_id
        WHERE assignment.status IN ('approved', 'overridden')
          AND assignment.end_at > $1
          AND assignment.start_at < $2
        ORDER BY assignment.start_at
    `,
    [now, horizonEnd],
  );

  const availabilityByRequest = groupWindows(
    availabilityResult.rows,
    (row) => row.request_id,
  );
  const workingByInspector = groupWindows(
    workingWindowResult.rows,
    (row) => row.inspector_id,
  );
  const appointmentsByInspector = new Map<
    string,
    SchedulingAppointment[]
  >();
  const zonesByInspector = new Map<string, string[]>();

  for (const row of inspectorZoneResult.rows) {
    const zoneIds = zonesByInspector.get(row.inspector_id) ?? [];
    zoneIds.push(row.neighborhood_zone_id);
    zonesByInspector.set(row.inspector_id, zoneIds);
  }

  for (const row of assignmentResult.rows) {
    const appointments = appointmentsByInspector.get(row.inspector_id) ?? [];
    appointments.push({
      requestId: row.request_id,
      startAt: row.start_at,
      endAt: row.end_at,
      latitude: row.latitude,
      longitude: row.longitude,
    });
    appointmentsByInspector.set(row.inspector_id, appointments);
  }

  const inspectors: SchedulingInspector[] = inspectorResult.rows.map(
    (row) => ({
      id: row.id,
      fullName: row.full_name,
      assignedZoneIds: zonesByInspector.get(row.id) ?? [],
      baseLatitude: row.base_latitude,
      baseLongitude: row.base_longitude,
      capabilities: row.capabilities,
      maxDailyAppointments: row.max_daily_appointments,
      workingWindows: workingByInspector.get(row.id) ?? [],
      existingAppointments: appointmentsByInspector.get(row.id) ?? [],
    }),
  );
  const schedulingRequests: SchedulingRequest[] = requestResult.rows.map(
    (row) => ({
      id: row.id,
      confirmationNumber: row.confirmation_number,
      fullName: row.full_name,
      neighborhood: row.neighborhood,
      neighborhoodZoneId: row.neighborhood_zone_id,
      ownerInspectorId: row.owner_inspector_id,
      urgency: row.urgency,
      priorityScore: row.priority_score,
      createdAt: row.created_at,
      latitude: row.latitude,
      longitude: row.longitude,
      estimatedInspectionMinutes: row.estimated_inspection_minutes,
      requiredCapabilities: row.required_capabilities,
      availabilityPreference: row.availability_preference,
      availabilityWindows: availabilityByRequest.get(row.id) ?? [],
      adjusterAppointmentAt: row.adjuster_appointment_at,
      essentialInformationComplete: row.essential_information_complete,
    }),
  );
  const engineRecommendations = generateSchedulingRecommendations({
    now,
    timezone: storm.timezone,
    travelBufferMinutes: 20,
    requests: schedulingRequests,
    inspectors,
  });
  const requestsById = new Map(
    requestResult.rows.map((request) => [request.id, request]),
  );
  const planId = randomUUID();
  const recommendations: DraftPlanRecommendation[] =
    engineRecommendations.map((recommendation) => {
      const request = requestsById.get(recommendation.requestId);
      if (!request) {
        throw new Error(
          `Scheduling recommendation references unknown request ${recommendation.requestId}.`,
        );
      }

      return {
        id: randomUUID(),
        requestId: recommendation.requestId,
        confirmationNumber: request.confirmation_number,
        customerName: request.full_name,
        neighborhood: request.neighborhood,
        urgency: request.urgency,
        inspectorId: recommendation.inspectorId,
        inspectorName: recommendation.inspectorName,
        startAt: recommendation.startAt?.toISOString() ?? null,
        endAt: recommendation.endAt?.toISOString() ?? null,
        incrementalMiles: recommendation.incrementalMiles,
        explanation: recommendation.explanation,
        exceptionReason: recommendation.exceptionReason,
        status: recommendation.inspectorId ? "recommended" : "exception",
        isOverridden: false,
      };
    });
  const metrics = calculateMetrics(
    requestResult.rows,
    inspectors,
    recommendations,
    now,
  );

  await client.query(
    `
      UPDATE ${schema}.plan_runs
      SET status = 'superseded'
      WHERE storm_event_id = $1
        AND status IN ('draft', 'partially_approved')
    `,
    [storm.id],
  );
  await client.query(
    `
      INSERT INTO ${schema}.plan_runs (
        id, storm_event_id, status, before_metrics,
        projected_metrics, generated_at
      )
      VALUES ($1, $2, 'draft', $3, $4, $5)
    `,
    [
      planId,
      storm.id,
      JSON.stringify({
        unscheduledRequests: metrics.unscheduledBefore,
      }),
      JSON.stringify(metrics),
      now,
    ],
  );

  for (const recommendation of recommendations) {
    await client.query(
      `
        INSERT INTO ${schema}.plan_recommendations (
          id, plan_run_id, request_id,
          recommended_inspector_id, recommended_start_at, recommended_end_at,
          selected_inspector_id, selected_start_at, selected_end_at,
          incremental_miles, explanation, exception_reason, status
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $4, $5, $6, $7, $8, $9, $10
        )
      `,
      [
        recommendation.id,
        planId,
        recommendation.requestId,
        recommendation.inspectorId,
        recommendation.startAt
          ? new Date(recommendation.startAt)
          : null,
        recommendation.endAt ? new Date(recommendation.endAt) : null,
        recommendation.incrementalMiles,
        recommendation.explanation,
        recommendation.exceptionReason,
        recommendation.status,
      ],
    );
  }

  return {
    id: planId,
    generatedAt: now.toISOString(),
    status: "draft",
    metrics,
    recommendations,
    notice:
      "Decision-support draft only. Recommendations are constrained to manager-assigned neighborhood zones and processed high → standard → low priority. No inspector, contractor, appointment, workflow status, or customer commitment changes until a manager explicitly approves.",
  };
}
