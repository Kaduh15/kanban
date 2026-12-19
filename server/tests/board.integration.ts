import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import Fastify from "fastify";
import { registerAuth } from "../auth/routes.ts";
import { registerBoard } from "../board/routes.ts";
import { createDatabase } from "../database.ts";

const origin = "http://localhost:5173";

test("quadro por conta, ordenação, operações concorrentes e importação atômica", async (context) => {
  const pool = createDatabase();
  const app = Fastify();
  const users: string[] = [];
  context.after(async () => {
    await app.close();
    try {
      await pool.query("DELETE FROM operations WHERE user_id = ANY($1::uuid[])", [users]);
      await pool.query("DELETE FROM tasks WHERE user_id = ANY($1::uuid[])", [users]);
      await pool.query("DELETE FROM sessions WHERE user_id = ANY($1::uuid[])", [users]);
      await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [users]);
    } finally {
      await pool.end();
    }
  });
  await registerAuth(app, pool, origin);
  await registerBoard(app, pool, origin);

  const send = (
    method: "GET" | "POST" | "PATCH",
    path: string,
    cookie?: string,
    payload?: object,
  ) =>
    app.inject({
      method,
      url: `/api${path}`,
      headers: cookie ? { origin, cookie } : { origin },
      payload,
    });
  async function account() {
    const response = await send("POST", "/auth/register", undefined, {
      name: "Conta de teste",
      email: `${randomUUID()}@example.org`,
      password: "uma senha suficientemente longa",
    });
    assert.equal(response.statusCode, 201);
    users.push(response.json().user.id);
    return String(response.headers["set-cookie"]).split(";")[0];
  }
  const first = await account();
  const second = await account();
  const list = (cookie: string) => send("GET", "/tasks", cookie);
  const create = (cookie: string, title: string, operationId = randomUUID()) =>
    send("POST", "/tasks", cookie, { operationId, title });
  const move = (cookie: string, id: string, column: string, operationId = randomUUID()) =>
    send("PATCH", `/tasks/${id}`, cookie, { operationId, column });

  assert.equal((await send("GET", "/tasks")).statusCode, 401);
  assert.equal((await create("", "Sem sessão")).statusCode, 401);
  assert.deepEqual((await list(first)).json(), { tasks: [] });
  const operationId = randomUUID();
  const repeated = await Promise.all([
    create(first, " Primeiro ", operationId),
    create(first, " Primeiro ", operationId),
  ]);
  assert.deepEqual(
    repeated.map((response) => response.statusCode),
    [201, 201],
  );
  assert.deepEqual(repeated[0].json(), repeated[1].json());
  const firstTask = repeated[0].json().task;
  assert.equal(firstTask.title, "Primeiro");
  assert.equal((await create(first, "Outro conteúdo", operationId)).statusCode, 409);
  assert.equal((await create(second, "Tarefa da segunda conta", operationId)).statusCode, 201);
  assert.equal((await list(second)).json().tasks.length, 1);
  const foreign = await move(second, firstTask.id, "today");
  const missing = await move(second, randomUUID(), "today");
  assert.equal(foreign.statusCode, 404);
  assert.deepEqual(foreign.json(), missing.json());

  const secondTask = (await create(first, "Segundo")).json().task;
  const moveId = randomUUID();
  assert.equal((await move(first, firstTask.id, "today", moveId)).statusCode, 200);
  assert.equal((await move(first, secondTask.id, "today")).statusCode, 200);
  assert.equal((await move(first, firstTask.id, "today")).statusCode, 200);
  assert.deepEqual(
    (await list(first)).json().tasks.map((task: { title: string }) => task.title),
    ["Primeiro", "Segundo"],
  );
  assert.equal((await move(first, firstTask.id, "done")).statusCode, 200);
  assert.equal((await move(first, firstTask.id, "today", moveId)).json().task.column, "today");
  assert.equal((await list(first)).json().tasks.at(-1).column, "done");

  const importId = randomUUID();
  const batch = [
    { id: "antiga-1", title: "Importada A", column: "today" },
    { id: "antiga-2", title: "Importada B", column: "doing" },
    { id: "antiga-3", title: "Importada C", column: "today" },
  ];
  const importBatch = (tasks: typeof batch) =>
    send("POST", "/tasks/import", first, { operationId: importId, tasks });
  assert.equal((await importBatch([batch[0], batch[0]])).statusCode, 400);
  assert.equal((await list(first)).json().tasks.length, 2);

  await pool.query("UPDATE tasks SET position = 9223372036854775807 WHERE id = $1", [
    secondTask.id,
  ]);
  assert.equal((await importBatch(batch)).statusCode, 500);
  assert.equal((await list(first)).json().tasks.length, 2);
  const receipts = await pool.query(
    "SELECT 1 FROM operations WHERE user_id = $1 AND operation_id = $2",
    [users[0], importId],
  );
  assert.equal(receipts.rowCount, 0);
  await pool.query("UPDATE tasks SET position = 1 WHERE id = $1", [secondTask.id]);

  // Discard the first body, as when a client loses the response after commit.
  assert.equal((await importBatch(batch)).statusCode, 200);
  assert.deepEqual((await importBatch(batch)).json(), { imported: 3 });
  assert.equal((await importBatch([...batch].reverse())).statusCode, 409);
  const tasks = (await list(first)).json().tasks;
  assert.deepEqual(
    tasks.map((task: { title: string }) => task.title),
    ["Segundo", "Importada A", "Importada C", "Importada B", "Primeiro"],
  );
  assert.equal(new Set(tasks.map((task: { id: string }) => task.id)).size, 5);
  assert.ok(tasks.every((task: { id: string }) => !task.id.startsWith("antiga-")));
  assert.equal((await list(second)).json().tasks.length, 1);

  const denied = await app.inject({
    method: "POST",
    url: "/api/tasks",
    headers: { origin: "http://127.0.0.1:5173", cookie: first },
    payload: { operationId: randomUUID(), title: "Origem incorreta" },
  });
  assert.equal(denied.statusCode, 403);
  assert.equal((await list(first)).headers["cache-control"], "no-store");
  assert.equal((await send("POST", "/auth/logout", first, {})).statusCode, 204);
  assert.equal((await list(first)).statusCode, 401);
  assert.equal((await list(second)).statusCode, 200);
});
