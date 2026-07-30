import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { queryDatabase } from "@/lib/db/pool";
import { neighborhoodZoneVerticesSchema } from "@/lib/domain/schemas";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  vertices: neighborhoodZoneVerticesSchema,
});

type UpdatedZoneRow = {
  id: string;
  name: string;
  vertices: unknown;
  accent_color: string;
  updated_at: Date;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ zoneId: string }> },
): Promise<NextResponse> {
  try {
    const { zoneId } = await context.params;
    const parsedZoneId = z.uuid().parse(zoneId);
    const input = updateSchema.parse(await request.json());
    const schema = quotePostgresIdentifier(
      getDatabaseEnvironment().DB_SCHEMA,
    );
    const [zone] = await queryDatabase<UpdatedZoneRow>(
      `
        UPDATE ${schema}.neighborhood_zones
        SET vertices = $2::jsonb, updated_at = now()
        WHERE id = $1
          AND active = true
        RETURNING id, name, vertices, accent_color, updated_at
      `,
      [parsedZoneId, JSON.stringify(input.vertices)],
    );

    if (!zone) {
      return NextResponse.json(
        { error: "Neighborhood zone not found." },
        { status: 404 },
      );
    }

    revalidatePath("/dashboard");

    return NextResponse.json({
      id: zone.id,
      name: zone.name,
      vertices: neighborhoodZoneVerticesSchema.parse(zone.vertices),
      accentColor: zone.accent_color,
      updatedAt: zone.updated_at.toISOString(),
    });
  } catch (error) {
    console.error("Unable to update neighborhood zone", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The neighborhood zone could not be updated.",
      },
      { status: 422 },
    );
  }
}
