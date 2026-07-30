import { z } from "zod";

import { PEARLAND_SERVICE_AREA } from "@/lib/domain/service-area";

export const propertyTypeSchema = z.enum([
  "residential",
  "multifamily",
  "commercial",
]);

export const triStateSchema = z.enum(["yes", "no", "unsure"]);

export const claimStatusSchema = z.enum([
  "not_opened",
  "opened",
  "adjuster_visit_scheduled",
  "coverage_decision_pending",
  "approved",
]);

export const communicationPreferenceSchema = z.enum(["phone", "text", "email"]);

export const urgencySchema = z.enum([
  "high",
  "standard",
  "low",
]);

export const recommendedActionSchema = z.enum([
  "emergency_tarping_review",
  "priority_inspection",
  "standard_inspection",
  "request_more_information",
]);

export const inspectorCapabilitySchema = z.enum([
  "residential_inspection",
  "commercial_inspection",
  "multifamily_inspection",
  "emergency_tarping_assessment",
  "insurance_documentation",
]);

export const requestStageSchema = z.enum([
  "intake_received",
  "additional_information_needed",
  "inspection_scheduled",
  "inspection_completed",
  "adjuster_coordination",
  "scope_or_coverage_pending",
  "repair_ready_to_schedule",
  "repair_scheduled",
  "completed",
]);

export const assignmentStatusSchema = z.enum([
  "recommended",
  "approved",
  "overridden",
  "completed",
  "cancelled",
]);

export const neighborhoodZoneNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(80);

export const neighborhoodZoneVertexSchema = z.object({
  latitude: z
    .number()
    .min(PEARLAND_SERVICE_AREA.neighborhoodZoneBounds.south)
    .max(PEARLAND_SERVICE_AREA.neighborhoodZoneBounds.north),
  longitude: z
    .number()
    .min(PEARLAND_SERVICE_AREA.neighborhoodZoneBounds.west)
    .max(PEARLAND_SERVICE_AREA.neighborhoodZoneBounds.east),
});

export const neighborhoodZoneVerticesSchema = z
  .array(neighborhoodZoneVertexSchema)
  .min(3)
  .max(24)
  .superRefine((vertices, context) => {
    const signedDoubleArea = vertices.reduce((area, vertex, index) => {
      const next = vertices[(index + 1) % vertices.length]!;
      return (
        area +
        vertex.longitude * next.latitude -
        next.longitude * vertex.latitude
      );
    }, 0);

    if (Math.abs(signedDoubleArea) < 0.000_001) {
      context.addIssue({
        code: "custom",
        message: "Neighborhood zone vertices must form a usable polygon",
      });
    }
  });

export const intakeAnalysisSchema = z.object({
  summary: z.string().min(1),
  detectedIssues: z.array(z.string().min(1)),
  activeLeak: z.boolean().nullable(),
  visibleExteriorDamage: z.array(z.string().min(1)),
  safetySignals: z.array(z.string().min(1)),
  urgency: urgencySchema,
  urgencyReasons: z.array(z.string().min(1)),
  recommendedNextAction: recommendedActionSchema,
  estimatedInspectionMinutes: z.number().int().min(15).max(240),
  requiredCapabilities: z.array(inspectorCapabilitySchema),
  missingInformation: z.array(z.string().min(1)),
  followUpQuestions: z.array(z.string().min(1)),
  inspectorBrief: z.string().min(1),
  customerConfirmation: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

export const availabilityWindowInputSchema = z
  .object({
    startAt: z.iso.datetime({ offset: true }),
    endAt: z.iso.datetime({ offset: true }),
    label: z.string().min(1).max(120),
  })
  .refine(
    ({ startAt, endAt }) => new Date(endAt).getTime() > new Date(startAt).getTime(),
    {
      message: "Availability end time must be after its start time",
      path: ["endAt"],
    },
  );

export const intakeSubmissionSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(30),
    email: z.email().max(254),
    streetAddress: z
      .string()
      .trim()
      .min(3)
      .max(160)
      .regex(
        /^\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?(?:\s+1\/2)?\s+\S.+$/,
        "Enter a complete street address beginning with a house number",
      ),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().length(2).transform((value) => value.toUpperCase()),
    zipCode: z.string().trim().regex(/^\d{5}(?:-\d{4})?$/),
    propertyType: propertyTypeSchema,
    stormDate: z.iso.date(),
    description: z.string().trim().min(10).max(5_000),
    activeInteriorWaterIntrusion: triStateSchema,
    missingOrDisplacedShingles: triStateSchema,
    treeOrStructuralImpact: triStateSchema,
    temporaryProtectionInstalled: triStateSchema,
    availabilityWindows: z.array(availabilityWindowInputSchema).min(1).max(8),
    insuranceCarrier: z.string().trim().max(120).default(""),
    claimStatus: claimStatusSchema,
    claimNumber: z.string().trim().max(80).default(""),
    adjusterAppointmentAt: z.iso.datetime({ offset: true }).nullable().default(null),
    preferredCommunication: communicationPreferenceSchema,
  })
  .superRefine((submission, context) => {
    if (
      submission.claimStatus !== "not_opened" &&
      submission.insuranceCarrier.length === 0
    ) {
      context.addIssue({
        code: "custom",
        message: "Insurance carrier is required when a claim has been opened",
        path: ["insuranceCarrier"],
      });
    }

    if (
      submission.claimStatus === "adjuster_visit_scheduled" &&
      !submission.adjusterAppointmentAt
    ) {
      context.addIssue({
        code: "custom",
        message: "Adjuster appointment is required for this claim status",
        path: ["adjusterAppointmentAt"],
      });
    }
  });

export type PropertyType = z.infer<typeof propertyTypeSchema>;
export type ClaimStatus = z.infer<typeof claimStatusSchema>;
export type Urgency = z.infer<typeof urgencySchema>;
export type RequestStage = z.infer<typeof requestStageSchema>;
export type IntakeAnalysis = z.infer<typeof intakeAnalysisSchema>;
export type IntakeSubmission = z.infer<typeof intakeSubmissionSchema>;
export type AvailabilityWindowInput = z.infer<
  typeof availabilityWindowInputSchema
>;
export type InspectorCapability = z.infer<typeof inspectorCapabilitySchema>;
export type NeighborhoodZoneVertex = z.infer<
  typeof neighborhoodZoneVertexSchema
>;
