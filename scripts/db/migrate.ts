import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { getDatabasePool, withTransaction } from "@/lib/db/pool";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

async function migrate(): Promise<void> {
  const environment = getDatabaseEnvironment();
  const schema = quotePostgresIdentifier(environment.DB_SCHEMA);
  const pool = getDatabasePool();

  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${schema}.schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const migrationsDirectory = path.join(process.cwd(), "db", "migrations");
  const filenames = (await readdir(migrationsDirectory))
    .filter((filename) => filename.endsWith(".sql"))
    .sort();

  const appliedResult = await pool.query<{ filename: string }>(
    `SELECT filename FROM ${schema}.schema_migrations`,
  );
  const applied = new Set(appliedResult.rows.map(({ filename }) => filename));

  for (const filename of filenames) {
    if (applied.has(filename)) {
      continue;
    }

    const migrationPath = path.join(migrationsDirectory, filename);
    const source = await readFile(migrationPath, "utf8");
    const sql = source.replaceAll("__SCHEMA__", schema);

    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        `INSERT INTO ${schema}.schema_migrations (filename) VALUES ($1)`,
        [filename],
      );
    });

    console.log(`Applied ${filename}`);
  }

  await pool.end();
}

migrate().catch((error: unknown) => {
  console.error("Database migration failed.");
  console.error(error);
  process.exitCode = 1;
});
