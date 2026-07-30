import assert from "node:assert/strict";
import test from "node:test";

import type { ExactGeocodingCandidate } from "@/lib/intake/address-geocoding";
import { matchAddressToNeighborhoodZone } from "@/lib/intake/neighborhood-match";

function candidate(
  latitude: number,
  longitude: number,
): ExactGeocodingCandidate {
  return {
    latitude,
    longitude,
    displayName: "Verified address",
    placeId: `${latitude}:${longitude}`,
    osmType: "node",
    osmId: "1",
  };
}

const westZone = {
  id: "west-zone",
  name: "West Zone",
  vertices: [
    { latitude: 1, longitude: 1 },
    { latitude: 1, longitude: 3 },
    { latitude: 3, longitude: 3 },
    { latitude: 3, longitude: 1 },
  ],
};

const eastZone = {
  id: "east-zone",
  name: "East Zone",
  vertices: [
    { latitude: 1, longitude: 4 },
    { latitude: 1, longitude: 6 },
    { latitude: 3, longitude: 6 },
    { latitude: 3, longitude: 4 },
  ],
};

test("an exact point is assigned to its one active polygon", () => {
  const match = matchAddressToNeighborhoodZone(
    [candidate(2, 2)],
    [westZone, eastZone],
  );

  assert.equal(match.neighborhood, "West Zone");
  assert.equal(match.neighborhoodZoneId, "west-zone");
  assert.equal(match.latitude, 2);
});

test("multiple exact provider points in the same polygon remain unambiguous", () => {
  const match = matchAddressToNeighborhoodZone(
    [candidate(2, 2), candidate(2.5, 2.5)],
    [westZone],
  );

  assert.equal(match.placeId, "2:2");
  assert.equal(match.neighborhood, "West Zone");
});

test("an exact point outside every active polygon is rejected", () => {
  assert.throws(
    () =>
      matchAddressToNeighborhoodZone(
        [candidate(8, 8)],
        [westZone, eastZone],
      ),
    /not inside an active neighborhood focus zone/i,
  );
});

test("overlapping polygons and provider points spanning zones are rejected", () => {
  assert.throws(
    () =>
      matchAddressToNeighborhoodZone(
        [candidate(2, 2)],
        [
          westZone,
          {
            ...westZone,
            id: "overlap",
            name: "Overlap",
          },
        ],
      ),
    /overlapping active neighborhood zones/i,
  );

  assert.throws(
    () =>
      matchAddressToNeighborhoodZone(
        [candidate(2, 2), candidate(2, 5)],
        [westZone, eastZone],
      ),
    /more than one active neighborhood zone/i,
  );
});

test("a point on a polygon edge is treated as in-zone", () => {
  const match = matchAddressToNeighborhoodZone(
    [candidate(2, 1)],
    [westZone],
  );

  assert.equal(match.neighborhood, "West Zone");
});
