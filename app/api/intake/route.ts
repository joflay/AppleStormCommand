import { NextResponse } from "next/server";

import { intakeSubmissionSchema } from "@/lib/domain/schemas";
import {
  createStormRequest,
  type ValidatedPhoto,
} from "@/lib/intake/create-request";
import {
  ACCEPTED_PHOTO_TYPES,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_COUNT,
} from "@/lib/intake/photo-policy";
import { analyzeStormIntake } from "@/lib/openai/intake-analysis";
import { sendCustomerBookingConfirmation } from "@/lib/customer/customer-email";

export const runtime = "nodejs";

function normalizeFileName(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 240);
}

async function validatePhotos(formData: FormData): Promise<ValidatedPhoto[]> {
  const entries = formData
    .getAll("photos")
    .filter((entry): entry is File => typeof entry !== "string");

  if (entries.length > MAX_PHOTO_COUNT) {
    throw new Error(`Upload no more than ${MAX_PHOTO_COUNT} photos.`);
  }

  return Promise.all(
    entries.map(async (file) => {
      if (
        !ACCEPTED_PHOTO_TYPES.includes(
          file.type as (typeof ACCEPTED_PHOTO_TYPES)[number],
        )
      ) {
        throw new Error(
          "Photos must be JPEG, PNG, or WebP files.",
        );
      }

      if (file.size < 1 || file.size > MAX_PHOTO_BYTES) {
        throw new Error("Each photo must be between 1 byte and 5 MB.");
      }

      return {
        fileName: normalizeFileName(file.name || "storm-photo"),
        contentType:
          file.type as (typeof ACCEPTED_PHOTO_TYPES)[number],
        bytes: Buffer.from(await file.arrayBuffer()),
      };
    }),
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const formData = await request.formData();
    const serializedSubmission = formData.get("submission");

    if (typeof serializedSubmission !== "string") {
      throw new Error("The intake submission payload is missing.");
    }

    const submission = intakeSubmissionSchema.parse(
      JSON.parse(serializedSubmission),
    );
    const photos = await validatePhotos(formData);
    const { analysis, model } = await analyzeStormIntake(submission);
    const created = await createStormRequest({
      submission,
      analysis,
      analysisModel: model,
      photos,
    });
    const email = await sendCustomerBookingConfirmation({
      fullName: submission.fullName,
      email: submission.email,
      confirmationNumber: created.confirmationNumber,
      stage: created.stage,
    });

    return NextResponse.json({ ...created, email }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The storm request could not be submitted.",
      },
      {
        status: 422,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
