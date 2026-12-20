import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { isUuid, object } from "../board/input.ts";
import { type boardStore, findTask } from "../board/store.ts";
import { type Action, actions, snapshot, transition } from "./store.ts";

function isAction(value: unknown): value is Action {
  return actions.some((action) => action === value);
}

export function registerPomodoro(
  app: FastifyInstance,
  pool: Pool,
  store: ReturnType<typeof boardStore>,
  sessionHash: (cookie: string | undefined) => string,
) {
  app.get("/api/pomodoro", (request) => snapshot(pool, sessionHash(request.headers.cookie), true));

  app.post("/api/pomodoro", async (request, reply) => {
    const session = sessionHash(request.headers.cookie);
    const body = object(request.body);
    const { operationId, taskId, revision, action } = body;
    if (
      Object.keys(body).length !== 4 ||
      !isUuid(operationId) ||
      !isUuid(taskId) ||
      typeof revision !== "string" ||
      !/^(0|[1-9]\d{0,18})$/.test(revision) ||
      !isAction(action)
    ) {
      return reply.code(400).send({ error: { code: "VALIDATION", message: "Dados inválidos." } });
    }

    const target = taskId.toLowerCase();
    return store.mutate(
      session,
      operationId,
      { kind: "pomodoro", taskId: target, revision, action },
      (client, user) => transition(client, user, target, revision, action),
      undefined,
      async (client, user, receipt) => {
        const current = await snapshot(client, user);
        const pausedTaskId = "timer" in receipt ? receipt.timer.pausedTaskId : undefined;
        const response = pausedTaskId ? { ...current, pausedTaskId } : current;
        if (action !== "startFocus") return response;
        return { ...response, task: await findTask(client, user, target) };
      },
    );
  });
}
