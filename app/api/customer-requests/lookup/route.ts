import { NextResponse } from "next/server";
import { z } from "zod";

import { getCustomerRequestStatus } from "@/lib/customer/get-customer-request";
import { customerRequestLookupSchema } from "@/lib/customer/types";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const input = customerRequestLookupSchema.parse(await request.json());
    const status = await getCustomerRequestStatus(input);

    if (!status) {
      return NextResponse.json(
        {
          error:
            "We could not find a storm request matching that confirmation number and email address.",
        },
        {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    return NextResponse.json(status, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Unable to look up customer storm request", error);

    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? error.issues[0]?.message ?? "Enter your request details and try again."
            : "Your storm request could not be looked up. Please try again.",
      },
      {
        status: 422,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
