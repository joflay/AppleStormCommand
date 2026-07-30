import { createHash } from "node:crypto";

import type {
  ClaimStatus,
  IntakeAnalysis,
  PropertyType,
  RequestStage,
  Urgency,
} from "@/lib/domain/schemas";
import { SERVICE_AREA } from "@/lib/domain/service-area";
import { VERIFIED_ZONE_ADDRESSES } from "@/lib/seed/verified-addresses";

export type SeedStormEvent = {
  id: string;
  name: string;
  eventType: "hailstorm";
  occurredOn: string;
  marketName: string;
  timezone: string;
  centerLatitude: number;
  centerLongitude: number;
};

export type SeedInspector = {
  id: string;
  fullName: string;
  initials: string;
  phone: string;
  email: string;
  baseLabel: string;
  baseLatitude: number;
  baseLongitude: number;
  capabilities: string[];
  maxDailyAppointments: number;
  accentColor: string;
};

export type SeedWorkingWindow = {
  id: string;
  inspectorId: string;
  startAt: Date;
  endAt: Date;
};

export type SeedNeighborhoodZone = {
  id: string;
  name: string;
  vertices: Array<{ latitude: number; longitude: number }>;
  accentColor: string;
  sortOrder: number;
};

export type SeedAvailabilityWindow = {
  id: string;
  startAt: Date;
  endAt: Date;
  label: string;
};

export type SeedAssignment = {
  id: string;
  inspectorId: string;
  startAt: Date;
  endAt: Date;
  status: "approved" | "completed";
  explanation: string;
};

export type SeedActivityEvent = {
  id: string;
  eventType: string;
  title: string;
  detail: string;
  actorName: string;
  metadata: Record<string, unknown>;
  occurredAt: Date;
};

export type SeedRequest = {
  id: string;
  confirmationNumber: string;
  fullName: string;
  phone: string;
  email: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  propertyType: PropertyType;
  stormDate: string;
  description: string;
  activeInteriorWaterIntrusion: "yes" | "no" | "unsure";
  missingOrDisplacedShingles: "yes" | "no" | "unsure";
  treeOrStructuralImpact: "yes" | "no" | "unsure";
  temporaryProtectionInstalled: "yes" | "no" | "unsure";
  insuranceCarrier: string;
  claimStatus: ClaimStatus;
  claimNumber: string;
  adjusterAppointmentAt: Date | null;
  preferredCommunication: "phone" | "text" | "email";
  stage: RequestStage;
  priorityScore: number;
  essentialInformationComplete: boolean;
  createdAt: Date;
  updatedAt: Date;
  availabilityWindows: SeedAvailabilityWindow[];
  analysis: IntakeAnalysis & {
    id: string;
    model: "synthetic-seed";
  };
  assignment: SeedAssignment | null;
  activity: SeedActivityEvent[];
};

export type SeedScenario = {
  stormEvent: SeedStormEvent;
  neighborhoodZones: SeedNeighborhoodZone[];
  inspectors: SeedInspector[];
  workingWindows: SeedWorkingWindow[];
  requests: SeedRequest[];
};

type LocalDateParts = {
  year: number;
  month: number;
  day: number;
};

type LocalClockParts = {
  hour: number;
  minute: number;
};

const HOMEOWNER_NAMES = [
  "Sarah Mitchell",
  "Marcus Reed",
  "Priya Shah",
  "Elena Torres",
  "Caleb Morgan",
  "Nina Patel",
  "Andre Lewis",
  "Monica Fields",
  "Daniel Kim",
  "Tasha Green",
  "Victor Alvarez",
  "Rebecca Stone",
  "Malcolm Hayes",
  "Jenna Brooks",
  "Owen Wright",
  "Carmen Diaz",
  "Henry Walsh",
  "Alicia Bennett",
  "Trevor Scott",
  "Mei Chen",
  "Russell Grant",
  "Layla Foster",
  "Isaiah Coleman",
  "Kendra Simmons",
  "Noah Price",
  "Vanessa Cruz",
  "Elliot James",
  "Rosa Martinez",
  "Darius King",
  "Claire Hoffman",
  "Samuel Ortiz",
  "Imani Walker",
  "Patrick Doyle",
  "Grace Nguyen",
  "Julian Baker",
  "Sofia Ramirez",
  "Wesley Carter",
  "Bianca Hall",
  "Aaron Powell",
  "Fatima Ali",
  "Luis Mendoza",
  "Naomi Evans",
  "Gavin Perry",
  "Aisha Robinson",
  "Cole Harrison",
  "Maya Thompson",
  "Dominic Flores",
  "Hannah Cooper",
  "Xavier Ward",
  "Lena Morris",
  "Grant Sullivan",
  "Zoe Richardson",
  "Miles Jenkins",
  "Camila Rivera",
  "Jonah Bell",
  "April Howard",
  "Rafael Gomez",
  "Sienna Hughes",
  "Theo Bryant",
  "Leah Sanders",
] as const;

