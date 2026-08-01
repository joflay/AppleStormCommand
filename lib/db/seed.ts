import type { PoolClient } from "pg";

import { getDatabaseEnvironment } from "@/lib/env";
import {
  buildSeedScenario,
  type SeedRequest,
} from "@/lib/seed/scenario";
import { quotePostgresIdentifier } from "@/lib/utils";

async function insertSeedRequestIntoSchema(
  client: PoolClient,
  schema: string,
  stormEventId: string,
  request: SeedRequest,
): Promise<void> {
  await client.query(
    `
      INSERT INTO ${schema}.storm_requests (
        id, confirmation_number, storm_event_id, full_name, phone, email,
        street_address, city, state, zip_code, neighborhood, latitude,
        longitude, property_type, storm_date, description,
        active_interior_water_intrusion, missing_or_displaced_shingles,
        tree_or_structural_impact, temporary_protection_installed,
        insurance_carrier, claim_status, claim_number,
        adjuster_appointment_at, preferred_communication, stage,
        priority_score, essential_information_complete, created_at,
        updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
      )
    `,
    [
      request.id,
      request.confirmationNumber,
      stormEventId,
      request.fullName,
      request.phone,
      request.email,
      request.streetAddress,
      request.city,
      request.state,
      request.zipCode,
      request.neighborhood,
      request.latitude,
      request.longitude,
      request.propertyType,
      request.stormDate,
      request.description,
      request.activeInteriorWaterIntrusion,
      request.missingOrDisplacedShingles,
      request.treeOrStructuralImpact,
      request.temporaryProtectionInstalled,
      request.insuranceCarrier,
      request.claimStatus,
      request.claimNumber,
      request.adjusterAppointmentAt,
      request.preferredCommunication,
      request.stage,
      request.priorityScore,
      request.essentialInformationComplete,
      request.createdAt,
      request.updatedAt,
    ],
  );

  for (const window of request.availabilityWindows) {
    await client.query(
      `
        INSERT INTO ${schema}.request_availability_windows (
          id, request_id, start_at, end_at, label
        )
        VALUES ($1, $2, $3, $4, $5)
      `,
      [window.id, request.id, window.startAt, window.endAt, window.label],
    );
  }

  const { id: analysisId, model, ...validatedPayload } = request.analysis;
  await client.query(
    `
      INSERT INTO ${schema}.request_analyses (
        id, request_id, source, model, summary, urgency, active_leak,
        recommended_next_action, estimated_inspection_minutes,
        required_capabilities, missing_information, validated_payload,
        confidence, is_current
      )
      VALUES (
        $1, $2, 'seeded', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true
      )
    `,
    [
      analysisId,
      request.id,
      model,
      request.analysis.summary,
      request.analysis.urgency,
      request.analysis.activeLeak,
      request.analysis.recommendedNextAction,
      request.analysis.estimatedInspectionMinutes,
      request.analysis.requiredCapabilities,
      request.analysis.missingInformation,
      JSON.stringify(validatedPayload),
      request.analysis.confidence,
    ],
  );

  if (request.assignment) {
    await client.query(
      `
        INSERT INTO ${schema}.assignments (
          id, request_id, inspector_id, start_at, end_at, status, explanation
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [
        request.assignment.id,
        request.id,
        request.assignment.inspectorId,
        request.assignment.startAt,
        request.assignment.endAt,
        request.assignment.status,
        request.assignment.explanation,
      ],
    );
  }

  for (const activity of request.activity) {
    await client.query(
      `
        INSERT INTO ${schema}.activity_events (
          id, request_id, event_type, title, detail, actor_name,
          metadata, occurred_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        activity.id,
        request.id,
        activity.eventType,
        activity.title,
        activity.detail,
        activity.actorName,
        JSON.stringify(activity.metadata),
        activity.occurredAt,
      ],
    );
  }
}

export async function insertSeedRequest(
  client: PoolClient,
  stormEventId: string,
  request: SeedRequest,
): Promise<void> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  await insertSeedRequestIntoSchema(client, schema, stormEventId, request);
}

