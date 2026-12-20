import { describe, expect, it } from "vitest";
import {
  activeFilterCriteria,
  describeActiveFilters,
  EMPTY_FILTERS,
  filterTasks,
  hasActiveFilters,
  normalizeSearchText,
} from "./filters";
import type { Task } from "./model";

const tasks: readonly Task[] = [
  {
    id: "t1",
    title: "Revisar orçamento mensal",
    column: "today",
    description: "Conferir despesas fixas do mês",
    priority: "high",
    label: "Casa",
  },
  {
    id: "t2",
    title: "Planejar viagem de férias",
    column: "backlog",
    description: "Listar datas e ORÇAMENTO estimado",
    priority: "medium",
    label: "Pessoal",
  },
  {
    id: "t3",
    title: "Responder e-mails da escola",
    column: "today",
    description: "Confirmar reunião de quinta",
    priority: "low",
    label: "Família",
  },
  { id: "t4", title: "Trocar lâmpada da sala", column: "done" },
  {
    id: "t5",
    title: "Fazer compras da semana",
    column: "backlog",
    priority: "high",
    label: "casa",
  },
];

describe("filtros locais do quadro", () => {
  it("normaliza busca com NFC e caixa pt-BR preservando acentos", () => {
    expect(normalizeSearchText("  ORÇAMENTO  ")).toBe("orçamento");
    expect(normalizeSearchText("Orçamento")).not.toBe(normalizeSearchText("orcamento"));
    expect(
      filterTasks(tasks, { ...EMPTY_FILTERS, query: "ORÇAMENTO" }).map((task) => task.id),
    ).toEqual(["t1", "t2"]);
    expect(filterTasks(tasks, { ...EMPTY_FILTERS, query: "orcamento" })).toHaveLength(0);
    expect(
      filterTasks(tasks, { ...EMPTY_FILTERS, query: "conferir DESPESAS" }).map((task) => task.id),
    ).toEqual(["t1"]);
  });

  it("critério vazio ou só espaços é neutro e preserva ordem e lista original", () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ query: "   ", priority: null, label: "  " })).toBe(false);
    expect(activeFilterCriteria({ query: " ", priority: null, label: null })).toEqual([]);
    expect(filterTasks(tasks, { query: "  ", priority: null, label: " " })).toBe(tasks);
  });

  it("combina busca, prioridade exata e etiqueta normalizada com E lógico", () => {
    expect(
      filterTasks(tasks, { query: "orçamento", priority: "high", label: "CASA" }).map(
        (task) => task.id,
      ),
    ).toEqual(["t1"]);
    expect(
      filterTasks(tasks, { query: "", priority: "high", label: null }).map((task) => task.id),
    ).toEqual(["t1", "t5"]);
    expect(
      filterTasks(tasks, { query: "", priority: null, label: "casa" }).map((task) => task.id),
    ).toEqual(["t1", "t5"]);
    expect(
      filterTasks(tasks, { query: "sem correspondência", priority: "low", label: "Casa" }),
    ).toHaveLength(0);
  });

  it("etiqueta normaliza trim, NFC e caixa mas não ignora acento; sem etiqueta nunca casa filtro ativo", () => {
    const accented: Task = {
      id: "t6",
      title: "Conta",
      column: "backlog",
      label: "Família",
    };
    expect(
      filterTasks([...tasks, accented], { query: "", priority: null, label: "FAMILIA" }),
    ).toHaveLength(0);
    expect(
      filterTasks([...tasks, accented], { query: "", priority: null, label: " família " }).map(
        (task) => task.id,
      ),
    ).toEqual(["t3", "t6"]);
    expect(filterTasks(tasks, { query: "", priority: null, label: "Casa" })).not.toContainEqual(
      expect.objectContaining({ id: "t4" }),
    );
  });

  it("descreve critérios ativos e conta cada critério uma vez", () => {
    const filters = { query: " orçamento ", priority: "high" as const, label: "Casa" };
    expect(activeFilterCriteria(filters)).toEqual(["“orçamento”", "Alta", "#Casa"]);
    expect(describeActiveFilters(filters)).toBe("“orçamento” + Alta + #Casa");
    expect(describeActiveFilters({ query: "", priority: null, label: "Casa" })).toBe("#Casa");
    expect(describeActiveFilters({ query: "xyz", priority: null, label: null })).toBe("“xyz”");
  });
});
