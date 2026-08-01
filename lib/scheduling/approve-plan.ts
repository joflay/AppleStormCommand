import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

type RecommendationRow = {
  id: string;
  plan_run_id: string;
  request_id: string;
  selected_inspector_id: string | null;
  selected_start_at: Date | null;
  selected_end_at: Date | null;
  explanation: string;
  status: "recommended" | "approved" | "declined" | "exception";
  is_overridden: boolean;
};

export type ApprovedAppointmentNotification = {
  fullName: string;
  email: string;
  confirmationNumber: string;
  inspectorName: string;
  startAt: Date;
  endAt: Date;
  timeZone: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
};

function normalizeCapability(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

async function approveRecommendationRow(
  client: PoolClient,
  schema: string,
  recommendation: RecommendationRow,
  managerName: string,
): Promise<ApprovedAppointmentNotification> {
  if (
    recommendation.status !== "recommended" ||
    !recommendation.selected_inspector_id ||
    !recommendation.selected_start_at ||
    !recommendation.selected_end_at
  ) {
    throw new Error(
      "Only complete, pending recommendations can be approved.",
    );
  }

  const existingAssignment = await client.query<{ id: string }>(
    `
      SELECT id
      FROM ${schema}.assignments
      WHERE request_id = $1
        AND status IN ('approved', 'overridden')
      LIMIT 1
    `,
    [recommendation.request_id],
  );

  if (existingAssignment.rowCount) {
    throw new Error("The request already has an active assignment.");
  }

  const requestResult = await client.query<{
    full_name: string;
    email: string;
    confirmation_number: string;
    street_address: string;
    city: string;
    state: string;
    zip_code: string;
    essential_information_complete: boolean;
    stage: string;
    neighborhood: string;
    neighborhood_zone_id: string;
    required_capabilities: string[];
    timezone: string;
  }>(
    `
      SELECT
        request.full_name,
        request.email,
        request.confirmation_number,
        request.street_address,
        request.city,
        request.state,
        request.zip_code,
        request.essential_information_complete,
        request.stage,
        request.neighborhood,
        zone.id AS neighborhood_zone_id,
        analysis.required_capabilities,
        event.timezone
      FROM ${schema}.storm_requests AS request
      INNER JOIN ${schema}.request_analyses AS analysis
        ON analysis.request_id = request.id
       AND analysis.is_current = true
      INNER JOIN ${schema}.storm_events AS event
        ON event.id = request.storm_event_id
      INNER JOIN ${schema}.neighborhood_zones AS zone
        ON zone.storm_event_id = request.storm_event_id
       AND zone.name = request.neighborhood
       AND zone.active = true
      WHERE request.id = $1
      FOR UPDATE OF request
      FOR SHARE OF event, zone
    `,
    [recommendation.request_id],
  );
  const request = requestResult.rows[0];

  if (!request) {
    throw new Error("The recommended request no longer exists.");
  }
  if (!request.essential_information_complete) {
    throw new Error(
      "The request now requires additional information and cannot be approved.",
    );
  }
  if (request.stage !== "intake_received") {
    throw new Error(
      "Only requests still in intake review can be approved from this plan.",
    );
  }

  const inspectorResult = await client.query<{
    capabilities: string[];
    max_daily_appointments: number;
  }>(
    `
      SELECT capabilities, max_daily_appointments
      FROM ${schema}.inspectors
      WHERE id = $1
        AND active = true
      FOR SHARE
    `,
    [recommendation.selected_inspector_id],
  );
  const inspector = inspectorResult.rows[0];

  if (!inspector) {
    throw new Error("The selected inspector is no longer active.");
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
    [
      recommendation.selected_inspector_id,
      request.neighborhood_zone_id,
    ],
  );

  if (!coverageResult.rows[0]?.eligible) {
    throw new Error(
      `The selected inspector is no longer assigned to the ${request.neighborhood} zone.`,
    );
  }

  const availableCapabilities = new Set(
    inspector.capabilities.map(normalizeCapability),
  );
  const missingCapability = request.required_capabilities.find(
    (capability) =>
      !availableCapabilities.has(normalizeCapability(capability)),
  );

  if (missingCapability) {
    throw new Error(
      `The selected inspector no longer has the required ${missingCapability.replaceAll(
        "_",
        " ",
      )} capability.`,
    );
  }

  const availabilityResult = await client.query<{ eligible: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1
        FROM ${schema}.request_availability_windows
        WHERE request_id = $1
          AND start_at <= $2
          AND end_at >= $3
      ) AS eligible
    `,
    [
      recommendation.request_id,
      recommendation.selected_start_at,
      recommendation.selected_end_at,
    ],
  );

  if (!availabilityResult.rows[0]?.eligible) {
    throw new Error(
      "The selected time is no longer within homeowner availability.",
    );
  }

  const workingResult = await client.query<{ eligible: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1
        FROM ${schema}.inspector_working_windows
        WHERE inspector_id = $1
          AND start_at <= $2
          AND end_at >= $3
      ) AS eligible
    `,
    [
      recommendation.selected_inspector_id,
      recommendation.selected_start_at,
      recommendation.selected_end_at,
    ],
  );

  if (!workingResult.rows[0]?.eligible) {
    throw new Error(
      "The selected time is no longer within inspector working hours.",
    );
  }

  const conflictResult = await client.query<{ id: string }>(
    `
      SELECT id
      FROM ${schema}.assignments
      WHERE inspector_id = $1
        AND status IN ('approved', 'overridden')
        AND start_at < $3::timestamptz + interval '20 minutes'
        AND end_at + interval '20 minutes' > $2::timestamptz
      LIMIT 1
      FOR SHARE
    `,
    [
      recommendation.selected_inspector_id,
      recommendation.selected_start_at,
      recommendation.selected_end_at,
    ],
  );

  if (conflictResult.rowCount) {
    throw new Error(
      "The selected inspector now has a conflicting approved appointment.",
    );
  }

  const dailyCountResult = await client.query<{ count: string }>(
    `
      SELECT count(*)::text AS count
      FROM ${schema}.assignments
      WHERE inspector_id = $1
        AND status IN ('approved', 'overridden', 'completed')
        AND (start_at AT TIME ZONE $2)::date =
            ($3::timestamptz AT TIME ZONE $2)::date
    `,
    [
      recommendation.selected_inspector_id,
      request.timezone,
      recommendation.selected_start_at,
    ],
  );

  if (
    Number(dailyCountResult.rows[0]?.count ?? 0) >=
    inspector.max_daily_appointments
  ) {
    throw new Error(
      "The selected inspector has reached the daily appointment limit.",
    );
  }

  const assignmentId = randomUUID();
  const assignmentStatus = recommendation.is_overridden
    ? "overridden"
    : "approved";
  const approvalExplanation = `${recommendation.explanation} Explicitly approved by ${managerName}.`;

  await client.query(
    `
      INSERT INTO ${schema}.assignments (
        id, request_id, inspector_id, plan_recommendation_id,
        start_at, end_at, status, explanation
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `,
    [
      assignmentId,
      recommendation.request_id,
      recommendation.selected_inspector_id,
      recommendation.id,
      recommendation.selected_start_at,
      recommendation.selected_end_at,
      assignmentStatus,
      approvalExplanation,
    ],
  );
  await client.query(
    `
      UPDATE ${schema}.plan_recommendations
      SET status = 'approved', updated_at = now()
      WHERE id = $1
    `,
    [recommendation.id],
  );
  await client.query(
    `
      UPDATE ${schema}.storm_requests
      SET stage = 'inspection_scheduled', updated_at = now()
      WHERE id = $1
    `,
    [recommendation.request_id],
  );
  await client.query(
    `
      INSERT INTO ${schema}.activity_events (
        id, request_id, event_type, title, detail,
        actor_name, metadata, occurred_at
      )
      VALUES (
        $1, $2, 'assignment_approved', 'Inspection assignment approved',
        $3, $4, $5, now()
      )
    `,
    [
      randomUUID(),
      recommendation.request_id,
      approvalExplanation,
      managerName,
      JSON.stringify({
        planRunId: recommendation.plan_run_id,
        recommendationId: recommendation.id,
        assignmentId,
      }),
    ],
  );

  const inspectorNameResult = await client.query<{ full_name: string }>(
    `SELECT full_name FROM ${schema}.inspectors WHERE id = $1`,
    [recommendation.selected_inspector_id],
  );

  return {
    fullName: request.full_name,
    email: request.email,
    confirmationNumber: request.confirmation_number,
    inspectorName: inspectorNameResult.rows[0]?.full_name ?? "Assigned inspector",
    startAt: recommendation.selected_start_at,
    endAt: recommendation.selected_end_at,
    timeZone: request.timezone,
    streetAddress: request.street_address,
    city: request.city,
    state: request.state,
    zipCode: request.zip_code,
  };
}

