import { getDatabasePool } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import { approveDraftPlan } from "@/lib/scheduling/approve-plan";
import { createDraftResponsePlan } from "@/lib/scheduling/create-draft-plan";
import { quotePostgresIdentifier } from "@/lib/utils";

async function assignmentCount(schema: string): Promise<number> {
  const result = await getDatabasePool().query<{ count: string }>(
    `SELECT count(*)::text AS count FROM ${schema}.assignments`,
  );

  return Number(result.rows[0]?.count ?? 0);
}

async function smokePlan(): Promise<void> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const pool = getDatabasePool();
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    const assignmentsBefore = await assignmentCount(schema);
    await client.query("BEGIN");
    transactionOpen = true;

    const plan = await createDraftResponsePlan(client, new Date());
    const recommended = plan.recommendations.filter(
      ({ status }) => status === "recommended",
    );
    const exceptions = plan.recommendations.filter(
      ({ status }) => status === "exception",
    );

    if (recommended.length === 0) {
      throw new Error("The SQL-backed planner produced no recommendations.");
    }

    const assignmentsAfterGenerationResult = await client.query<{
      count: string;
    }>(`SELECT count(*)::text AS count FROM ${schema}.assignments`);
    const assignmentsAfterGeneration = Number(
      assignmentsAfterGenerationResult.rows[0]?.count ?? 0,
    );

    if (assignmentsAfterGeneration !== assignmentsBefore) {
      throw new Error(
        "Draft generation changed the assignment count before approval.",
      );
    }

    const approvalTarget = recommended[0]!;
    const approval = await approveDraftPlan({
      client,
      planId: plan.id,
      recommendationId: approvalTarget.id,
      managerName: "Transactional Smoke Test",
    });
    const assignmentsAfterApprovalResult = await client.query<{
      count: string;
    }>(`SELECT count(*)::text AS count FROM ${schema}.assignments`);
    const assignmentsAfterApproval = Number(
      assignmentsAfterApprovalResult.rows[0]?.count ?? 0,
    );

    if (
      approval.approvedCount !== 1 ||
      assignmentsAfterApproval !== assignmentsBefore + 1
    ) {
      throw new Error(
        "Explicit approval did not create exactly one assignment.",
      );
    }

    await client.query("ROLLBACK");
    transactionOpen = false;

    console.log(
      JSON.stringify(
        {
          planRecommendations: recommended.length,
          planExceptions: exceptions.length,
          assignmentsBefore,
          assignmentsAfterDraftGeneration:
            assignmentsAfterGeneration,
          assignmentsAfterExplicitApproval:
            assignmentsAfterApproval,
          rolledBack: true,
        },
        null,
        2,
      ),
    );
  } finally {
    if (transactionOpen) {
      await client.query("ROLLBACK");
    }
    client.release();
    await pool.end();
  }
}

smokePlan().catch((error: unknown) => {
  console.error("Response-plan smoke test failed.");
  console.error(error);
  process.exitCode = 1;
});
