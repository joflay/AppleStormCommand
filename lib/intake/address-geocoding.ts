import type { PoolClient } from "pg";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";
import { getDatabaseEnvironment, getGeocodingEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

const PROVIDER = "nominatim";
const PUBLIC_PROVIDER_MINIMUM_INTERVAL_MS = 1_100;
const CACHE_LIFETIME_DAYS = 30;
const MAXIMUM_RESPONSE_BYTES = 1_000_000;

const nominatimSearchResultSchema = z
  .object({
    place_id: z.union([z.number(), z.string()]),
    osm_type: z.string().optional(),
    osm_id: z.union([z.number(), z.string()]).optional(),
    lat: z.union([z.string(), z.number()]),
    lon: z.union([z.string(), z.number()]),
    display_name: z.string().min(1),
    category: z.string().optional(),
    type: z.string().optional(),
    addresstype: z.string().optional(),
    address: z.record(z.string(), z.string()),
  })
  .passthrough();

const nominatimSearchResponseSchema = z.array(
  nominatimSearchResultSchema,
);

type NominatimSearchResult = z.infer<
  typeof nominatimSearchResultSchema
>;

export type ParsedStreetAddress = {
  houseNumber: string;
  road: string;
};

export type ExactAddressQuery = {
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
};

export type ExactGeocodingCandidate = {
  latitude: number;
  longitude: number;
  displayName: string;
  placeId: string;
  osmType: string | null;
  osmId: string | null;
};

export type ExactAddressGeocoding = {
  candidates: ExactGeocodingCandidate[];
  cacheHit: boolean;
};

type GeocodingCacheRow = {
  response_payload: unknown;
};

type ProviderStateRow = {
  last_request_started_at: Date | string | null;
};

type ProviderFetchOutcome =
  | {
      response: NominatimSearchResult[];
      cacheHit: boolean;
      error?: never;
    }
  | {
      response?: never;
      cacheHit?: never;
      error: Error;
    };

const ROAD_SUFFIXES: Readonly<Record<string, string>> = {
  alley: "alley",
  aly: "alley",
  avenue: "avenue",
  ave: "avenue",
  boulevard: "boulevard",
  blvd: "boulevard",
  circle: "circle",
  cir: "circle",
  court: "court",
  ct: "court",
  drive: "drive",
  dr: "drive",
  highway: "highway",
  hwy: "highway",
  lane: "lane",
  ln: "lane",
  parkway: "parkway",
  pkwy: "parkway",
  place: "place",
  pl: "place",
  road: "road",
  rd: "road",
  street: "street",
  st: "street",
  terrace: "terrace",
  ter: "terrace",
  trail: "trail",
  trl: "trail",
  way: "way",
};

const DIRECTIONS: Readonly<Record<string, string>> = {
  n: "north",
  north: "north",
  s: "south",
  south: "south",
  e: "east",
  east: "east",
  w: "west",
  west: "west",
  ne: "northeast",
  northeast: "northeast",
  nw: "northwest",
  northwest: "northwest",
  se: "southeast",
  southeast: "southeast",
  sw: "southwest",
  southwest: "southwest",
};

const ROAD_COMPONENT_KEYS = [
  "road",
  "residential",
  "pedestrian",
  "service",
  "path",
  "footway",
  "cycleway",
] as const;

const CITY_COMPONENT_KEYS = [
  "city",
  "town",
  "village",
  "municipality",
  "hamlet",
  "city_district",
] as const;

function normalizeWords(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function canonicalRoadTokens(value: string): string[] {
  const tokens = normalizeWords(value);

  if (tokens.length === 0) {
    return tokens;
  }

  const firstDirection = DIRECTIONS[tokens[0]!];
  if (firstDirection) {
    tokens[0] = firstDirection;
  }

  const finalDirection = DIRECTIONS[tokens[tokens.length - 1]!];
  if (finalDirection) {
    tokens[tokens.length - 1] = finalDirection;
  }

  const suffixIndex = finalDirection
    ? tokens.length - 2
    : tokens.length - 1;
  const suffix = ROAD_SUFFIXES[tokens[suffixIndex] ?? ""];
  if (suffix && suffixIndex >= 0) {
    tokens[suffixIndex] = suffix;
  }

  return tokens;
}

function withoutOuterDirection(tokens: readonly string[]): string[] {
  const result = [...tokens];

  if (result.length > 0 && DIRECTIONS[result[0]!]) {
    result.shift();
  }
  if (
    result.length > 0 &&
    DIRECTIONS[result[result.length - 1]!]
  ) {
    result.pop();
  }

  return result;
}

function roadsMatch(submittedRoad: string, returnedRoad: string): boolean {
  const submitted = canonicalRoadTokens(submittedRoad);
  const returned = canonicalRoadTokens(returnedRoad);

  if (submitted.join(" ") === returned.join(" ")) {
    return true;
  }

  const submittedHasDirection =
    Boolean(DIRECTIONS[submitted[0] ?? ""]) ||
    Boolean(DIRECTIONS[submitted[submitted.length - 1] ?? ""]);

  return (
    !submittedHasDirection &&
    submitted.join(" ") === withoutOuterDirection(returned).join(" ")
  );
}

function normalizeHouseNumber(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizedValue(value: string): string {
  return normalizeWords(value).join(" ");
}

export function parseStreetAddress(
  streetAddress: string,
): ParsedStreetAddress | null {
  const withoutSecondaryUnit = streetAddress
    .trim()
    .replace(
      /\s*(?:,\s*|\s+)(?:(?:apartment|apt|unit|suite|ste|floor|fl|building|bldg)\.?\s+|#\s*)[a-z0-9][a-z0-9-]*.*$/i,
      "",
    )
    .trim();
  const match = withoutSecondaryUnit.match(
    /^(\d+[a-z]?(?:-\d+[a-z]?)?(?:\s+1\/2)?)\s+(.+)$/i,
  );

  if (!match?.[1] || !match[2]?.trim()) {
    return null;
  }

  return {
    houseNumber: match[1],
    road: match[2].trim(),
  };
}

function candidateAddressMatches(
  query: ExactAddressQuery,
  parsedStreetAddress: ParsedStreetAddress,
  result: NominatimSearchResult,
): boolean {
  return exactAddressComponentsMatch(
    query,
    parsedStreetAddress,
    result.address,
  );
}

export function exactAddressComponentsMatch(
  query: ExactAddressQuery,
  parsedStreetAddress: ParsedStreetAddress,
  address: Readonly<Record<string, string>>,
): boolean {
  const returnedRoad = ROAD_COMPONENT_KEYS.map((key) => address[key]).find(
    Boolean,
  );
  const returnedCities = CITY_COMPONENT_KEYS.map(
    (key) => address[key],
  ).filter((value): value is string => Boolean(value));
  const returnedStateCode = address["ISO3166-2-lvl4"];
  const stateMatches = returnedStateCode
    ? returnedStateCode.toUpperCase() ===
      `US-${query.state.toUpperCase()}`
    : normalizedValue(address.state ?? "") ===
      normalizedValue(
        query.state.toUpperCase() === "TX" ? "Texas" : query.state,
      );

  return (
    normalizeHouseNumber(address.house_number ?? "") ===
      normalizeHouseNumber(parsedStreetAddress.houseNumber) &&
    Boolean(returnedRoad) &&
    roadsMatch(parsedStreetAddress.road, returnedRoad ?? "") &&
    returnedCities.some(
      (city) => normalizedValue(city) === normalizedValue(query.city),
    ) &&
    stateMatches &&
    (address.postcode ?? "").slice(0, 5) === query.zipCode.slice(0, 5) &&
    address.country_code?.toLowerCase() === "us"
  );
}

function cacheKey(
  query: ExactAddressQuery,
  parsedStreetAddress: ParsedStreetAddress,
): string {
  return JSON.stringify([
    "v2",
    getGeocodingEnvironment().NOMINATIM_BASE_URL,
    normalizeHouseNumber(parsedStreetAddress.houseNumber),
    canonicalRoadTokens(parsedStreetAddress.road).join(" "),
    normalizedValue(query.city),
    query.state.toUpperCase(),
    query.zipCode.slice(0, 5),
  ]);
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function providerError(cause: unknown): Error {
  return new Error(
    "Live OpenStreetMap address verification is unavailable. The request was not saved; try again.",
    { cause },
  );
}

async function fetchNominatim(
  query: ExactAddressQuery,
  parsedStreetAddress: ParsedStreetAddress,
): Promise<NominatimSearchResult[]> {
  const environment = getGeocodingEnvironment();
  const url = new URL(`${environment.NOMINATIM_BASE_URL}/search`);
  url.searchParams.set(
    "street",
    `${parsedStreetAddress.houseNumber} ${parsedStreetAddress.road}`,
  );
  url.searchParams.set("city", query.city);
  url.searchParams.set("state", "Texas");
  url.searchParams.set("postalcode", query.zipCode.slice(0, 5));
  url.searchParams.set("countrycodes", "us");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "10");
  url.searchParams.set("layer", "address");
  url.searchParams.set("accept-language", "en");

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "Accept-Language": "en",
      "User-Agent": environment.NOMINATIM_USER_AGENT,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(
      `Nominatim returned HTTP ${response.status} ${response.statusText}.`,
    );
  }

  const responseText = await response.text();
  if (responseText.length > MAXIMUM_RESPONSE_BYTES) {
    throw new Error("Nominatim returned an unexpectedly large response.");
  }

  return nominatimSearchResponseSchema.parse(
    JSON.parse(responseText) as unknown,
  );
}

async function cachedOrLiveResponse(
  query: ExactAddressQuery,
  parsedStreetAddress: ParsedStreetAddress,
): Promise<{
  response: NominatimSearchResult[];
  cacheHit: boolean;
}> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const key = cacheKey(query, parsedStreetAddress);
  const outcome = await withTransaction<ProviderFetchOutcome>(
    async (client: PoolClient) => {
      await client.query(
        `
          INSERT INTO ${schema}.geocoding_provider_state (
            provider,
            last_request_started_at
          )
          VALUES ($1, NULL)
          ON CONFLICT (provider) DO NOTHING
        `,
        [PROVIDER],
      );
      const stateResult = await client.query<ProviderStateRow>(
        `
          SELECT last_request_started_at
          FROM ${schema}.geocoding_provider_state
          WHERE provider = $1
          FOR UPDATE
        `,
        [PROVIDER],
      );
      await client.query(
        `
          DELETE FROM ${schema}.address_geocoding_cache
          WHERE expires_at <= now()
        `,
      );
      const cachedResult = await client.query<GeocodingCacheRow>(
        `
          SELECT response_payload
          FROM ${schema}.address_geocoding_cache
          WHERE cache_key = $1
            AND expires_at > now()
        `,
        [key],
      );
      const cachedResponse = nominatimSearchResponseSchema.safeParse(
        cachedResult.rows[0]?.response_payload,
      );

      if (cachedResponse.success) {
        return {
          response: cachedResponse.data,
          cacheHit: true,
        };
      }

      const lastRequestStartedAt =
        stateResult.rows[0]?.last_request_started_at;
      if (lastRequestStartedAt) {
        const elapsed =
          Date.now() - new Date(lastRequestStartedAt).getTime();
        const remaining =
          PUBLIC_PROVIDER_MINIMUM_INTERVAL_MS - elapsed;

        if (remaining > 0) {
          await wait(remaining);
        }
      }

      await client.query(
        `
          UPDATE ${schema}.geocoding_provider_state
          SET last_request_started_at = clock_timestamp()
          WHERE provider = $1
        `,
        [PROVIDER],
      );

      try {
        const liveResponse = await fetchNominatim(
          query,
          parsedStreetAddress,
        );

        await client.query(
          `
            INSERT INTO ${schema}.address_geocoding_cache (
              cache_key,
              provider,
              query_payload,
              response_payload,
              fetched_at,
              expires_at
            )
            VALUES (
              $1,
              $2,
              $3,
              $4,
              clock_timestamp(),
              clock_timestamp() + make_interval(days => $5)
            )
            ON CONFLICT (cache_key) DO UPDATE
            SET
              provider = EXCLUDED.provider,
              query_payload = EXCLUDED.query_payload,
              response_payload = EXCLUDED.response_payload,
              fetched_at = EXCLUDED.fetched_at,
              expires_at = EXCLUDED.expires_at
          `,
          [
            key,
            PROVIDER,
            JSON.stringify({
              street: `${parsedStreetAddress.houseNumber} ${parsedStreetAddress.road}`,
              city: query.city,
              state: query.state,
              zipCode: query.zipCode.slice(0, 5),
              countryCode: "us",
              endpoint:
                getGeocodingEnvironment().NOMINATIM_BASE_URL,
            }),
            JSON.stringify(liveResponse),
            CACHE_LIFETIME_DAYS,
          ],
        );

        return {
          response: liveResponse,
          cacheHit: false,
        };
      } catch (error) {
        return { error: providerError(error) };
      }
    },
  );

  if (outcome.error) {
    throw outcome.error;
  }

  return {
    response: outcome.response,
    cacheHit: outcome.cacheHit,
  };
}

export async function geocodeExactAddress(
  query: ExactAddressQuery,
): Promise<ExactAddressGeocoding> {
  const parsedStreetAddress = parseStreetAddress(query.streetAddress);

  if (!parsedStreetAddress) {
    throw new Error(
      "Enter a complete street address beginning with a house number.",
    );
  }

  const result = await cachedOrLiveResponse(
    query,
    parsedStreetAddress,
  );
  const candidates = result.response
    .filter((candidate) =>
      candidateAddressMatches(query, parsedStreetAddress, candidate),
    )
    .map((candidate): ExactGeocodingCandidate | null => {
      const latitude = Number(candidate.lat);
      const longitude = Number(candidate.lon);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return null;
      }

      return {
        latitude,
        longitude,
        displayName: candidate.display_name,
        placeId: String(candidate.place_id),
        osmType: candidate.osm_type ?? null,
        osmId:
          candidate.osm_id === undefined
            ? null
            : String(candidate.osm_id),
      };
    })
    .filter(
      (candidate): candidate is ExactGeocodingCandidate =>
        candidate !== null,
    );

  if (candidates.length === 0) {
    throw new Error(
      `OpenStreetMap could not verify that exact house number and street in ${query.city}, ${query.state.toUpperCase()} ${query.zipCode.slice(0, 5)}. Check the address and try again.`,
    );
  }

  return {
    candidates,
    cacheHit: result.cacheHit,
  };
}
