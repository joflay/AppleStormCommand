import type { PoolClient } from "pg";

import { getDatabaseEnvironment } from "@/lib/env";
import { haversineMiles } from "@/lib/scheduling/engine";
import { quotePostgresIdentifier } from "@/lib/utils";

type RecommendationContextRow = {
  id: string;
  plan_run_id: string;
  request_id: string;
  status: string;
  plan_status: string;
  recommended_inspector_id: string;
  recommended_start_at: Date;
  recommended_end_at: Date;
  explanation: string;
  latitude: number;
  longitude: number;
  neighborhood: string;
  neighborhood_zone_id: string;
  estimated_inspection_minutes: number;
  required_capabilities: string[];
  essential_information_complete: boolean;
  timezone: string;
};

type InspectorRow = {
  id: string;
  full_name: string;
  base_latitude: number;
  base_longitude: number;
  capabilities: string[];
  max_daily_appointments: number;
};

function normalizeCapability(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function covers(
  windows: Array<{ start_at: Date; end_at: Date }>,
  startAt: Date,
  endAt: Date,
): boolean {
  return windows.some(
    (window) => window.start_at <= startAt && window.end_at >= endAt,
  );
}

function overlapsWithBuffer(
  existing: { start_at: Date; end_at: Date },
  startAt: Date,
  endAt: Date,
): boolean {
  const buffer = 20 * 60_000;
  return !(
    endAt.getTime() + buffer <= existing.start_at.getTime() ||
    startAt.getTime() >= existing.end_at.getTime() + buffer
  );
}

export async function updateDraftRecommendation(input: {
  client: PoolClient;
  planId: string;
  recommendationId: string;
  inspectorId?: string;
  startAt?: Date;
  restore?: boolean;
}): Promise<{
  inspectorId: string;
  inspectorName: string;
  startAt: string;
  endAt: string;
  incrementalMiles: number;
  explanation: string;
  isOverridden: boolean;
}> {
  const {
    client,
    planId,
    recommendationId,
    restore = false,
  } = input;
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const contextResult =
    await client.query<RecommendationContextRow>(
      `
        SELECT
          recommendation.id,
          recommendation.plan_run_id,
          recommendation.request_id,
          recommendation.status,
          plan.status AS plan_status,
          recommendation.recommended_inspector_id,
          recommendation.recommended_start_at,
          recommendation.recommended_end_at,
          recommendation.explanation,
          request.latitude,
          request.longitude,
          request.neighborhood,
          zone.id AS neighborhood_zone_id,
          analysis.estimated_inspection_minutes,
          analysis.required_capabilities,
          request.essential_information_complete,
          event.timezone
        FROM ${schema}.plan_recommendations AS recommendation
        INNER JOIN ${schema}.plan_runs AS plan
          ON plan.id = recommendation.plan_run_id
        INNER JOIN ${schema}.storm_requests AS request
          ON request.id = recommendation.request_id
        INNER JOIN ${schema}.request_analyses AS analysis
          ON analysis.request_id = request.id
         AND analysis.is_current = true
        INNER JOIN ${schema}.storm_events AS event
          ON event.id = request.storm_event_id
        INNER JOIN ${schema}.neighborhood_zones AS zone
          ON zone.storm_event_id = request.storm_event_id
         AND zone.name = request.neighborhood
         AND zone.active = true
        WHERE recommendation.id = $1
          AND recommendation.plan_run_id = $2
        FOR UPDATE
      `,
      [recommendationId, planId],
    );
  const context = contextResult.rows[0];

  if (!context) {
    throw new Error("The draft recommendation does not exist.");
  }
  if (
    context.status !== "recommended" ||
    !["draft", "partially_approved"].includes(context.plan_status)
  ) {
    throw new Error("Only pending draft recommendations can be edited.");
  }
  if (!context.essential_information_complete) {
    throw new Error(
      "This request is not currently eligible for scheduling.",
    );
  }

  const inspectorId = restore
    ? context.recommended_inspector_id
    : input.inspectorId;
  const startAt = restore ? context.recommended_start_at : input.startAt;

  if (!inspectorId || !startAt) {
    throw new Error("An inspector and appointment start time are required.");
  }

  const endAt = new Date(
    startAt.getTime() +
      context.estimated_inspection_minutes * 60_000,
  );
  const inspectorResult = await client.query<InspectorRow>(
    `
      SELECT
        id, full_name, base_latitude, base_longitude,
        capabilities, max_daily_appointments
      FROM ${schema}.inspectors
      WHERE id = $1
        AND active = true
      LIMIT 1
    `,
    [inspectorId],
  );
  const inspector = inspectorResult.rows[0];

  if (!inspector) {
    throw new Error("The selected inspector is not active.");
  }

  const coverageResult = await client.query<{ eligible: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1
        FROM ${schema}.inspector_zone_assignments
        WHERE inspector_id = $1
          AND neighborhood_zone_id = $2
      ) AS eligible
    `,
    [inspectorId, context.neighborhood_zone_id],
  );

  if (!coverageResult.rows[0]?.eligible) {
    throw new Error(
      `${inspector.full_name} is not assigned to the ${context.neighborhood} zone.`,
    );
  }

  const inspectorCapabilities = new Set(
    inspector.capabilities.map(normalizeCapability),
  );
  const missingCapability = context.required_capabilities.find(
    (capability) =>
      !inspectorCapabilities.has(normalizeCapability(capability)),
  );
  if (missingCapability) {
    throw new Error(
      `${inspector.full_name} does not have the required ${missingCapability.replaceAll(
        "_",
        " ",
      )} capability.`,
    );
  }

  const availabilityResult = await client.query<{
    start_at: Date;
    end_at: Date;
  }>(
    `
          SELECT start_at, end_at
          FROM ${schema}.request_availability_windows
          WHERE request_id = $1
    `,
    [context.request_id],
  );
  const workingResult = await client.query<{
    start_at: Date;
    end_at: Date;
  }>(
    `
          SELECT start_at, end_at
          FROM ${schema}.inspector_working_windows
          WHERE inspector_id = $1
    `,
    [inspectorId],
  );
  const assignmentResult = await client.query<{
    start_at: Date;
    end_at: Date;
  }>(
    `
          SELECT start_at, end_at
          FROM ${schema}.assignments
          WHERE inspector_id = $1
            AND status IN ('approved', 'overridden')
    `,
    [inspectorId],
  );
  const draftResult = await client.query<{
    start_at: Date;
    end_at: Date;
  }>(
    `
          SELECT selected_start_at AS start_at, selected_end_at AS end_at
          FROM ${schema}.plan_recommendations
          WHERE plan_run_id = $1
            AND id <> $2
            AND selected_inspector_id = $3
            AND status = 'recommended'
    `,
    [planId, recommendationId, inspectorId],
  );

  if (!covers(availabilityResult.rows, startAt, endAt)) {
    throw new Error(
      "The selected time is outside the homeowner's availability.",
    );
  }
  if (!covers(workingResult.rows, startAt, endAt)) {
    throw new Error(
      "The selected time is outside the inspector's working hours.",
    );
  }

  const schedule = [...assignmentResult.rows, ...draftResult.rows];
  if (
    schedule.some((appointment) =>
      overlapsWithBuffer(appointment, startAt, endAt),
    )
  ) {
    throw new Error(
      "The selected time conflicts with another appointment or draft route after the 20-minute buffer.",
    );
  }

  const dateCountResult = await client.query<{ count: string }>(
    `
      SELECT (
        (
          SELECT count(*)
          FROM ${schema}.assignments
          WHERE inspector_id = $1
            AND status IN ('approved', 'overridden')
            AND (start_at AT TIME ZONE $4)::date =
                ($2::timestamptz AT TIME ZONE $4)::date
        )
        +
        (
          SELECT count(*)
          FROM ${schema}.plan_recommendations
          WHERE plan_run_id = $3
            AND id <> $5
            AND selected_inspector_id = $1
            AND status = 'recommended'
            AND (selected_start_at AT TIME ZONE $4)::date =
                ($2::timestamptz AT TIME ZONE $4)::date
        )
      )::text AS count
    `,
    [
      inspectorId,
      startAt,
      planId,
      context.timezone,
      recommendationId,
    ],
  );
  if (
    Number(dateCountResult.rows[0]?.count ?? 0) >=
    inspector.max_daily_appointments
  ) {
    throw new Error(
      `${inspector.full_name} has reached the daily appointment limit.`,
    );
  }

  const incrementalMiles = Number(
    haversineMiles(
      {
        latitude: inspector.base_latitude,
        longitude: inspector.base_longitude,
      },
      {
        latitude: context.latitude,
        longitude: context.longitude,
      },
    ).toFixed(1),
  );
  const explanation = restore
    ? context.explanation
    : `Manager-edited draft: ${inspector.full_name} is assigned to ${context.neighborhood}, and the selected time satisfies capability, working-hour, homeowner-availability, capacity, and buffer constraints. ${incrementalMiles.toFixed(
        1,
      )} miles from the inspector's base. Original recommendation remains available to restore. Manager approval is still required.`;

  await client.query(
    `
      UPDATE ${schema}.plan_recommendations
      SET
        selected_inspector_id = $2,
        selected_start_at = $3,
        selected_end_at = $4,
        incremental_miles = $5,
        explanation = $6,
        is_overridden = $7,
        updated_at = now()
      WHERE id = $1
    `,
    [
      recommendationId,
      inspectorId,
      startAt,
      endAt,
      incrementalMiles,
      explanation,
      !restore,
    ],
  );

  return {
    inspectorId,
    inspectorName: inspector.full_name,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    incrementalMiles,
    explanation,
    isOverridden: !restore,
  };
}
