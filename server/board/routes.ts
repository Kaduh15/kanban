import type { FastifyInstance, FastifyReply } from "fastify";
import type { Pool } from "pg";
import { readToken, tokenHash } from "../auth/session.ts";
import { isColumn, isTitle, isUuid, legacyTasks, object } from "./input.ts";
import { BoardError, boardStore, insertTasks, moveTask, sessionRequired } from "./store.ts";

function invalid(reply: FastifyReply, field?: string) {
  return reply
    .code(400)
    .send({ error: { code: "VALIDATION", message: "Dados inválidos.", field } });
}

function sessionHash(header: string | undefined) {
  const token = readToken(header);
  if (!token) throw sessionRequired();
  return tokenHash(token);
}

export async function registerBoard(app: FastifyInstance, pool: Pool, origin: string) {
  const store = boardStore(pool);
  await app.register(async (board) => {
    board.addHook("onRequest", async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      if (request.method === "GET" || request.method === "HEAD") return;
      if (request.headers.origin !== origin) {
        return reply
          .code(403)
          .send({ error: { code: "ORIGIN_DENIED", message: "Origem não permitida." } });
      }
      if (
        request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json"
      ) {
        return invalid(reply);
      }
    });

    board.setErrorHandler((error, _request, reply) => {
      if (error instanceof BoardError) {
        return reply
          .code(error.status)
          .send({ error: { code: error.code, message: error.message } });
      }
      if (error && typeof error === "object") {
        if ("statusCode" in error && [400, 413, 415].includes(Number(error.statusCode))) {
          return invalid(reply);
        }
        if (
          ("code" in error && /^(08|57P0|53300|ECONN|ETIMEDOUT)/.test(String(error.code))) ||
          (error instanceof Error && /connection|timeout/i.test(error.message))
        ) {
          return reply
            .code(503)
            .send({ error: { code: "UNAVAILABLE", message: "Serviço indisponível." } });
        }
      }
      return reply
        .code(500)
        .send({ error: { code: "INTERNAL", message: "Não foi possível concluir a solicitação." } });
    });

    board.get("/api/tasks", (request) => store.list(sessionHash(request.headers.cookie)));

    board.post("/api/tasks", async (request, reply) => {
      const session = sessionHash(request.headers.cookie);
      const body = object(request.body);
      const { operationId, title } = body;
      if (!isUuid(operationId)) return invalid(reply, "operationId");
      if (!isTitle(title)) return invalid(reply, "title");
      if (Object.keys(body).length !== 2) return invalid(reply);
      const result = await store.mutate(
        session,
        operationId,
        { kind: "create", title },
        async (client, user) => {
          const [task] = await insertTasks(client, user, [
            { title: title.trim(), column: "backlog" },
          ]);
          return { task };
        },
      );
      return reply.code(201).send(result);
    });

    board.patch<{ Params: { id: string } }>("/api/tasks/:id", async (request, reply) => {
      const session = sessionHash(request.headers.cookie);
      const id = request.params.id.toLowerCase();
      const body = object(request.body);
      const { operationId, column } = body;
      if (!isUuid(operationId)) return invalid(reply, "operationId");
      if (!isColumn(column)) return invalid(reply, "column");
      if (Object.keys(body).length !== 2) return invalid(reply);
      if (!isUuid(id)) throw new BoardError(404, "TASK_NOT_FOUND", "Tarefa não encontrada.");
      return store.mutate(
        session,
        operationId,
        { kind: "move", id, column },
        async (client, user) => ({
          task: await moveTask(client, user, id, column),
        }),
      );
    });

    board.post("/api/tasks/import", async (request, reply) => {
      const session = sessionHash(request.headers.cookie);
      const body = object(request.body);
      const { operationId } = body;
      if (!isUuid(operationId)) return invalid(reply, "operationId");
      const tasks = legacyTasks(body.tasks);
      if (!tasks) return invalid(reply, "tasks");
      if (Object.keys(body).length !== 2) return invalid(reply);
      return store.mutate(session, operationId, { kind: "import", tasks }, async (client, user) => {
        await insertTasks(
          client,
          user,
          tasks.map(({ title, column }) => ({ title: title.trim(), column })),
        );
        return { imported: tasks.length };
      });
    });
  });
}