export async function insertSeedScenario(
  client: PoolClient,
  referenceTime = new Date(),
): Promise<{ requestCount: number }> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const scenario = buildSeedScenario(referenceTime);

  await client.query(
    `
      INSERT INTO ${schema}.storm_events (
        id, name, event_type, occurred_on, market_name, timezone,
        center_latitude, center_longitude
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `,
    [
      scenario.stormEvent.id,
      scenario.stormEvent.name,
      scenario.stormEvent.eventType,
      scenario.stormEvent.occurredOn,
      scenario.stormEvent.marketName,
      scenario.stormEvent.timezone,
      scenario.stormEvent.centerLatitude,
      scenario.stormEvent.centerLongitude,
    ],
  );

  for (const zone of scenario.neighborhoodZones) {
    await client.query(
      `
        INSERT INTO ${schema}.neighborhood_zones (
          id, storm_event_id, name, vertices, accent_color, sort_order
        )
        VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [
        zone.id,
        scenario.stormEvent.id,
        zone.name,
        JSON.stringify(zone.vertices),
        zone.accentColor,
        zone.sortOrder,
      ],
    );
  }

  for (const inspector of scenario.inspectors) {
    await client.query(
      `
        INSERT INTO ${schema}.inspectors (
          id, full_name, initials, phone, email, base_label,
          base_latitude, base_longitude, capabilities,
          max_daily_appointments, accent_color
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
        )
      `,
      [
        inspector.id,
        inspector.fullName,
        inspector.initials,
        inspector.phone,
        inspector.email,
        inspector.baseLabel,
        inspector.baseLatitude,
        inspector.baseLongitude,
        inspector.capabilities,
        inspector.maxDailyAppointments,
        inspector.accentColor,
      ],
    );
  }

  for (const coverage of scenario.inspectorZoneAssignments) {
    await client.query(
      `
        INSERT INTO ${schema}.inspector_zone_assignments (
          inspector_id,
          neighborhood_zone_id,
          assigned_by,
          is_primary
        )
        VALUES ($1, $2, 'Demo Manager', $3)
      `,
      [
        coverage.inspectorId,
        coverage.neighborhoodZoneId,
        coverage.isPrimary,
      ],
    );
  }

  for (const window of scenario.workingWindows) {
    await client.query(
      `
        INSERT INTO ${schema}.inspector_working_windows (
          id, inspector_id, start_at, end_at
        )
        VALUES ($1, $2, $3, $4)
      `,
      [window.id, window.inspectorId, window.startAt, window.endAt],
    );
  }

  for (const request of scenario.requests) {
    await insertSeedRequestIntoSchema(
      client,
      schema,
      scenario.stormEvent.id,
      request,
    );
  }

  return { requestCount: scenario.requests.length };
}

export async function truncateDemoScenario(client: PoolClient): Promise<void> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);

  await client.query(`
    TRUNCATE TABLE
      ${schema}.activity_events,
      ${schema}.itinerary_email_deliveries,
      ${schema}.assignments,
      ${schema}.plan_recommendations,
      ${schema}.plan_runs,
      ${schema}.inspector_zone_assignments,
      ${schema}.request_photos,
      ${schema}.request_analyses,
      ${schema}.request_availability_windows,
      ${schema}.storm_requests,
      ${schema}.inspector_working_windows,
      ${schema}.inspectors,
      ${schema}.neighborhood_zones,
      ${schema}.storm_events
    CASCADE
  `);
}

export async function resetDemoSchedulingState(
  client: PoolClient,
): Promise<{
  requestCount: number;
  clearedRequestCount: number;
  clearedAssignmentCount: number;
  clearedPlanCount: number;
}> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const seededRequestIds = buildSeedScenario(new Date()).requests.map(
    (request) => request.id,
  );

  const clearedRequestResult = await client.query(
    `
      DELETE FROM ${schema}.storm_requests
      WHERE NOT (id = ANY($1::uuid[]))
    `,
    [seededRequestIds],
  );

  const requestCountResult = await client.query<{ count: string }>(
    `
      SELECT count(*)::text AS count
      FROM ${schema}.storm_requests AS request
      INNER JOIN ${schema}.storm_events AS event
        ON event.id = request.storm_event_id
       AND event.status = 'active'
    `,
  );

  await client.query(
    `
      UPDATE ${schema}.storm_requests
      SET
        stage = CASE
          WHEN essential_information_complete
            THEN 'intake_received'
          ELSE 'additional_information_needed'
        END,
        updated_at = now()
      WHERE stage = 'inspection_scheduled'
    `,
  );

  await client.query(
    `
      UPDATE ${schema}.assignments
      SET plan_recommendation_id = NULL
      WHERE plan_recommendation_id IS NOT NULL
    `,
  );

  const clearedAssignmentResult = await client.query(
    `
      DELETE FROM ${schema}.assignments
      WHERE status IN ('approved', 'overridden', 'cancelled')
    `,
  );

  await client.query(
    `
      DELETE FROM ${schema}.activity_events
      WHERE event_type IN (
        'assignment_cancelled',
        'assignment_returned_to_planning'
      )
      OR (
        event_type = 'assignment_approved'
        AND metadata ? 'planRunId'
      )
    `,
  );

  const clearedPlanResult = await client.query(
    `
      DELETE FROM ${schema}.plan_runs
      WHERE storm_event_id IN (
        SELECT id
        FROM ${schema}.storm_events
        WHERE status = 'active'
      )
    `,
  );

  await client.query(
    `
      DELETE FROM ${schema}.itinerary_email_deliveries
    `,
  );

  return {
    requestCount: Number(requestCountResult.rows[0]?.count ?? 0),
    clearedRequestCount: clearedRequestResult.rowCount ?? 0,
    clearedAssignmentCount: clearedAssignmentResult.rowCount ?? 0,
    clearedPlanCount: clearedPlanResult.rowCount ?? 0,
  };
}
