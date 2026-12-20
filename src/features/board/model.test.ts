import { describe, expect, it } from "vitest";
import {
  COLUMNS,
  create,
  DESCRIPTION_MAX,
  DESCRIPTION_TOO_LONG,
  emptyTaskDraft,
  getLabelSuggestions,
  isColumn,
  isValidTaskList,
  LABEL_MAX,
  LABEL_TOO_LONG,
  move,
  normalizeLabelKey,
  type Task,
  TITLE_REQUIRED_SAVE,
  validateTaskDraft,
} from "./model";

const baseTasks: readonly Task[] = [
  { id: "t1", title: "Revisar orçamento mensal", column: "backlog" },
  { id: "t2", title: "Responder e-mails", column: "today" },
  { id: "t3", title: "Escrever relatório", column: "doing" },
  { id: "t4", title: "Pagar conta de luz", column: "done" },
];

describe("create", () => {
  it("cria a tarefa no fim de Backlog com o título aparado", () => {
    const result = create([], "t1", "  Revisar orçamento mensal  ");

    expect(result).toEqual({
      ok: true,
      value: [{ id: "t1", title: "Revisar orçamento mensal", column: "backlog" }],
    });
  });

  it("preserva espaços internos e caracteres especiais no título", () => {
    const result = create([], "t1", "  Planejar  sprint <b>& café  ");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value[0]?.title).toBe("Planejar  sprint <b>& café");
    }
  });

  it("acrescenta ao fim de Backlog sem alterar a lista original", () => {
    const tasks: readonly Task[] = [
      { id: "t1", title: "Primeira", column: "backlog" },
      { id: "t2", title: "Segunda", column: "today" },
    ];
    const snapshot = structuredClone(tasks);

    const result = create(tasks, "t3", "Terceira");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).not.toBe(tasks);
      expect(result.value.map((task) => task.id)).toEqual(["t1", "t2", "t3"]);
      expect(result.value[2]).toEqual({
        id: "t3",
        title: "Terceira",
        column: "backlog",
      });
    }
    expect(tasks).toEqual(snapshot);
  });

  it("rejeita título vazio ou só com espaços com TITLE_REQUIRED", () => {
    for (const title of ["", "   ", "\n\t "]) {
      const result = create(baseTasks, "t9", title);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("TITLE_REQUIRED");
        expect(result.message).toBe("Informe um título para criar a tarefa.");
      }
    }
  });

  it("rejeita ID vazio com INVALID_ID", () => {
    const result = create(baseTasks, "   ", "Nova tarefa");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_ID");
    }
  });

  it("rejeita ID duplicado com DUPLICATE_ID sem alterar a lista", () => {
    const result = create(baseTasks, "t2", "Outra tarefa");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("DUPLICATE_ID");
    }
    expect(baseTasks).toHaveLength(4);
  });
});

describe("move", () => {
  it("remove da origem e acrescenta ao fim do destino preservando ID e título", () => {
    const snapshot = structuredClone(baseTasks);

    const result = move(baseTasks, "t1", "done");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.moved).toBe(true);
      expect(result.tasks).not.toBe(baseTasks);
      expect(result.tasks.map((task) => task.id)).toEqual(["t2", "t3", "t4", "t1"]);
      expect(result.tasks[3]).toEqual({
        id: "t1",
        title: "Revisar orçamento mensal",
        column: "done",
      });
    }
    expect(baseTasks).toEqual(snapshot);
  });

  it("coloca no fim do destino mesmo quando a origem tem várias tarefas", () => {
    const tasks: readonly Task[] = [
      { id: "a", title: "A", column: "today" },
      { id: "b", title: "B", column: "today" },
      { id: "c", title: "C", column: "today" },
      { id: "d", title: "D", column: "doing" },
    ];

    const result = move(tasks, "b", "doing");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tasks.map((task) => [task.id, task.column])).toEqual([
        ["a", "today"],
        ["c", "today"],
        ["d", "doing"],
        ["b", "doing"],
      ]);
    }
  });

  it("não altera nem cria nova lista quando o ID não existe", () => {
    const snapshot = structuredClone(baseTasks);

    const result = move(baseTasks, "nao-existe", "today");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("TASK_NOT_FOUND");
      expect(result.tasks).toBe(baseTasks);
    }
    expect(baseTasks).toEqual(snapshot);
  });

  it("não altera quando o destino é a mesma coluna", () => {
    const result = move(baseTasks, "t1", "backlog");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("SAME_COLUMN");
      expect(result.tasks).toBe(baseTasks);
    }
  });

  it("não altera quando o destino é inválido", () => {
    const result = move(baseTasks, "t1", "arquivado");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_COLUMN");
      expect(result.tasks).toBe(baseTasks);
    }
  });

  it("não tem limite de quantidade em Hoje", () => {
    let tasks: readonly Task[] = [];
    for (let index = 0; index < 5; index += 1) {
      const created = create(tasks, `id-${index}`, `Tarefa ${index}`);
      expect(created.ok).toBe(true);
      if (!created.ok) {
        return;
      }
      const moved = move(created.value, `id-${index}`, "today");
      expect(moved.ok).toBe(true);
      if (!moved.ok) {
        return;
      }
      tasks = moved.tasks;
    }

    expect(tasks.filter((task) => task.column === "today")).toHaveLength(5);
  });
});

