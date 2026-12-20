import { describe, expect, it, vi } from "vitest";
import {
  createOperationId,
  createTask,
  deleteTask,
  editTaskDetails,
  getTasks,
  importTasks,
  moveTask,
} from "./tasks";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const task = {
  id: "t1",
  title: "Revisar orçamento",
  column: "backlog",
  description: null,
  priority: null,
  label: null,
} as const;
const legacyTask = { id: "t1", title: "Revisar orçamento", column: "backlog" } as const;

describe("API de tarefas", () => {
  it("busca as tarefas da conta com fetch same-origin e sem cache", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ tasks: [legacyTask] }));

    const result = await getTasks();

    expect(result).toEqual({ ok: true, status: 200, data: { tasks: [task] } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks");
    expect(init).toMatchObject({
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("cria tarefa com operationId e valida a resposta", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ task }, 201));

    const result = await createTask({ operationId: "op-1", title: "Revisar orçamento" });

    expect(result).toEqual({ ok: true, status: 201, data: { task } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      operationId: "op-1",
      title: "Revisar orçamento",
    });
  });

  it("move tarefa com PATCH codificando o id e enviando operationId e coluna", async () => {
    const moved = { ...task, column: "today" } as const;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ task: moved }));

    const result = await moveTask("t/1", { operationId: "op-2", column: "today" });

    expect(result).toEqual({ ok: true, status: 200, data: { task: moved } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks/t%2F1");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ operationId: "op-2", column: "today" });
  });

  it("propaga erros tipados do servidor", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ error: { code: "SESSION_REQUIRED", message: "Entre para continuar." } }, 401),
    );

    const result = await getTasks();

    expect(result).toMatchObject({
      ok: false,
      status: 401,
      code: "SESSION_REQUIRED",
      message: "Entre para continuar.",
      networkError: false,
      aborted: false,
    });
  });

  it("propaga 409 TODAY_LIMIT_REACHED do movimento", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "TODAY_LIMIT_REACHED",
            message: "Hoje atingiu o limite de 3 tarefas.",
          },
        },
        409,
      ),
    );

    const result = await moveTask("t1", { operationId: "op-2", column: "today" });

    expect(result).toMatchObject({
      ok: false,
      status: 409,
      code: "TODAY_LIMIT_REACHED",
      message: "Hoje atingiu o limite de 3 tarefas.",
      networkError: false,
    });
  });

  it("trata respostas inválidas como INVALID_RESPONSE", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ tasks: [{ id: "t1", title: "x", column: "hoje" }] }))
      .mockResolvedValueOnce(jsonResponse({ task: { id: "t1", title: "", column: "today" } }))
      .mockResolvedValueOnce(jsonResponse({}));

    const invalidList = await getTasks();
    const invalidTask = await createTask({ operationId: "op-1", title: "x" });
    const missingTask = await moveTask("t1", { operationId: "op-2", column: "today" });

    expect(invalidList).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });
    expect(invalidTask).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });
    expect(missingTask).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("importa o lote legado com operationId e valida a resposta", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ imported: 1 }));

    const result = await importTasks({ operationId: "op-3", tasks: [task] });

    expect(result).toEqual({ ok: true, status: 200, data: { imported: 1 } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks/import");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ operationId: "op-3", tasks: [task] });
  });

  it("trata resposta inválida da importação como INVALID_RESPONSE", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ imported: -1 }))
      .mockResolvedValueOnce(jsonResponse({ imported: "1" }))
      .mockResolvedValueOnce(jsonResponse({}));

    expect(await importTasks({ operationId: "op-3", tasks: [task] })).toMatchObject({
      ok: false,
      code: "INVALID_RESPONSE",
    });
    expect(await importTasks({ operationId: "op-3", tasks: [task] })).toMatchObject({
      ok: false,
      code: "INVALID_RESPONSE",
    });
    expect(await importTasks({ operationId: "op-3", tasks: [task] })).toMatchObject({
      ok: false,
      code: "INVALID_RESPONSE",
    });
  });

  it("cria tarefa com descrição, prioridade e etiqueta opcionais", async () => {
    const detailed = {
      ...task,
      description: "Conferir despesas",
      priority: "high",
      label: "Casa",
    } as const;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ task: detailed }, 201));

    const result = await createTask({
      operationId: "op-4",
      title: "Revisar orçamento",
      description: "Conferir despesas",
      priority: "high",
      label: "Casa",
    });

    expect(result).toEqual({ ok: true, status: 201, data: { task: detailed } });
    const [, init] = fetchSpy.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toEqual({
      operationId: "op-4",
      title: "Revisar orçamento",
      description: "Conferir despesas",
      priority: "high",
      label: "Casa",
    });
  });

  it("edita detalhes com PUT no subrecurso da tarefa e valida a resposta", async () => {
    const edited = {
      ...task,
      title: "Editada",
      description: null,
      priority: "low",
      label: "Estudos",
      column: "today",
    } as const;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ task: edited }));

    const result = await editTaskDetails("t/1", {
      operationId: "op-5",
      title: "Editada",
      description: null,
      priority: "low",
      label: "Estudos",
    });

    expect(result).toEqual({ ok: true, status: 200, data: { task: edited } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks/t%2F1/details");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      operationId: "op-5",
      title: "Editada",
      description: null,
      priority: "low",
      label: "Estudos",
    });
  });

  it("exclui tarefa com DELETE e operationId validando deletedId", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ deletedId: "t1" }));

    const result = await deleteTask("t/1", { operationId: "op-6" });

    expect(result).toEqual({ ok: true, status: 200, data: { deletedId: "t1" } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks/t%2F1");
    expect(init?.method).toBe("DELETE");
    expect(JSON.parse(String(init?.body))).toEqual({ operationId: "op-6" });
  });

  it("trata resposta inválida de exclusão como INVALID_RESPONSE", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({ deletedId: " " }));

    expect(await deleteTask("t1", { operationId: "op-6" })).toMatchObject({
      ok: false,
      code: "INVALID_RESPONSE",
    });
    expect(await deleteTask("t1", { operationId: "op-6" })).toMatchObject({
      ok: false,
      code: "INVALID_RESPONSE",
    });
  });

  it("gera operationId no formato UUID", () => {
    const first = createOperationId();
    const second = createOperationId();

    expect(first).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    expect(second).not.toBe(first);
  });
});
