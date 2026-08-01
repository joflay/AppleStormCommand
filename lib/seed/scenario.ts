import { createHash } from "node:crypto";

import type {
  ClaimStatus,
  IntakeAnalysis,
  PropertyType,
  RequestStage,
  Urgency,
} from "@/lib/domain/schemas";
import {
  PEARLAND_SERVICE_AREA,
  SERVICE_AREA_NEIGHBORHOODS,
} from "@/lib/domain/service-area";
import { VERIFIED_ZONE_ADDRESSES } from "@/lib/seed/verified-addresses";

export type SeedStormEvent = {
  id: string;
  name: string;
  eventType: "hurricane";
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

export type SeedInspectorZoneAssignment = {
  inspectorId: string;
  neighborhoodZoneId: string;
  isPrimary: boolean;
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
  inspectorZoneAssignments: SeedInspectorZoneAssignment[];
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

type DamageProfile = {
  description: string;
  urgency: Urgency;
  activeLeak: boolean;
  missingShingles: "yes" | "no" | "unsure";
  treeImpact: boolean;
  temporaryProtection: "yes" | "no" | "unsure";
  detectedIssues: readonly string[];
  visibleExteriorDamage: readonly string[];
  safetySignals: readonly string[];
  urgencyReason: string;
  needsTarpAssessment: boolean;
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
  "Adrian Russell",
  "Keisha Monroe",
  "Nathaniel Ford",
  "Marisol Vega",
  "Bryce Chandler",
  "Anika Desai",
  "Jerome Wallace",
  "Selena Park",
  "Micah Franklin",
  "Danielle Young",
  "Emmett Rhodes",
  "Lucia Navarro",
  "Terrence Boyd",
  "Kelsey Hart",
  "Amir Hassan",
  "Wendy Castillo",
  "Derek Lin",
  "Yolanda Miles",
  "Parker Ellis",
  "Ingrid Soto",
  "Quentin Ross",
  "Natalia Guerra",
  "Cedric Vaughn",
  "Mallory Dean",
  "Ethan Salazar",
  "Kiara Jameson",
  "Logan Pierce",
  "Ana Morales",
  "Desmond Riley",
  "Lillian Tran",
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

const DAMAGE_PROFILES = [
  {
    description:
      "High hurricane winds tore many shingles from the rear roof slope. The attic is exposed and rain is entering an upstairs room.",
    urgency: "high",
    activeLeak: true,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Widespread blown-off shingles",
      "Exposed roof underlayment",
      "Active interior water intrusion",
    ],
    visibleExteriorDamage: [
      "Large bare area on the rear roof slope",
      "Shingles scattered across the yard",
    ],
    safetySignals: [],
    urgencyReason:
      "An exposed roof and active rain entry can rapidly increase interior damage.",
    needsTarpAssessment: true,
  },
  {
    description:
      "The caller reports critical roof damage: a section of decking lifted during the hurricane and the ceiling below is sagging.",
    urgency: "high",
    activeLeak: true,
    missingShingles: "yes",
    treeImpact: true,
    temporaryProtection: "no",
    detectedIssues: [
      "Critical roof-deck uplift",
      "Sagging interior ceiling",
      "Active water intrusion",
    ],
    visibleExteriorDamage: ["Lifted roof-deck section", "Open roof covering"],
    safetySignals: ["Potential roof-deck instability visible from the ground"],
    urgencyReason:
      "Critical roof damage and ceiling movement require a prompt contractor safety assessment.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Two front windows shattered under wind-borne debris. Wind-driven rain entered the rooms and damaged flooring and drywall.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "unsure",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Broken exterior windows",
      "Wind-driven rain intrusion",
      "Interior water damage",
    ],
    visibleExteriorDamage: ["Two shattered front windows"],
    safetySignals: ["Broken glass around exterior openings"],
    urgencyReason:
      "Open window areas are allowing continued weather exposure and contain broken glass.",
    needsTarpAssessment: true,
  },
  {
    description:
      "The backyard privacy fence was wiped out by hurricane-force winds. The roof looks intact and no interior water has been reported.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Wiped-out privacy fence"],
    visibleExteriorDamage: ["Multiple fence sections flattened"],
    safetySignals: [],
    urgencyReason:
      "The property is exposed, but no active roof leak or structural impact was reported.",
    needsTarpAssessment: false,
  },
  {
    description:
      "Several fence pickets and the gate latch are slightly broken after the high winds. The fence is still standing and the building is dry.",
    urgency: "low",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Minor fence damage"],
    visibleExteriorDamage: ["Several broken fence pickets", "Bent gate latch"],
    safetySignals: [],
    urgencyReason:
      "Damage appears limited to a few fence components with no active water entry.",
    needsTarpAssessment: false,
  },
  {
    description:
      "A mature tree came down across the roof during the hurricane. Limbs are resting on the ridge and water is entering near the impact.",
    urgency: "high",
    activeLeak: true,
    missingShingles: "unsure",
    treeImpact: true,
    temporaryProtection: "no",
    detectedIssues: [
      "Downed tree on roof",
      "Suspected structural impact",
      "Active roof leak",
    ],
    visibleExteriorDamage: ["Tree resting across roof ridge"],
    safetySignals: ["Unstable tree load remains on the structure"],
    urgencyReason:
      "A downed tree is loading the roof and water is entering at the impact area.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Rain is dripping through the upper bedroom ceiling after shingles blew off above that room. No temporary covering is installed.",
    urgency: "high",
    activeLeak: true,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Blown-off shingles", "Active bedroom roof leak"],
    visibleExteriorDamage: ["Missing shingle field above upper bedroom"],
    safetySignals: [],
    urgencyReason:
      "The active roof leak can continue damaging the ceiling and room contents.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Wind-driven rain caused widespread water damage across ceilings and walls in several rooms. Brown staining is still spreading.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "unsure",
    treeImpact: false,
    temporaryProtection: "unsure",
    detectedIssues: [
      "Widespread interior water damage",
      "Continuing moisture migration",
    ],
    visibleExteriorDamage: [],
    safetySignals: [],
    urgencyReason:
      "Water damage spans several rooms and may continue to spread from concealed roof openings.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Ridge and hip shingles were blown into the yard by high winds. No interior leak has been observed yet.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Blown-off ridge and hip shingles"],
    visibleExteriorDamage: ["Exposed ridge areas", "Shingles in yard"],
    safetySignals: [],
    urgencyReason:
      "Visible roof-covering loss warrants inspection before the next rainfall.",
    needsTarpAssessment: true,
  },
  {
    description:
      "A large portion of the roof covering peeled back in the hurricane, exposing decking. The caller still needs to provide an inspection window.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Critical peeled-back roof covering", "Exposed decking"],
    visibleExteriorDamage: ["Large peeled roof section"],
    safetySignals: ["Exposed roof deck may have wind-uplift damage"],
    urgencyReason:
      "A large exposed roof section is vulnerable to immediate additional weather damage.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Several side windows were shattered by hurricane debris. Rain entered the building and the openings remain uncovered.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Multiple broken windows",
      "Rain intrusion through open window areas",
    ],
    visibleExteriorDamage: ["Shattered side windows"],
    safetySignals: ["Broken glass around exterior openings"],
    urgencyReason:
      "Multiple uncovered window openings are allowing ongoing exposure.",
    needsTarpAssessment: true,
  },
  {
    description:
      "The entire side fence was flattened by the high winds. Roofing and interior areas appear unaffected.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Flattened side fence"],
    visibleExteriorDamage: ["Full fence run lying on the ground"],
    safetySignals: [],
    urgencyReason:
      "The fence needs documentation and repair planning, but the building remains weather-tight.",
    needsTarpAssessment: false,
  },
  {
    description:
      "The backyard gate is bent and two fence panels are slightly broken. No roof or window damage was noticed.",
    urgency: "low",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Slightly broken fence panels", "Bent gate"],
    visibleExteriorDamage: ["Two damaged fence panels"],
    safetySignals: [],
    urgencyReason:
      "The reported damage is minor and limited to the fence and gate.",
    needsTarpAssessment: false,
  },
  {
    description:
      "A heavy limb punctured the roof near the rear eave. The limb is still lodged in place and water is leaking below it.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "unsure",
    treeImpact: true,
    temporaryProtection: "no",
    detectedIssues: [
      "Tree limb puncture",
      "Active roof leak",
      "Damaged rear eave",
    ],
    visibleExteriorDamage: ["Limb lodged through rear roof slope"],
    safetySignals: ["Lodged limb may shift during inspection"],
    urgencyReason:
      "The lodged limb has opened the roof and remains an unstable load.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Wind-driven rain entered through the roof and soaked attic insulation. Water staining is now visible on the ceiling below.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "unsure",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Wet attic insulation",
      "Ceiling water staining",
      "Suspected roof opening",
    ],
    visibleExteriorDamage: [],
    safetySignals: [],
    urgencyReason:
      "Wet insulation and ceiling staining indicate significant concealed water entry.",
    needsTarpAssessment: true,
  },
  {
    description:
      "High winds tore away soffit and fascia and lifted shingle tabs along one roof edge. The interior remains dry.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Torn soffit and fascia", "Lifted roof-edge shingles"],
    visibleExteriorDamage: ["Missing soffit panels", "Loose fascia"],
    safetySignals: [],
    urgencyReason:
      "Roof-edge components and shingles need timely inspection before more weather arrives.",
    needsTarpAssessment: false,
  },
  {
    description:
      "A roof section over the living area partially detached in the hurricane. Decking and framing are visible from the ground.",
    urgency: "high",
    activeLeak: true,
    missingShingles: "yes",
    treeImpact: true,
    temporaryProtection: "no",
    detectedIssues: [
      "Partially detached roof section",
      "Exposed decking and framing",
      "Critical roof damage",
    ],
    visibleExteriorDamage: ["Open roof section over living area"],
    safetySignals: ["Potential structural instability at detached roof section"],
    urgencyReason:
      "Critical structural roof damage has left the living area exposed.",
    needsTarpAssessment: true,
  },
  {
    description:
      "One large window is cracked across the pane but remains in the frame. No rain entered and the roof appears intact.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Cracked exterior window"],
    visibleExteriorDamage: ["Large crack across intact window pane"],
    safetySignals: [],
    urgencyReason:
      "The cracked window is still closed but should be documented and stabilized.",
    needsTarpAssessment: false,
  },
  {
    description:
      "One fence panel is leaning and a few boards are slightly broken. The caller still needs to provide a usable inspection window.",
    urgency: "low",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Minor leaning fence panel"],
    visibleExteriorDamage: ["Leaning panel with several broken boards"],
    safetySignals: [],
    urgencyReason:
      "Damage appears minor and no building impact or water intrusion was reported.",
    needsTarpAssessment: false,
  },
  {
    description:
      "A roof leak is dripping near a ceiling light after wind lifted shingles. The circuit has been switched off at the breaker.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Active roof leak",
      "Water near ceiling electrical fixture",
      "Wind-lifted shingles",
    ],
    visibleExteriorDamage: ["Lifted shingles above affected room"],
    safetySignals: ["Water reported near an electrical fixture"],
    urgencyReason:
      "Active water near an electrical fixture requires contractor-led site safety review.",
    needsTarpAssessment: true,
  },
  {
    description:
      "A downed tree damaged the front eave and blocks the safest approach to the building. No one is beneath the tree.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "unsure",
    treeImpact: true,
    temporaryProtection: "no",
    detectedIssues: ["Downed tree", "Damaged front eave", "Blocked access"],
    visibleExteriorDamage: ["Tree across front eave and walkway"],
    safetySignals: ["Downed tree blocks normal building access"],
    urgencyReason:
      "Tree impact and blocked access require an inspector to choose a safe approach.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Shingles are scattered around the lot and several bare patches can be seen on the roof. No interior water is visible.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Scattered blown-off shingles", "Bare roof patches"],
    visibleExteriorDamage: ["Several missing-shingle areas"],
    safetySignals: [],
    urgencyReason:
      "Multiple bare roof patches should be assessed before additional rainfall.",
    needsTarpAssessment: true,
  },
  {
    description:
      "A skylight broke under wind-borne debris and water is entering the room below. The opening has not been covered.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Broken skylight", "Active interior water intrusion"],
    visibleExteriorDamage: ["Open skylight glazing"],
    safetySignals: ["Broken glazing around roof opening"],
    urgencyReason:
      "The broken skylight is an open path for continuing water intrusion.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Gutters and fascia were torn loose and the rear fence was wiped out. The roof surface looks intact from the ground.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Torn gutters and fascia", "Wiped-out rear fence"],
    visibleExteriorDamage: ["Loose roof-edge metal", "Flattened rear fence"],
    safetySignals: [],
    urgencyReason:
      "Multiple exterior components need inspection even though the roof appears weather-tight.",
    needsTarpAssessment: false,
  },
  {
    description:
      "A fence cap and several pickets are slightly broken from the wind. All fence posts remain upright.",
    urgency: "low",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Minor fence-cap and picket damage"],
    visibleExteriorDamage: ["Several broken pickets"],
    safetySignals: [],
    urgencyReason:
      "The fence remains upright and no building damage was reported.",
    needsTarpAssessment: false,
  },
  {
    description:
      "Wind lifted roof flashing and rain is leaking into a hallway. A ceiling stain has expanded since the storm passed.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "unsure",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Lifted roof flashing",
      "Active hallway leak",
      "Expanding ceiling water stain",
    ],
    visibleExteriorDamage: ["Loose flashing visible at roof transition"],
    safetySignals: [],
    urgencyReason:
      "The active leak and expanding ceiling stain indicate continuing water entry.",
    needsTarpAssessment: true,
  },
  {
    description:
      "A second-story window shattered and wind-driven rain soaked the adjacent wall, carpet, and furnishings.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "no",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: [
      "Broken second-story window",
      "Interior water damage",
      "Open exterior envelope",
    ],
    visibleExteriorDamage: ["Shattered upper-level window"],
    safetySignals: ["Broken glass below an upper-level opening"],
    urgencyReason:
      "The elevated window opening remains exposed and water damage is already present.",
    needsTarpAssessment: true,
  },
  {
    description:
      "A small tree fell across the fence and broke several panels. The tree did not reach the building.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "no",
    treeImpact: true,
    temporaryProtection: "no",
    detectedIssues: ["Downed tree on fence", "Several broken fence panels"],
    visibleExteriorDamage: ["Tree resting across fence line"],
    safetySignals: [],
    urgencyReason:
      "The fence and tree impact need documentation, but the building is unaffected.",
    needsTarpAssessment: false,
  },
  {
    description:
      "A large roof area is exposed after hurricane winds tore off shingles and underlayment. A temporary tarp was installed but has pulled loose.",
    urgency: "standard",
    activeLeak: true,
    missingShingles: "yes",
    treeImpact: false,
    temporaryProtection: "yes",
    detectedIssues: [
      "Critical roof-covering loss",
      "Failed temporary tarp",
      "Active weather exposure",
    ],
    visibleExteriorDamage: ["Large exposed roof area", "Loose temporary tarp"],
    safetySignals: ["Loose tarp material is moving in the wind"],
    urgencyReason:
      "A failed temporary covering has left a large roof area exposed again.",
    needsTarpAssessment: true,
  },
  {
    description:
      "Wind-driven water left stains on an interior wall and ceiling, but there is no active drip now. The roof opening is not visible from the ground.",
    urgency: "standard",
    activeLeak: false,
    missingShingles: "unsure",
    treeImpact: false,
    temporaryProtection: "no",
    detectedIssues: ["Interior water staining", "Suspected wind-driven rain entry"],
    visibleExteriorDamage: [],
    safetySignals: [],
    urgencyReason:
      "Water staining warrants a professional inspection even though active dripping has stopped.",
    needsTarpAssessment: false,
  },
] as const satisfies readonly DamageProfile[];

