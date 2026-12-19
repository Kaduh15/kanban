import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "./model";
import { BOARD_VERSION, load, STORAGE_KEY, save } from "./storage";

const sampleTasks: readonly Task[] = [
  { id: "t1", title: "Revisar orçamento mensal", column: "backlog" },
  { id: "t2", title: "Responder e-mails", column: "today" },
  { id: "t3", title: "Escrever relatório", column: "doing" },
  { id: "t4", title: "Pagar conta de luz", column: "done" },
];

beforeEach(() => {
  window.localStorage.clear();
});

describe("load", () => {
  it("trata chave ausente como lista vazia sem gravar nada", () => {
    const result = load();

    expect(result).toEqual({ ok: true, value: [] });
    expect(window.localStorage.length).toBe(0);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("lê o snapshot salvo preservando ordem, títulos e colunas", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: BOARD_VERSION, tasks: sampleTasks }),
    );

    const result = load();

    expect(result).toEqual({ ok: true, value: sampleTasks });
  });

  it("aceita quadro válido sem tarefas", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, tasks: [] }));

    expect(load()).toEqual({ ok: true, value: [] });
  });

  it("retorna READ_ERROR para JSON corrompido", () => {
    window.localStorage.setItem(STORAGE_KEY, "{nao-e-json");

    const result = load();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("READ_ERROR");
      expect(result.message).toBe(
        "Não foi possível ler as tarefas salvas neste navegador. As tarefas atuais continuam nesta tela, mas nenhuma alteração será gravada até a leitura funcionar.",
      );
    }
  });

  it.each([
    ["versão diferente", { version: 2, tasks: [] }],
    ["versão como texto", { version: "1", tasks: [] }],
    ["sem versão", { tasks: [] }],
    ["tasks não é lista", { version: 1, tasks: {} }],
    ["conteúdo nulo", null],
    ["lista no lugar de objeto", []],
    ["tarefa nula", { version: 1, tasks: [null] }],
    ["coluna inválida", { version: 1, tasks: [{ id: "a", title: "A", column: "todo" }] }],
    ["título vazio", { version: 1, tasks: [{ id: "a", title: "   ", column: "backlog" }] }],
    ["título não textual", { version: 1, tasks: [{ id: "a", title: 42, column: "backlog" }] }],
    ["ID vazio", { version: 1, tasks: [{ id: " ", title: "A", column: "backlog" }] }],
    [
      "IDs duplicados",
      {
        version: 1,
        tasks: [
          { id: "a", title: "A", column: "backlog" },
          { id: "a", title: "B", column: "today" },
        ],
      },
    ],
  ])("retorna READ_ERROR para %s", (_label, payload) => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));

    const result = load();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("READ_ERROR");
    }
  });

  it("protege falha de acesso ao storage ao ler", () => {
    vi.spyOn(window.localStorage, "getItem").mockImplementation(() => {
      throw new DOMException("Acesso negado", "SecurityError");
    });

    const result = load();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("READ_ERROR");
    }
  });

  it("protege falha ao acessar o próprio localStorage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Acesso negado", "SecurityError");
    });

    const result = load();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("READ_ERROR");
    }
  });
});

describe("save", () => {
  it("grava snapshot completo com versão e tarefas", () => {
    const result = save(sampleTasks);

    expect(result).toEqual({ ok: true, value: undefined });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify({ version: 1, tasks: sampleTasks }),
    );
    expect(load()).toEqual({ ok: true, value: sampleTasks });
  });

  it("substitui o snapshot anterior por completo", () => {
    save(sampleTasks);
    const nextTasks: readonly Task[] = [{ id: "t9", title: "Única tarefa", column: "today" }];

    save(nextTasks);

    expect(load()).toEqual({ ok: true, value: nextTasks });
    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toContain("t1");
  });

  it("grava apenas os campos do contrato, sem mutar a lista recebida", () => {
    const tasksWithExtra = [
      { id: "t1", title: "Tarefa", column: "backlog", extra: true },
    ] as unknown as readonly Task[];
    const snapshot = structuredClone(tasksWithExtra);

    expect(save(tasksWithExtra).ok).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify({ version: 1, tasks: [{ id: "t1", title: "Tarefa", column: "backlog" }] }),
    );
    expect(tasksWithExtra).toEqual(snapshot);
  });

  it("retorna WRITE_ERROR quando a cota do navegador estoura", () => {
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("Quota excedida", "QuotaExceededError");
    });

    const result = save(sampleTasks);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("WRITE_ERROR");
      expect(result.message).toBe(
        "Não foi possível salvar as alterações neste navegador. As tarefas continuam nesta tela, mas podem não permanecer ao recarregar.",
      );
    }
  });

  it("retorna WRITE_ERROR quando o acesso ao storage está bloqueado", () => {
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("Acesso negado", "SecurityError");
    });

    const result = save(sampleTasks);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("WRITE_ERROR");
    }
  });

  it("retorna WRITE_ERROR ao acessar o próprio localStorage bloqueado", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Acesso negado", "SecurityError");
    });

    const result = save(sampleTasks);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("WRITE_ERROR");
    }
  });

  it("recusa snapshot inválido sem sobrescrever o que já estava salvo", () => {
    save(sampleTasks);
    const invalid = [{ id: "t1", title: "   ", column: "backlog" }] as unknown as readonly Task[];

    const result = save(invalid);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("WRITE_ERROR");
    }
    expect(load()).toEqual({ ok: true, value: sampleTasks });
  });
});
