import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { type Column, columns, type Details, emptyDetails, type Task } from "./input.ts";

type HistoricalTask = Pick<Task, "id" | "title" | "column"> &
  Partial<Details & Pick<Task, "focusCycles">>;
type Receipt =
  | { task: HistoricalTask }
  | { imported: number }
  | { deletedId: string }
  | { timer: { pausedTaskId?: string } };
const taskFields =
  'id, title, column_key AS column, description, priority, label, focus_cycles AS "focusCycles"';

function fingerprint(request: object) {
  return createHash("sha256").update(JSON.stringify(request)).digest("hex");
}

function notFound() {
  return new BoardError(404, "TASK_NOT_FOUND", "Tarefa não encontrada.");
}

export class BoardError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sessionRequired() {
  return new BoardError(401, "SESSION_REQUIRED", "Entre para continuar.");
}

async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    // A failed rollback discards the connection instead of returning it to the pool.
    client.release(discard);
  }
}

export function boardStore(pool: Pool) {
  return {
    async list(hash: string) {
      const result = await pool.query<{ tasks: Task[] }>(
        `SELECT COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', id, 'title', title, 'column', column_key,
              'description', description, 'priority', priority, 'label', label, 'focusCycles', focus_cycles
            )
            ORDER BY array_position($2::text[], column_key), position
          )
          FROM tasks WHERE user_id = sessions.user_id
        ), '[]'::jsonb) AS tasks
        FROM sessions WHERE token_hash = $1`,
        [hash, columns],
      );
      if (!result.rows[0]) throw sessionRequired();
      return result.rows[0];
    },

    async mutate<T = never>(
      hash: string,
      operationId: string,
      request: object,
      apply: (client: PoolClient, user: string) => Promise<Receipt>,
      legacyRequest?: object,
      project?: (client: PoolClient, user: string, receipt: Receipt) => Promise<T>,
    ) {
      const requestHash = fingerprint(request);
      return transaction(pool, async (client) => {
        const account = await client.query<{ id: string }>(
          `SELECT users.id FROM sessions JOIN users ON users.id = sessions.user_id
          WHERE sessions.token_hash = $1 FOR UPDATE OF users FOR SHARE OF sessions`,
          [hash],
        );
        const user = account.rows[0]?.id;
        if (!user) throw sessionRequired();

        const previous = await client.query<{ request_hash: string; result: Receipt }>(
          "SELECT request_hash, result FROM operations WHERE user_id = $1 AND operation_id = $2",
          [user, operationId],
        );
        const receipt = previous.rows[0];
        if (receipt) {
          if (
            receipt.request_hash !== requestHash &&
            (!legacyRequest || receipt.request_hash !== fingerprint(legacyRequest))
          ) {
            throw new BoardError(
              409,
              "OPERATION_CONFLICT",
              "Esta operação já foi usada com outros dados.",
            );
          }
          if (project) return project(client, user, receipt.result);
          return "task" in receipt.result
            ? { task: { ...emptyDetails, focusCycles: 0, ...receipt.result.task } }
            : receipt.result;
        }

        const result = await apply(client, user);
        await client.query(
          "INSERT INTO operations (user_id, operation_id, request_hash, result) VALUES ($1, $2, $3, $4)",
          [user, operationId, requestHash, result],
        );
        return project ? project(client, user, result) : result;
      });
    },
  };
}

export async function insertTasks(
  client: PoolClient,
  user: string,
  tasks: Omit<Task, "id" | "focusCycles">[],
) {
  const input = tasks.map((task) => ({ ...task, id: randomUUID(), focusCycles: 0 }));
  await client.query(
    `WITH incoming AS (
      SELECT id, title, column_key, description, priority, label,
             row_number() OVER (PARTITION BY column_key ORDER BY ordinal) AS offset_in_column
      FROM unnest($2::uuid[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[])
      WITH ORDINALITY AS batch(id, title, column_key, description, priority, label, ordinal)
    ), current_positions AS (
      SELECT column_key, max(position) AS last FROM tasks WHERE user_id = $1 GROUP BY column_key
    )
    INSERT INTO tasks (id, user_id, title, column_key, position, description, priority, label)
    SELECT incoming.id, $1, title, incoming.column_key, COALESCE(last, 0) + offset_in_column,
           description, priority, label
    FROM incoming LEFT JOIN current_positions USING (column_key)`,
    [
      user,
      input.map((task) => task.id),
      input.map((task) => task.title),
      input.map((task) => task.column),
      input.map((task) => task.description),
      input.map((task) => task.priority),
      input.map((task) => task.label),
    ],
  );
  return input;
}

export async function findTask(client: PoolClient, user: string, id: string) {
  const { rows } = await client.query<Task>(
    `SELECT ${taskFields} FROM tasks WHERE user_id = $1 AND id = $2`,
    [user, id],
  );
  return rows[0] ?? null;
}

export async function moveTask(client: PoolClient, user: string, id: string, column: Column) {
  const task = await findTask(client, user, id);
  if (!task) {
    throw notFound();
  }
  if (task.column === column) return task;

  if (column === "today") {
    // boardStore.mutate holds the account lock and has already checked the receipt.
    const { rows } = await client.query<{ full: boolean }>(
      "SELECT count(*) >= 3 AS full FROM tasks WHERE user_id = $1 AND column_key = 'today'",
      [user],
    );
    if (rows[0].full) {
      throw new BoardError(
        409,
        "TODAY_LIMIT_REACHED",
        "Hoje atingiu o limite de 3 tarefas. Mova ou conclua uma tarefa antes de adicionar outra.",
      );
    }
  }

  await client.query(
    `UPDATE tasks SET column_key = $3, position = (
        SELECT COALESCE(max(position), 0) + 1 FROM tasks WHERE user_id = $1 AND column_key = $3
      ) WHERE user_id = $1 AND id = $2`,
    [user, id, column],
  );
  return { ...task, column };
}

export async function editTask(client: PoolClient, user: string, id: string, details: Details) {
  const { rows } = await client.query<Task>(
    `UPDATE tasks SET title = $3, description = $4, priority = $5, label = $6
     WHERE user_id = $1 AND id = $2 RETURNING ${taskFields}`,
    [user, id, details.title, details.description, details.priority, details.label],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function deleteTask(client: PoolClient, user: string, id: string) {
  const timer = await client.query(
    "SELECT 1 FROM task_timers WHERE user_id = $1 AND task_id = $2",
    [user, id],
  );
  const { rows } = await client.query<{ id: string }>(
    "DELETE FROM tasks WHERE user_id = $1 AND id = $2 RETURNING id",
    [user, id],
  );
  if (!rows[0]) throw notFound();
  if (timer.rowCount) {
    await client.query("UPDATE users SET timer_revision = timer_revision + 1 WHERE id = $1", [
      user,
    ]);
  }
  return rows[0].id;
}
