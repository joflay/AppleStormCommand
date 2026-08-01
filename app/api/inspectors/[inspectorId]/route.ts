import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { withTransaction } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateInspectorSchema = z.object({
  email: z.email().max(254),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ inspectorId: string }> },
): Promise<NextResponse> {
  try {
    const { inspectorId } = await context.params;
    const parsedInspectorId = z.uuid().parse(inspectorId);
    const input = updateInspectorSchema.parse(await request.json());
    const environment = getDatabaseEnvironment();
    const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
    const result = await withTransaction((client) =>
      client.query<{ id: string; email: string }>(
        `
          UPDATE ${schema}.inspectors
          SET email = $2, updated_at = now()
          WHERE id = $1
            AND active = true
          RETURNING id, email
        `,
        [parsedInspectorId, input.email.trim()],
      ),
    );
    const inspector = result.rows[0];

    if (!inspector) {
      throw new Error("The selected inspector is not active.");
    }

    revalidatePath("/dashboard");
    return NextResponse.json(
      { inspectorId: inspector.id, email: inspector.email },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? (error.issues[0]?.message ?? "The inspector email is invalid.")
            : error instanceof Error
              ? error.message
              : "Inspector email could not be updated.",
      },
      { status: 422 },
    );
  }
}
