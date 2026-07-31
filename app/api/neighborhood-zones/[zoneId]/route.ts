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
  owner_inspector_id: string | null;
  owner_inspector_name: string | null;
  owner_inspector_initials: string | null;
  owner_inspector_color: string | null;
  coverage_count: number;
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
        WITH updated_zone AS (
          UPDATE ${schema}.neighborhood_zones
          SET vertices = $2::jsonb, updated_at = now()
          WHERE id = $1
            AND active = true
          RETURNING id, name, vertices, accent_color, updated_at
        )
        SELECT
          zone.id,
          zone.name,
          zone.vertices,
          zone.accent_color,
          zone.updated_at,
          owner.id AS owner_inspector_id,
          owner.full_name AS owner_inspector_name,
          owner.initials AS owner_inspector_initials,
          owner.accent_color AS owner_inspector_color,
          count(coverage.inspector_id)::integer AS coverage_count
        FROM updated_zone AS zone
        LEFT JOIN ${schema}.inspector_zone_assignments AS coverage
          ON coverage.neighborhood_zone_id = zone.id
        LEFT JOIN LATERAL (
          SELECT
            inspector.id,
            inspector.full_name,
            inspector.initials,
            inspector.accent_color
          FROM ${schema}.inspector_zone_assignments AS ownership
          INNER JOIN ${schema}.inspectors AS inspector
            ON inspector.id = ownership.inspector_id
           AND inspector.active = true
          WHERE ownership.neighborhood_zone_id = zone.id
            AND ownership.is_primary = true
          LIMIT 1
        ) AS owner ON true
        GROUP BY
          zone.id,
          zone.name,
          zone.vertices,
          zone.accent_color,
          zone.updated_at,
          owner.id,
          owner.full_name,
          owner.initials,
          owner.accent_color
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
      owner:
        zone.owner_inspector_id &&
        zone.owner_inspector_name &&
        zone.owner_inspector_initials &&
        zone.owner_inspector_color
          ? {
              inspectorId: zone.owner_inspector_id,
              inspectorName: zone.owner_inspector_name,
              inspectorInitials: zone.owner_inspector_initials,
              inspectorColor: zone.owner_inspector_color,
            }
          : null,
      coverageCount: zone.coverage_count,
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
