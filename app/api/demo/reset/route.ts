import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { resetDemoSchedulingState } from "@/lib/db/seed";
import { withTransaction } from "@/lib/db/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse> {
  try {
    const result = await withTransaction(async (client) => {
      return resetDemoSchedulingState(client);
    });

    revalidatePath("/");
    revalidatePath("/dashboard");

    return NextResponse.json(
      {
        reset: true,
        requestCount: result.requestCount,
        clearedRequestCount: result.clearedRequestCount,
        clearedAssignmentCount: result.clearedAssignmentCount,
        clearedPlanCount: result.clearedPlanCount,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: "Demo reset could not be completed.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
