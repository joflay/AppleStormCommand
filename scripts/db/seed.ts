import { getDatabasePool, withTransaction } from "@/lib/db/pool";
import { insertSeedScenario } from "@/lib/db/seed";

async function seed(): Promise<void> {
  const result = await withTransaction((client) => insertSeedScenario(client));
  console.log(`Seeded ${result.requestCount} synthetic storm requests.`);
  await getDatabasePool().end();
}

seed().catch((error: unknown) => {
  console.error("Database seed failed.");
  console.error(error);
  process.exitCode = 1;
});
