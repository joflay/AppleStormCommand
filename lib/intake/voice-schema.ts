import { z } from "zod";

import {
  claimStatusSchema,
  communicationPreferenceSchema,
  propertyTypeSchema,
  triStateSchema,
} from "@/lib/domain/schemas";

const voiceAvailabilityWindowSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  label: z.string().min(1).max(120),
});

export const voiceIntakePatchSchema = z.object({
  fullName: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  streetAddress: z.string().nullable(),
  city: z.enum(["Pearland", "Manvel"]).nullable(),
  zipCode: z.string().nullable(),
  propertyType: propertyTypeSchema.nullable(),
  stormDate: z.string().nullable(),
  description: z.string().nullable(),
  activeInteriorWaterIntrusion: triStateSchema.nullable(),
  missingOrDisplacedShingles: triStateSchema.nullable(),
  treeOrStructuralImpact: triStateSchema.nullable(),
  temporaryProtectionInstalled: triStateSchema.nullable(),
  availabilityWindows: z.array(voiceAvailabilityWindowSchema).nullable(),
  insuranceCarrier: z.string().nullable(),
  claimStatus: claimStatusSchema.nullable(),
  claimNumber: z.string().nullable(),
  adjusterAppointmentLocal: z.string().nullable(),
  preferredCommunication: communicationPreferenceSchema.nullable(),
});

export type VoiceIntakePatch = z.infer<typeof voiceIntakePatchSchema>;
export type VoiceAvailabilityWindow = z.infer<
  typeof voiceAvailabilityWindowSchema
>;
