import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import Fastify from "fastify";
import { newToken, tokenHash } from "../auth/session.ts";
import { registerBoard } from "../board/routes.ts";
import { createDatabase } from "../database.ts";
import type { Action } from "../pomodoro/store.ts";

test("Pomodoro por conta, disputa entre sessões e crédito único", async (context) => {
  const db = createDatabase();
  const app = Fastify();
  const origin = "http://localhost:5173";
  const users = [randomUUID(), randomUUID()];
  context.after(async () => {
    await app.close();
    try {
      for (const table of ["operations", "tasks", "sessions"]) {
        await db.query(`DELETE FROM ${table} WHERE user_id = ANY($1::uuid[])`, [users]);
      }
      await db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [users]);
    } finally {
      await db.end();
    }
  });

  for (const user of users) {
    await db.query(
      "INSERT INTO users (id,name,email,password_hash) VALUES ($1,'Teste',$2,'fixture')",
      [user, `${user}@example.org`],
    );
  }
  async function session(user: string) {
    const token = newToken();
    await db.query("INSERT INTO sessions (token_hash,user_id) VALUES ($1,$2)", [
      tokenHash(token),
      user,
    ]);
    return { origin, cookie: `kanban_session=${token}` };
  }
  const first = await session(users[0]);
  const second = await session(users[0]);
  const other = await session(users[1]);
  await registerBoard(app, db, origin);
  const get = (headers = first) => app.inject({ url: "/api/pomodoro", headers });
  const send = (
    action: Action,
    taskId: string,
    revision: string,
    headers = first,
    operationId = randomUUID(),
  ) =>
    app.inject({
      method: "POST",
      url: "/api/pomodoro",
      headers,
      payload: { action, taskId, revision, operationId },
    });
  async function create(headers = first) {
    const response = await app.inject({
      method: "POST",
      url: "/api/tasks",
      headers,
      payload: { operationId: randomUUID(), title: "Teste" },
    });
    assert.equal(response.statusCode, 201);
    assert.equal(response.json().task.focusCycles, 0);
    return response.json().task.id as string;
  }
  const ids = [await create(), await create()];
  const foreign = await create(other);
  const extra = [await create(), await create()];
  const candidate = await create();
  const moveTo = (id: string, column: string) =>
    app.inject({
      method: "PATCH",
      url: `/api/tasks/${id}`,
      headers: first,
      payload: { column, operationId: randomUUID() },
    });
  const list = async () => (await app.inject({ url: "/api/tasks", headers: first })).json().tasks;
  assert.equal((await send("startFocus", candidate, "0")).json().error.code, "TIMER_STALE");
  assert.equal((await moveTo(candidate, "done")).statusCode, 200);
  assert.equal((await send("startFocus", candidate, "0")).json().error.code, "TIMER_STALE");
  for (const id of [...ids, ...extra]) {
    // Model a legacy import above the manual limit.
    await db.query("UPDATE tasks SET column_key = 'today' WHERE user_id = $1 AND id = $2", [
      users[0],
      id,
    ]);
  }
  const initial = await get();
  assert.equal(initial.headers["cache-control"], "no-store");
  assert.equal(initial.json().revision, "0");
  assert.deepEqual(initial.json().timers, []);
  assert.equal((await app.inject({ url: "/api/pomodoro" })).statusCode, 401);
  assert.equal((await send("startFocus", foreign, "0")).statusCode, 404);
  assert.equal(
    (await send("startFocus", ids[0], "0", { ...first, origin: "http://example.org" })).statusCode,
    403,
  );
  assert.equal((await send("startFocus", ids[0], "01")).statusCode, 400);

  const startIds = [randomUUID(), randomUUID()];
  const started = await Promise.all([
    send("startFocus", ids[0], "0", first, startIds[0]),
    send("startFocus", ids[1], "0", second, startIds[1]),
  ]);
  assert.deepEqual(started.map((response) => response.statusCode).sort(), [200, 409]);
  assert.equal(
    started.find((response) => response.statusCode === 409)?.json().error.code,
    "TIMER_STALE",
  );
  const winner = started.findIndex((response) => response.statusCode === 200);
  const running = ids[winner];
  const next = ids[1 - winner];
  assert.deepEqual((await get(other)).json().timers, []);

  await db.query(
    "UPDATE task_timers SET ends_at = clock_timestamp() + interval '45 seconds' WHERE task_id = $1",
    [running],
  );
  const switchId = randomUUID();
  assert.equal(started[winner].json().task.column, "doing");
  assert.equal((await moveTo(candidate, "today")).json().error.code, "TODAY_LIMIT_REACHED");

  await db.query("UPDATE tasks SET position = 9223372036854775807 WHERE id = $1", [running]);
  const failed = await send("startFocus", next, "1", second, switchId);
  assert.equal(failed.statusCode, 500);
  const rolledBack = (await get()).json();
  assert.equal(rolledBack.revision, "1");
  assert.deepEqual(
    rolledBack.timers.map((timer: { taskId: string; state: string }) => [
      timer.taskId,
      timer.state,
    ]),
    [[running, "running"]],
  );
  assert.equal((await list()).find((task: { id: string }) => task.id === next).column, "today");
  await db.query("UPDATE tasks SET position = 1 WHERE id = $1", [running]);

  const switched = await send("startFocus", next, "1", second, switchId);
  assert.equal(switched.statusCode, 200);
  assert.equal(switched.json().pausedTaskId, running);
  assert.equal(switched.json().task.column, "doing");
  assert.deepEqual(
    (await list())
      .filter((task: { column: string }) => task.column === "doing")
      .map((task: { id: string }) => task.id),
    [running, next],
  );
  assert.equal((await moveTo(candidate, "today")).statusCode, 200);
  assert.equal((await moveTo(candidate, "done")).statusCode, 200);
  const frozen = switched
    .json()
    .timers.find((timer: { taskId: string }) => timer.taskId === running);
  assert.equal(frozen.state, "paused");
  assert.ok(frozen.remainingMs > 40_000 && frozen.remainingMs <= 45_000);
  assert.equal(frozen.endsAt, null);
  const resumed = await send("resume", running, "2");
  assert.equal(resumed.statusCode, 200);
  assert.equal(resumed.json().pausedTaskId, next);
  const ticking = resumed
    .json()
    .timers.find((timer: { taskId: string }) => timer.taskId === running);
  assert.ok(ticking.remainingMs <= frozen.remainingMs && ticking.remainingMs > 39_000);
  assert.equal((await send("complete", running, "3")).json().error.code, "TIMER_STALE");
  assert.equal((await moveTo(next, "backlog")).statusCode, 200);
  const switchReplay = (await send("startFocus", next, "1", second, switchId)).json();
  assert.equal(switchReplay.task.column, "backlog");
  assert.equal(switchReplay.revision, "3");
  assert.equal(switchReplay.pausedTaskId, running);
  assert.equal(
    (await send("resume", next, "1", second, switchId)).json().error.code,
    "OPERATION_CONFLICT",
  );

  async function expire(id: string) {
    await db.query(
      "UPDATE task_timers SET ends_at = clock_timestamp() - interval '1 second' WHERE task_id = $1",
      [id],
    );
  }
  await expire(running);
  const due = (await get()).json();
  assert.equal(due.revision, "3");
  const overdue = due.timers.find((timer: { taskId: string }) => timer.taskId === running);
  assert.equal(overdue.state, "running");
  assert.equal(overdue.remainingMs, 0);
  assert.equal(overdue.focusCycles, 0);
  assert.equal((await send("reset", next, "3")).json().error.code, "TIMER_DUE");

  const completionIds = [randomUUID(), randomUUID()];
  const completions = await Promise.all([
    send("complete", running, "3", first, completionIds[0]),
    send("complete", running, "3", second, completionIds[1]),
  ]);
  assert.deepEqual(completions.map((response) => response.statusCode).sort(), [200, 409]);
  const receipt = completionIds[completions.findIndex((response) => response.statusCode === 200)];
  assert.equal((await send("complete", running, "3", second, receipt)).json().revision, "4");

  assert.equal((await send("startBreak", running, "4")).statusCode, 200);
  await expire(running);
  assert.equal((await send("complete", running, "5")).statusCode, 200);
  const afterBreak = (await get())
    .json()
    .timers.find((timer: { taskId: string }) => timer.taskId === running);
  assert.equal(afterBreak.focusCycles, 1);
  assert.equal(afterBreak.mode, "break");
  assert.equal(
    (await send("reset", running, "6"))
      .json()
      .timers.find((timer: { taskId: string }) => timer.taskId === running).remainingMs,
    300_000,
  );
  const board = await app.inject({ url: "/api/tasks", headers: first });
  assert.equal(
    board.json().tasks.find((task: { id: string }) => task.id === running).focusCycles,
    1,
  );

  const deletion = { operationId: randomUUID() };
  const remove = () =>
    app.inject({
      method: "DELETE",
      url: `/api/tasks/${running}`,
      headers: first,
      payload: deletion,
    });
  assert.equal((await remove()).statusCode, 200);
  const afterDelete = (await get()).json();
  assert.equal(afterDelete.revision, "8");
  assert.ok(!afterDelete.timers.some((timer: { taskId: string }) => timer.taskId === running));
  assert.equal((await remove()).statusCode, 200);
  const replay = (await send("complete", running, "3", first, receipt)).json();
  assert.equal(replay.revision, "8");
  assert.deepEqual(replay.timers, afterDelete.timers);
  assert.equal((await send("startFocus", running, "8")).statusCode, 404);
  const deletedReplay = await send("startFocus", running, "0", second, startIds[winner]);
  assert.equal(deletedReplay.statusCode, 200);
  assert.equal(deletedReplay.json().task, null);
  assert.equal((await send("resume", next, "8")).statusCode, 200);
  const manual = await send("pause", next, "9", second);
  assert.equal(manual.statusCode, 200);
  assert.equal(manual.json().timers[0].state, "paused");
  assert.ok(manual.json().timers[0].remainingMs > 0);
  assert.equal(manual.json().timers[0].focusCycles, 0);

  const move = await app.inject({
    method: "PATCH",
    url: `/api/tasks/${next}`,
    headers: first,
    payload: { column: "today", operationId: randomUUID() },
  });
  assert.equal(move.statusCode, 200);
  const afterMove = (await get()).json();
  assert.equal(afterMove.revision, "10");
  assert.deepEqual(afterMove.timers, manual.json().timers);
  assert.equal((await get(other)).json().revision, "0");
});
