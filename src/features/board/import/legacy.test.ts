import { afterEach, describe, expect, it } from "vitest";
import { STORAGE_KEY } from "../storage";
import { formatImportSummary, parseLegacyBoard, readLegacyBatch, summarizeTasks } from "./legacy";
import {
  clearImportOperation,
  declineImportInSession,
  getImportOperation,
  IMPORT_STATE_KEY,
  isImportDeclinedInSession,
  markImportOperationConfirmed,
  savePendingImportOperation,
} from "./storage";

afterEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const rawOf = (tasks: unknown[]) => JSON.stringify({ version: 1, tasks });

describe("lote legado v1", () => {
  it("lê tarefas válidas preservando ordem e calcula o resumo por coluna", () => {
    const raw = rawOf([
      { id: "a", title: "Backlog", column: "backlog" },
      { id: "b", title: "Hoje 1", column: "today" },
      { id: "c", title: "Hoje 2", column: "today" },
      { id: "d", title: "Andamento", column: "doing" },
      { id: "e", title: "Concluído", column: "done" },
    ]);

    const parsed = parseLegacyBoard(raw);

    expect(parsed?.tasks.map((task) => task.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(parsed?.summary).toEqual({
      total: 5,
      counts: { backlog: 1, today: 2, doing: 1, done: 1 },
    });
    expect(formatImportSummary(parsed?.summary ?? summarizeTasks([]))).toBe(
      "5 tarefas locais · Backlog (1) · Hoje (2) · Em andamento (1) · Concluído (1)",
    );
  });

  it("usa singular no resumo de uma tarefa", () => {
    const summary = summarizeTasks([{ id: "a", title: "Única", column: "today" }]);

    expect(formatImportSummary(summary)).toBe(
      "1 tarefa local · Backlog (0) · Hoje (1) · Em andamento (0) · Concluído (0)",
    );
  });

  it.each([
    ["JSON inválido", "{nao-e-json"],
    ["versão diferente", JSON.stringify({ version: 2, tasks: [] })],
    ["tasks não é lista", JSON.stringify({ version: 1, tasks: {} })],
    ["tarefa nula", JSON.stringify({ version: 1, tasks: [null] })],
    ["campo extra na tarefa", rawOf([{ id: "a", title: "A", column: "backlog", extra: true }])],
    ["coluna inválida", rawOf([{ id: "a", title: "A", column: "todo" }])],
    ["título vazio", rawOf([{ id: "a", title: "   ", column: "backlog" }])],
    ["título com NUL", rawOf([{ id: "a", title: "A\u0000B", column: "backlog" }])],
    ["título com surrogate isolado", rawOf([{ id: "a", title: "\ud800", column: "backlog" }])],
    ["ID vazio", rawOf([{ id: " ", title: "A", column: "backlog" }])],
    [
      "IDs duplicados",
      rawOf([
        { id: "a", title: "A", column: "backlog" },
        { id: "a", title: "B", column: "today" },
      ]),
    ],
  ])("recusa %s", (_label, raw) => {
    expect(parseLegacyBoard(raw)).toBeNull();
  });

  it("não oferece lote quando a chave está ausente, vazia ou é inválida", () => {
    expect(readLegacyBatch()).toBeNull();

    window.localStorage.setItem(STORAGE_KEY, rawOf([]));
    expect(readLegacyBatch()).toBeNull();

    window.localStorage.setItem(STORAGE_KEY, "{corrompido");
    expect(readLegacyBatch()).toBeNull();
  });

  it("lê o lote válido com hash estável e sem gravar no storage", () => {
    const raw = rawOf([{ id: "a", title: "Antiga", column: "today" }]);
    window.localStorage.setItem(STORAGE_KEY, raw);

    const first = readLegacyBatch();
    const second = readLegacyBatch();

    expect(first?.raw).toBe(raw);
    expect(first?.hash).toBe(second?.hash);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });
});

describe("estado persistido da importação", () => {
  const record = {
    batchHash: "abc123:10",
    operationId: "11111111-1111-4111-8111-111111111111",
    summary: { total: 1, counts: { backlog: 1, today: 0, doing: 0, done: 0 } },
  };

  it("associa operação pendente e confirmação por conta", () => {
    expect(savePendingImportOperation("u1", record)).toBe(true);
    expect(getImportOperation("u1")).toEqual(record);
    expect(getImportOperation("u2")).toBeNull();

    const confirmed = { ...record, confirmed: { imported: 1 } };
    expect(markImportOperationConfirmed("u1", confirmed)).toBe(true);
    expect(getImportOperation("u1")).toEqual(confirmed);

    clearImportOperation("u1");
    expect(getImportOperation("u1")).toBeNull();
    expect(window.localStorage.getItem(IMPORT_STATE_KEY)).toBeNull();
  });

  it("mantém a operação de uma conta ao salvar outra conta", () => {
    savePendingImportOperation("u1", record);
    savePendingImportOperation("u2", { ...record, operationId: "op-2" });

    expect(getImportOperation("u1")?.operationId).toBe(record.operationId);
    expect(getImportOperation("u2")?.operationId).toBe("op-2");

    clearImportOperation("u1");
    expect(getImportOperation("u1")).toBeNull();
    expect(getImportOperation("u2")?.operationId).toBe("op-2");
  });

  it("ignora estado persistido corrompido sem quebrar", () => {
    window.localStorage.setItem(IMPORT_STATE_KEY, "{corrompido");
    expect(getImportOperation("u1")).toBeNull();

    window.localStorage.setItem(
      IMPORT_STATE_KEY,
      JSON.stringify({ version: 2, accounts: { u1: record } }),
    );
    expect(getImportOperation("u1")).toBeNull();

    window.localStorage.setItem(
      IMPORT_STATE_KEY,
      JSON.stringify({ version: 1, accounts: { u1: { batchHash: 42 } } }),
    );
    expect(getImportOperation("u1")).toBeNull();
  });

  it("suprime a oferta por conta apenas na sessão do navegador", () => {
    expect(isImportDeclinedInSession("u1")).toBe(false);
    declineImportInSession("u1");

    expect(isImportDeclinedInSession("u1")).toBe(true);
    expect(isImportDeclinedInSession("u2")).toBe(false);
    expect(window.localStorage.length).toBe(0);
  });
});
