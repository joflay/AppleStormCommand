import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import {
  EmptyInspectorItineraryError,
  InspectorItineraryNotFoundError,
} from "@/lib/itineraries/inspector-itinerary";
import {
  InspectorItineraryDeliveryError,
  sendInspectorItinerary,
} from "@/lib/itineraries/send-inspector-itinerary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deliveryBodySchema = z.object({
  serviceDate: z.iso.date().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ inspectorId: string }> },
): Promise<NextResponse> {
  try {
    const { inspectorId } = await context.params;
    const parsedInspectorId = z.uuid().parse(inspectorId);
    const input = deliveryBodySchema.parse(await request.json());
    const delivery = await sendInspectorItinerary({
      inspectorId: parsedInspectorId,
      serviceDate: input.serviceDate,
    });

    revalidatePath("/dashboard");

    return NextResponse.json(delivery, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const status =
      error instanceof InspectorItineraryNotFoundError
        ? 404
        : error instanceof EmptyInspectorItineraryError
          ? 409
          : error instanceof InspectorItineraryDeliveryError
            ? 502
            : error instanceof z.ZodError
              ? 422
              : 500;
    const message =
      error instanceof InspectorItineraryNotFoundError ||
      error instanceof EmptyInspectorItineraryError ||
      error instanceof InspectorItineraryDeliveryError
        ? error.message
        : error instanceof z.ZodError
          ? (error.issues[0]?.message ??
            "The itinerary request is invalid.")
          : "The contractor itinerary could not be sent.";

    console.error("Unable to send contractor itinerary", {
      name: error instanceof Error ? error.name : "UnknownError",
      message:
        error instanceof Error
          ? error.message
          : "Unknown itinerary delivery error",
    });

    return NextResponse.json(
      { error: message },
      {
        status,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
