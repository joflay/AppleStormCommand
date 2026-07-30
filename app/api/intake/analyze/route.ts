import { NextResponse } from "next/server";

import { intakeSubmissionSchema } from "@/lib/domain/schemas";
import { analyzeStormIntake } from "@/lib/openai/intake-analysis";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const submission = intakeSubmissionSchema.parse(await request.json());
    const result = await analyzeStormIntake(submission);

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Storm-intake analysis failed", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The intake could not be analyzed.",
      },
      {
        status: 422,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
