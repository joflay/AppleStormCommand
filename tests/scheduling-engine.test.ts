import assert from "node:assert/strict";
import test from "node:test";

import {
  generateSchedulingRecommendations,
  haversineMiles,
} from "@/lib/scheduling/engine";
import type {
  SchedulingContext,
  SchedulingInspector,
  SchedulingRequest,
} from "@/lib/scheduling/types";

const dayStart = new Date("2026-08-03T13:00:00.000Z");
const dayEnd = new Date("2026-08-03T23:00:00.000Z");

function request(
  overrides: Partial<SchedulingRequest> = {},
): SchedulingRequest {
  return {
    id: "request-1",
    confirmationNumber: "ASC-0001",
    fullName: "Test Homeowner",
    neighborhood: "Pomona",
    neighborhoodZoneId: "zone-pomona",
    ownerInspectorId: "inspector-1",
    urgency: "standard",
    priorityScore: 500,
    createdAt: new Date("2026-08-01T14:00:00.000Z"),
    latitude: 29.56,
    longitude: -95.28,
    estimatedInspectionMinutes: 60,
    requiredCapabilities: ["residential_inspection"],
    availabilityPreference: "custom",
    availabilityWindows: [{ startAt: dayStart, endAt: dayEnd }],
    adjusterAppointmentAt: null,
    essentialInformationComplete: true,
    ...overrides,
  };
}

function inspector(
  overrides: Partial<SchedulingInspector> = {},
): SchedulingInspector {
  return {
    id: "inspector-1",
    fullName: "Clark Kent",
    assignedZoneIds: ["zone-pomona"],
    baseLatitude: 29.55,
    baseLongitude: -95.29,
    capabilities: ["residential_inspection"],
    maxDailyAppointments: 6,
    workingWindows: [{ startAt: dayStart, endAt: dayEnd }],
    existingAppointments: [],
    ...overrides,
  };
}

function context(
  requests: SchedulingRequest[],
  inspectors: SchedulingInspector[] = [inspector()],
): SchedulingContext {
  return {
    now: new Date("2026-08-03T12:00:00.000Z"),
    timezone: "America/Chicago",
    travelBufferMinutes: 20,
    requests,
    inspectors,
  };
}

test("Haversine distance is zero for identical points", () => {
  assert.equal(
    haversineMiles(
      { latitude: 29.56, longitude: -95.28 },
      { latitude: 29.56, longitude: -95.28 },
    ),
    0,
  );
});

test("high priority requests consume the earliest slot first", () => {
  const standard = request({ id: "standard", priorityScore: 600 });
  const high = request({
    id: "high",
    urgency: "high",
    priorityScore: 800,
  });
  const recommendations = generateSchedulingRecommendations(
    context([standard, high]),
  );
  const highRecommendation = recommendations.find(
    ({ requestId }) => requestId === "high",
  );
  const standardRecommendation = recommendations.find(
    ({ requestId }) => requestId === "standard",
  );

  assert.ok(highRecommendation?.startAt);
  assert.ok(standardRecommendation?.startAt);
  assert.ok(highRecommendation.startAt < standardRecommendation.startAt);
});

test("capability matching excludes an unqualified inspector", () => {
  const commercial = request({
    requiredCapabilities: ["commercial_inspection"],
  });
  const recommendation = generateSchedulingRecommendations(
    context([commercial]),
  )[0];

  assert.equal(recommendation.inspectorId, null);
  assert.match(recommendation.exceptionReason ?? "", /capabilities/i);
});

test("inspectors receive recommendations only inside assigned zones", () => {
  const outsideCoverage = request({
    neighborhood: "SouthLake",
    neighborhoodZoneId: "zone-southlake",
    ownerInspectorId: null,
  });
  const recommendation = generateSchedulingRecommendations(
    context([outsideCoverage]),
  )[0];

  assert.equal(recommendation.inspectorId, null);
  assert.match(
    recommendation.exceptionReason ?? "",
    /no primary inspector/i,
  );
});

