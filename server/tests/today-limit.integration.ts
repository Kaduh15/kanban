import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import Fastify from "fastify";
import { newToken, tokenHash } from "../auth/session.ts";
import type { Task } from "../board/input.ts";
import { registerBoard } from "../board/routes.ts";
import { createDatabase } from "../database.ts";

test("limite de Hoje serializa duas sessões e preserva histórico e recibos", async (context) => {
  const pool = createDatabase();
  const app = Fastify();
  const origin = "http://localhost:5173";
  const account = randomUUID();
  const otherAccount = randomUUID();
  const owners = [account, otherAccount];
  context.after(async () => {
    try {
      await app.close();
      await pool.query("DELETE FROM operations WHERE user_id = ANY($1::uuid[])", [owners]);
      await pool.query("DELETE FROM tasks WHERE user_id = ANY($1::uuid[])", [owners]);
      await pool.query("DELETE FROM sessions WHERE user_id = ANY($1::uuid[])", [owners]);
      await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [owners]);
    } finally {
      await pool.end();
    }
  });
  for (const user of owners) {
    await pool.query(
      "INSERT INTO users (id, name, email, password_hash) VALUES ($1, 'Teste', $2, 'fixture')",
      [user, `${user}@example.org`],
    );
  }
  async function session(user: string) {
    const token = newToken();
    await pool.query("INSERT INTO sessions (token_hash, user_id) VALUES ($1, $2)", [
      tokenHash(token),
      user,
    ]);
    return { origin, cookie: `kanban_session=${token}` };
  }
  const first = await session(account);
  const second = await session(account);
  const other = await session(otherAccount);
  await registerBoard(app, pool, origin);

  async function create(title: string, headers = first) {
    const response = await app.inject({
      method: "POST",
      url: "/api/tasks",
      headers,
      payload: { title, operationId: randomUUID() },
    });
    assert.equal(response.statusCode, 201);
    const task = response.json<{ task: Task }>().task;
    assert.equal(task.column, "backlog");
    return task.id;
  }

  const move = (id: string, column: Task["column"], headers = first, operationId = randomUUID()) =>
    app.inject({
      method: "PATCH",
      url: `/api/tasks/${id}`,
      headers,
      payload: { column, operationId },
    });

  async function today(headers = first) {
    const response = await app.inject({ method: "GET", url: "/api/tasks", headers });
    assert.equal(response.statusCode, 200);
    return response
      .json<{ tasks: Task[] }>()
      .tasks.filter((task) => task.column === "today")
      .map((task) => task.id);
  }

  const initial = [await create("Primeira"), await create("Segunda")];
  for (const id of initial) assert.equal((await move(id, "today")).statusCode, 200);
  const candidates = [await create("Terceira"), await create("Quarta")];
  const operationIds = [randomUUID(), randomUUID()];
  const responses = await Promise.all([
    move(candidates[0], "today", first, operationIds[0]),
    move(candidates[1], "today", second, operationIds[1]),
  ]);
  assert.deepEqual(responses.map((response) => response.statusCode).sort(), [200, 409]);

  const winner = responses.findIndex((response) => response.statusCode === 200);
  const loser = 1 - winner;
  const full = [...initial, candidates[winner]];
  assert.deepEqual(responses[loser].json(), {
    error: {
      code: "TODAY_LIMIT_REACHED",
      message:
        "Hoje atingiu o limite de 3 tarefas. Mova ou conclua uma tarefa antes de adicionar outra.",
    },
  });
  assert.deepEqual(await today(), full);
  const stored = await pool.query(
    "SELECT 1 FROM operations WHERE user_id = $1 AND operation_id = $2",
    [account, operationIds[loser]],
  );
  assert.equal(stored.rowCount, 0);
  const replay = await move(candidates[winner], "today", second, operationIds[winner]);
  assert.equal(replay.statusCode, 200);
  assert.deepEqual(replay.json(), responses[winner].json());
  const conflict = await move(candidates[loser], "today", first, operationIds[winner]);
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.json().error.code, "OPERATION_CONFLICT");
  assert.equal((await move(initial[0], "today")).statusCode, 200);
  assert.deepEqual(await today(), full);

  const independent = await create("Outra conta", other);
  assert.equal((await move(independent, "today", other)).statusCode, 200);
  assert.deepEqual(await today(other), [independent]);

  const imported = await app.inject({
    method: "POST",
    url: "/api/tasks/import",
    headers: first,
    payload: {
      operationId: randomUUID(),
      tasks: [
        { id: "legado-1", title: "Histórico A", column: "today" },
        { id: "legado-2", title: "Histórico B", column: "today" },
      ],
    },
  });
  assert.equal(imported.statusCode, 200);
  assert.deepEqual(imported.json(), { imported: 2 });
  assert.equal((await today()).length, 5);
  const retry = () => move(candidates[loser], "today", second, operationIds[loser]);
  assert.equal((await retry()).json().error.code, "TODAY_LIMIT_REACHED");
  for (const [index, id] of full.entries()) {
    assert.equal((await move(id, "done")).statusCode, 200);
    assert.equal((await today()).length, 4 - index);
    if (index < 2) assert.equal((await retry()).json().error.code, "TODAY_LIMIT_REACHED");
  }
  assert.equal((await retry()).statusCode, 200);
  const final = await today();
  assert.equal(final.length, 3);
  assert.equal(final.at(-1), candidates[loser]);
});
