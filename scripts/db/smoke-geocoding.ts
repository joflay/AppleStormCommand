import { getDatabasePool } from "@/lib/db/pool";
import { neighborhoodZoneVerticesSchema } from "@/lib/domain/schemas";
import { getDatabaseEnvironment } from "@/lib/env";
import { geocodeExactAddress } from "@/lib/intake/address-geocoding";
import { matchAddressToNeighborhoodZone } from "@/lib/intake/neighborhood-match";
import { quotePostgresIdentifier } from "@/lib/utils";

async function smokeGeocoding(): Promise<void> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const pool = getDatabasePool();

  try {
    const query = {
      streetAddress: "11200 Broadway Street",
      city: "Pearland",
      state: "TX",
      zipCode: "77584",
    };
    const firstLookup = await geocodeExactAddress(query);
    const zoneResult = await pool.query<{
      id: string;
      name: string;
      vertices: unknown;
    }>(
      `
        SELECT zone.id, zone.name, zone.vertices
        FROM ${schema}.neighborhood_zones AS zone
        INNER JOIN ${schema}.storm_events AS event
          ON event.id = zone.storm_event_id
        WHERE event.status = 'active'
          AND zone.active = true
        ORDER BY zone.sort_order, zone.name
      `,
    );
    const location = matchAddressToNeighborhoodZone(
      firstLookup.candidates,
      zoneResult.rows.map((zone) => ({
        id: zone.id,
        name: zone.name,
        vertices: neighborhoodZoneVerticesSchema.parse(zone.vertices),
      })),
    );

    if (location.neighborhood !== "Pearland Town Center") {
      throw new Error(
        `Expected Pearland Town Center, received ${location.neighborhood}.`,
      );
    }

    const repeatedLookup = await geocodeExactAddress(query);
    if (!repeatedLookup.cacheHit) {
      throw new Error("The repeated exact-address lookup missed the cache.");
    }

    console.log(
      JSON.stringify(
        {
          verifiedAddress: query.streetAddress,
          exactCandidateCount: firstLookup.candidates.length,
          neighborhood: location.neighborhood,
          latitude: location.latitude,
          longitude: location.longitude,
          repeatedLookupCacheHit: repeatedLookup.cacheHit,
          requestSaved: false,
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.end();
  }
}

smokeGeocoding().catch((error: unknown) => {
  console.error("Live address-geocoding smoke test failed.");
  console.error(error);
  process.exitCode = 1;
});
