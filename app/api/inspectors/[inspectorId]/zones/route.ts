import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";
import { updateInspectorZoneCoverage } from "@/lib/inspectors/update-zone-coverage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateCoverageSchema = z.object({
  zoneIds: z
    .array(z.uuid())
    .max(100)
    .refine((zoneIds) => new Set(zoneIds).size === zoneIds.length, {
      message: "Neighborhood zones cannot be selected more than once.",
    }),
  primaryZoneIds: z
    .array(z.uuid())
    .max(100)
    .refine(
      (zoneIds) => new Set(zoneIds).size === zoneIds.length,
      {
        message: "Primary neighborhood zones cannot be repeated.",
      },
    )
    .optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ inspectorId: string }> },
): Promise<NextResponse> {
  try {
    const { inspectorId } = await context.params;
    const parsedInspectorId = z.uuid().parse(inspectorId);
    const input = updateCoverageSchema.parse(await request.json());
    const coverage = await withTransaction((client) =>
      updateInspectorZoneCoverage(client, {
        inspectorId: parsedInspectorId,
        zoneIds: input.zoneIds,
        primaryZoneIds: input.primaryZoneIds,
      }),
    );

    revalidatePath("/dashboard");

    return NextResponse.json(coverage, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Unable to update inspector zone coverage", error);

    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? (error.issues[0]?.message ??
              "The zone coverage selection is invalid.")
            : error instanceof Error
              ? error.message
              : "Inspector zone coverage could not be updated.",
      },
      {
        status: 422,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
