import pg from "pg";

export function createDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Configure DATABASE_URL antes de conectar ao banco.");
  }

  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 2000,
    statement_timeout: 5000,
  });
}
