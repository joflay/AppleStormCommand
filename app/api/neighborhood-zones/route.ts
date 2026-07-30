import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";
import {
  neighborhoodZoneNameSchema,
  neighborhoodZoneVerticesSchema,
} from "@/lib/domain/schemas";
import {
  createNeighborhoodZone,
  DuplicateNeighborhoodZoneError,
} from "@/lib/neighborhood-zones/create-zone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: neighborhoodZoneNameSchema,
  vertices: neighborhoodZoneVerticesSchema,
});

function databaseErrorCode(error: unknown): string | null {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }

  return null;
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const input = createSchema.parse(await request.json());
    const zone = await withTransaction((client) =>
      createNeighborhoodZone(client, input),
    );

    revalidatePath("/dashboard");

    return NextResponse.json(zone, { status: 201 });
  } catch (error) {
    console.error("Unable to create neighborhood zone", error);

    if (
      error instanceof DuplicateNeighborhoodZoneError ||
      databaseErrorCode(error) === "23505"
    ) {
      return NextResponse.json(
        {
          error:
            "An active neighborhood zone with this name already exists.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? (error.issues[0]?.message ??
              "The neighborhood zone is invalid.")
            : error instanceof Error
              ? error.message
              : "The neighborhood zone could not be created.",
      },
      { status: 422 },
    );
  }
}