const INSURANCE_CARRIERS = [
  "State Farm",
  "Allstate",
  "USAA",
  "Travelers",
  "Farmers",
  "Nationwide",
  "Liberty Mutual",
  "",
] as const;

const DESCRIPTION_TEMPLATES = [
  "Several shingles are missing over the rear slope and granules are collecting near the downspout.",
  "Water is staining the upstairs ceiling after the storm, with a slow drip near the window.",
  "A large branch struck the roof edge and the gutter is pulling away from the fascia.",
  "Hail dents are visible on the metal vents from the ground. No interior water has been seen.",
  "The commercial roof has standing water near two drains and a tenant reported a ceiling stain.",
  "Wind lifted shingles above the garage. Temporary protection has not been installed.",
  "The fence is damaged and a few shingles may be loose, but the house is dry inside.",
  "A ceiling section is visibly sagging and water is close to a light fixture.",
  "The roof surface cannot be seen safely, but attic insulation feels damp near the front room.",
  "A tree limb punctured the patio cover and may have reached the adjoining roof slope.",
] as const;

const SAFETY_SIGNAL_INDEXES = new Set([7, 22, 41, 55]);
const INCOMPLETE_INDEXES = new Set([9, 13, 26, 37, 40, 43]);
const TREE_IMPACT_INDEXES = new Set([2, 9, 18, 22, 31, 41, 47, 55]);
const ACTIVE_LEAK_INDEXES = new Set([
  0, 1, 4, 7, 8, 12, 16, 20, 22, 25, 29, 33, 38, 41, 44, 49, 53, 55, 58,
]);

function stableUuid(label: string): string {
  const hash = createHash("sha256").update(label).digest("hex");
  const variant = ((Number.parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(
    13,
    16,
  )}-${variant}${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function formatLocalParts(date: Date): LocalDateParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SERVICE_AREA.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );

  return {
    year: values.year,
    month: values.month,
    day: values.day,
  };
}

function formatLocalClock(date: Date): LocalClockParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SERVICE_AREA.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );

  return {
    hour: values.hour,
    minute: values.minute,
  };
}

function addLocalDays(date: LocalDateParts, days: number): LocalDateParts {
  const shifted = new Date(
    Date.UTC(date.year, date.month - 1, date.day + days),
  );
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function localDateTimeToUtc(
  date: LocalDateParts,
  hour: number,
  minute = 0,
): Date {
  const desiredAsUtc = Date.UTC(
    date.year,
    date.month - 1,
    date.day,
    hour,
    minute,
  );
  let candidate = desiredAsUtc;

  for (let pass = 0; pass < 2; pass += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: SERVICE_AREA.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(candidate));
    const values = Object.fromEntries(
      parts
        .filter(({ type }) => type !== "literal")
        .map(({ type, value }) => [type, Number(value)]),
    );
    const representedAsUtc = Date.UTC(
      values.year,
      values.month - 1,
      values.day,
      values.hour,
      values.minute,
    );
    candidate -= representedAsUtc - desiredAsUtc;
  }

  return new Date(candidate);
}

