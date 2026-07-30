import { createHash } from "node:crypto";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";

import {
  intakeAnalysisSchema,
  type IntakeAnalysis,
  type IntakeSubmission,
} from "@/lib/domain/schemas";
import { getOpenAIEnvironment } from "@/lib/env";

const INTAKE_ANALYSIS_INSTRUCTIONS = `
You provide preliminary storm-intake decision support for Apple Storm Command,
a synthetic case-study prototype serving Pearland, Texas ZIP codes 77581 and
77584 plus the Pomona area of Manvel, Texas ZIP code 77578. Convert the supplied
text-only intake facts into the required structured output.

Priority classification:
- Use high urgency for time-sensitive conditions, including active leaks,
  collapse reports, roof or tree penetration, severe structural instability,
  a sagging ceiling, water touching electrical systems, exposed live wiring,
  gas odor or leak, fire, injury, entrapment, or a water-main rupture.
- Every high-urgency request remains eligible for a contractor inspection
  recommendation; there is no separate emergency-review or safety-hold state.
- Use standard for visible storm damage without active escalation and low only
  for minor, stable conditions such as cosmetic fence damage.
- Put specific reported hazards in safetySignals and repeat the relevant
  observations in the inspector brief so the contractor can make their own
  site-safety assessment.

Operational rules:
- This is not a roof diagnosis, repair authorization, insurance decision, or
  claim-coverage opinion.
- Never promise claim approval or tell a homeowner to climb onto a roof or enter
  an unsafe area.
- All summaries, briefings, and confirmations must state or clearly convey that
  findings are preliminary and require professional or manager review.
- Use only these capability identifiers:
  residential_inspection, commercial_inspection, multifamily_inspection,
  emergency_tarping_assessment, insurance_documentation.
- Match exactly one property-type inspection capability. Add
  emergency_tarping_assessment when an active leak could require a safe temporary
  protection assessment. Add insurance_documentation when claim documentation
  would be useful.
- Missing information should contain concrete items needed to coordinate a safe
  inspection. Do not invent facts.
- Photos are never supplied to you. Do not claim to have viewed, interpreted, or
  analyzed a photo.
`.trim();

export type OpenAIIntakeAnalysis = {
  analysis: IntakeAnalysis;
  model: string;
};

function buildAnalysisFacts(submission: IntakeSubmission): object {
  return {
    serviceArea: {
      city: submission.city,
      state: "TX",
      zipCode: submission.zipCode.slice(0, 5),
    },
    propertyType: submission.propertyType,
    stormDate: submission.stormDate,
    homeownerDescription: submission.description,
    activeInteriorWaterIntrusion:
      submission.activeInteriorWaterIntrusion,
    missingOrDisplacedShingles:
      submission.missingOrDisplacedShingles,
    treeOrStructuralImpact: submission.treeOrStructuralImpact,
    temporaryProtectionInstalled:
      submission.temporaryProtectionInstalled,
    claimStatus: submission.claimStatus,
    insuranceCarrierProvided: submission.insuranceCarrier.length > 0,
    claimNumberProvided: submission.claimNumber.length > 0,
    adjusterAppointmentScheduled:
      submission.adjusterAppointmentAt !== null,
    inspectionAvailabilityWindowCount:
      submission.availabilityWindows.length,
    preferredCommunication: submission.preferredCommunication,
  };
}

export async function analyzeStormIntake(
  submission: IntakeSubmission,
): Promise<OpenAIIntakeAnalysis> {
  const environment = getOpenAIEnvironment();
  const client = new OpenAI({ apiKey: environment.OPENAI_API_KEY });
  const safetyIdentifier = createHash("sha256")
    .update(`apple-storm-command:${submission.email.toLowerCase()}`)
    .digest("hex");
  const response = await client.responses.parse({
    model: environment.OPENAI_MODEL,
    store: false,
    safety_identifier: safetyIdentifier,
    instructions: INTAKE_ANALYSIS_INSTRUCTIONS,
    input: JSON.stringify(buildAnalysisFacts(submission)),
    text: {
      format: zodTextFormat(intakeAnalysisSchema, "storm_intake_analysis"),
    },
  });

  if (!response.output_parsed) {
    throw new Error(
      "OpenAI returned no validated storm-intake analysis.",
    );
  }

  return {
    analysis: intakeAnalysisSchema.parse(response.output_parsed),
    model: environment.OPENAI_MODEL,
  };
}
