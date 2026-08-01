import assert from "node:assert/strict";
import test from "node:test";

import { coordinateIsInsidePolygon } from "@/lib/domain/neighborhood-zone-geometry";
import { buildSeedScenario } from "@/lib/seed/scenario";

const referenceTime = new Date("2026-07-31T16:00:00.000Z");

test("storm seed has three staffed zones with 30 exact-address calls each", () => {
  const scenario = buildSeedScenario(referenceTime);
  const expectedZones = [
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
  assert.equal(scenario.requests.length, 90);
  assert.equal(scenario.inspectors.length, 6);
  assert.equal(scenario.inspectorZoneAssignments.length, 6);
  assert.equal(
    scenario.inspectors.find(({ fullName }) => fullName === "Clark Kent")
      ?.email,
    "clarkkentapple820@gmail.com",
  );
  assert.equal(
    scenario.requests.some(({ neighborhood }) => neighborhood === "Southdown"),
    false,
  );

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
      5,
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
    scenario.inspectorZoneAssignments
      .filter(({ isPrimary }) => isPrimary)
      .map((coverage) => [
        zoneById.get(coverage.neighborhoodZoneId),
        inspectorById.get(coverage.inspectorId),
      ]),
  );

  assert.deepEqual(ownerByZone, {
    "Pearland Town Center": "Devon Brooks",
    Pomona: "Clark Kent",
    SouthLake: "Maya Rodriguez",
  });

  for (const zone of scenario.neighborhoodZones) {
    assert.equal(
      scenario.inspectorZoneAssignments.filter(
        ({ neighborhoodZoneId }) => neighborhoodZoneId === zone.id,
      ).length,
      2,
    );
  }
});

test("high-priority calls and contractors use broad 9-to-5 planning windows", () => {
  const scenario = buildSeedScenario(referenceTime);
  const getLocalHour = (date: Date): number =>
    Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: scenario.stormEvent.timezone,
        hour: "numeric",
        hourCycle: "h23",
      }).format(date),
    );
  const openHighPriorityRequests = scenario.requests.filter(
    (request) =>
      request.analysis.urgency === "high" &&
      request.essentialInformationComplete &&
      !request.assignment,
  );

  assert.ok(openHighPriorityRequests.length > 0);
  for (const request of openHighPriorityRequests) {
    assert.ok(
      request.availabilityWindows.some(
        (window) =>
          getLocalHour(window.startAt) === 9 &&
          getLocalHour(window.endAt) === 17 &&
          window.endAt.getTime() - window.startAt.getTime() >=
            8 * 60 * 60_000,
      ),
    );
  }

  for (const window of scenario.workingWindows) {
    assert.equal(getLocalHour(window.startAt), 9);
    assert.equal(getLocalHour(window.endAt), 17);
  }
});
