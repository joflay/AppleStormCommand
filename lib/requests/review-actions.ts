import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { withTransaction } from "@/lib/db/pool";
import {
  intakeAnalysisSchema,
  type RequestStage,
} from "@/lib/domain/schemas";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

const MANAGER_NAME = "Storm Desk Manager";

type RequestReviewRow = {
  id: string;
  stage: RequestStage;
  essential_information_complete: boolean;
};

type CurrentAnalysisRow = {
  id: string;
  validated_payload: unknown;
};

function normalizedNote(note: string): string {
  const value = note.trim();

  if (value.length < 5 || value.length > 500) {
    throw new Error(
      "A manager note between 5 and 500 characters is required.",
    );
  }

  return value;
}

export async function updateRequestInformationReadiness(input: {
  requestId: string;
  action: "require_information" | "mark_complete";
  note: string;
}): Promise<void> {
  const note = normalizedNote(input.note);
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );

  await withTransaction(async (client) => {
    const requestResult = await client.query<RequestReviewRow>(
      `
        SELECT
          id, stage, essential_information_complete
        FROM ${schema}.storm_requests
        WHERE id = $1
        FOR UPDATE
      `,
      [input.requestId],
    );
    const request = requestResult.rows[0];

    if (!request) {
      throw new Error("The request does not exist.");
    }

    if (input.action === "require_information") {
      const assignmentResult = await client.query<{ id: string }>(
        `
          SELECT id
          FROM ${schema}.assignments
          WHERE request_id = $1
            AND status IN ('approved', 'overridden')
          LIMIT 1
        `,
        [input.requestId],
      );

      if (assignmentResult.rowCount) {
        throw new Error(
          "An actively assigned request cannot be moved back to information review.",
        );
      }
    }

    const analysisResult = await client.query<CurrentAnalysisRow>(
      `
        SELECT id, validated_payload
        FROM ${schema}.request_analyses
        WHERE request_id = $1
          AND is_current = true
        FOR UPDATE
      `,
      [input.requestId],
    );
    const currentAnalysisRow = analysisResult.rows[0];

    if (!currentAnalysisRow) {
      throw new Error("The request has no current intake analysis.");
    }

    const current = intakeAnalysisSchema.parse(
      currentAnalysisRow.validated_payload,
    );
    const requiringInformation = input.action === "require_information";
    const nextAnalysis = intakeAnalysisSchema.parse({
      ...current,
      missingInformation: requiringInformation
        ? [...new Set([...current.missingInformation, note])]
        : [],
      followUpQuestions: requiringInformation
        ? [
            ...new Set([
              ...current.followUpQuestions,
              `Manager follow-up: ${note}`,
            ]),
          ]
        : [],
      recommendedNextAction: requiringInformation
        ? "request_more_information"
        : current.urgency === "high"
          ? "priority_inspection"
          : "standard_inspection",
    });
    const nextStage: RequestStage = requiringInformation
      ? "additional_information_needed"
      : request.stage === "additional_information_needed"
        ? "intake_received"
        : request.stage;

    await client.query(
      `
        UPDATE ${schema}.request_analyses
        SET is_current = false
        WHERE id = $1
      `,
      [currentAnalysisRow.id],
    );
    await client.query(
      `
        INSERT INTO ${schema}.request_analyses (
          id, request_id, source, model, summary, urgency, active_leak,
          recommended_next_action, estimated_inspection_minutes,
          required_capabilities, missing_information, validated_payload,
          confidence, is_current
        )
        VALUES (
          $1, $2, 'manual', 'manager-review', $3, $4, $5,
          $6, $7, $8, $9, $10, $11, true
        )
      `,
      [
        randomUUID(),
        input.requestId,
        nextAnalysis.summary,
        nextAnalysis.urgency,
        nextAnalysis.activeLeak,
        nextAnalysis.recommendedNextAction,
        nextAnalysis.estimatedInspectionMinutes,
        nextAnalysis.requiredCapabilities,
        nextAnalysis.missingInformation,
        JSON.stringify(nextAnalysis),
        nextAnalysis.confidence,
      ],
    );
    await client.query(
      `
        UPDATE ${schema}.storm_requests
        SET
          stage = $2,
          essential_information_complete = $3,
          updated_at = now()
        WHERE id = $1
      `,
      [input.requestId, nextStage, !requiringInformation],
    );
    await client.query(
      `
        INSERT INTO ${schema}.activity_events (
          id, request_id, event_type, title, detail, actor_name,
          metadata, occurred_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, now())
      `,
      [
        randomUUID(),
        input.requestId,
        requiringInformation
          ? "additional_information_requested"
          : "information_review_completed",
        requiringInformation
          ? "Additional information required"
          : "Information review completed",
        note,
        MANAGER_NAME,
        JSON.stringify({ action: input.action }),
      ],
    );
  });

  revalidatePath("/dashboard");
}
