import { getDatabasePool, withTransaction } from "@/lib/db/pool";
import { insertSeedScenario, truncateDemoScenario } from "@/lib/db/seed";

async function reset(): Promise<void> {
  const result = await withTransaction(async (client) => {
    await truncateDemoScenario(client);
    return insertSeedScenario(client);
  });

  console.log(`Reset demo to ${result.requestCount} synthetic requests.`);
  await getDatabasePool().end();
}

reset().catch((error: unknown) => {
  console.error("Database reset failed.");
  console.error(error);
  process.exitCode = 1;
});
