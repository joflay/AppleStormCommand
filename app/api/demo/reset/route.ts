import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  insertSeedScenario,
  truncateDemoScenario,
} from "@/lib/db/seed";
import { withTransaction } from "@/lib/db/pool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse> {
  try {
    const result = await withTransaction(async (client) => {
      await truncateDemoScenario(client);
      return insertSeedScenario(client, new Date());
    });

    revalidatePath("/");
    revalidatePath("/dashboard");

    return NextResponse.json(
      {
        reset: true,
        requestCount: result.requestCount,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Demo reset failed", error);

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
