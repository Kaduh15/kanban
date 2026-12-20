import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { promisify } from "node:util";
import Fastify from "fastify";
import pg from "pg";
import { newToken, tokenHash } from "../auth/session.ts";
import type { Task } from "../board/input.ts";
import { registerBoard } from "../board/routes.ts";
import { createDatabase } from "../database.ts";

const exec = promisify(execFile);
const origin = "http://localhost:5173";
const empty = { description: null, priority: null, label: null, focusCycles: 0 };

test("migração repetível, recibos legados e detalhes por conta", async (context) => {
  const admin = createDatabase();
  const schema = `details_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(process.env.DATABASE_URL ?? "");
  url.searchParams.set("options", `-csearch_path=${schema}`);
  const pool = new pg.Pool({ connectionString: url.toString() });
  const app = Fastify();

  context.after(async () => {
    try {
      await app.close();
      await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await pool.query(
    await readFile(new URL("../migrations/001_initial.sql", import.meta.url), "utf8"),
  );
  await pool.query(
    "CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()); INSERT INTO schema_migrations (version) VALUES ('001')",
  );

  async function account() {
    const user = randomUUID();
    const token = newToken();
    await pool.query(
      "INSERT INTO users (id, name, email, password_hash) VALUES ($1, 'Teste', $2, 'fixture')",
      [user, `${user}@example.org`],
    );
    await pool.query("INSERT INTO sessions (user_id, token_hash) VALUES ($1, $2)", [
      user,
      tokenHash(token),
    ]);
    return { user, headers: { origin, cookie: `kanban_session=${token}` } };
  }
  const first = await account();
  const second = await account();
  const id = randomUUID();
  const previous = { id, title: "Legada", column: "today" };
  const oldCreate = randomUUID();
  const oldMove = randomUUID();
  await pool.query(
    "INSERT INTO tasks (id,user_id,title,column_key,position) VALUES ($1,$2,$3,$4,7)",
    [id, first.user, previous.title, previous.column],
  );
  for (const [operationId, request, task] of [
    [oldCreate, { kind: "create", title: " Legada " }, { ...previous, column: "backlog" }],
    [oldMove, { kind: "move", id, column: "today" }, previous],
  ] as const) {
    const requestHash = createHash("sha256").update(JSON.stringify(request)).digest("hex");
    await pool.query(
      "INSERT INTO operations (user_id, operation_id, request_hash, result) VALUES ($1,$2,$3,$4)",
      [first.user, operationId, requestHash, { task }],
    );
  }

  async function migrate() {
    await exec(process.execPath, [new URL("../migrate.ts", import.meta.url).pathname], {
      env: { ...process.env, DATABASE_URL: url.toString() },
    });
  }
  await migrate();
  const versions = () => pool.query("SELECT * FROM schema_migrations ORDER BY version");
  const applied = await versions();
  await migrate();
  assert.deepEqual((await versions()).rows, applied.rows);
  assert.deepEqual(
    applied.rows.map((row) => row.version),
    ["001", "002", "003"],
  );
  assert.equal(
    (await pool.query("SELECT position FROM tasks WHERE id = $1", [id])).rows[0].position,
    "7",
  );
  assert.equal(
    (await pool.query("SELECT result FROM operations WHERE operation_id = $1", [oldMove])).rows[0]
      .result.task.description,
    undefined,
  );

  assert.equal(
    (await pool.query("SELECT timer_revision FROM users WHERE id = $1", [first.user])).rows[0]
      .timer_revision,
    "0",
  );
  await registerBoard(app, pool, origin);
  function call(
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    suffix = "",
    payload?: object,
    headers = first.headers,
  ) {
    return app.inject({ method, url: `/api/tasks${suffix}`, headers, payload });
  }
  async function list(headers = first.headers) {
    const response = await call("GET", "", undefined, headers);
    assert.equal(response.statusCode, 200);
    return response.json<{ tasks: Task[] }>().tasks;
  }
  assert.deepEqual(await list(), [{ ...previous, ...empty }]);
  assert.deepEqual(await list(second.headers), []);
  const createReplay = await call("POST", "", { operationId: oldCreate, title: " Legada " });
  assert.equal(createReplay.statusCode, 201);
  assert.deepEqual(createReplay.json().task, { ...previous, column: "backlog", ...empty });
  assert.deepEqual(
    (await call("PATCH", `/${id}`, { operationId: oldMove, column: "today" })).json().task,
    { ...previous, ...empty },
  );
  assert.equal((await list()).length, 1);

  const body = {
    operationId: randomUUID(),
    title: " Nova ",
    description: ` ${"🚀".repeat(500)} `,
    priority: "high",
    label: ` ${"🌱".repeat(30)} `,
  };
  for (const [field, value] of [
    ["description", "🚀".repeat(501)],
    ["description", "\uD800"],
    ["description", "\0"],
    ["label", "🌱".repeat(31)],
    ["label", []],
    ["priority", "unknown"],
  ] as const) {
    const rejected = await call("POST", "", { ...body, [field]: value });
    assert.equal(rejected.statusCode, 400);
    assert.equal(rejected.json().error.field, field);
  }
  const created = await call("POST", "", body);
  assert.equal(created.statusCode, 201);
  const task = created.json<{ task: Task }>().task;
  assert.deepEqual(task, {
    id: task.id,
    title: "Nova",
    description: body.description.trim(),
    priority: "high",
    label: body.label.trim(),
    focusCycles: 0,
    column: "backlog",
  });
  assert.deepEqual(
    (await call("POST", "", { ...body, title: "Nova", label: body.label.trim() })).json(),
    created.json(),
  );

  const edit = {
    operationId: randomUUID(),
    title: "Editada",
    description: null,
    priority: "low",
    label: " ",
  };
  const suffix = `/${task.id}/details`;
  assert.equal((await call("PUT", suffix, { ...edit, description: undefined })).statusCode, 400);
  assert.equal((await call("PUT", suffix, { ...edit, column: "today" })).statusCode, 400);
  const foreign = await call("PUT", suffix, edit, second.headers);
  assert.equal(foreign.statusCode, 404);
  assert.deepEqual(foreign.json(), (await call("PUT", `/${randomUUID()}/details`, edit)).json());
  const moved = await call("PATCH", `/${task.id}`, { operationId: randomUUID(), column: "today" });
  assert.deepEqual(moved.json().task, { ...task, column: "today" });
  const edited = await call("PUT", suffix, edit);
  assert.deepEqual(edited.json().task, {
    id: task.id,
    title: "Editada",
    ...empty,
    priority: "low",
    column: "today",
  });
  assert.deepEqual((await call("PUT", suffix, { ...edit, label: null })).json(), edited.json());
  assert.equal(
    (await call("PUT", suffix, { ...edit, title: "Outro" })).json().error.code,
    "OPERATION_CONFLICT",
  );
  assert.deepEqual(
    (await list()).map((item) => item.id),
    [id, task.id],
  );

  const imported = await call("POST", "/import", {
    operationId: randomUUID(),
    tasks: [{ id: "legado", title: "Importada", column: "today" }],
  });
  assert.deepEqual(imported.json(), { imported: 1 });
  const importTask = (await list()).at(-1);
  assert.deepEqual(importTask, {
    id: importTask?.id,
    title: "Importada",
    column: "today",
    ...empty,
  });
  const backlog = await call("POST", "", { operationId: randomUUID(), title: "Espera" });
  const waitingId = backlog.json().task.id;
  const moveRequest = { operationId: randomUUID(), column: "today" };
  assert.equal(
    (await call("PATCH", `/${waitingId}`, moveRequest)).json().error.code,
    "TODAY_LIMIT_REACHED",
  );

  const deletion = { operationId: randomUUID() };
  const target = `/${task.id}`;
  assert.equal((await call("DELETE", target, deletion, second.headers)).statusCode, 404);
  const removed = await call("DELETE", target, deletion);
  assert.equal(removed.statusCode, 200);
  assert.deepEqual(removed.json(), { deletedId: task.id });
  assert.deepEqual((await call("DELETE", target, deletion)).json(), removed.json());
  assert.equal((await call("DELETE", `/${id}`, deletion)).json().error.code, "OPERATION_CONFLICT");
  assert.equal((await call("DELETE", target, { operationId: randomUUID() })).statusCode, 404);
  assert.deepEqual((await call("PUT", suffix, edit)).json(), edited.json());
  assert.deepEqual(
    (await list()).map((item) => item.id),
    [waitingId, id, importTask?.id],
  );
  assert.equal((await call("PATCH", `/${waitingId}`, moveRequest)).statusCode, 200);
  assert.deepEqual(
    (await list()).map((item) => item.id),
    [id, importTask?.id, waitingId],
  );
});