function formatDateOnly(date: LocalDateParts): string {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(
    date.day,
  ).padStart(2, "0")}`;
}

function slugifyName(name: string): string {
  return name.toLowerCase().replaceAll(/[^a-z]+/g, ".");
}

function inspectionMinutesForPropertyType(
  propertyType: PropertyType,
): number {
  if (propertyType === "commercial") {
    return 90;
  }
  if (propertyType === "multifamily") {
    return 75;
  }
  return 55;
}

function urgencyFor(index: number): Urgency {
  if (index === 0 || ACTIVE_LEAK_INDEXES.has(index) || index % 7 === 0) {
    return "high";
  }
  if (index % 10 === 6) {
    return "low";
  }
  return "standard";
}

function stageFor(index: number): RequestStage {
  if (INCOMPLETE_INDEXES.has(index)) {
    return "additional_information_needed";
  }
  if (index < 39) {
    return "intake_received";
  }
  if (index < 49) {
    return "inspection_scheduled";
  }
  if (index < 54) {
    return "inspection_completed";
  }
  if (index < 57) {
    return "adjuster_coordination";
  }
  if (index < 59) {
    return "scope_or_coverage_pending";
  }
  return "completed";
}

function claimStatusFor(index: number): ClaimStatus {
  const statuses: ClaimStatus[] = [
    "not_opened",
    "opened",
    "opened",
    "adjuster_visit_scheduled",
    "coverage_decision_pending",
    "approved",
  ];
  return statuses[index % statuses.length];
}

function availabilityFor(
  requestId: string,
  index: number,
  today: LocalDateParts,
  referenceTime: Date,
): SeedAvailabilityWindow[] {
  if (INCOMPLETE_INDEXES.has(index)) {
    return [];
  }

  let dayOffset = index === 0 ? 1 : index % 3;
  const afternoon = index === 0 || index % 4 === 0;
  const baseStartHour = afternoon ? 12 : 8 + (index % 3);
  const durationHours = afternoon ? 5 : 4;
  let startHour = baseStartHour;

  if (dayOffset === 0) {
    const localClock = formatLocalClock(referenceTime);
    const earliestFutureHour =
      localClock.hour + (localClock.minute > 0 ? 2 : 1);
    startHour = Math.max(startHour, earliestFutureHour);

    if (startHour + durationHours > 18) {
      dayOffset = 1;
      startHour = baseStartHour;
    }
  }

  const localDay = addLocalDays(today, dayOffset);
  const endHour = startHour + durationHours;

  return [
    {
      id: stableUuid(`availability:${requestId}:primary`),
      startAt: localDateTimeToUtc(localDay, startHour),
      endAt: localDateTimeToUtc(localDay, endHour),
      label: afternoon
        ? `Afternoon, ${startHour}:00–${endHour}:00`
        : `Morning / early afternoon, ${startHour}:00–${endHour}:00`,
    },
    ...(index % 5 === 0 && index !== 0 && dayOffset < 2
      ? [
          {
            id: stableUuid(`availability:${requestId}:secondary`),
            startAt: localDateTimeToUtc(
              addLocalDays(today, dayOffset + 1),
              9,
            ),
            endAt: localDateTimeToUtc(
              addLocalDays(today, dayOffset + 1),
              13,
            ),
            label: "Alternate morning, 9:00 AM–1:00 PM",
          },
        ]
      : []),
  ];
}

function analysisFor(
  id: string,
  index: number,
  propertyType: PropertyType,
  urgency: Urgency,
  activeLeak: boolean,
  treeImpact: boolean,
): SeedRequest["analysis"] {
  const incomplete = INCOMPLETE_INDEXES.has(index);
  const missingInformation = incomplete
    ? ["A usable inspection availability window"]
    : index === 0
      ? ["Claim number", "Safe ground-level photos, if available"]
      : index % 9 === 0
        ? ["Safe ground-level photos, if available"]
        : [];
  const detectedIssues = [
    ...(activeLeak ? ["Reported interior water intrusion"] : []),
    ...(treeImpact ? ["Reported tree or structural impact"] : []),
    ...(index % 3 !== 1 ? ["Missing or displaced shingles"] : []),
  ];
  const safetySignals = SAFETY_SIGNAL_INDEXES.has(index)
    ? [
        index === 7 || index === 41
          ? "Water reported near an electrical fixture"
          : "Potential structural instability",
      ]
    : [];
  const requiredCapabilities: IntakeAnalysis["requiredCapabilities"] = [
    propertyType === "commercial"
      ? "commercial_inspection"
      : propertyType === "multifamily"
        ? "multifamily_inspection"
        : "residential_inspection",
    ...(activeLeak ? (["emergency_tarping_assessment"] as const) : []),
    ...(index % 3 !== 0 ? (["insurance_documentation"] as const) : []),
  ];

  const recommendedNextAction: IntakeAnalysis["recommendedNextAction"] =
    incomplete
      ? "request_more_information"
      : activeLeak
        ? "priority_inspection"
        : "standard_inspection";

  return {
    id: stableUuid(`analysis:${id}`),
    model: "synthetic-seed",
    summary:
      index === 0
        ? "Homeowner reports shingles lost above the garage and active dripping through the guest-room ceiling after the storm. A claim is open, but no adjuster visit is scheduled."
        : `${propertyType[0].toUpperCase()}${propertyType.slice(
            1,
          )} storm request with ${detectedIssues
            .join(", ")
            .toLowerCase()}. Preliminary triage requires professional review.`,
    detectedIssues,
    activeLeak,
    visibleExteriorDamage:
      index % 3 !== 1 ? ["Missing or visibly displaced shingles"] : [],
    safetySignals,
    urgency,
    urgencyReasons: [
      ...(activeLeak
        ? ["Active interior water intrusion can cause escalating property damage"]
        : urgency === "low"
          ? ["No active leak or structural impact was reported"]
          : ["Visible storm damage warrants a timely professional inspection"]),
      ...(safetySignals.length > 0
        ? ["Reported conditions require the contractor to assess site safety"]
        : []),
    ],
    recommendedNextAction,
    estimatedInspectionMinutes:
      propertyType === "commercial" ? 90 : propertyType === "multifamily" ? 75 : 55,
    requiredCapabilities,
    missingInformation,
    followUpQuestions: missingInformation.map(
      (item) => `Can you provide ${item.toLowerCase()}?`,
    ),
    inspectorBrief:
      index === 0
        ? "Confirm the active guest-room leak, inspect the garage roof slope from safe access points, document displaced shingles, and capture claim-ready observations without making coverage statements."
        : safetySignals.length > 0
          ? `Review the reported ${safetySignals[0]!.toLowerCase()}, determine a safe approach before beginning the inspection, and document observations without making coverage statements.`
        : "Verify reported conditions from safe access points, document observations, and explain that findings remain subject to professional review.",
    customerConfirmation:
      "Your storm request has been received for preliminary triage. A manager will review the information before any inspection is scheduled. This is not a diagnosis or insurance decision.",
    confidence: incomplete ? 0.72 : 0.9,
  };
}

function buildInspectors(): SeedInspector[] {
  return [
    {
      id: stableUuid("inspector:jordan-lee"),
      fullName: "Jordan Lee",
      initials: "JL",
      phone: "(281) 555-0101",
      email: "jordan.lee@example.com",
      baseLabel: "West Pearland",
      baseLatitude: 29.5668,
      baseLongitude: -95.3821,
      capabilities: [
        "residential_inspection",
        "emergency_tarping_assessment",
        "insurance_documentation",
      ],
      maxDailyAppointments: 6,
      accentColor: "#b6322c",
    },
    {
      id: stableUuid("inspector:maya-rodriguez"),
      fullName: "Maya Rodriguez",
      initials: "MR",
      phone: "(281) 555-0102",
      email: "maya.rodriguez@example.com",
      baseLabel: "Central Pearland",
      baseLatitude: 29.5577,
      baseLongitude: -95.3027,
      capabilities: [
        "residential_inspection",
        "multifamily_inspection",
        "emergency_tarping_assessment",
        "insurance_documentation",
      ],
      maxDailyAppointments: 6,
      accentColor: "#476780",
    },
    {
      id: stableUuid("inspector:devon-brooks"),
      fullName: "Devon Brooks",
      initials: "DB",
      phone: "(281) 555-0103",
      email: "devon.brooks@example.com",
      baseLabel: "East Pearland",
      baseLatitude: 29.5732,
      baseLongitude: -95.2401,
      capabilities: [
        "residential_inspection",
        "commercial_inspection",
        "emergency_tarping_assessment",
      ],
      maxDailyAppointments: 5,
      accentColor: "#35775a",
    },
    {
      id: stableUuid("inspector:avery-patel"),
      fullName: "Avery Patel",
      initials: "AP",
      phone: "(281) 555-0104",
      email: "avery.patel@example.com",
      baseLabel: "South Pearland",
      baseLatitude: 29.5225,
      baseLongitude: -95.3126,
      capabilities: [
        "residential_inspection",
        "multifamily_inspection",
        "commercial_inspection",
        "insurance_documentation",
      ],
      maxDailyAppointments: 5,
      accentColor: "#a76819",
    },
  ];
}

function buildNeighborhoodZones(): SeedNeighborhoodZone[] {
  return SERVICE_AREA.neighborhoods.map((neighborhood, index) => ({
    id: stableUuid(`neighborhood-zone:${neighborhood.name}`),
    name: neighborhood.name,
    vertices: neighborhood.zoneVertices.map((vertex) => ({
      ...vertex,
    })),
    accentColor: "#c8342e",
    sortOrder: index,
  }));
}

export function buildSeedScenario(referenceTime = new Date()): SeedScenario {
  const today = formatLocalParts(referenceTime);
  const stormDay = addLocalDays(today, -2);
  const stormEventId = stableUuid("storm-event:pearland-hail-surge");
  const inspectors = buildInspectors();
  const workingWindows: SeedWorkingWindow[] = inspectors.flatMap((inspector) =>
    [0, 1, 2, 3].map((dayOffset) => {
      const date = addLocalDays(today, dayOffset);
      return {
        id: stableUuid(
          `working-window:${inspector.id}:${formatDateOnly(date)}`,
        ),
        inspectorId: inspector.id,
        startAt: localDateTimeToUtc(date, 8),
        endAt: localDateTimeToUtc(date, 18),
      };
    }),
  );

  const requests = HOMEOWNER_NAMES.map<SeedRequest>((fullName, index) => {
    const id = stableUuid(`request:${index + 1}`);
    const neighborhood =
      SERVICE_AREA.neighborhoods[index % SERVICE_AREA.neighborhoods.length];
    const addressIndex = Math.floor(
      index / SERVICE_AREA.neighborhoods.length,
    );
    const address =
      VERIFIED_ZONE_ADDRESSES[neighborhood.name][addressIndex];

    if (!address) {
      throw new Error(
        `No verified seed address exists for ${neighborhood.name} at index ${addressIndex}.`,
      );
    }

    const propertyType: PropertyType = address.propertyType;
    const urgency = urgencyFor(index);
    const stage = stageFor(index);
    const activeLeak = ACTIVE_LEAK_INDEXES.has(index);
    const treeImpact = TREE_IMPACT_INDEXES.has(index);
    const claimStatus = index === 0 ? "opened" : claimStatusFor(index);
    const carrier =
      index === 0
        ? "State Farm"
        : INSURANCE_CARRIERS[index % INSURANCE_CARRIERS.length];
    const incomplete = INCOMPLETE_INDEXES.has(index);
    const createdAt = new Date(
      referenceTime.getTime() - ((index * 47 + 18) % (48 * 60)) * 60_000,
    );
    const availabilityWindows = availabilityFor(
      id,
      index,
      today,
      referenceTime,
    );
    const assignmentEligible =
      stage === "inspection_scheduled" ||
      stage === "inspection_completed" ||
      stage === "adjuster_coordination" ||
      stage === "scope_or_coverage_pending" ||
      stage === "completed";
    const inspector = inspectors[index % inspectors.length];
    const assignmentDay =
      stage === "inspection_scheduled"
        ? addLocalDays(today, index % 2)
        : addLocalDays(today, -1 - (index % 2));
    const assignmentStartHour = 9 + (index % 5);
    const estimatedMinutes =
      inspectionMinutesForPropertyType(propertyType);
    const assignment: SeedAssignment | null = assignmentEligible
      ? {
          id: stableUuid(`assignment:${id}`),
          inspectorId: inspector.id,
          startAt: localDateTimeToUtc(assignmentDay, assignmentStartHour),
          endAt: new Date(
            localDateTimeToUtc(
              assignmentDay,
              assignmentStartHour,
            ).getTime() +
              estimatedMinutes * 60_000,
          ),
          status:
            stage === "inspection_scheduled" ? "approved" : "completed",
          explanation:
            "Manager-approved synthetic seed assignment retained for route-capacity context.",
        }
      : null;
    const effectiveAvailabilityWindows = assignment
      ? [
          {
            id: stableUuid(`availability:${id}:confirmed`),
            startAt: new Date(assignment.startAt.getTime() - 60 * 60_000),
            endAt: new Date(assignment.endAt.getTime() + 2 * 60 * 60_000),
            label: "Confirmed availability window",
          },
        ]
      : availabilityWindows;
    const description =
      index === 0
        ? "We lost shingles above the garage and water is dripping through the guest-room ceiling. I opened a claim with State Farm, but the adjuster has not contacted me. I am available tomorrow afternoon."
        : DESCRIPTION_TEMPLATES[index % DESCRIPTION_TEMPLATES.length];
    const priorityScore =
      urgency === "high"
        ? 820 - index
        : urgency === "standard"
          ? 540 - index
          : 250 - index;
    const analysis = analysisFor(
      id,
      index,
      propertyType,
      urgency,
      activeLeak,
      treeImpact,
    );

    return {
      id,
      confirmationNumber: `ASC-${String(index + 1).padStart(4, "0")}`,
      fullName,
      phone: `(281) 555-${String(1200 + index).padStart(4, "0")}`,
      email: `${slugifyName(fullName)}@example.com`,
      streetAddress: address.streetAddress,
      city: address.city,
      state: address.state,
      zipCode: address.zipCode,
      neighborhood: neighborhood.name,
      latitude: address.latitude,
      longitude: address.longitude,
      propertyType,
      stormDate: formatDateOnly(stormDay),
      description,
      activeInteriorWaterIntrusion: activeLeak
        ? "yes"
        : index % 6 === 2
          ? "unsure"
          : "no",
      missingOrDisplacedShingles:
        index % 3 === 1 ? "unsure" : index % 10 === 6 ? "no" : "yes",
      treeOrStructuralImpact: treeImpact ? "yes" : "no",
      temporaryProtectionInstalled:
        index % 9 === 4 ? "yes" : index % 7 === 2 ? "unsure" : "no",
      insuranceCarrier: carrier,
      claimStatus,
      claimNumber:
        claimStatus === "not_opened" || index === 0
          ? ""
          : `SYN-${String(74000 + index)}`,
      adjusterAppointmentAt:
        claimStatus === "adjuster_visit_scheduled"
          ? localDateTimeToUtc(addLocalDays(today, 2 + (index % 2)), 14)
          : null,
      preferredCommunication:
        index % 3 === 0 ? "text" : index % 3 === 1 ? "phone" : "email",
      stage,
      priorityScore,
      essentialInformationComplete: !incomplete,
      createdAt,
      updatedAt: createdAt,
      availabilityWindows: effectiveAvailabilityWindows,
      analysis,
      assignment,
      activity: [
        {
          id: stableUuid(`activity:${id}:intake`),
          eventType: "intake_received",
          title: "Storm request received",
          detail:
            "Synthetic intake was added to the demonstration response queue at a verified public address point.",
          actorName: "System",
          metadata: { synthetic: true },
          occurredAt: createdAt,
        },
        {
          id: stableUuid(`activity:${id}:analysis`),
          eventType: "analysis_completed",
          title: "Preliminary triage prepared",
          detail:
            "Seeded preliminary analysis is available for manager review.",
          actorName: "Storm Intake",
          metadata: { source: "seeded", urgency },
          occurredAt: new Date(createdAt.getTime() + 2 * 60_000),
        },
        ...(assignment
          ? [
              {
                id: stableUuid(`activity:${id}:assignment`),
                eventType: "assignment_approved",
                title:
                  assignment.status === "completed"
                    ? "Inspection completed"
                    : "Inspection scheduled",
                detail: assignment.explanation,
                actorName: "Demo Manager",
                metadata: { inspectorId: inspector.id },
                occurredAt:
                  assignment.status === "completed"
                    ? assignment.endAt
                    : new Date(createdAt.getTime() + 25 * 60_000),
              },
            ]
          : []),
      ],
    };
  });

  return {
    stormEvent: {
      id: stormEventId,
      name: "Pearland–Manvel Hail Surge",
      eventType: "hailstorm",
      occurredOn: formatDateOnly(stormDay),
      marketName: SERVICE_AREA.name,
      timezone: SERVICE_AREA.timezone,
      centerLatitude: SERVICE_AREA.map.center.latitude,
      centerLongitude: SERVICE_AREA.map.center.longitude,
    },
    neighborhoodZones: buildNeighborhoodZones(),
    inspectors,
    workingWindows,
    requests,
  };
}
