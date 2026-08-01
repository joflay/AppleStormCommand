import { getDatabasePool, withTransaction } from "@/lib/db/pool";
import { syncLiveHurricaneScenario } from "@/lib/seed/sync-hurricane-scenario";

async function syncHurricane(): Promise<void> {
  const result = await withTransaction((client) =>
    syncLiveHurricaneScenario(client),
  );

  console.log(
    JSON.stringify(
      {
        storm_event_id: result.stormEventId,
        removed_green_tee_requests: result.removedGreenTeeRequests,
        removed_southdown_requests: result.removedSouthdownRequests,
        added_requests: result.addedRequests,
        cancelled_out_of_zone_assignments:
          result.cancelledOutOfZoneAssignments,
        requests_by_zone: result.requestsByZone,
      },
      null,
      2,
    ),
  );
  await getDatabasePool().end();
}

syncHurricane().catch(async (error: unknown) => {
  console.error("Hurricane scenario sync failed.");
  console.error(error);
  await getDatabasePool().end();
  process.exitCode = 1;
});