async function updatePlanStatus(
  client: PoolClient,
  schema: string,
  planId: string,
): Promise<"partially_approved" | "approved"> {
  const remainingResult = await client.query<{ count: string }>(
    `
      SELECT count(*)::text AS count
      FROM ${schema}.plan_recommendations
      WHERE plan_run_id = $1
        AND status = 'recommended'
    `,
    [planId],
  );
  const status =
    Number(remainingResult.rows[0]?.count ?? 0) === 0
      ? "approved"
      : "partially_approved";

  await client.query(
    `
      UPDATE ${schema}.plan_runs
      SET
        status = $2,
        approved_at = CASE WHEN $2 = 'approved' THEN now() ELSE approved_at END
      WHERE id = $1
    `,
    [planId, status],
  );

  return status;
}

export async function approveDraftPlan(input: {
  client: PoolClient;
  planId: string;
  recommendationId?: string;
  managerName?: string;
}): Promise<{
  approvedCount: number;
  planStatus: "partially_approved" | "approved";
  appointments: ApprovedAppointmentNotification[];
}> {
  const {
    client,
    planId,
    recommendationId,
    managerName = "Storm Manager",
  } = input;
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const planResult = await client.query<{ status: string }>(
    `
      SELECT status
      FROM ${schema}.plan_runs
      WHERE id = $1
      FOR UPDATE
    `,
    [planId],
  );
  const plan = planResult.rows[0];

  if (!plan) {
    throw new Error("The response plan does not exist.");
  }
  if (!["draft", "partially_approved"].includes(plan.status)) {
    throw new Error("This response plan is no longer open for approval.");
  }

  const parameters: unknown[] = [planId];
  let recommendationFilter = "";
  if (recommendationId) {
    parameters.push(recommendationId);
    recommendationFilter = "AND id = $2";
  }
  const recommendationResult =
    await client.query<RecommendationRow>(
      `
        SELECT
          id, plan_run_id, request_id, selected_inspector_id,
          selected_start_at, selected_end_at, explanation,
          status, is_overridden
        FROM ${schema}.plan_recommendations
        WHERE plan_run_id = $1
          AND status = 'recommended'
          ${recommendationFilter}
        ORDER BY selected_start_at
        FOR UPDATE
      `,
      parameters,
    );

  if (recommendationResult.rows.length === 0) {
    throw new Error("No pending recommendation matched this approval.");
  }

  const appointments: ApprovedAppointmentNotification[] = [];
  for (const recommendation of recommendationResult.rows) {
    appointments.push(await approveRecommendationRow(
      client,
      schema,
      recommendation,
      managerName,
    ));
  }

  return {
    approvedCount: recommendationResult.rows.length,
    planStatus: await updatePlanStatus(client, schema, planId),
    appointments,
  };
}