const INCOMPLETE_ZONE_CALL_INDEXES = new Set([9, 18]);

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
    timeZone: PEARLAND_SERVICE_AREA.timezone,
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
    timeZone: PEARLAND_SERVICE_AREA.timezone,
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
      timeZone: PEARLAND_SERVICE_AREA.timezone,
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

function stageFor(zoneCallIndex: number): RequestStage {
  if (INCOMPLETE_ZONE_CALL_INDEXES.has(zoneCallIndex)) {
    return "additional_information_needed";
  }
  if (zoneCallIndex < 21) {
    return "intake_received";
  }
  if (zoneCallIndex < 25) {
    return "inspection_scheduled";
  }
  if (zoneCallIndex < 27) {
    return "inspection_completed";
  }
  if (zoneCallIndex === 27) {
    return "adjuster_coordination";
  }
  if (zoneCallIndex === 28) {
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

const CONTRACTOR_START_HOUR = 9;
const CONTRACTOR_END_HOUR = 17;

function availabilityFor(
  requestId: string,
  zoneCallIndex: number,
  urgency: Urgency,
  today: LocalDateParts,
  referenceTime: Date,
): SeedAvailabilityWindow[] {
  if (INCOMPLETE_ZONE_CALL_INDEXES.has(zoneCallIndex)) {
    return [];
  }

  const isHighPriority = urgency === "high";
  let dayOffset = zoneCallIndex === 0 ? 1 : zoneCallIndex % 3;
  const afternoon = zoneCallIndex === 0 || zoneCallIndex % 4 === 0;
  const baseStartHour = isHighPriority
    ? CONTRACTOR_START_HOUR
    : afternoon
      ? 12
      : CONTRACTOR_START_HOUR + (zoneCallIndex % 3);
  const durationHours = isHighPriority
    ? CONTRACTOR_END_HOUR - CONTRACTOR_START_HOUR
    : afternoon
      ? 5
      : 4;
  let startHour = baseStartHour;

  if (dayOffset === 0) {
    const localClock = formatLocalClock(referenceTime);
    const earliestFutureHour =
      localClock.hour + (localClock.minute > 0 ? 2 : 1);
    startHour = Math.max(startHour, earliestFutureHour);

    if (startHour + durationHours > CONTRACTOR_END_HOUR) {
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
      label: isHighPriority
        ? "Flexible daytime, 9:00 AM–5:00 PM"
        : afternoon
          ? `Afternoon, ${startHour}:00–${endHour}:00`
          : `Morning / early afternoon, ${startHour}:00–${endHour}:00`,
    },
    ...(zoneCallIndex % 5 === 0 && zoneCallIndex !== 0 && dayOffset < 2
      ? [
          {
            id: stableUuid(`availability:${requestId}:secondary`),
            startAt: localDateTimeToUtc(
              addLocalDays(today, dayOffset + 1),
              9,
            ),
            endAt: localDateTimeToUtc(
              addLocalDays(today, dayOffset + 1),
              isHighPriority ? CONTRACTOR_END_HOUR : 13,
            ),
            label: isHighPriority
              ? "Alternate daytime, 9:00 AM–5:00 PM"
              : "Alternate morning, 9:00 AM–1:00 PM",
          },
        ]
      : []),
  ];
}

function analysisFor(
  id: string,
  zoneCallIndex: number,
  propertyType: PropertyType,
  profile: DamageProfile,
): SeedRequest["analysis"] {
  const incomplete = INCOMPLETE_ZONE_CALL_INDEXES.has(zoneCallIndex);
  const missingInformation = incomplete
    ? ["A usable inspection availability window"]
    : [];
  const detectedIssues = [...profile.detectedIssues];
  const safetySignals = [...profile.safetySignals];
  const requiredCapabilities: IntakeAnalysis["requiredCapabilities"] = [
    propertyType === "commercial"
      ? "commercial_inspection"
      : propertyType === "multifamily"
        ? "multifamily_inspection"
        : "residential_inspection",
    ...(profile.needsTarpAssessment
      ? (["emergency_tarping_assessment"] as const)
      : []),
    ...(zoneCallIndex % 3 !== 0
      ? (["insurance_documentation"] as const)
      : []),
  ];

  const recommendedNextAction: IntakeAnalysis["recommendedNextAction"] =
    incomplete
      ? "request_more_information"
      : profile.urgency === "high"
        ? "priority_inspection"
        : "standard_inspection";

  return {
    id: stableUuid(`analysis:${id}`),
    model: "synthetic-seed",
    summary: `${propertyType[0].toUpperCase()}${propertyType.slice(
      1,
    )} hurricane-wind request reporting ${detectedIssues
      .join(", ")
      .toLowerCase()}.`,
    detectedIssues,
    activeLeak: profile.activeLeak,
    visibleExteriorDamage: [...profile.visibleExteriorDamage],
    safetySignals,
    urgency: profile.urgency,
    urgencyReasons: [
      profile.urgencyReason,
      ...(safetySignals.length > 0
        ? ["The assigned contractor will assess site safety before inspection"]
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
      safetySignals.length > 0
        ? `Use contractor judgment to assess ${safetySignals[0]!.toLowerCase()} before proceeding, then document the reported hurricane damage without making coverage statements.`
        : "Verify reported hurricane-wind damage from safe access points, document observations, and avoid making insurance coverage statements.",
    customerConfirmation:
      "Your storm request has been received for preliminary triage. A manager will review the information before any inspection is scheduled. This is not a diagnosis or insurance decision.",
    confidence: incomplete ? 0.72 : 0.9,
  };
}

function buildInspectors(): SeedInspector[] {
  return [
    {
      id: stableUuid("inspector:jordan-lee"),
      fullName: "Clark Kent",
      initials: "CK",
      phone: "(281) 555-0101",
      email: "clarkkentapple820@gmail.com",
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
        "multifamily_inspection",
        "emergency_tarping_assessment",
        "insurance_documentation",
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
        "emergency_tarping_assessment",
        "insurance_documentation",
      ],
      maxDailyAppointments: 5,
      accentColor: "#a76819",
    },
    {
      id: stableUuid("inspector:riley-chen"),
      fullName: "Riley Chen",
      initials: "RC",
      phone: "(281) 555-0105",
      email: "riley.chen@example.com",
      baseLabel: "Central Manvel",
      baseLatitude: 29.5342,
      baseLongitude: -95.4004,
      capabilities: [
        "residential_inspection",
        "multifamily_inspection",
        "emergency_tarping_assessment",
        "insurance_documentation",
      ],
      maxDailyAppointments: 5,
      accentColor: "#7a4e9f",
    },
    {
      id: stableUuid("inspector:casey-morgan"),
      fullName: "Casey Morgan",
      initials: "CM",
      phone: "(281) 555-0106",
      email: "casey.morgan@example.com",
      baseLabel: "South Manvel",
      baseLatitude: 29.5167,
      baseLongitude: -95.3972,
      capabilities: [
        "residential_inspection",
        "commercial_inspection",
        "multifamily_inspection",
        "emergency_tarping_assessment",
        "insurance_documentation",
      ],
      maxDailyAppointments: 5,
      accentColor: "#2f7f86",
    },
  ];
}

function buildNeighborhoodZones(): SeedNeighborhoodZone[] {
  return SERVICE_AREA_NEIGHBORHOODS.map((neighborhood, index) => ({
    id: stableUuid(`neighborhood-zone:${neighborhood.name}`),
    name: neighborhood.name,
    vertices: neighborhood.zoneVertices.map((vertex) => ({
      ...vertex,
    })),
    accentColor: "#c8342e",
    sortOrder: index,
  }));
}

function buildInspectorZoneAssignments(
  inspectors: SeedInspector[],
  zones: SeedNeighborhoodZone[],
): SeedInspectorZoneAssignment[] {
  const inspectorByName = new Map(
    inspectors.map((inspector) => [inspector.fullName, inspector]),
  );
  const zoneByName = new Map(zones.map((zone) => [zone.name, zone]));

  const coveragePairs = [
    ["Devon Brooks", "Pearland Town Center", true],
    ["Avery Patel", "Pearland Town Center", false],
    ["Clark Kent", "Pomona", true],
    ["Riley Chen", "Pomona", false],
    ["Maya Rodriguez", "SouthLake", true],
    ["Casey Morgan", "SouthLake", false],
  ] as const;

  return coveragePairs.map(([inspectorName, zoneName, isPrimary]) => {
    const inspector = inspectorByName.get(inspectorName);
    const zone = zoneByName.get(zoneName);

    if (!inspector || !zone) {
      throw new Error(
        `Seed zone coverage references ${inspectorName} / ${zoneName}, which does not exist.`,
      );
    }

    return {
      inspectorId: inspector.id,
      neighborhoodZoneId: zone.id,
      isPrimary,
    };
  });
}

export function buildSeedScenario(referenceTime = new Date()): SeedScenario {
  const today = formatLocalParts(referenceTime);
  const stormDay = addLocalDays(today, -2);
  const stormEventId = stableUuid(
    "storm-event:pearland-manvel-hurricane-wind-surge",
  );
  const inspectors = buildInspectors();
  const neighborhoodZones = buildNeighborhoodZones();
  const inspectorZoneAssignments = buildInspectorZoneAssignments(
    inspectors,
    neighborhoodZones,
  );
  const inspectorById = new Map(
    inspectors.map((inspector) => [inspector.id, inspector]),
  );
  const zoneById = new Map(
    neighborhoodZones.map((zone) => [zone.id, zone]),
  );
  const zoneOwnerByName = new Map<string, SeedInspector>();

  for (const coverage of inspectorZoneAssignments) {
    const inspector = inspectorById.get(coverage.inspectorId);
    const zone = zoneById.get(coverage.neighborhoodZoneId);

    if (!inspector || !zone) {
      throw new Error("Seed zone ownership references missing data.");
    }

    if (coverage.isPrimary) {
      zoneOwnerByName.set(zone.name, inspector);
    }
  }

  const expectedRequestCount =
    SERVICE_AREA_NEIGHBORHOODS.length * DAMAGE_PROFILES.length;

  if (HOMEOWNER_NAMES.length !== expectedRequestCount) {
    throw new Error(
      `Hurricane seed requires ${expectedRequestCount} synthetic names; received ${HOMEOWNER_NAMES.length}.`,
    );
  }
  const workingWindows: SeedWorkingWindow[] = inspectors.flatMap((inspector) =>
    [0, 1, 2, 3].map((dayOffset) => {
      const date = addLocalDays(today, dayOffset);
      return {
        id: stableUuid(
          `working-window:${inspector.id}:${formatDateOnly(date)}`,
        ),
        inspectorId: inspector.id,
        startAt: localDateTimeToUtc(date, CONTRACTOR_START_HOUR),
        endAt: localDateTimeToUtc(date, CONTRACTOR_END_HOUR),
      };
    }),
  );

  const requests = HOMEOWNER_NAMES.map<SeedRequest>((fullName, index) => {
    const zoneIndex = index % SERVICE_AREA_NEIGHBORHOODS.length;
    const zoneCallIndex = Math.floor(
      index / SERVICE_AREA_NEIGHBORHOODS.length,
    );
    const neighborhood = SERVICE_AREA_NEIGHBORHOODS[zoneIndex];
    const profile = DAMAGE_PROFILES[zoneCallIndex];
    const address =
      VERIFIED_ZONE_ADDRESSES[neighborhood.name][zoneCallIndex];
    const inspector = zoneOwnerByName.get(neighborhood.name);

    if (!address || !profile || !inspector) {
      throw new Error(
        `Hurricane seed data is incomplete for ${neighborhood.name} at call ${zoneCallIndex + 1}.`,
      );
    }

    const id = stableUuid(
      `hurricane-request:${neighborhood.name}:${zoneCallIndex + 1}`,
    );
    const propertyType: PropertyType = address.propertyType;
    const stage = stageFor(zoneCallIndex);
    const claimStatus = index === 0 ? "opened" : claimStatusFor(index);
    const carrier =
      index === 0
        ? "State Farm"
        : INSURANCE_CARRIERS[index % INSURANCE_CARRIERS.length];
    const incomplete =
      INCOMPLETE_ZONE_CALL_INDEXES.has(zoneCallIndex);
    const createdAt = new Date(
      referenceTime.getTime() - ((index * 47 + 18) % (48 * 60)) * 60_000,
    );
    const availabilityWindows = availabilityFor(
      id,
      zoneCallIndex,
      profile.urgency,
      today,
      referenceTime,
    );
    const assignmentEligible =
      stage === "inspection_scheduled" ||
      stage === "inspection_completed" ||
      stage === "adjuster_coordination" ||
      stage === "scope_or_coverage_pending" ||
      stage === "completed";
    const assignmentPosition = Math.max(0, zoneCallIndex - 21);
    const assignmentDay =
      stage === "inspection_scheduled"
        ? addLocalDays(today, Math.floor(assignmentPosition / 2))
        : addLocalDays(
            today,
            -1 - Math.floor(Math.max(0, zoneCallIndex - 25) / 2),
          );
    const assignmentStartHour = 9 + (assignmentPosition % 2) * 3;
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
    const effectiveAvailabilityWindows =
      assignment && profile.urgency !== "high"
      ? [
          {
            id: stableUuid(`availability:${id}:confirmed`),
            startAt: new Date(assignment.startAt.getTime() - 60 * 60_000),
            endAt: new Date(assignment.endAt.getTime() + 2 * 60 * 60_000),
            label: "Confirmed availability window",
          },
        ]
      : availabilityWindows;
    const priorityScore =
      profile.urgency === "high"
        ? 900 - zoneCallIndex * 3 - zoneIndex
        : profile.urgency === "standard"
          ? 620 - zoneCallIndex * 2 - zoneIndex
          : 320 - zoneCallIndex - zoneIndex;
    const analysis = analysisFor(
      id,
      zoneCallIndex,
      propertyType,
      profile,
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
      description: profile.description,
      activeInteriorWaterIntrusion: profile.activeLeak ? "yes" : "no",
      missingOrDisplacedShingles: profile.missingShingles,
      treeOrStructuralImpact: profile.treeImpact ? "yes" : "no",
      temporaryProtectionInstalled: profile.temporaryProtection,
      insuranceCarrier: carrier,
      claimStatus,
      claimNumber:
        claimStatus === "not_opened"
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
            "Seeded hurricane-wind analysis is available for manager review.",
          actorName: "Storm Intake",
          metadata: { source: "seeded", urgency: profile.urgency },
          occurredAt: new Date(createdAt.getTime() + 2 * 60_000),
        },
        {
          id: stableUuid(`activity:${id}:zone-owner`),
          eventType: "zone_owner_applied",
          title: "Zone owner applied",
          detail: `${inspector.fullName} automatically owns this call because they are the primary inspector for ${neighborhood.name}.`,
          actorName: "Zone routing",
          metadata: {
            neighborhoodZoneId: stableUuid(
              `neighborhood-zone:${neighborhood.name}`,
            ),
            ownerInspectorId: inspector.id,
          },
          occurredAt: new Date(createdAt.getTime() + 3 * 60_000),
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
      name: "Pearland–Manvel Hurricane Wind Surge",
      eventType: "hurricane",
      occurredOn: formatDateOnly(stormDay),
      marketName: PEARLAND_SERVICE_AREA.name,
      timezone: PEARLAND_SERVICE_AREA.timezone,
      centerLatitude: PEARLAND_SERVICE_AREA.center.latitude,
      centerLongitude: PEARLAND_SERVICE_AREA.center.longitude,
    },
    neighborhoodZones,
    inspectors,
    inspectorZoneAssignments,
    workingWindows,
    requests,
  };
}
