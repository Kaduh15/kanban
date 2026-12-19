import { readdir, readFile } from "node:fs/promises";
import { createDatabase } from "./database.ts";

const directory = new URL("./migrations/", import.meta.url);
const migrations = (await readdir(directory)).filter((file) => /^\d{3}_.+\.sql$/.test(file)).sort();

const database = createDatabase();

try {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(130017)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    for (const file of migrations) {
      const version = file.slice(0, 3);
      const applied = await client.query("SELECT 1 FROM schema_migrations WHERE version = $1", [
        version,
      ]);
      if (applied.rowCount === 0) {
        await client.query(await readFile(new URL(file, directory), "utf8"));
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} finally {
  await database.end();
}
