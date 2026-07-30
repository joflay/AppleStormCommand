import { NextResponse } from "next/server";
import { z } from "zod";

import { updateRequestInformationReadiness } from "@/lib/requests/review-actions";

export const runtime = "nodejs";

const inputSchema = z.object({
  action: z.enum(["require_information", "mark_complete"]),
  note: z.string().trim().min(5).max(500),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ requestId: string }> },
): Promise<NextResponse> {
  try {
    const { requestId } = await context.params;
    const input = inputSchema.parse(await request.json());
    await updateRequestInformationReadiness({
      requestId,
      action: input.action,
      note: input.note,
    });

    return NextResponse.json({
      essentialInformationComplete: input.action === "mark_complete",
      stage:
        input.action === "mark_complete"
          ? "intake_received"
          : "additional_information_needed",
    });
  } catch (error) {
    console.error("Unable to update information review", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The information review could not be updated.",
      },
      { status: 422 },
    );
  }
}