describe("validadores e colunas", () => {
  it("expõe as quatro colunas na ordem fixa", () => {
    expect(COLUMNS).toEqual(["backlog", "today", "doing", "done"]);
  });

  it("reconhece apenas colunas válidas", () => {
    for (const column of COLUMNS) {
      expect(isColumn(column)).toBe(true);
    }
    expect(isColumn("arquivado")).toBe(false);
    expect(isColumn("")).toBe(false);
    expect(isColumn(null)).toBe(false);
    expect(isColumn(1)).toBe(false);
  });

  it("valida listas de tarefas para persistência", () => {
    expect(isValidTaskList(baseTasks)).toBe(true);
    expect(isValidTaskList([])).toBe(true);
    expect(isValidTaskList([{ id: "t1", title: "   ", column: "backlog" }])).toBe(false);
    expect(isValidTaskList([{ id: "t1", title: "Ok", column: "invalida" }])).toBe(false);
    expect(
      isValidTaskList([
        { id: "t1", title: "A", column: "backlog" },
        { id: "t1", title: "B", column: "today" },
      ]),
    ).toBe(false);
    expect(isValidTaskList([{ id: "", title: "Ok", column: "backlog" }])).toBe(false);
    expect(isValidTaskList([null])).toBe(false);
    expect(isValidTaskList({ tasks: [] })).toBe(false);
  });
});

describe("detalhes da tarefa", () => {
  it("normaliza opcionais em branco para null e preserva prioridade e texto aparado", () => {
    const result = validateTaskDraft(
      {
        title: "  Revisar orçamento  ",
        description: "  Conferir contas  ",
        priority: "high",
        label: "  Casa  ",
      },
      TITLE_REQUIRED_SAVE,
    );

    expect(result).toEqual({
      ok: true,
      details: {
        title: "Revisar orçamento",
        description: "Conferir contas",
        priority: "high",
        label: "Casa",
      },
    });

    const blank = validateTaskDraft(
      { ...emptyTaskDraft(), title: "Só título", description: "   ", label: "  " },
      TITLE_REQUIRED_SAVE,
    );
    expect(blank).toEqual({
      ok: true,
      details: { title: "Só título", description: null, priority: null, label: null },
    });
  });

  it("bloqueia título vazio informando o campo e preservando o restante", () => {
    const result = validateTaskDraft(
      { title: "   ", description: "Descrição preservada", priority: "medium", label: "Casa" },
      TITLE_REQUIRED_SAVE,
    );

    expect(result).toEqual({
      ok: false,
      errors: { title: TITLE_REQUIRED_SAVE },
      firstField: "title",
    });
  });

  it("conta pontos de código Unicode nos limites de 500 e 30 caracteres", () => {
    const accepted = validateTaskDraft(
      {
        title: "Limites",
        description: "🚀".repeat(DESCRIPTION_MAX),
        priority: null,
        label: "🌱".repeat(LABEL_MAX),
      },
      TITLE_REQUIRED_SAVE,
    );
    expect(accepted.ok).toBe(true);

    const tooLongDescription = validateTaskDraft(
      {
        title: "Limites",
        description: "a".repeat(DESCRIPTION_MAX + 1),
        priority: null,
        label: "",
      },
      TITLE_REQUIRED_SAVE,
    );
    expect(tooLongDescription).toEqual({
      ok: false,
      errors: { description: DESCRIPTION_TOO_LONG },
      firstField: "description",
    });

    const tooLongLabel = validateTaskDraft(
      {
        title: "Limites",
        description: "",
        priority: null,
        label: "b".repeat(LABEL_MAX + 1),
      },
      TITLE_REQUIRED_SAVE,
    );
    expect(tooLongLabel).toEqual({
      ok: false,
      errors: { label: LABEL_TOO_LONG },
      firstField: "label",
    });
  });

  it("deriva sugestões de etiquetas do quadro sem duplicar por caixa ou NFC", () => {
    const tasks: readonly Task[] = [
      { id: "t1", title: "A", column: "backlog", label: " Casa " },
      { id: "t2", title: "B", column: "today", label: "casa" },
      { id: "t3", title: "C", column: "done", label: "Café" },
      { id: "t4", title: "D", column: "doing", label: "cafe\u0301" },
      { id: "t5", title: "E", column: "backlog", label: null },
    ];

    expect(normalizeLabelKey("  CAFÉ ")).toBe("café");
    expect(getLabelSuggestions(tasks)).toEqual(["Casa", "Café"]);
  });
});
