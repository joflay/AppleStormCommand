import type {
  ClaimStatus,
  IntakeAnalysis,
  PropertyType,
  RequestStage,
  Urgency,
  NeighborhoodZoneVertex,
} from "@/lib/domain/schemas";

export type DashboardAvailability = {
  id: string;
  startAt: string;
  endAt: string;
  label: string;
};

export type DashboardAssignment = {
  id: string;
  inspectorId: string;
  inspectorName: string;
  inspectorInitials: string;
  inspectorColor: string;
  startAt: string;
  endAt: string;
  status: "approved" | "overridden" | "completed";
  explanation: string;
};

export type DashboardZoneOwner = {
  inspectorId: string;
  inspectorName: string;
  inspectorInitials: string;
  inspectorColor: string;
};

export type DashboardActivity = {
  id: string;
  eventType: string;
  title: string;
  detail: string;
  actorName: string;
  occurredAt: string;
};

export type DashboardPhoto = {
  id: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  altText: string;
  createdAt: string;
};

export type DashboardRequest = {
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
  adjusterAppointmentAt: string | null;
  preferredCommunication: "phone" | "text" | "email";
  stage: RequestStage;
  priorityScore: number;
  essentialInformationComplete: boolean;
  createdAt: string;
  updatedAt: string;
  analysis: IntakeAnalysis & {
    source: "openai" | "manual" | "seeded";
    model: string;
  };
  photos: DashboardPhoto[];
  availabilityWindows: DashboardAvailability[];
  owner: DashboardZoneOwner | null;
  assignment: DashboardAssignment | null;
  activity: DashboardActivity[];
};

export type DashboardInspector = {
  id: string;
  fullName: string;
  initials: string;
  email: string;
  baseLabel: string;
  zoneIds: string[];
  zoneNames: string[];
  primaryZoneIds: string[];
  primaryZoneNames: string[];
  capabilities: string[];
  maxDailyAppointments: number;
  accentColor: string;
  scheduledToday: number;
  upcomingScheduled: number;
  nextItineraryServiceDate: string | null;
  nextItineraryStopCount: number;
  ownedOpenCalls: number;
  ownedAwaitingSchedule: number;
};

export type DashboardNeighborhoodZone = {
  id: string;
  name: string;
  vertices: NeighborhoodZoneVertex[];
  accentColor: string;
  updatedAt: string;
  owner: DashboardZoneOwner | null;
  coverageCount: number;
};

export type DashboardMetrics = {
  totalRequests: number;
  unscheduledInspections: number;
  highPriorityCases: number;
  activeLeakReports: number;
  missingInformation: number;
  scheduledToday: number;
  averageProjectedResponseHours: number;
  inspectorUtilizationPercent: number;
  unstaffedZones: number;
};

export type DashboardData = {
  generatedAt: string;
  stormEvent: {
    id: string;
    name: string;
    occurredOn: string;
    marketName: string;
    timezone: string;
    centerLatitude: number;
    centerLongitude: number;
  };
  requests: DashboardRequest[];
  inspectors: DashboardInspector[];
  neighborhoodZones: DashboardNeighborhoodZone[];
  metrics: DashboardMetrics;
  urgencyCounts: Record<Urgency, number>;
};
