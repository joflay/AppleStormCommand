import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import type { DashboardNeighborhoodZone } from "@/lib/dashboard/types";
import {
  neighborhoodZoneNameSchema,
  neighborhoodZoneVerticesSchema,
  type NeighborhoodZoneVertex,
} from "@/lib/domain/schemas";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

export class DuplicateNeighborhoodZoneError extends Error {
  constructor() {
    super("An active neighborhood zone with this name already exists.");
    this.name = "DuplicateNeighborhoodZoneError";
  }
}

type ActiveEventRow = {
  id: string;
};

type CreatedZoneRow = {
  id: string;
  name: string;
  vertices: unknown;
  accent_color: string;
  updated_at: Date;
};

export async function createNeighborhoodZone(
  client: PoolClient,
  input: {
    name: string;
    vertices: NeighborhoodZoneVertex[];
  },
): Promise<DashboardNeighborhoodZone> {
  const name = neighborhoodZoneNameSchema.parse(input.name);
  const vertices = neighborhoodZoneVerticesSchema.parse(input.vertices);
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const activeEventResult = await client.query<ActiveEventRow>(
    `
      SELECT id
      FROM ${schema}.storm_events
      WHERE status = 'active'
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE
    `,
  );
  const activeEvent = activeEventResult.rows[0];

  if (!activeEvent) {
    throw new Error(
      "No active storm event exists for the new neighborhood zone.",
    );
  }

  const duplicateResult = await client.query<{ id: string }>(
    `
      SELECT id
      FROM ${schema}.neighborhood_zones
      WHERE storm_event_id = $1
        AND active = true
        AND lower(name) = lower($2)
      LIMIT 1
    `,
    [activeEvent.id, name],
  );

  if (duplicateResult.rowCount) {
    throw new DuplicateNeighborhoodZoneError();
  }

  const createdResult = await client.query<CreatedZoneRow>(
    `
      INSERT INTO ${schema}.neighborhood_zones (
        id,
        storm_event_id,
        name,
        vertices,
        sort_order
      )
      VALUES (
        $1,
        $2,
        $3,
        $4::jsonb,
        (
          SELECT coalesce(max(sort_order), -1) + 1
          FROM ${schema}.neighborhood_zones
          WHERE storm_event_id = $2
        )
      )
      RETURNING id, name, vertices, accent_color, updated_at
    `,
    [
      randomUUID(),
      activeEvent.id,
      name,
      JSON.stringify(vertices),
    ],
  );
  const zone = createdResult.rows[0];

  if (!zone) {
    throw new Error("The neighborhood zone could not be created.");
  }

  return {
    id: zone.id,
    name: zone.name,
    vertices: neighborhoodZoneVerticesSchema.parse(zone.vertices),
    accentColor: zone.accent_color,
    updatedAt: zone.updated_at.toISOString(),
    owner: null,
    coverageCount: 0,
  };
}
