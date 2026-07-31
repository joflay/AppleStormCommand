import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

type ActiveEventRow = {
  id: string;
};

type ZoneRow = {
  id: string;
  name: string;
};

type CoverageRow = {
  inspector_id: string;
  neighborhood_zone_id: string;
  is_primary: boolean;
};

type ReleasedAssignmentRow = {
  assignment_id: string;
  request_id: string;
  neighborhood: string;
};

export type ZoneOwner = {
  zoneId: string;
  zoneName: string;
  inspectorId: string;
  inspectorName: string;
  inspectorInitials: string;
  inspectorColor: string;
};

export type UpdatedInspectorZoneCoverage = {
  inspectorId: string;
  zoneIds: string[];
  zoneNames: string[];
  primaryZoneIds: string[];
  primaryZoneNames: string[];
  zoneOwners: ZoneOwner[];
  releasedAssignmentCount: number;
  supersededDraftCount: number;
};

export async function updateInspectorZoneCoverage(
  client: PoolClient,
  input: {
    inspectorId: string;
    zoneIds: string[];
    primaryZoneIds?: string[];
    assignedBy?: string;
  },
): Promise<UpdatedInspectorZoneCoverage> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const eventResult = await client.query<ActiveEventRow>(
    `
      SELECT id
      FROM ${schema}.storm_events
      WHERE status = 'active'
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE
    `,
  );
  const event = eventResult.rows[0];

  if (!event) {
    throw new Error("No active storm event exists.");
  }

  const inspectorResult = await client.query<{
    id: string;
    full_name: string;
  }>(
    `
      SELECT id, full_name
      FROM ${schema}.inspectors
      WHERE id = $1
        AND active = true
      FOR UPDATE
    `,
    [input.inspectorId],
  );

  const inspector = inspectorResult.rows[0];

  if (!inspector) {
    throw new Error("The selected inspector is not active.");
  }

  const zoneResult = await client.query<ZoneRow>(
    `
      SELECT id, name
      FROM ${schema}.neighborhood_zones
      WHERE storm_event_id = $1
        AND active = true
        AND id = ANY($2::uuid[])
      ORDER BY sort_order, name
      FOR SHARE
    `,
    [event.id, input.zoneIds],
  );

  if (zoneResult.rows.length !== input.zoneIds.length) {
    throw new Error(
      "Every selected neighborhood zone must be active in the current storm event.",
    );
  }

  const selectedZoneIds = new Set(input.zoneIds);
  const requestedPrimaryZoneIds = new Set(input.primaryZoneIds ?? []);
  if (
    [...requestedPrimaryZoneIds].some(
      (zoneId) => !selectedZoneIds.has(zoneId),
    )
  ) {
    throw new Error(
      "A primary zone must also be assigned to the selected inspector.",
    );
  }

  const coverageBeforeResult = await client.query<CoverageRow>(
    `
      SELECT
        coverage.inspector_id,
        coverage.neighborhood_zone_id,
        coverage.is_primary
      FROM ${schema}.inspector_zone_assignments AS coverage
      INNER JOIN ${schema}.neighborhood_zones AS zone
        ON zone.id = coverage.neighborhood_zone_id
      WHERE zone.storm_event_id = $1
      ORDER BY coverage.neighborhood_zone_id, coverage.created_at
      FOR UPDATE OF coverage
    `,
    [event.id],
  );
  const preservedPrimaryZoneIds = new Set(
    coverageBeforeResult.rows
      .filter(
        (coverage) =>
          coverage.inspector_id === input.inspectorId &&
          coverage.is_primary &&
          selectedZoneIds.has(coverage.neighborhood_zone_id),
      )
      .map(({ neighborhood_zone_id }) => neighborhood_zone_id),
  );
  const primaryZoneIds =
    input.primaryZoneIds === undefined
      ? preservedPrimaryZoneIds
      : requestedPrimaryZoneIds;

  if (primaryZoneIds.size > 0) {
    await client.query(
      `
        UPDATE ${schema}.inspector_zone_assignments
        SET is_primary = false
        WHERE neighborhood_zone_id = ANY($1::uuid[])
          AND is_primary = true
      `,
      [[...primaryZoneIds]],
    );
  }

  await client.query(
    `
      DELETE FROM ${schema}.inspector_zone_assignments AS coverage
      USING ${schema}.neighborhood_zones AS zone
      WHERE coverage.neighborhood_zone_id = zone.id
        AND coverage.inspector_id = $1
        AND zone.storm_event_id = $2
    `,
    [input.inspectorId, event.id],
  );

  for (const zone of zoneResult.rows) {
    await client.query(
      `
        INSERT INTO ${schema}.inspector_zone_assignments (
          inspector_id,
          neighborhood_zone_id,
          assigned_by,
          is_primary
        )
        VALUES ($1, $2, $3, $4)
      `,
      [
        input.inspectorId,
        zone.id,
        input.assignedBy ?? "Storm Manager",
        primaryZoneIds.has(zone.id),
      ],
    );
  }

  const releaseExplanation =
    `${input.assignedBy ?? "Storm Manager"} removed ` +
    `${inspector.full_name} from this neighborhood zone. ` +
    "The future appointment was returned to priority planning for manager review.";
  const releasedAssignmentResult =
    await client.query<ReleasedAssignmentRow>(
      `
        UPDATE ${schema}.assignments AS assignment
        SET
          status = 'cancelled',
          explanation =
            concat(assignment.explanation, ' ', $4::text),
          updated_at = now()
        FROM ${schema}.storm_requests AS request
        INNER JOIN ${schema}.neighborhood_zones AS zone
          ON zone.storm_event_id = request.storm_event_id
         AND zone.name = request.neighborhood
         AND zone.active = true
        WHERE assignment.request_id = request.id
          AND assignment.inspector_id = $1
          AND request.storm_event_id = $2
          AND assignment.status IN ('approved', 'overridden')
          AND assignment.start_at > now()
          AND NOT (zone.id = ANY($3::uuid[]))
        RETURNING
          assignment.id AS assignment_id,
          request.id AS request_id,
          request.neighborhood
      `,
      [
        input.inspectorId,
        event.id,
        input.zoneIds,
        releaseExplanation,
      ],
    );
  const releasedRequestIds = releasedAssignmentResult.rows.map(
    ({ request_id }) => request_id,
  );

  if (releasedRequestIds.length > 0) {
    await client.query(
      `
        UPDATE ${schema}.storm_requests
        SET
          stage = 'intake_received',
          updated_at = now()
        WHERE id = ANY($1::uuid[])
          AND stage = 'inspection_scheduled'
      `,
      [releasedRequestIds],
    );

    for (const released of releasedAssignmentResult.rows) {
      await client.query(
        `
          INSERT INTO ${schema}.activity_events (
            id,
            request_id,
            event_type,
            title,
            detail,
            actor_name,
            metadata,
            occurred_at
          )
          VALUES (
            $1,
            $2,
            'assignment_returned_to_planning',
            'Appointment returned to priority planning',
            $3,
            $4,
            $5,
            now()
          )
        `,
        [
          randomUUID(),
          released.request_id,
          releaseExplanation,
          input.assignedBy ?? "Storm Manager",
          JSON.stringify({
            assignmentId: released.assignment_id,
            inspectorId: input.inspectorId,
            neighborhood: released.neighborhood,
          }),
        ],
      );
    }
  }

  await client.query(
    `
      UPDATE ${schema}.inspector_zone_assignments AS coverage
      SET is_primary = false
      FROM ${schema}.inspectors AS inspector,
           ${schema}.neighborhood_zones AS zone
      WHERE inspector.id = coverage.inspector_id
        AND zone.id = coverage.neighborhood_zone_id
        AND zone.storm_event_id = $1
        AND inspector.active = false
        AND coverage.is_primary = true
    `,
    [event.id],
  );

  await client.query(
    `
      WITH unowned_zones AS (
        SELECT zone.id
        FROM ${schema}.neighborhood_zones AS zone
        WHERE zone.storm_event_id = $1
          AND zone.active = true
          AND EXISTS (
            SELECT 1
            FROM ${schema}.inspector_zone_assignments AS coverage
            INNER JOIN ${schema}.inspectors AS inspector
              ON inspector.id = coverage.inspector_id
             AND inspector.active = true
            WHERE coverage.neighborhood_zone_id = zone.id
          )
          AND NOT EXISTS (
            SELECT 1
            FROM ${schema}.inspector_zone_assignments AS ownership
            INNER JOIN ${schema}.inspectors AS inspector
              ON inspector.id = ownership.inspector_id
             AND inspector.active = true
            WHERE ownership.neighborhood_zone_id = zone.id
              AND ownership.is_primary = true
          )
      ),
      promoted_owners AS (
        SELECT DISTINCT ON (coverage.neighborhood_zone_id)
          coverage.inspector_id,
          coverage.neighborhood_zone_id
        FROM ${schema}.inspector_zone_assignments AS coverage
        INNER JOIN ${schema}.inspectors AS inspector
          ON inspector.id = coverage.inspector_id
         AND inspector.active = true
        INNER JOIN unowned_zones AS zone
          ON zone.id = coverage.neighborhood_zone_id
        ORDER BY
          coverage.neighborhood_zone_id,
          coverage.created_at,
          coverage.inspector_id
      )
      UPDATE ${schema}.inspector_zone_assignments AS coverage
      SET is_primary = true
      FROM promoted_owners AS owner
      WHERE coverage.inspector_id = owner.inspector_id
        AND coverage.neighborhood_zone_id =
          owner.neighborhood_zone_id
    `,
    [event.id],
  );

  const savedCoverageResult = await client.query<
    ZoneRow & { is_primary: boolean }
  >(
    `
      SELECT zone.id, zone.name, coverage.is_primary
      FROM ${schema}.inspector_zone_assignments AS coverage
      INNER JOIN ${schema}.neighborhood_zones AS zone
        ON zone.id = coverage.neighborhood_zone_id
      WHERE coverage.inspector_id = $1
        AND zone.storm_event_id = $2
        AND zone.active = true
      ORDER BY zone.sort_order, zone.name
    `,
    [input.inspectorId, event.id],
  );
  const zoneOwnerResult = await client.query<{
    zone_id: string;
    zone_name: string;
    inspector_id: string;
    inspector_name: string;
    inspector_initials: string;
    inspector_color: string;
  }>(
    `
      SELECT
        zone.id AS zone_id,
        zone.name AS zone_name,
        inspector.id AS inspector_id,
        inspector.full_name AS inspector_name,
        inspector.initials AS inspector_initials,
        inspector.accent_color AS inspector_color
      FROM ${schema}.neighborhood_zones AS zone
      INNER JOIN ${schema}.inspector_zone_assignments AS ownership
        ON ownership.neighborhood_zone_id = zone.id
       AND ownership.is_primary = true
      INNER JOIN ${schema}.inspectors AS inspector
        ON inspector.id = ownership.inspector_id
       AND inspector.active = true
      WHERE zone.storm_event_id = $1
        AND zone.active = true
      ORDER BY zone.sort_order, zone.name
    `,
    [event.id],
  );

  const supersededResult = await client.query(
    `
      UPDATE ${schema}.plan_runs
      SET status = 'superseded'
      WHERE storm_event_id = $1
        AND status IN ('draft', 'partially_approved')
    `,
    [event.id],
  );

  return {
    inspectorId: input.inspectorId,
    zoneIds: savedCoverageResult.rows.map(({ id }) => id),
    zoneNames: savedCoverageResult.rows.map(({ name }) => name),
    primaryZoneIds: savedCoverageResult.rows
      .filter(({ is_primary }) => is_primary)
      .map(({ id }) => id),
    primaryZoneNames: savedCoverageResult.rows
      .filter(({ is_primary }) => is_primary)
      .map(({ name }) => name),
    zoneOwners: zoneOwnerResult.rows.map((owner) => ({
      zoneId: owner.zone_id,
      zoneName: owner.zone_name,
      inspectorId: owner.inspector_id,
      inspectorName: owner.inspector_name,
      inspectorInitials: owner.inspector_initials,
      inspectorColor: owner.inspector_color,
    })),
    releasedAssignmentCount: releasedAssignmentResult.rows.length,
    supersededDraftCount: supersededResult.rowCount ?? 0,
  };
}
