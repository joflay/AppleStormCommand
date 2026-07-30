import { Pool, type PoolClient, type QueryResultRow } from "pg";

import { getDatabaseEnvironment } from "@/lib/env";

declare global {
  var appleStormDatabasePool: Pool | undefined;
}

function createPool(): Pool {
  const environment = getDatabaseEnvironment();

  return new Pool({
    connectionString: environment.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl: environment.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    application_name: "apple-storm-command",
  });
}

export function getDatabasePool(): Pool {
  if (!globalThis.appleStormDatabasePool) {
    globalThis.appleStormDatabasePool = createPool();
  }

  return globalThis.appleStormDatabasePool;
}

export async function queryDatabase<Row extends QueryResultRow>(
  text: string,
  values: readonly unknown[] = [],
): Promise<Row[]> {
  const result = await getDatabasePool().query<Row>(text, [...values]);
  return result.rows;
}

export async function withTransaction<Result>(
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  const client = await getDatabasePool().connect();

  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
