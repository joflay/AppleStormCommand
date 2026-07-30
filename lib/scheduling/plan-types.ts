export type ResponsePlanMetrics = {
  unscheduledBefore: number;
  unscheduledAfterApproval: number;
  highPriorityScheduled: number;
  averageInspectionsPerInspector: number;
  approximateTravelMiles: number;
  averageProjectedHoursToInspection: number;
  projectedInspectorUtilizationPercent: number;
  requestsRequiringAdditionalInformation: number;
};

export type DraftPlanRecommendation = {
  id: string;
  requestId: string;
  confirmationNumber: string;
  customerName: string;
  neighborhood: string;
  urgency: "high" | "standard" | "low";
  inspectorId: string | null;
  inspectorName: string | null;
  startAt: string | null;
  endAt: string | null;
  incrementalMiles: number | null;
  explanation: string;
  exceptionReason: string | null;
  status: "recommended" | "approved" | "exception";
  isOverridden: boolean;
};

export type DraftResponsePlan = {
  id: string;
  generatedAt: string;
  status: "draft";
  metrics: ResponsePlanMetrics;
  recommendations: DraftPlanRecommendation[];
  notice: string;
};
