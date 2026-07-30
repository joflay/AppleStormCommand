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
    urgency: "standard",
    priorityScore: 500,
    createdAt: new Date("2026-08-01T14:00:00.000Z"),
    latitude: 29.56,
    longitude: -95.28,
    estimatedInspectionMinutes: 60,
    requiredCapabilities: ["residential_inspection"],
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
    fullName: "Jordan Lee",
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
