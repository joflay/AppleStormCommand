import type {
  AvailabilityPreference,
  Urgency,
} from "@/lib/domain/schemas";

export type SchedulingWindow = {
  startAt: Date;
  endAt: Date;
};

export type SchedulingAppointment = {
  requestId: string;
  startAt: Date;
  endAt: Date;
  latitude: number;
  longitude: number;
};

export type SchedulingInspector = {
  id: string;
  fullName: string;
  assignedZoneIds: string[];
  baseLatitude: number;
  baseLongitude: number;
  capabilities: string[];
  maxDailyAppointments: number;
  workingWindows: SchedulingWindow[];
  existingAppointments: SchedulingAppointment[];
};

export type SchedulingRequest = {
  id: string;
  confirmationNumber: string;
  fullName: string;
  neighborhood: string;
  neighborhoodZoneId: string;
  ownerInspectorId: string | null;
  urgency: Urgency;
  priorityScore: number;
  createdAt: Date;
  latitude: number;
  longitude: number;
  estimatedInspectionMinutes: number;
  requiredCapabilities: string[];
  availabilityPreference: AvailabilityPreference;
  availabilityWindows: SchedulingWindow[];
  adjusterAppointmentAt: Date | null;
  essentialInformationComplete: boolean;
};

export type SchedulingRecommendation = {
  requestId: string;
  inspectorId: string | null;
  inspectorName: string | null;
  startAt: Date | null;
  endAt: Date | null;
  incrementalMiles: number | null;
  explanation: string;
  exceptionReason: string | null;
};

export type SchedulingContext = {
  now: Date;
  timezone: string;
  travelBufferMinutes: number;
  requests: SchedulingRequest[];
  inspectors: SchedulingInspector[];
};