test("a backup inspector assigned to the same zone can receive compatible work", () => {
  const commercial = request({
    requiredCapabilities: ["commercial_inspection"],
  });
  const recommendation = generateSchedulingRecommendations(
    context(
      [commercial],
      [
        inspector(),
        inspector({
          id: "commercial-inspector",
          fullName: "Commercial Inspector",
          capabilities: ["commercial_inspection"],
        }),
      ],
    ),
  )[0];

  assert.equal(recommendation.inspectorId, "commercial-inspector");
});

test("the primary zone owner receives work before an available backup", () => {
  const recommendation = generateSchedulingRecommendations(
    context(
      [request()],
      [
        inspector(),
        inspector({
          id: "closer-backup",
          fullName: "Closer Backup",
          baseLatitude: 29.56,
          baseLongitude: -95.28,
        }),
      ],
    ),
  )[0];

  assert.equal(recommendation.inspectorId, "inspector-1");
  assert.match(recommendation.explanation, /primary owner/i);
});

test("high-priority work shares the earliest compatible slots with a zone backup", () => {
  const recommendations = generateSchedulingRecommendations(
    context(
      [
        request({ id: "high-one", urgency: "high", priorityScore: 900 }),
        request({ id: "high-two", urgency: "high", priorityScore: 899 }),
      ],
      [
        inspector(),
        inspector({
          id: "avery-patel",
          fullName: "Avery Patel",
          baseLatitude: 29.56,
          baseLongitude: -95.28,
        }),
      ],
    ),
  );

  assert.equal(
    recommendations.find(({ requestId }) => requestId === "high-one")
      ?.inspectorId,
    "inspector-1",
  );
  const backupRecommendation = recommendations.find(
    ({ requestId }) => requestId === "high-two",
  );
  assert.equal(backupRecommendation?.inspectorId, "avery-patel");
  assert.match(
    backupRecommendation?.explanation ?? "",
    /earliest compatible high-priority response slot/i,
  );
});

test("zone capacity is consumed in priority order", () => {
  const oneHourWindow = {
    startAt: dayStart,
    endAt: new Date(dayStart.getTime() + 60 * 60_000),
  };
  const low = request({
    id: "low",
    urgency: "low",
    priorityScore: 200,
    availabilityWindows: [oneHourWindow],
  });
  const high = request({
    id: "high",
    urgency: "high",
    priorityScore: 900,
    availabilityWindows: [oneHourWindow],
  });
  const recommendations = generateSchedulingRecommendations(
    context(
      [low, high],
      [inspector({ workingWindows: [oneHourWindow] })],
    ),
  );

  assert.equal(
    recommendations.find(({ requestId }) => requestId === "high")
      ?.inspectorId,
    "inspector-1",
  );
  assert.equal(
    recommendations.find(({ requestId }) => requestId === "low")
      ?.inspectorId,
    null,
  );
});

test("availability window is respected", () => {
  const startAt = new Date("2026-08-03T18:00:00.000Z");
  const endAt = new Date("2026-08-03T21:00:00.000Z");
  const recommendation = generateSchedulingRecommendations(
    context([
      request({
        availabilityWindows: [{ startAt, endAt }],
      }),
    ]),
  )[0];

  assert.ok(recommendation.startAt);
  assert.ok(recommendation.endAt);
  assert.ok(recommendation.startAt >= startAt);
  assert.ok(recommendation.endAt <= endAt);
});

test("incomplete requests remain exceptions while high-priority reports stay schedulable", () => {
  const incomplete = request({
    id: "incomplete",
    essentialInformationComplete: false,
  });
  const contractorReview = request({
    id: "contractor-review",
    urgency: "high",
    priorityScore: 950,
  });
  const recommendations = generateSchedulingRecommendations(
    context([incomplete, contractorReview]),
  );

  assert.equal(
    recommendations.find(({ requestId }) => requestId === "incomplete")
      ?.inspectorId,
    null,
  );
  assert.ok(
    recommendations.find(
      ({ requestId }) => requestId === "contractor-review",
    )?.inspectorId,
  );
});

test("generation produces recommendations without mutating input appointments", () => {
  const sourceInspector = inspector();
  const recommendations = generateSchedulingRecommendations(
    context([request()], [sourceInspector]),
  );

  assert.ok(recommendations[0].inspectorId);
  assert.equal(sourceInspector.existingAppointments.length, 0);
});
