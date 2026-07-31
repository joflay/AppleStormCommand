import assert from "node:assert/strict";
import test from "node:test";

import { coordinateIsInsidePolygon } from "@/lib/domain/neighborhood-zone-geometry";
import { buildSeedScenario } from "@/lib/seed/scenario";

const referenceTime = new Date("2026-07-31T16:00:00.000Z");

test("hurricane seed has four staffed zones with 30 exact-address calls each", () => {
  const scenario = buildSeedScenario(referenceTime);
  const expectedZones = [
    "Southdown",
    "Pearland Town Center",
    "Pomona",
    "SouthLake",
  ];

  assert.equal(scenario.stormEvent.eventType, "hurricane");
  assert.equal(
    scenario.stormEvent.name,
    "Pearland–Manvel Hurricane Wind Surge",
  );
  assert.deepEqual(
    scenario.neighborhoodZones.map(({ name }) => name),
    expectedZones,
  );
  assert.equal(scenario.requests.length, 120);
  assert.equal(scenario.inspectorZoneAssignments.length, 4);

  const addressKeys = new Set<string>();

  for (const zoneName of expectedZones) {
    const zone = scenario.neighborhoodZones.find(
      ({ name }) => name === zoneName,
    );
    const requests = scenario.requests.filter(
      ({ neighborhood }) => neighborhood === zoneName,
    );

    assert.ok(zone);
    assert.equal(requests.length, 30);
    assert.equal(
      requests.filter(({ analysis }) => analysis.urgency === "high")
        .length,
      17,
    );
    assert.equal(
      requests.filter(
        ({ stage }) => stage === "additional_information_needed",
      ).length,
      2,
    );

    for (const request of requests) {
      const key = [
        request.streetAddress.toLowerCase(),
        request.city.toLowerCase(),
        request.zipCode,
      ].join("|");

      assert.equal(addressKeys.has(key), false);
      addressKeys.add(key);
      assert.equal(
        coordinateIsInsidePolygon(
          {
            latitude: request.latitude,
            longitude: request.longitude,
          },
          zone.vertices,
        ),
        true,
        `${request.streetAddress} must fall inside ${zoneName}`,
      );
    }

    const combinedDescriptions = requests
      .map(({ description }) => description)
      .join(" ")
      .toLowerCase();

    for (const damageTerm of [
      "shingle",
      "critical",
      "window",
      "fence",
      "tree",
      "roof leak",
      "water damage",
    ]) {
      assert.match(combinedDescriptions, new RegExp(damageTerm));
    }
  }
});

test("seed ownership follows the live primary-zone assignments", () => {
  const scenario = buildSeedScenario(referenceTime);
  const inspectorById = new Map(
    scenario.inspectors.map((inspector) => [
      inspector.id,
      inspector.fullName,
    ]),
  );
  const zoneById = new Map(
    scenario.neighborhoodZones.map((zone) => [zone.id, zone.name]),
  );
  const ownerByZone = Object.fromEntries(
    scenario.inspectorZoneAssignments.map((coverage) => [
      zoneById.get(coverage.neighborhoodZoneId),
      inspectorById.get(coverage.inspectorId),
    ]),
  );

  assert.deepEqual(ownerByZone, {
    Southdown: "Avery Patel",
    "Pearland Town Center": "Devon Brooks",
    Pomona: "Jordan Lee",
    SouthLake: "Maya Rodriguez",
  });
});
