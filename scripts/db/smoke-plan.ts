import { getDatabasePool } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import { updateInspectorZoneCoverage } from "@/lib/inspectors/update-zone-coverage";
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

    const outsideCoverageResult = await client.query<{ count: string }>(
      `
        SELECT count(*)::text AS count
        FROM ${schema}.plan_recommendations AS recommendation
        INNER JOIN ${schema}.storm_requests AS request
          ON request.id = recommendation.request_id
        INNER JOIN ${schema}.neighborhood_zones AS zone
          ON zone.storm_event_id = request.storm_event_id
         AND zone.name = request.neighborhood
         AND zone.active = true
        WHERE recommendation.plan_run_id = $1
          AND recommendation.status = 'recommended'
          AND NOT EXISTS (
            SELECT 1
            FROM ${schema}.inspector_zone_assignments AS coverage
            WHERE coverage.inspector_id =
                recommendation.selected_inspector_id
              AND coverage.neighborhood_zone_id = zone.id
          )
      `,
      [plan.id],
    );
    const recommendationsOutsideCoverage = Number(
      outsideCoverageResult.rows[0]?.count ?? 0,
    );

    if (recommendationsOutsideCoverage !== 0) {
      throw new Error(
        "The planner recommended an inspector outside assigned zone coverage.",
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

    const coverageTargetResult = await client.query<{
      inspector_id: string;
      zone_ids: string[];
    }>(
      `
        SELECT
          inspector.id AS inspector_id,
          (
            SELECT array_agg(zone.id ORDER BY zone.sort_order)
            FROM ${schema}.neighborhood_zones AS zone
            INNER JOIN ${schema}.storm_events AS event
              ON event.id = zone.storm_event_id
             AND event.status = 'active'
            WHERE zone.active = true
          ) AS zone_ids
        FROM ${schema}.inspectors AS inspector
        WHERE inspector.active = true
        ORDER BY inspector.full_name
        LIMIT 1
      `,
    );
    const coverageTarget = coverageTargetResult.rows[0];

    if (!coverageTarget || coverageTarget.zone_ids.length < 2) {
      throw new Error(
        "The smoke test could not find an inspector and two active zones.",
      );
    }

    const primaryTransferZoneId = coverageTarget.zone_ids[1]!;
    const coverageUpdate = await updateInspectorZoneCoverage(client, {
      inspectorId: coverageTarget.inspector_id,
      zoneIds: coverageTarget.zone_ids.slice(0, 2),
      primaryZoneIds: [primaryTransferZoneId],
      assignedBy: "Transactional Smoke Test",
    });
    const planStatusResult = await client.query<{ status: string }>(
      `SELECT status FROM ${schema}.plan_runs WHERE id = $1`,
      [plan.id],
    );

    if (
      coverageUpdate.zoneIds.length !== 2 ||
      !coverageUpdate.primaryZoneIds.includes(primaryTransferZoneId) ||
      coverageUpdate.zoneOwners.find(
        ({ zoneId }) => zoneId === primaryTransferZoneId,
      )?.inspectorId !== coverageTarget.inspector_id ||
      coverageUpdate.supersededDraftCount !== 1 ||
      planStatusResult.rows[0]?.status !== "superseded"
    ) {
      throw new Error(
        "Updating inspector zone coverage did not supersede the open response plan.",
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
          recommendationsOutsideZoneCoverage:
            recommendationsOutsideCoverage,
          coverageUpdateZoneCount: coverageUpdate.zoneIds.length,
          coverageUpdateTransferredPrimaryOwner:
            coverageUpdate.primaryZoneIds.includes(primaryTransferZoneId),
          coverageUpdateSupersededOpenPlan:
            planStatusResult.rows[0]?.status === "superseded",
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
