import { NextResponse } from "next/server";

import { withTransaction } from "@/lib/db/pool";
import { createDraftResponsePlan } from "@/lib/scheduling/create-draft-plan";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(): Promise<NextResponse> {
  try {
    const plan = await withTransaction((client) =>
      createDraftResponsePlan(client),
    );

    return NextResponse.json(plan, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Unable to generate response-plan recommendations", error);

    return NextResponse.json(
      {
        error:
          "The response plan could not be generated. No assignments or request statuses were changed.",
      },
      { status: 500 },
    );
  }
}
