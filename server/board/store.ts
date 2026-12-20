import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { type Column, columns, type Task } from "./input.ts";

type Receipt = { task: Task } | { imported: number };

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
            jsonb_build_object('id', id, 'title', title, 'column', column_key)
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

    async mutate(
      hash: string,
      operationId: string,
      request: object,
      apply: (client: PoolClient, user: string) => Promise<Receipt>,
    ) {
      const requestHash = createHash("sha256").update(JSON.stringify(request)).digest("hex");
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
          if (receipt.request_hash !== requestHash) {
            throw new BoardError(
              409,
              "OPERATION_CONFLICT",
              "Esta operação já foi usada com outros dados.",
            );
          }
          return receipt.result;
        }

        const result = await apply(client, user);
        await client.query(
          "INSERT INTO operations (user_id, operation_id, request_hash, result) VALUES ($1, $2, $3, $4)",
          [user, operationId, requestHash, result],
        );
        return result;
      });
    },
  };
}

export async function insertTasks(client: PoolClient, user: string, tasks: Omit<Task, "id">[]) {
  const input = tasks.map((task) => ({ ...task, id: randomUUID() }));
  await client.query(
    `WITH incoming AS (
      SELECT id, title, column_key,
             row_number() OVER (PARTITION BY column_key ORDER BY ordinal) AS offset_in_column
      FROM unnest($2::uuid[], $3::text[], $4::text[]) WITH ORDINALITY AS batch(id, title, column_key, ordinal)
    ), current_positions AS (
      SELECT column_key, max(position) AS last FROM tasks WHERE user_id = $1 GROUP BY column_key
    )
    INSERT INTO tasks (id, user_id, title, column_key, position)
    SELECT incoming.id, $1, title, incoming.column_key, COALESCE(last, 0) + offset_in_column
    FROM incoming LEFT JOIN current_positions USING (column_key)`,
    [
      user,
      input.map((task) => task.id),
      input.map((task) => task.title),
      input.map((task) => task.column),
    ],
  );
  return input;
}

export async function moveTask(client: PoolClient, user: string, id: string, column: Column) {
  const current = await client.query<Task>(
    "SELECT id, title, column_key AS column FROM tasks WHERE user_id = $1 AND id = $2",
    [user, id],
  );
  const task = current.rows[0];
  if (!task) {
    throw new BoardError(404, "TASK_NOT_FOUND", "Tarefa não encontrada.");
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
