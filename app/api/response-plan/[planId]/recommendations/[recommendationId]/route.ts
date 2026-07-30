import { NextResponse } from "next/server";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";
import { updateDraftRecommendation } from "@/lib/scheduling/update-recommendation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const overrideSchema = z.union([
  z.object({
    restore: z.literal(true),
  }),
  z.object({
    inspectorId: z.uuid(),
    startAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
    restore: z.literal(false).optional(),
  }),
]);

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ planId: string; recommendationId: string }>;
  },
): Promise<NextResponse> {
  try {
    const { planId, recommendationId } = await context.params;
    const parsedPlanId = z.uuid().parse(planId);
    const parsedRecommendationId = z.uuid().parse(recommendationId);
    const body = overrideSchema.parse(await request.json());
    const result = await withTransaction((client) =>
      updateDraftRecommendation({
        client,
        planId: parsedPlanId,
        recommendationId: parsedRecommendationId,
        restore: body.restore ?? false,
        inspectorId: "inspectorId" in body ? body.inspectorId : undefined,
        startAt: "startAt" in body ? body.startAt : undefined,
      }),
    );

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Unable to update draft recommendation", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The draft recommendation could not be updated.",
      },
      { status: 400 },
    );
  }
}
