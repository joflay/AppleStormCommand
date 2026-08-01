import type {
  SchedulingAppointment,
  SchedulingContext,
  SchedulingInspector,
  SchedulingRecommendation,
  SchedulingRequest,
  SchedulingWindow,
} from "@/lib/scheduling/types";

const EARTH_RADIUS_MILES = 3_958.8;
const SLOT_INCREMENT_MINUTES = 15;

const urgencyRank: Record<SchedulingRequest["urgency"], number> = {
  high: 3,
  standard: 2,
  low: 1,
};

function degreesToRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function haversineMiles(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const latitudeDelta = degreesToRadians(to.latitude - from.latitude);
  const longitudeDelta = degreesToRadians(to.longitude - from.longitude);
  const fromLatitude = degreesToRadians(from.latitude);
  const toLatitude = degreesToRadians(to.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;

  return (
    2 *
    EARTH_RADIUS_MILES *
    Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
}

function normalizeCapability(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function isQualified(
  inspector: SchedulingInspector,
  request: SchedulingRequest,
): boolean {
  const inspectorCapabilities = new Set(
    inspector.capabilities.map(normalizeCapability),
  );

  return request.requiredCapabilities.every((capability) =>
    inspectorCapabilities.has(normalizeCapability(capability)),
  );
}

function formatDateKey(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function ceilToSlot(date: Date): Date {
  const slotMilliseconds = SLOT_INCREMENT_MINUTES * 60_000;
  return new Date(
    Math.ceil(date.getTime() / slotMilliseconds) * slotMilliseconds,
  );
}

function intersectWindows(
  first: SchedulingWindow,
  second: SchedulingWindow,
): SchedulingWindow | null {
  const startAt = new Date(
    Math.max(first.startAt.getTime(), second.startAt.getTime()),
  );
  const endAt = new Date(
    Math.min(first.endAt.getTime(), second.endAt.getTime()),
  );

  return endAt > startAt ? { startAt, endAt } : null;
}

function hasConflict(
  startAt: Date,
  endAt: Date,
  appointments: SchedulingAppointment[],
  bufferMinutes: number,
): boolean {
  const bufferMilliseconds = bufferMinutes * 60_000;

  return appointments.some((appointment) => {
    const separatedBefore =
      endAt.getTime() + bufferMilliseconds <= appointment.startAt.getTime();
    const separatedAfter =
      startAt.getTime() >= appointment.endAt.getTime() + bufferMilliseconds;
    return !separatedBefore && !separatedAfter;
  });
}

function incrementalDistance(
  inspector: SchedulingInspector,
  appointments: SchedulingAppointment[],
  startAt: Date,
  request: SchedulingRequest,
): number {
  const preceding = appointments
    .filter(
      (appointment) =>
        appointment.endAt.getTime() <= startAt.getTime(),
    )
    .sort(
      (left, right) =>
        right.endAt.getTime() - left.endAt.getTime(),
    )[0];
  const origin = preceding
    ? {
        latitude: preceding.latitude,
        longitude: preceding.longitude,
      }
    : {
        latitude: inspector.baseLatitude,
        longitude: inspector.baseLongitude,
      };

  return haversineMiles(origin, {
    latitude: request.latitude,
    longitude: request.longitude,
  });
}

type Candidate = {
  inspector: SchedulingInspector;
  startAt: Date;
  endAt: Date;
  incrementalMiles: number;
  score: number;
};

function compareHighPriorityCandidates(
  left: Candidate,
  right: Candidate,
  appointmentsByInspector: Map<string, SchedulingAppointment[]>,
  ownerInspectorId: string,
): number {
  const startDifference =
    left.startAt.getTime() - right.startAt.getTime();
  if (startDifference !== 0) {
    return startDifference;
  }

  const leftLoad =
    appointmentsByInspector.get(left.inspector.id)?.length ?? 0;
  const rightLoad =
    appointmentsByInspector.get(right.inspector.id)?.length ?? 0;
  if (leftLoad !== rightLoad) {
    return leftLoad - rightLoad;
  }

  const scoreDifference = left.score - right.score;
  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  const leftIsOwner = left.inspector.id === ownerInspectorId;
  const rightIsOwner = right.inspector.id === ownerInspectorId;
  return Number(rightIsOwner) - Number(leftIsOwner);
}

function findCandidates(
  request: SchedulingRequest,
  inspector: SchedulingInspector,
  appointments: SchedulingAppointment[],
  context: SchedulingContext,
): Candidate[] {
  const durationMilliseconds =
    request.estimatedInspectionMinutes * 60_000;
  const candidates: Candidate[] = [];

  for (const availability of request.availabilityWindows) {
    for (const workingWindow of inspector.workingWindows) {
      const intersection = intersectWindows(availability, workingWindow);
      if (!intersection) {
        continue;
      }

      let startAt = ceilToSlot(
        new Date(
          Math.max(intersection.startAt.getTime(), context.now.getTime()),
        ),
      );

      while (
        startAt.getTime() + durationMilliseconds <=
        intersection.endAt.getTime()
      ) {
        const endAt = new Date(startAt.getTime() + durationMilliseconds);
        const dateKey = formatDateKey(startAt, context.timezone);
        const dailyCount = appointments.filter(
          (appointment) =>
            formatDateKey(appointment.startAt, context.timezone) === dateKey,
        ).length;

        if (
          dailyCount < inspector.maxDailyAppointments &&
          !hasConflict(
            startAt,
            endAt,
            appointments,
            context.travelBufferMinutes,
          )
        ) {
          const incrementalMiles = incrementalDistance(
            inspector,
            appointments,
            startAt,
            request,
          );
          const minutesFromNow =
            (startAt.getTime() - context.now.getTime()) / 60_000;
          const afterAdjusterPenalty =
            request.adjusterAppointmentAt &&
            startAt >= request.adjusterAppointmentAt
              ? 10_000
              : 0;
          const score =
            afterAdjusterPenalty +
            minutesFromNow * 0.025 +
            incrementalMiles;

          candidates.push({
            inspector,
            startAt,
            endAt,
            incrementalMiles,
            score,
          });
        }

        startAt = new Date(
          startAt.getTime() + SLOT_INCREMENT_MINUTES * 60_000,
        );
      }
    }
  }

  return candidates;
}

function compareCandidates(
  request: SchedulingRequest,
  left: Candidate,
  right: Candidate,
  ownerInspectorId: string,
): number {
  if (request.availabilityPreference === "next_available") {
    const startDifference = left.startAt.getTime() - right.startAt.getTime();
    if (startDifference !== 0) {
      return startDifference;
    }

    const leftIsOwner = left.inspector.id === ownerInspectorId;
    const rightIsOwner = right.inspector.id === ownerInspectorId;
    if (leftIsOwner !== rightIsOwner) {
      return Number(rightIsOwner) - Number(leftIsOwner);
    }
  }

  return (
    left.score - right.score ||
    left.startAt.getTime() - right.startAt.getTime()
  );
}

function exceptionFor(
  request: SchedulingRequest,
  ownerInspector: SchedulingInspector | null,
  qualifiedInspectors: SchedulingInspector[],
): SchedulingRecommendation | null {
  if (!request.essentialInformationComplete) {
    return {
      requestId: request.id,
      inspectorId: null,
      inspectorName: null,
      startAt: null,
      endAt: null,
      incrementalMiles: null,
      explanation:
        "No recommendation was made because essential intake information is incomplete.",
      exceptionReason: "Essential intake information is incomplete.",
    };
  }

  if (request.availabilityWindows.length === 0) {
    return {
      requestId: request.id,
      inspectorId: null,
      inspectorName: null,
      startAt: null,
      endAt: null,
      incrementalMiles: null,
      explanation:
        "No recommendation was made because the homeowner has not provided a usable availability window.",
      exceptionReason: "No usable homeowner availability window.",
    };
  }

  if (!ownerInspector) {
    return {
      requestId: request.id,
      inspectorId: null,
      inspectorName: null,
      startAt: null,
      endAt: null,
      incrementalMiles: null,
      explanation: `No appointment recommendation was made because the ${request.neighborhood} zone is unstaffed.`,
      exceptionReason: `The ${request.neighborhood} zone has no primary inspector.`,
    };
  }

  if (qualifiedInspectors.length === 0) {
    return {
      requestId: request.id,
      inspectorId: null,
      inspectorName: null,
      startAt: null,
      endAt: null,
      incrementalMiles: null,
      explanation: `No appointment recommendation was made because the ${request.neighborhood} zone owner and configured backups do not match every required capability.`,
      exceptionReason: `No inspector covering ${request.neighborhood} matches the required capabilities.`,
    };
  }

  return null;
}

function sortRequests(
  requests: SchedulingRequest[],
): SchedulingRequest[] {
  return [...requests].sort((left, right) => {
    const urgencyDifference =
      urgencyRank[right.urgency] - urgencyRank[left.urgency];
    if (urgencyDifference !== 0) {
      return urgencyDifference;
    }
    const scoreDifference = right.priorityScore - left.priorityScore;
    if (scoreDifference !== 0) {
      return scoreDifference;
    }
    return left.createdAt.getTime() - right.createdAt.getTime();
  });
}

export function generateSchedulingRecommendations(
  context: SchedulingContext,
): SchedulingRecommendation[] {
  const appointmentsByInspector = new Map<
    string,
    SchedulingAppointment[]
  >(
    context.inspectors.map((inspector) => [
      inspector.id,
      [...inspector.existingAppointments],
    ]),
  );
  const recommendations: SchedulingRecommendation[] = [];

  for (const request of sortRequests(context.requests)) {
    const zoneInspectors = context.inspectors.filter((inspector) =>
      inspector.assignedZoneIds.includes(request.neighborhoodZoneId),
    );
    const ownerInspector =
      zoneInspectors.find(
        ({ id }) => id === request.ownerInspectorId,
      ) ?? null;
    const qualifiedInspectors = zoneInspectors.filter((inspector) =>
      isQualified(inspector, request),
    );
    const immediateException = exceptionFor(
      request,
      ownerInspector,
      qualifiedInspectors,
    );

    if (immediateException) {
      recommendations.push(immediateException);
      continue;
    }
    if (!ownerInspector) {
      throw new Error(
        `No primary zone owner was available for ${request.neighborhood}.`,
      );
    }

    const ownerCandidates = qualifiedInspectors
      .filter(({ id }) => id === ownerInspector.id)
      .flatMap((inspector) =>
        findCandidates(
          request,
          inspector,
          appointmentsByInspector.get(inspector.id) ?? [],
          context,
        ),
      )
      .sort((left, right) =>
        compareCandidates(request, left, right, ownerInspector.id),
      );
    const backupCandidates = qualifiedInspectors
      .filter(({ id }) => id !== ownerInspector.id)
      .flatMap((inspector) =>
        findCandidates(
          request,
          inspector,
          appointmentsByInspector.get(inspector.id) ?? [],
          context,
        ),
      )
      .sort((left, right) =>
        compareCandidates(request, left, right, ownerInspector.id),
      );
    const candidates =
      request.urgency === "high"
        ? [...ownerCandidates, ...backupCandidates].sort((left, right) =>
            compareHighPriorityCandidates(
              left,
              right,
              appointmentsByInspector,
              ownerInspector.id,
            ),
          )
      : request.availabilityPreference === "next_available"
        ? [...ownerCandidates, ...backupCandidates].sort((left, right) =>
            compareCandidates(request, left, right, ownerInspector.id),
          )
        : ownerCandidates.length > 0
          ? ownerCandidates
          : backupCandidates;
    const selected = candidates[0];

    if (!selected) {
      recommendations.push({
        requestId: request.id,
        inspectorId: null,
        inspectorName: null,
        startAt: null,
        endAt: null,
        incrementalMiles: null,
        explanation:
          "No appointment recommendation was made because the zone owner and qualified backups have no remaining capacity inside the homeowner's availability.",
        exceptionReason:
          "No qualified capacity overlaps the homeowner's availability.",
      });
      continue;
    }

    const roundedMiles = Number(selected.incrementalMiles.toFixed(1));
    const adjusterReason =
      request.adjusterAppointmentAt &&
      selected.startAt < request.adjusterAppointmentAt
        ? " and occurs before the scheduled adjuster visit"
        : "";
    const isZoneOwner = selected.inspector.id === ownerInspector.id;
    const ownershipReason = isZoneOwner
      ? `${selected.inspector.fullName} is the primary owner of ${request.neighborhood}`
      : request.urgency === "high"
        ? `${selected.inspector.fullName} is a configured ${request.neighborhood} backup and offered the earliest compatible high-priority response slot`
        : `${selected.inspector.fullName} is a configured ${request.neighborhood} backup and the primary owner had no compatible slot`;
    const explanation = `Recommended ${selected.inspector.fullName} for the appointment because ${ownershipReason}; this ${request.urgency.replaceAll(
      "_",
      " ",
    )} request fits the homeowner's availability, matches ${request.requiredCapabilities
      .map((capability) => capability.replaceAll("_", " "))
      .join(
        ", ",
      )}, and is ${roundedMiles.toFixed(
      1,
    )} miles from the preceding route point${adjusterReason}. The call remains owned by ${ownerInspector.fullName}; manager approval is required before the appointment is created.`;

    recommendations.push({
      requestId: request.id,
      inspectorId: selected.inspector.id,
      inspectorName: selected.inspector.fullName,
      startAt: selected.startAt,
      endAt: selected.endAt,
      incrementalMiles: roundedMiles,
      explanation,
      exceptionReason: null,
    });

    const appointments =
      appointmentsByInspector.get(selected.inspector.id) ?? [];
    appointments.push({
      requestId: request.id,
      startAt: selected.startAt,
      endAt: selected.endAt,
      latitude: request.latitude,
      longitude: request.longitude,
    });
    appointmentsByInspector.set(selected.inspector.id, appointments);
  }

  return recommendations;
}
