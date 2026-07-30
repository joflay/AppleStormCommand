import { getDatabasePool } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import {
  createNeighborhoodZone,
  DuplicateNeighborhoodZoneError,
} from "@/lib/neighborhood-zones/create-zone";
import { quotePostgresIdentifier } from "@/lib/utils";

async function activeZoneCount(schema: string): Promise<number> {
  const result = await getDatabasePool().query<{ count: string }>(
    `
      SELECT count(*)::text AS count
      FROM ${schema}.neighborhood_zones AS zone
      INNER JOIN ${schema}.storm_events AS event
        ON event.id = zone.storm_event_id
      WHERE event.status = 'active'
        AND zone.active = true
    `,
  );

  return Number(result.rows[0]?.count ?? 0);
}

async function smokeZones(): Promise<void> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const pool = getDatabasePool();
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    const zonesBefore = await activeZoneCount(schema);
    await client.query("BEGIN");
    transactionOpen = true;

    const created = await createNeighborhoodZone(client, {
      name: "Transactional Zone Smoke Test",
      vertices: [
        { latitude: 29.535, longitude: -95.31 },
        { latitude: 29.53, longitude: -95.295 },
        { latitude: 29.52, longitude: -95.305 },
      ],
    });

    if (
      created.name !== "Transactional Zone Smoke Test" ||
      created.vertices.length !== 3
    ) {
      throw new Error(
        "The created neighborhood zone did not match its validated input.",
      );
    }

    let duplicateRejected = false;
    try {
      await createNeighborhoodZone(client, {
        name: "transactional zone smoke test",
        vertices: created.vertices,
      });
    } catch (error) {
      duplicateRejected =
        error instanceof DuplicateNeighborhoodZoneError;
    }

    if (!duplicateRejected) {
      throw new Error(
        "Case-insensitive duplicate neighborhood-zone names were not rejected.",
      );
    }

    await client.query("ROLLBACK");
    transactionOpen = false;
    const zonesAfter = await activeZoneCount(schema);

    if (zonesAfter !== zonesBefore) {
      throw new Error(
        "The transactional zone smoke test changed persisted zone data.",
      );
    }

    console.log(
      JSON.stringify(
        {
          zonesBefore,
          createdVertices: created.vertices.length,
          duplicateNameRejected: duplicateRejected,
          zonesAfterRollback: zonesAfter,
          rolledBack: true,
        },
        null,
        2,
      ),
    );
  } finally {
    if (transactionOpen) {
      await client.query("ROLLBACK");
    }
    client.release();
    await pool.end();
  }
}

smokeZones().catch((error: unknown) => {
  console.error("Neighborhood-zone creation smoke test failed.");
  console.error(error);
  process.exitCode = 1;
});
