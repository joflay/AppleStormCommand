import { NextResponse } from "next/server";

import { queryDatabase } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PhotoRow = {
  content_type: string;
  content: Buffer;
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ photoId: string }> },
): Promise<Response> {
  const { photoId } = await context.params;
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const [photo] = await queryDatabase<PhotoRow>(
    `
      SELECT content_type, content
      FROM ${schema}.request_photos
      WHERE id = $1
      LIMIT 1
    `,
    [photoId],
  );

  if (!photo) {
    return NextResponse.json(
      { error: "Photo not found." },
      { status: 404 },
    );
  }

  return new Response(new Uint8Array(photo.content), {
    headers: {
      "Content-Type": photo.content_type,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
