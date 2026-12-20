import assert from "node:assert/strict";
import { test } from "node:test";
import { createDatabase } from "./database.ts";

const user = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const task = "00000000-0000-4000-8000-000000000003";

test("migração repetida, quadro vazio, unicidade e chaves estrangeiras", async () => {
  const database = createDatabase();
  try {
    const versions = await database.query("SELECT version FROM schema_migrations ORDER BY version");
    assert.deepEqual(versions.rows, [{ version: "001" }, { version: "002" }, { version: "003" }]);
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      assert.equal((await client.query("SELECT 1 FROM tasks")).rowCount, 0);
      await client.query(
        "INSERT INTO users (id, name, email, password_hash) VALUES ($1, 'Teste', 'teste@example.org', 'fixture')",
        [user],
      );

      const reject = async (sql: string, values: string[], code: string) => {
        await client.query("SAVEPOINT invalid_row");
        await assert.rejects(client.query(sql, values), { code });
        await client.query("ROLLBACK TO SAVEPOINT invalid_row");
        await client.query("RELEASE SAVEPOINT invalid_row");
      };

      await reject(
        "INSERT INTO users (id, name, email, password_hash) VALUES ($1, 'Duplicado', 'teste@example.org', 'fixture')",
        [other],
        "23505",
      );
      await reject(
        "INSERT INTO sessions (token_hash, user_id) VALUES ('fixture', $1)",
        [other],
        "23503",
      );
      await reject(
        "INSERT INTO tasks VALUES ($1, $2, 'Teste', 'backlog', 0)",
        [task, other],
        "23503",
      );
      await reject(
        "INSERT INTO operations VALUES ($1, $2, 'fixture', '{}')",
        [other, task],
        "23503",
      );
      await client.query("INSERT INTO tasks VALUES ($1, $2, 'Teste', 'backlog', 0)", [task, user]);
      await reject(
        "INSERT INTO tasks VALUES ($1, $2, 'Outra tarefa', 'backlog', 0)",
        [other, user],
        "23505",
      );
      await client.query("INSERT INTO operations VALUES ($1, $2, 'fixture', '{}')", [user, task]);
      await reject(
        "INSERT INTO operations VALUES ($1, $2, 'fixture', '{}')",
        [user, task],
        "23505",
      );
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  } finally {
    await database.end();
  }
});
