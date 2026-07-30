import { getDatabasePool } from "@/lib/db/pool";
import { coordinateIsInsidePolygon } from "@/lib/domain/neighborhood-zone-geometry";
import { neighborhoodZoneVerticesSchema } from "@/lib/domain/schemas";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

type VerificationRow = {
  active_storm_events: string;
  neighborhood_zones: string;
  storm_requests: string;
  current_analyses: string;
  inspectors: string;
  assignments: string;
  active_assignments: string;
  retired_emergency_review_states: string;
  plan_runs: string;
  plan_recommendations: string;
  out_of_area_requests: string;
  placeholder_addresses: string;
  duplicate_request_addresses: string;
  retired_neighborhood_zones: string;
  missing_required_neighborhood_zones: string;
  requests_in_retired_neighborhoods: string;
  invalid_information_stages: string;
  active_assignments_without_scheduled_stage: string;
};

function count(row: VerificationRow, key: keyof VerificationRow): number {
  return Number(row[key]);
}

async function verify(): Promise<void> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const pool = getDatabasePool();
  const result = await pool.query<VerificationRow>(`
    SELECT
      (
        SELECT count(*) FROM ${schema}.storm_events WHERE status = 'active'
      )::text AS active_storm_events,
      (
        SELECT count(*)
        FROM ${schema}.neighborhood_zones AS zone
        INNER JOIN ${schema}.storm_events AS event
          ON event.id = zone.storm_event_id
        WHERE event.status = 'active'
          AND zone.active
      )::text AS neighborhood_zones,
      (
        SELECT count(*) FROM ${schema}.storm_requests
      )::text AS storm_requests,
      (
        SELECT count(*) FROM ${schema}.request_analyses WHERE is_current
      )::text AS current_analyses,
      (
        SELECT count(*) FROM ${schema}.inspectors WHERE active
      )::text AS inspectors,
      (
        SELECT count(*) FROM ${schema}.assignments
      )::text AS assignments,
      (
        SELECT count(*)
        FROM ${schema}.assignments
        WHERE status IN ('approved', 'overridden')
      )::text AS active_assignments,
      (
        SELECT count(*)
        FROM ${schema}.request_analyses
        WHERE urgency = 'emergency_review'
           OR recommended_next_action = 'human_safety_review'
      )::text AS retired_emergency_review_states,
      (
        SELECT count(*) FROM ${schema}.plan_runs
      )::text AS plan_runs,
      (
        SELECT count(*) FROM ${schema}.plan_recommendations
      )::text AS plan_recommendations,
      (
        SELECT count(*)
        FROM ${schema}.storm_requests
        WHERE state <> 'TX'
           OR NOT (
             (city = 'Pearland' AND zip_code IN ('77581', '77584'))
             OR (city = 'Manvel' AND zip_code = '77578')
           )
      )::text AS out_of_area_requests,
      (
        SELECT count(*)
        FROM ${schema}.storm_requests
        WHERE street_address = 'Address confirmation needed'
           OR street_address !~ '^[0-9]+ '
      )::text AS placeholder_addresses,
      (
        SELECT count(*) - count(
          DISTINCT lower(street_address) || '|' || lower(city) || '|' || zip_code
        )
        FROM ${schema}.storm_requests
      )::text AS duplicate_request_addresses,
      (
        SELECT count(*)
        FROM ${schema}.neighborhood_zones AS zone
        INNER JOIN ${schema}.storm_events AS event
          ON event.id = zone.storm_event_id
        WHERE event.status = 'active'
          AND zone.active
          AND lower(zone.name) IN (
            'shadow creek',
            'silverlake',
            'old townsite'
          )
      )::text AS retired_neighborhood_zones,
      (
        SELECT count(*)
        FROM (
          VALUES
            ('Southdown'),
            ('Green Tee'),
            ('Pearland Town Center'),
            ('Pomona')
        ) AS required(name)
        WHERE NOT EXISTS (
          SELECT 1
          FROM ${schema}.neighborhood_zones AS zone
          INNER JOIN ${schema}.storm_events AS event
            ON event.id = zone.storm_event_id
          WHERE event.status = 'active'
            AND zone.active
            AND zone.name = required.name
        )
      )::text AS missing_required_neighborhood_zones,
      (
        SELECT count(*)
        FROM ${schema}.storm_requests
        WHERE lower(neighborhood) IN (
          'shadow creek',
          'silverlake',
          'old townsite'
        )
      )::text AS requests_in_retired_neighborhoods,
      (
        SELECT count(*)
        FROM ${schema}.storm_requests
        WHERE (
          essential_information_complete = false
          AND stage <> 'additional_information_needed'
        ) OR (
          essential_information_complete = true
          AND stage = 'additional_information_needed'
        )
      )::text AS invalid_information_stages,
      (
        SELECT count(*)
        FROM ${schema}.assignments AS assignment
        INNER JOIN ${schema}.storm_requests AS request
          ON request.id = assignment.request_id
        WHERE assignment.status IN ('approved', 'overridden')
          AND request.stage <> 'inspection_scheduled'
      )::text AS active_assignments_without_scheduled_stage
  `);
  const row = result.rows[0];

  if (!row) {
    throw new Error("Database verification returned no result.");
  }

  const expected: Partial<Record<keyof VerificationRow, number>> = {
    active_storm_events: 1,
    storm_requests: 60,
    current_analyses: 60,
    inspectors: 4,
    retired_emergency_review_states: 0,
    plan_runs: 0,
    plan_recommendations: 0,
    out_of_area_requests: 0,
    placeholder_addresses: 0,
    duplicate_request_addresses: 0,
    retired_neighborhood_zones: 0,
    missing_required_neighborhood_zones: 0,
    requests_in_retired_neighborhoods: 0,
    invalid_information_stages: 0,
    active_assignments_without_scheduled_stage: 0,
  };

  if (count(row, "neighborhood_zones") < 4) {
    throw new Error(
      "Database invariant neighborhood_zones expected at least 4 active zones.",
    );
  }

  for (const [key, expectedCount] of Object.entries(expected) as Array<
    [keyof VerificationRow, number]
  >) {
    const actual = count(row, key);
    if (actual !== expectedCount) {
      throw new Error(
        `Database invariant ${key} expected ${expectedCount}, received ${actual}.`,
      );
    }
  }

  const geometryResult = await pool.query<{
    confirmation_number: string;
    neighborhood: string;
    latitude: number;
    longitude: number;
    vertices: unknown;
  }>(
    `
      SELECT
        request.confirmation_number,
        request.neighborhood,
        request.latitude,
        request.longitude,
        zone.vertices
      FROM ${schema}.storm_requests AS request
      INNER JOIN ${schema}.neighborhood_zones AS zone
        ON zone.storm_event_id = request.storm_event_id
       AND zone.name = request.neighborhood
       AND zone.active = true
    `,
  );
  const outsideZone = geometryResult.rows.filter(
    (request) =>
      !coordinateIsInsidePolygon(
        {
          latitude: request.latitude,
          longitude: request.longitude,
        },
        neighborhoodZoneVerticesSchema.parse(request.vertices),
      ),
  );

  if (
    geometryResult.rowCount !== count(row, "storm_requests") ||
    outsideZone.length > 0
  ) {
    throw new Error(
      `Every request must match and fall inside its neighborhood zone; ${outsideZone.length} requests are outside.`,
    );
  }

  console.log(
    JSON.stringify(
      {
        ...Object.fromEntries(
          Object.keys(row).map((key) => [
            key,
            count(row, key as keyof VerificationRow),
          ]),
        ),
        requests_inside_matching_zone: geometryResult.rowCount,
      },
      null,
      2,
    ),
  );
  await pool.end();
}

verify().catch((error: unknown) => {
  console.error("Database verification failed.");
  console.error(error);
  process.exitCode = 1;
});
