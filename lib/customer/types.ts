import { z } from "zod";

import type {
  ClaimStatus,
  IntakeAnalysis,
  RequestStage,
  Urgency,
} from "@/lib/domain/schemas";

const confirmationNumberPattern = /^ASC-[A-Z0-9-]{2,56}$/;

export const customerRequestLookupSchema = z.object({
  confirmationNumber: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(
      z
        .string()
        .regex(
          confirmationNumberPattern,
          "Enter the confirmation number from your storm-request receipt.",
        ),
    ),
  email: z
    .string()
    .trim()
    .transform((value) => value.toLowerCase())
    .pipe(z.email("Enter the email address used for your storm request.")),
});

export type CustomerRequestLookup = z.infer<
  typeof customerRequestLookupSchema
>;

export type CustomerAvailabilityWindow = {
  id: string;
  startAt: string;
  endAt: string;
  label: string;
};

export type CustomerAppointment = {
  inspectorName: string;
  startAt: string;
  endAt: string;
  status: "approved" | "overridden" | "completed";
};

export type CustomerRequestStatus = {
  confirmationNumber: string;
  homeownerFirstName: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  neighborhood: string;
  preferredCommunication: "phone" | "text" | "email";
  claimStatus: ClaimStatus;
  stage: RequestStage;
  priorityScore: number;
  createdAt: string;
  updatedAt: string;
  analysis: Pick<
    IntakeAnalysis,
    | "summary"
    | "detectedIssues"
    | "activeLeak"
    | "urgency"
    | "urgencyReasons"
    | "recommendedNextAction"
    | "missingInformation"
    | "followUpQuestions"
    | "customerConfirmation"
  >;
  availabilityWindows: CustomerAvailabilityWindow[];
  appointment: CustomerAppointment | null;
};

export type CustomerPriorityPresentation = {
  label: string;
  description: string;
  tone: "urgent" | "standard" | "routine";
};

export function getCustomerPriorityPresentation(
  urgency: Urgency,
): CustomerPriorityPresentation {
  switch (urgency) {
    case "high":
      return {
        label: "High priority",
        description:
          "Reported conditions may need a faster operations review and scheduling response.",
        tone: "urgent",
      };
    case "standard":
      return {
        label: "Standard priority",
        description:
          "Your report is in the inspection queue and will be reviewed with nearby demand and availability.",
        tone: "standard",
      };
    case "low":
      return {
        label: "Routine priority",
        description:
          "Reported conditions appear stable based on the intake and remain subject to professional review.",
        tone: "routine",
      };
  }
}

export type CustomerProgressStep = {
  id: "received" | "review" | "inspection" | "next";
  title: string;
  detail: string;
  state: "complete" | "active" | "upcoming";
};

export function getCustomerProgressSteps(input: {
  stage: RequestStage;
  hasAppointment: boolean;
}): CustomerProgressStep[] {
  const received: CustomerProgressStep = {
    id: "received",
    title: "Request received",
    detail: "We recorded your storm report and the details you shared.",
    state: "complete",
  };
  const reviewed: CustomerProgressStep = {
    id: "review",
    title: "Priority review",
    detail:
      "Operations is reviewing the report, location, available inspection windows, and current storm demand.",
    state: "active",
  };
  const inspection: CustomerProgressStep = {
    id: "inspection",
    title: "Professional inspection",
    detail:
      "A manager-approved appointment will appear here once it is scheduled.",
    state: "upcoming",
  };
  const next: CustomerProgressStep = {
    id: "next",
    title: "Next steps",
    detail:
      "After the inspection, the team can coordinate any appropriate follow-up.",
    state: "upcoming",
  };

  if (input.stage === "additional_information_needed") {
    return [
      received,
      {
        ...reviewed,
        title: "More information needed",
        detail:
          "A team member will follow up using your preferred contact method before scheduling can continue.",
      },
      inspection,
      next,
    ];
  }

  if (input.stage === "inspection_completed") {
    return [
      received,
      { ...reviewed, state: "complete" },
      {
        ...inspection,
        title: "Inspection completed",
        detail:
          "The inspection is complete and the team is preparing the appropriate follow-up.",
        state: "complete",
      },
      { ...next, state: "active" },
    ];
  }

  if (
    [
      "adjuster_coordination",
      "scope_or_coverage_pending",
      "repair_ready_to_schedule",
      "repair_scheduled",
      "completed",
    ].includes(input.stage)
  ) {
    const completed = input.stage === "completed";

    return [
      received,
      { ...reviewed, state: "complete" },
      { ...inspection, title: "Inspection completed", state: "complete" },
      {
        ...next,
        title: completed ? "Request completed" : "Follow-up coordination",
        detail: completed
          ? "This request has been marked complete."
          : "The team is coordinating the next appropriate step for your request.",
        state: completed ? "complete" : "active",
      },
    ];
  }

  if (input.hasAppointment || input.stage === "inspection_scheduled") {
    return [
      received,
      { ...reviewed, state: "complete" },
      {
        ...inspection,
        title: "Inspection scheduled",
        detail:
          "Your manager-approved inspection time is shown in the appointment card.",
        state: "active",
      },
      next,
    ];
  }

  return [received, reviewed, inspection, next];
}
