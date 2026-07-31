import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import { insertSeedRequest } from "@/lib/db/seed";
import { getDatabaseEnvironment } from "@/lib/env";
import {
  buildSeedScenario,
  type SeedRequest,
} from "@/lib/seed/scenario";
import { quotePostgresIdentifier } from "@/lib/utils";

type ActiveEventRow = {
  id: string;
};

type ZoneRow = {
  id: string;
  name: string;
};

type InspectorRow = {
  id: string;
  full_name: string;
};

type ExistingRequestRow = {
  id: string;
  neighborhood: string;
  street_address: string;
  city: string;
  zip_code: string;
};

export type HurricaneScenarioSyncResult = {
  stormEventId: string;
  removedGreenTeeRequests: number;
  addedRequests: number;
  cancelledOutOfZoneAssignments: number;
  requestsByZone: Record<string, number>;
};

const TARGET_CALLS_PER_ZONE = 30;

const PRIMARY_ZONE_OWNERS = {
  Southdown: "Avery Patel",
  "Pearland Town Center": "Devon Brooks",
  Pomona: "Jordan Lee",
  SouthLake: "Maya Rodriguez",
} as const;

const ZONE_CONFIRMATION_CODES = {
  Southdown: "SD",
  "Pearland Town Center": "PTC",
  Pomona: "POM",
  SouthLake: "SL",
} as const;

function addressKey(input: {
  streetAddress: string;
  city: string;
  zipCode: string;
}): string {
  return [
    input.streetAddress.trim().toLowerCase(),
    input.city.trim().toLowerCase(),
    input.zipCode.trim().slice(0, 5),
  ].join("|");
}

