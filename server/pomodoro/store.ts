import type { Pool, PoolClient } from "pg";
import { BoardError, findTask, moveTask, sessionRequired } from "../board/store.ts";

const durations = { focus: 1_500_000, break: 300_000 };
type Mode = keyof typeof durations;
type State = "running" | "paused" | "finished";
type Timer = {
  taskId: string;
  mode: Mode;
  state: State;
  remainingMs: number;
  endsAt: string | null;
  focusCycles: number;
};

export const actions = [
  "startFocus",
  "startBreak",
  "pause",
  "resume",
  "reset",
  "complete",
] as const;
export type Action = (typeof actions)[number];

type SnapshotRow = Omit<Timer, "taskId" | "endsAt"> & {
  taskId: string | null;
  endsAt: Date | null;
  revision: string;
  serverNow: Date;
};

export async function snapshot(db: Pool | PoolClient, key: string, bySession = false) {
  const account = bySession ? "(SELECT user_id FROM sessions WHERE token_hash = $1)" : "$1";
  const { rows } = await db.query<SnapshotRow>(
    `WITH clock AS MATERIALIZED (SELECT clock_timestamp() AS time)
     SELECT users.timer_revision AS revision, clock.time AS "serverNow",
            timers.task_id AS "taskId", mode, state, ends_at AS "endsAt",
            CASE WHEN state = 'running' THEN
              LEAST(CASE mode WHEN 'focus' THEN 1500000 ELSE 300000 END,
                GREATEST(0, ceil(extract(epoch FROM (ends_at - clock.time)) * 1000)))::integer
            ELSE remaining_ms END AS "remainingMs",
            tasks.focus_cycles AS "focusCycles"
     FROM users CROSS JOIN clock
     LEFT JOIN task_timers timers ON timers.user_id = users.id
     LEFT JOIN tasks ON tasks.id = timers.task_id AND tasks.user_id = users.id
     WHERE users.id = ${account} ORDER BY timers.task_id`,
    [key],
  );
  if (!rows[0]) throw sessionRequired();
  return {
    revision: rows[0].revision,
    serverNow: rows[0].serverNow.toISOString(),
    timers: rows.flatMap(({ taskId, mode, state, remainingMs, endsAt, focusCycles }): Timer[] =>
      taskId
        ? [{ taskId, mode, state, remainingMs, endsAt: endsAt?.toISOString() ?? null, focusCycles }]
        : [],
    ),
  };
}

export async function transition(
  db: PoolClient,
  user: string,
  taskId: string,
  revision: string,
  action: Action,
) {
  const task = await findTask(db, user, taskId);
  if (!task) throw new BoardError(404, "TASK_NOT_FOUND", "Tarefa não encontrada.");

  const current = await snapshot(db, user);
  const stale = new BoardError(409, "TIMER_STALE", "O timer mudou. Atualize para continuar.");
  if (current.revision !== revision) throw stale;
  const running = current.timers.find((timer) => timer.state === "running");
  const timer = current.timers.find((item) => item.taskId === taskId);
  if (running?.remainingMs === 0 && action !== "complete") {
    throw new BoardError(409, "TIMER_DUE", "Conclua o timer vencido antes de continuar.");
  }

  async function save(id: string, mode: Mode, state: State, remaining: number) {
    const endsAt = state === "running" ? new Date(Date.parse(current.serverNow) + remaining) : null;
    await db.query(
      `INSERT INTO task_timers (user_id, task_id, mode, state, remaining_ms, ends_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, task_id) DO UPDATE SET
         mode = EXCLUDED.mode, state = EXCLUDED.state,
         remaining_ms = EXCLUDED.remaining_ms, ends_at = EXCLUDED.ends_at`,
      [user, id, mode, state, state === "running" ? null : remaining, endsAt],
    );
  }

  let pausedTaskId: string | undefined;
  async function activate(mode: Mode, remaining: number) {
    if (running && running.taskId !== taskId) {
      await save(running.taskId, running.mode, "paused", running.remainingMs);
      pausedTaskId = running.taskId;
    }
    await save(taskId, mode, "running", remaining);
  }

  switch (action) {
    case "startFocus":
      if (timer && timer.state !== "finished") throw stale;
      if (task.column !== "today" && task.column !== "doing") throw stale;
      await activate("focus", durations.focus);
      if (task.column === "today") await moveTask(db, user, taskId, "doing");
      break;
    case "startBreak":
      if (timer?.mode !== "focus" || timer.state !== "finished") throw stale;
      await activate("break", durations.break);
      break;
    case "resume":
      if (timer?.state !== "paused") throw stale;
      await activate(timer.mode, timer.remainingMs);
      break;
    case "pause":
      if (timer?.state !== "running") throw stale;
      await save(taskId, timer.mode, "paused", timer.remainingMs);
      break;
    case "reset": {
      const mode = timer?.mode ?? "focus";
      await save(taskId, mode, "paused", durations[mode]);
      break;
    }
    case "complete":
      if (timer?.state !== "running" || timer.remainingMs !== 0) throw stale;
      await save(taskId, timer.mode, "finished", 0);
      if (timer.mode === "focus") {
        await db.query(
          "UPDATE tasks SET focus_cycles = focus_cycles + 1 WHERE user_id = $1 AND id = $2",
          [user, taskId],
        );
      }
      break;
  }

  await db.query("UPDATE users SET timer_revision = timer_revision + 1 WHERE id = $1", [user]);
  return { timer: pausedTaskId ? { pausedTaskId } : {} };
}
