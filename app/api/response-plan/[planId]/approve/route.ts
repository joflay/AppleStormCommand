import { NextResponse } from "next/server";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";
import { approveDraftPlan } from "@/lib/scheduling/approve-plan";
import { sendCustomerAppointmentScheduled } from "@/lib/customer/customer-email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const approvalBodySchema = z.object({
  recommendationId: z.uuid().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ planId: string }> },
): Promise<NextResponse> {
  try {
    const { planId } = await context.params;
    const parsedPlanId = z.uuid().parse(planId);
    const body = approvalBodySchema.parse(await request.json());
    const result = await withTransaction((client) =>
      approveDraftPlan({
        client,
        planId: parsedPlanId,
        recommendationId: body.recommendationId,
      }),
    );
    const customerEmails = await Promise.all(
      result.appointments.map((appointment) =>
        sendCustomerAppointmentScheduled(appointment),
      ),
    );

    return NextResponse.json({ ...result, customerEmails }, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The recommendation could not be approved.",
      },
      { status: 400 },
    );
  }
}