async function replaceCurrentAnalysis(
  client: PoolClient,
  schema: string,
  requestId: string,
  analysis: SeedRequest["analysis"],
): Promise<void> {
  const { id: analysisId, model, ...validatedPayload } = analysis;

  await client.query(
    `
      UPDATE ${schema}.request_analyses
      SET is_current = false
      WHERE request_id = $1
        AND is_current = true
        AND id <> $2
    `,
    [requestId, analysisId],
  );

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
      ON CONFLICT (id) DO UPDATE
      SET
        source = EXCLUDED.source,
        model = EXCLUDED.model,
        summary = EXCLUDED.summary,
        urgency = EXCLUDED.urgency,
        active_leak = EXCLUDED.active_leak,
        recommended_next_action = EXCLUDED.recommended_next_action,
        estimated_inspection_minutes =
          EXCLUDED.estimated_inspection_minutes,
        required_capabilities = EXCLUDED.required_capabilities,
        missing_information = EXCLUDED.missing_information,
        validated_payload = EXCLUDED.validated_payload,
        confidence = EXCLUDED.confidence,
        is_current = true
    `,
    [
      analysisId,
      requestId,
      model,
      analysis.summary,
      analysis.urgency,
      analysis.activeLeak,
      analysis.recommendedNextAction,
      analysis.estimatedInspectionMinutes,
      analysis.requiredCapabilities,
      analysis.missingInformation,
      JSON.stringify(validatedPayload),
      analysis.confidence,
    ],
  );
}

async function updateExistingRequestForHurricane(
  client: PoolClient,
  schema: string,
  requestId: string,
  source: SeedRequest,
): Promise<void> {
  await client.query(
    `
      UPDATE ${schema}.storm_requests
      SET
        storm_date = $2,
        description = $3,
        active_interior_water_intrusion = $4,
        missing_or_displaced_shingles = $5,
        tree_or_structural_impact = $6,
        temporary_protection_installed = $7,
        priority_score = $8,
        updated_at = now()
      WHERE id = $1
    `,
    [
      requestId,
      source.stormDate,
      source.description,
      source.activeInteriorWaterIntrusion,
      source.missingOrDisplacedShingles,
      source.treeOrStructuralImpact,
      source.temporaryProtectionInstalled,
      source.priorityScore,
    ],
  );

  await replaceCurrentAnalysis(
    client,
    schema,
    requestId,
    source.analysis,
  );
}

function prepareNewLiveRequest(input: {
  source: SeedRequest;
  confirmationNumber: string;
  zoneId: string;
  owner: InspectorRow;
  referenceTime: Date;
  zoneCallIndex: number;
}): SeedRequest {
  const {
    source,
    confirmationNumber,
    zoneId,
    owner,
    referenceTime,
    zoneCallIndex,
  } = input;
  const futureAvailability = source.availabilityWindows.filter(
    (window) => window.startAt.getTime() > referenceTime.getTime(),
  );
  const fallbackStart = new Date(
    referenceTime.getTime() +
      (24 + (zoneCallIndex % 3) * 6) * 60 * 60_000,
  );
  const availabilityWindows = source.essentialInformationComplete
    ? futureAvailability.length > 0
      ? futureAvailability
      : [
          {
            id: randomUUID(),
            startAt: fallbackStart,
            endAt: new Date(fallbackStart.getTime() + 4 * 60 * 60_000),
            label: "Hurricane response availability",
          },
        ]
    : [];

  return {
    ...source,
    confirmationNumber,
    stage: source.essentialInformationComplete
      ? "intake_received"
      : "additional_information_needed",
    assignment: null,
    availabilityWindows,
    updatedAt: referenceTime,
    activity: source.activity
      .filter((activity) => activity.eventType !== "assignment_approved")
      .map((activity) =>
        activity.eventType === "zone_owner_applied"
          ? {
              ...activity,
              detail: `${owner.full_name} automatically owns this call because they are the primary inspector for ${source.neighborhood}.`,
              metadata: {
                neighborhoodZoneId: zoneId,
                ownerInspectorId: owner.id,
              },
            }
          : activity,
      ),
  };
}

export async function syncLiveHurricaneScenario(
  client: PoolClient,
  referenceTime = new Date(),
): Promise<HurricaneScenarioSyncResult> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const scenario = buildSeedScenario(referenceTime);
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
    throw new Error(
      "No active storm event exists. Run the PostgreSQL seed command first.",
    );
  }

  await client.query(
    `
      UPDATE ${schema}.storm_events
      SET
        name = $2,
        event_type = $3,
        occurred_on = $4,
        market_name = $5,
        timezone = $6,
        center_latitude = $7,
        center_longitude = $8
      WHERE id = $1
    `,
    [
      event.id,
      scenario.stormEvent.name,
      scenario.stormEvent.eventType,
      scenario.stormEvent.occurredOn,
      scenario.stormEvent.marketName,
      scenario.stormEvent.timezone,
      scenario.stormEvent.centerLatitude,
      scenario.stormEvent.centerLongitude,
    ],
  );

  await client.query(
    `
      UPDATE ${schema}.plan_runs
      SET status = 'superseded'
      WHERE storm_event_id = $1
        AND status IN ('draft', 'partially_approved')
    `,
    [event.id],
  );

  const removedGreenTeeResult = await client.query(
    `
      DELETE FROM ${schema}.storm_requests
      WHERE storm_event_id = $1
        AND lower(neighborhood) = lower('Green Tee')
    `,
    [event.id],
  );

  await client.query(
    `
      DELETE FROM ${schema}.neighborhood_zones
      WHERE storm_event_id = $1
        AND lower(name) = lower('Green Tee')
    `,
    [event.id],
  );

  const zoneRows: ZoneRow[] = [];

  for (const sourceZone of scenario.neighborhoodZones) {
    const existingResult = await client.query<ZoneRow>(
      `
        SELECT id, name
        FROM ${schema}.neighborhood_zones
        WHERE storm_event_id = $1
          AND name = $2
        LIMIT 1
        FOR UPDATE
      `,
      [event.id, sourceZone.name],
    );
    const existing = existingResult.rows[0];
    const zoneId = existing?.id ?? randomUUID();

    if (existing) {
      await client.query(
        `
          UPDATE ${schema}.neighborhood_zones
          SET
            vertices = $3,
            accent_color = $4,
            sort_order = $5,
            active = true,
            updated_at = now()
          WHERE id = $1
            AND storm_event_id = $2
        `,
        [
          zoneId,
          event.id,
          JSON.stringify(sourceZone.vertices),
          sourceZone.accentColor,
          sourceZone.sortOrder,
        ],
      );
    } else {
      await client.query(
        `
          INSERT INTO ${schema}.neighborhood_zones (
            id, storm_event_id, name, vertices, accent_color, sort_order
          )
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [
          zoneId,
          event.id,
          sourceZone.name,
          JSON.stringify(sourceZone.vertices),
          sourceZone.accentColor,
          sourceZone.sortOrder,
        ],
      );
    }

    zoneRows.push({ id: zoneId, name: sourceZone.name });
  }

  const inspectorsResult = await client.query<InspectorRow>(
    `
      SELECT id, full_name
      FROM ${schema}.inspectors
      WHERE active = true
      FOR UPDATE
    `,
  );
  const inspectorByName = new Map(
    inspectorsResult.rows.map((inspector) => [
      inspector.full_name,
      inspector,
    ]),
  );
  const zoneByName = new Map(
    zoneRows.map((zone) => [zone.name, zone]),
  );
  const activeZoneIds = zoneRows.map((zone) => zone.id);

  await client.query(
    `
      UPDATE ${schema}.inspector_zone_assignments
      SET is_primary = false
      WHERE neighborhood_zone_id = ANY($1::uuid[])
    `,
    [activeZoneIds],
  );

  for (const [zoneName, ownerName] of Object.entries(
    PRIMARY_ZONE_OWNERS,
  )) {
    const zone = zoneByName.get(zoneName);
    const owner = inspectorByName.get(ownerName);

    if (!zone || !owner) {
      throw new Error(
        `Cannot assign ${ownerName} as the primary owner for ${zoneName}.`,
      );
    }

    await client.query(
      `
        INSERT INTO ${schema}.inspector_zone_assignments (
          inspector_id,
          neighborhood_zone_id,
          assigned_by,
          is_primary
        )
        VALUES ($1, $2, 'Storm Manager', true)
        ON CONFLICT (inspector_id, neighborhood_zone_id) DO UPDATE
        SET
          assigned_by = EXCLUDED.assigned_by,
          is_primary = true
      `,
      [owner.id, zone.id],
    );
  }

  for (const sourceInspector of scenario.inspectors) {
    await client.query(
      `
        UPDATE ${schema}.inspectors
        SET
          capabilities = $2,
          updated_at = now()
        WHERE full_name = $1
          AND active = true
      `,
      [sourceInspector.fullName, sourceInspector.capabilities],
    );
  }

  const cancelledAssignmentsResult = await client.query<{
    request_id: string;
  }>(
    `
      UPDATE ${schema}.assignments AS assignment
      SET
        status = 'cancelled',
        updated_at = now()
      FROM ${schema}.storm_requests AS request
      INNER JOIN ${schema}.neighborhood_zones AS zone
        ON zone.storm_event_id = request.storm_event_id
       AND zone.name = request.neighborhood
       AND zone.active = true
      WHERE assignment.request_id = request.id
        AND assignment.status IN ('approved', 'overridden')
        AND request.storm_event_id = $1
        AND NOT EXISTS (
          SELECT 1
          FROM ${schema}.inspector_zone_assignments AS coverage
          WHERE coverage.inspector_id = assignment.inspector_id
            AND coverage.neighborhood_zone_id = zone.id
        )
      RETURNING assignment.request_id
    `,
    [event.id],
  );
  const cancelledRequestIds = cancelledAssignmentsResult.rows.map(
    ({ request_id }) => request_id,
  );

  if (cancelledRequestIds.length > 0) {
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
        WHERE id = ANY($1::uuid[])
          AND stage = 'inspection_scheduled'
      `,
      [cancelledRequestIds],
    );

    for (const requestId of cancelledRequestIds) {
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
            'assignment_cancelled',
            'Appointment returned to planner',
            'The approved inspector no longer covers this neighborhood zone. The call retains its zone owner and requires a new manager-reviewed appointment.',
            'Storm Manager',
            $3,
            now()
          )
        `,
        [
          randomUUID(),
          requestId,
          JSON.stringify({ reason: "inspector_outside_zone_coverage" }),
        ],
      );
    }
  }

  const requestsResult = await client.query<ExistingRequestRow>(
    `
      SELECT id, neighborhood, street_address, city, zip_code
      FROM ${schema}.storm_requests
      WHERE storm_event_id = $1
      FOR UPDATE
    `,
    [event.id],
  );
  const existingByAddress = new Map(
    requestsResult.rows.map((request) => [
      addressKey({
        streetAddress: request.street_address,
        city: request.city,
        zipCode: request.zip_code,
      }),
      request,
    ]),
  );
  const countsByZone = new Map<string, number>();

  for (const request of requestsResult.rows) {
    countsByZone.set(
      request.neighborhood,
      (countsByZone.get(request.neighborhood) ?? 0) + 1,
    );
  }

  let addedRequests = 0;

  for (const zone of zoneRows) {
    const zoneSourceRequests = scenario.requests.filter(
      (request) => request.neighborhood === zone.name,
    );
    const ownerName =
      PRIMARY_ZONE_OWNERS[
        zone.name as keyof typeof PRIMARY_ZONE_OWNERS
      ];
    const owner = inspectorByName.get(ownerName);

    if (!owner) {
      throw new Error(`Primary inspector ${ownerName} is unavailable.`);
    }

    for (const [zoneCallIndex, source] of zoneSourceRequests.entries()) {
      const key = addressKey({
        streetAddress: source.streetAddress,
        city: source.city,
        zipCode: source.zipCode,
      });
      const existing = existingByAddress.get(key);

      if (existing) {
        await updateExistingRequestForHurricane(
          client,
          schema,
          existing.id,
          source,
        );
        continue;
      }

      if (
        (countsByZone.get(zone.name) ?? 0) >= TARGET_CALLS_PER_ZONE
      ) {
        continue;
      }

      const code =
        ZONE_CONFIRMATION_CODES[
          zone.name as keyof typeof ZONE_CONFIRMATION_CODES
        ];
      const liveRequest = prepareNewLiveRequest({
        source,
        confirmationNumber: `ASC-HW-${code}-${String(
          zoneCallIndex + 1,
        ).padStart(2, "0")}`,
        zoneId: zone.id,
        owner,
        referenceTime,
        zoneCallIndex,
      });

      await insertSeedRequest(client, event.id, liveRequest);
      existingByAddress.set(key, {
        id: liveRequest.id,
        neighborhood: liveRequest.neighborhood,
        street_address: liveRequest.streetAddress,
        city: liveRequest.city,
        zip_code: liveRequest.zipCode,
      });
      countsByZone.set(
        zone.name,
        (countsByZone.get(zone.name) ?? 0) + 1,
      );
      addedRequests += 1;
    }

    if ((countsByZone.get(zone.name) ?? 0) < TARGET_CALLS_PER_ZONE) {
      throw new Error(
        `${zone.name} has fewer than ${TARGET_CALLS_PER_ZONE} calls after the hurricane expansion.`,
      );
    }
  }

  return {
    stormEventId: event.id,
    removedGreenTeeRequests: removedGreenTeeResult.rowCount ?? 0,
    addedRequests,
    cancelledOutOfZoneAssignments:
      cancelledAssignmentsResult.rowCount ?? 0,
    requestsByZone: Object.fromEntries(
      zoneRows.map((zone) => [
        zone.name,
        countsByZone.get(zone.name) ?? 0,
      ]),
    ),
  };
}
