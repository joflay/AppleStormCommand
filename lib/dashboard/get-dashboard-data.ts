import { queryDatabase } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import type {
  DashboardActivity,
  DashboardAssignment,
  DashboardAvailability,
  DashboardData,
  DashboardInspector,
  DashboardNeighborhoodZone,
  DashboardPhoto,
  DashboardRequest,
} from "@/lib/dashboard/types";
import {
  intakeAnalysisSchema,
  neighborhoodZoneVerticesSchema,
  type ClaimStatus,
  type PropertyType,
  type RequestStage,
} from "@/lib/domain/schemas";
import { quotePostgresIdentifier } from "@/lib/utils";

type StormEventRow = {
  id: string;
  name: string;
  occurred_on: string;
  market_name: string;
  timezone: string;
  center_latitude: number;
  center_longitude: number;
};

type RequestRow = {
  id: string;
  confirmation_number: string;
  full_name: string;
  phone: string;
  email: string;
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  property_type: PropertyType;
  storm_date: string;
  description: string;
  active_interior_water_intrusion: "yes" | "no" | "unsure";
  missing_or_displaced_shingles: "yes" | "no" | "unsure";
  tree_or_structural_impact: "yes" | "no" | "unsure";
  temporary_protection_installed: "yes" | "no" | "unsure";
  insurance_carrier: string;
  claim_status: ClaimStatus;
  claim_number: string;
  adjuster_appointment_at: Date | null;
  preferred_communication: "phone" | "text" | "email";
  stage: RequestStage;
  priority_score: number;
  essential_information_complete: boolean;
  created_at: Date;
  updated_at: Date;
  analysis_source: "openai" | "manual" | "seeded";
  analysis_model: string;
  validated_payload: unknown;
  assignment_id: string | null;
  assignment_inspector_id: string | null;
  assignment_inspector_name: string | null;
  assignment_inspector_initials: string | null;
  assignment_inspector_color: string | null;
  assignment_start_at: Date | null;
  assignment_end_at: Date | null;
  assignment_status: "approved" | "overridden" | "completed" | null;
  assignment_explanation: string | null;
};

type AvailabilityRow = {
  id: string;
  request_id: string;
  start_at: Date;
  end_at: Date;
  label: string;
};

type ActivityRow = {
  id: string;
  request_id: string;
  event_type: string;
  title: string;
  detail: string;
  actor_name: string;
  occurred_at: Date;
};

type PhotoRow = {
  id: string;
  request_id: string;
  file_name: string;
  content_type: string;
  byte_size: number;
  alt_text: string;
  created_at: Date;
};

type InspectorRow = {
  id: string;
  full_name: string;
  initials: string;
  base_label: string;
  capabilities: string[];
  max_daily_appointments: number;
  accent_color: string;
};

type NeighborhoodZoneRow = {
  id: string;
  name: string;
  vertices: unknown;
  accent_color: string;
  updated_at: Date;
};

function groupByRequest<Row extends { request_id: string }>(
  rows: Row[],
): Map<string, Row[]> {
  const grouped = new Map<string, Row[]>();

  for (const row of rows) {
    const existing = grouped.get(row.request_id) ?? [];
    existing.push(row);
    grouped.set(row.request_id, existing);
  }

  return grouped;
}

function dateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function getDashboardData(): Promise<DashboardData> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );

  const [stormEvent] = await queryDatabase<StormEventRow>(
    `
      SELECT
        id, name, occurred_on, market_name, timezone,
        center_latitude, center_longitude
      FROM ${schema}.storm_events
      WHERE status = 'active'
      ORDER BY created_at DESC
      LIMIT 1
    `,
  );

  if (!stormEvent) {
    throw new Error(
      "No active storm event exists. Run the PostgreSQL seed command.",
    );
  }

  const [
    requestRows,
    availabilityRows,
    activityRows,
    photoRows,
    inspectorRows,
    neighborhoodZoneRows,
  ] =
    await Promise.all([
      queryDatabase<RequestRow>(
        `
          SELECT
            request.id,
            request.confirmation_number,
            request.full_name,
            request.phone,
            request.email,
            request.street_address,
            request.city,
            request.state,
            request.zip_code,
            request.neighborhood,
            request.latitude,
            request.longitude,
            request.property_type,
            request.storm_date,
            request.description,
            request.active_interior_water_intrusion,
            request.missing_or_displaced_shingles,
            request.tree_or_structural_impact,
            request.temporary_protection_installed,
            request.insurance_carrier,
            request.claim_status,
            request.claim_number,
            request.adjuster_appointment_at,
            request.preferred_communication,
            request.stage,
            request.priority_score,
            request.essential_information_complete,
            request.created_at,
            request.updated_at,
            analysis.source AS analysis_source,
            analysis.model AS analysis_model,
            analysis.validated_payload,
            assignment.id AS assignment_id,
            assignment.inspector_id AS assignment_inspector_id,
            inspector.full_name AS assignment_inspector_name,
            inspector.initials AS assignment_inspector_initials,
            inspector.accent_color AS assignment_inspector_color,
            assignment.start_at AS assignment_start_at,
            assignment.end_at AS assignment_end_at,
            assignment.status AS assignment_status,
            assignment.explanation AS assignment_explanation
          FROM ${schema}.storm_requests AS request
          INNER JOIN ${schema}.request_analyses AS analysis
            ON analysis.request_id = request.id
           AND analysis.is_current = true
          LEFT JOIN LATERAL (
            SELECT active_assignment.*
            FROM ${schema}.assignments AS active_assignment
            WHERE active_assignment.request_id = request.id
              AND active_assignment.status IN ('approved', 'overridden', 'completed')
            ORDER BY active_assignment.updated_at DESC
            LIMIT 1
          ) AS assignment ON true
          LEFT JOIN ${schema}.inspectors AS inspector
            ON inspector.id = assignment.inspector_id
          WHERE request.storm_event_id = $1
          ORDER BY request.priority_score DESC, request.created_at ASC
        `,
        [stormEvent.id],
      ),
      queryDatabase<AvailabilityRow>(
        `
          SELECT
            availability.id,
            availability.request_id,
            availability.start_at,
            availability.end_at,
            availability.label
          FROM ${schema}.request_availability_windows AS availability
          INNER JOIN ${schema}.storm_requests AS request
            ON request.id = availability.request_id
          WHERE request.storm_event_id = $1
          ORDER BY availability.start_at
        `,
        [stormEvent.id],
      ),
      queryDatabase<ActivityRow>(
        `
          SELECT
            activity.id, activity.request_id, activity.event_type,
            activity.title, activity.detail, activity.actor_name,
            activity.occurred_at
          FROM ${schema}.activity_events AS activity
          INNER JOIN ${schema}.storm_requests AS request
            ON request.id = activity.request_id
          WHERE request.storm_event_id = $1
          ORDER BY activity.occurred_at DESC
        `,
        [stormEvent.id],
      ),
      queryDatabase<PhotoRow>(
        `
          SELECT
            photo.id, photo.request_id, photo.file_name, photo.content_type,
            photo.byte_size, photo.alt_text, photo.created_at
          FROM ${schema}.request_photos AS photo
          INNER JOIN ${schema}.storm_requests AS request
            ON request.id = photo.request_id
          WHERE request.storm_event_id = $1
          ORDER BY photo.created_at
        `,
        [stormEvent.id],
      ),
      queryDatabase<InspectorRow>(
        `
          SELECT
            id, full_name, initials, base_label, capabilities,
            max_daily_appointments, accent_color
          FROM ${schema}.inspectors
          WHERE active = true
          ORDER BY full_name
        `,
      ),
      queryDatabase<NeighborhoodZoneRow>(
        `
          SELECT id, name, vertices, accent_color, updated_at
          FROM ${schema}.neighborhood_zones
          WHERE storm_event_id = $1
            AND active = true
          ORDER BY sort_order, name
        `,
        [stormEvent.id],
      ),
    ]);

  const availabilityByRequest = groupByRequest(availabilityRows);
  const activityByRequest = groupByRequest(activityRows);
  const photosByRequest = groupByRequest(photoRows);
  const requests: DashboardRequest[] = requestRows.map((row) => {
    const analysis = intakeAnalysisSchema.parse(row.validated_payload);
    const assignment: DashboardAssignment | null =
      row.assignment_id &&
      row.assignment_inspector_id &&
      row.assignment_inspector_name &&
      row.assignment_inspector_initials &&
      row.assignment_inspector_color &&
      row.assignment_start_at &&
      row.assignment_end_at &&
      row.assignment_status &&
      row.assignment_explanation
        ? {
            id: row.assignment_id,
            inspectorId: row.assignment_inspector_id,
            inspectorName: row.assignment_inspector_name,
            inspectorInitials: row.assignment_inspector_initials,
            inspectorColor: row.assignment_inspector_color,
            startAt: row.assignment_start_at.toISOString(),
            endAt: row.assignment_end_at.toISOString(),
            status: row.assignment_status,
            explanation: row.assignment_explanation,
          }
        : null;
    const availabilityWindows: DashboardAvailability[] = (
      availabilityByRequest.get(row.id) ?? []
    ).map((window) => ({
      id: window.id,
      startAt: window.start_at.toISOString(),
      endAt: window.end_at.toISOString(),
      label: window.label,
    }));
    const activity: DashboardActivity[] = (
      activityByRequest.get(row.id) ?? []
    ).map((event) => ({
      id: event.id,
      eventType: event.event_type,
      title: event.title,
      detail: event.detail,
      actorName: event.actor_name,
      occurredAt: event.occurred_at.toISOString(),
    }));
    const photos: DashboardPhoto[] = (
      photosByRequest.get(row.id) ?? []
    ).map((photo) => ({
      id: photo.id,
      fileName: photo.file_name,
      contentType: photo.content_type,
      byteSize: photo.byte_size,
      altText: photo.alt_text,
      createdAt: photo.created_at.toISOString(),
    }));

    return {
      id: row.id,
      confirmationNumber: row.confirmation_number,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email,
      streetAddress: row.street_address,
      city: row.city,
      state: row.state,
      zipCode: row.zip_code,
      neighborhood: row.neighborhood,
      latitude: row.latitude,
      longitude: row.longitude,
      propertyType: row.property_type,
      stormDate: row.storm_date,
      description: row.description,
      activeInteriorWaterIntrusion: row.active_interior_water_intrusion,
      missingOrDisplacedShingles: row.missing_or_displaced_shingles,
      treeOrStructuralImpact: row.tree_or_structural_impact,
      temporaryProtectionInstalled: row.temporary_protection_installed,
      insuranceCarrier: row.insurance_carrier,
      claimStatus: row.claim_status,
      claimNumber: row.claim_number,
      adjusterAppointmentAt:
        row.adjuster_appointment_at?.toISOString() ?? null,
      preferredCommunication: row.preferred_communication,
      stage: row.stage,
      priorityScore: row.priority_score,
      essentialInformationComplete: row.essential_information_complete,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      analysis: {
        ...analysis,
        source: row.analysis_source,
        model: row.analysis_model,
      },
      photos,
      availabilityWindows,
      assignment,
      activity,
    };
  });

  const now = new Date();
  const todayKey = dateKey(now, stormEvent.timezone);
  const scheduledToday = requests.filter(
    (request) =>
      request.assignment &&
      dateKey(new Date(request.assignment.startAt), stormEvent.timezone) ===
        todayKey &&
      request.assignment.status !== "completed",
  ).length;
  const scheduledResponseTimes = requests
    .filter((request) => request.assignment)
    .map(
      (request) =>
        (new Date(request.assignment!.startAt).getTime() -
          new Date(request.createdAt).getTime()) /
        3_600_000,
    )
    .filter((hours) => hours >= 0);
  const averageProjectedResponseHours =
    scheduledResponseTimes.length > 0
      ? scheduledResponseTimes.reduce((sum, hours) => sum + hours, 0) /
        scheduledResponseTimes.length
      : 0;
  const scheduledTodayByInspector = new Map<string, number>();

  for (const request of requests) {
    if (
      request.assignment &&
      request.assignment.status !== "completed" &&
      dateKey(new Date(request.assignment.startAt), stormEvent.timezone) ===
        todayKey
    ) {
      scheduledTodayByInspector.set(
        request.assignment.inspectorId,
        (scheduledTodayByInspector.get(request.assignment.inspectorId) ?? 0) +
          1,
      );
    }
  }

  const inspectors: DashboardInspector[] = inspectorRows.map((inspector) => ({
    id: inspector.id,
    fullName: inspector.full_name,
    initials: inspector.initials,
    baseLabel: inspector.base_label,
    capabilities: inspector.capabilities,
    maxDailyAppointments: inspector.max_daily_appointments,
    accentColor: inspector.accent_color,
    scheduledToday: scheduledTodayByInspector.get(inspector.id) ?? 0,
  }));
  const totalCapacity = inspectors.reduce(
    (sum, inspector) => sum + inspector.maxDailyAppointments,
    0,
  );
  const neighborhoodZones: DashboardNeighborhoodZone[] =
    neighborhoodZoneRows.map((zone) => ({
      id: zone.id,
      name: zone.name,
      vertices: neighborhoodZoneVerticesSchema.parse(zone.vertices),
      accentColor: zone.accent_color,
      updatedAt: zone.updated_at.toISOString(),
    }));

  return {
    generatedAt: now.toISOString(),
    stormEvent: {
      id: stormEvent.id,
      name: stormEvent.name,
      occurredOn: stormEvent.occurred_on,
      marketName: stormEvent.market_name,
      timezone: stormEvent.timezone,
      centerLatitude: stormEvent.center_latitude,
      centerLongitude: stormEvent.center_longitude,
    },
    requests,
    inspectors,
    neighborhoodZones,
    metrics: {
      totalRequests: requests.length,
      unscheduledInspections: requests.filter(
        (request) =>
          !request.assignment &&
          !["completed", "inspection_completed"].includes(request.stage),
      ).length,
      highPriorityCases: requests.filter(
        (request) => request.analysis.urgency === "high",
      ).length,
      activeLeakReports: requests.filter(
        (request) => request.analysis.activeLeak === true,
      ).length,
      missingInformation: requests.filter(
        (request) =>
          !request.essentialInformationComplete ||
          request.analysis.missingInformation.length > 0,
      ).length,
      scheduledToday,
      averageProjectedResponseHours: Number(
        averageProjectedResponseHours.toFixed(1),
      ),
      inspectorUtilizationPercent:
        totalCapacity === 0
          ? 0
          : Math.round((scheduledToday / totalCapacity) * 100),
    },
    urgencyCounts: {
      high: requests.filter((request) => request.analysis.urgency === "high")
        .length,
      standard: requests.filter(
        (request) => request.analysis.urgency === "standard",
      ).length,
      low: requests.filter((request) => request.analysis.urgency === "low")
        .length,
    },
  };
}
