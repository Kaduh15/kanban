import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountTasks,
  createMockAuthState,
  installMockAuthApi,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";

const READY_STATE = '[data-board-phase="ready"]';
const PASSWORD = "uma senha bem longa";

async function openBoard(
  page: Page,
  context: BrowserContext,
  tasks: ReturnType<typeof mockTask>[],
) {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, tasks);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();
  return { account, state, api };
}

function cardByTitle(page: Page, title: string) {
  return page.locator(".task-card").filter({
    has: page.locator(".task-title", { hasText: title }),
  });
}

function visibleTitles(page: Page) {
  return page.locator(".task-card .task-title");
}

test("busca e filtros combinados mantêm total real de Hoje, mostram nenhum resultado e Limpar filtros restaura o quadro", async ({
  page,
  context,
}) => {
  const tasks = [
    mockTask("Revisar orçamento mensal", "today", undefined, {
      description: "Conferir despesas fixas do mês",
      priority: "high",
      label: "Casa",
    }),
    mockTask("Responder e-mails da escola", "today", undefined, {
      description: "Confirmar reunião de quinta",
      priority: "low",
      label: "Família",
    }),
    mockTask("Fazer compras da semana", "today"),
    mockTask("Planejar viagem de férias", "backlog", undefined, {
      description: "Listar datas e orçamento estimado",
      priority: "medium",
      label: "Pessoal",
    }),
    mockTask("Orçamento da casa", "backlog", undefined, {
      description: "Revisar contas",
      priority: "high",
      label: "Trabalho",
    }),
    mockTask("Trocar lâmpada", "done"),
  ];
  await openBoard(page, context, tasks);
  const search = page.getByLabel("Buscar por texto");
  const priority = page.getByLabel("Prioridade");
  const label = page.getByLabel("Etiqueta");
  const severity = page.locator(".today-counter");
  const todayHelp = page.locator(".today-filter-help");
  const banner = page.locator(".board-filter-banner");
  const clear = page.getByRole("button", { name: "Limpar filtros" });

  await expect(search).toHaveAttribute("placeholder", "Buscar título ou descrição…");
  await expect(priority).toHaveValue("");
  await expect(label).toHaveValue("");
  await expect(label.locator("option")).toHaveCount(5);
  expect((await label.locator("option").allInnerTexts()).sort()).toEqual([
    "#Casa",
    "#Família",
    "#Pessoal",
    "#Trabalho",
    "Todas",
  ]);
  await expect(clear).toHaveCount(0);
  await expect(banner).toHaveCount(0);
  await expect(todayHelp).toHaveCount(0);
  await expect(severity).toHaveText("3/3");
  await expect(severity).toHaveAttribute("data-limit-state", "limit");
  await expect(visibleTitles(page)).toHaveText([
    "Planejar viagem de férias",
    "Orçamento da casa",
    "Revisar orçamento mensal",
    "Responder e-mails da escola",
    "Fazer compras da semana",
    "Trocar lâmpada",
  ]);

  await search.fill("ORÇAMENTO");
  await expect(visibleTitles(page)).toHaveText([
    "Planejar viagem de férias",
    "Orçamento da casa",
    "Revisar orçamento mensal",
  ]);
  await expect(severity).toHaveText("3/3");
  await expect(severity).toHaveAttribute("data-limit-state", "limit");
  await expect(todayHelp).toHaveText("Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).");
  await expect(banner).toHaveText(
    "Filtro ativo: mostrando 3 de 6 tarefas. O contador de Hoje (3/3) continua exibindo o total real salvo na conta (não apenas os cards filtrados).",
  );
  await expect(page.locator(".filter-status")).toHaveText("Filtro ativo · 1 critério");
  await expect(clear).toBeVisible();

  await priority.selectOption("high");
  await expect(visibleTitles(page)).toHaveText(["Orçamento da casa", "Revisar orçamento mensal"]);
  await expect(page.locator(".filter-status")).toHaveText("Filtro ativo · 2 critérios");
  await expect(banner).toContainText("mostrando 2 de 6 tarefas");

  await label.selectOption("Casa");
  await expect(visibleTitles(page)).toHaveText(["Revisar orçamento mensal"]);
  await expect(page.locator(".filter-status")).toHaveText("Filtro ativo · 3 critérios");
  await expect(banner).toContainText("mostrando 1 de 6 tarefas");
  await expect(todayHelp).toHaveText("Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).");
  await expect(severity).toHaveText("3/3");
  await expect(page.locator('[data-column="backlog"] .column-empty')).toHaveText(
    "Nenhum resultado em Backlog",
  );
  await expect(page.locator('[data-column="doing"] .column-empty')).toHaveText(
    "Nenhum resultado em Em andamento",
  );
  await expect(page.locator('[data-column="done"] .column-empty')).toHaveText(
    "Nenhum resultado em Concluído",
  );

  await search.fill("xyz");
  await expect(visibleTitles(page)).toHaveCount(0);
  const emptyResult = page.locator(".filter-empty");
  await expect(emptyResult).toBeVisible();
  await expect(emptyResult.locator(".filter-empty-title")).toHaveText(
    "Nenhuma tarefa encontrada para “xyz” + Alta + #Casa.",
  );
  await expect(emptyResult.locator(".filter-empty-help")).toHaveText(
    "Tente outro termo de busca ou limpe os filtros para ver todo o quadro novamente.",
  );
  await expect(clear).toHaveCount(1);
  await expect(emptyResult.getByRole("button", { name: "Limpar filtros" })).toBeVisible();
  await expect(severity).toHaveText("3/3");
  await expect(severity).toHaveAttribute("data-limit-state", "limit");
  await expect(todayHelp).toHaveText("Mostrando 0 de 3 tarefas salvas em Hoje (filtro ativo).");
  await expect(banner).toContainText("mostrando 0 de 6 tarefas. O contador de Hoje (3/3)");
  await expect(page.locator('[data-column="today"] .column-empty')).toHaveText(
    "Nenhum resultado em Hoje",
  );

  await clear.click();
  await expect(search).toHaveValue("");
  await expect(priority).toHaveValue("");
  await expect(label).toHaveValue("");
  await expect(clear).toHaveCount(0);
  await expect(banner).toHaveCount(0);
  await expect(todayHelp).toHaveCount(0);
  await expect(emptyResult).toHaveCount(0);
  await expect(visibleTitles(page)).toHaveCount(6);
  await expect(severity).toHaveText("3/3");

  await search.fill("conferir DESPESAS");
  await expect(visibleTitles(page)).toHaveText(["Revisar orçamento mensal"]);
  await search.fill("confirmar reunião");
  await expect(visibleTitles(page)).toHaveText(["Responder e-mails da escola"]);
  await search.fill("orcamento");
  await expect(visibleTitles(page)).toHaveCount(0);
  await expect(emptyResult.locator(".filter-empty-title")).toHaveText(
    "Nenhuma tarefa encontrada para “orcamento”.",
  );
});

test("Hoje 3/3 com uma tarefa visível bloqueia quarta entrada por menu e arraste; editar e excluir sob filtro funcionam", async ({
  page,
  context,
}) => {
  const tasks = [
    mockTask("Revisar orçamento", "today", undefined, {
      description: "Conferir despesas",
      priority: "high",
      label: "Casa",
    }),
    mockTask("Responder e-mails", "today", undefined, {
      priority: "low",
      label: "Família",
    }),
    mockTask("Fazer compras", "today"),
    mockTask("Orçamento da casa", "backlog", undefined, {
      description: "Revisar contas",
      priority: "high",
      label: "Casa",
    }),
    mockTask("Planejar viagem", "backlog", undefined, {
      priority: "medium",
      label: "Pessoal",
    }),
  ];
  const { api, state, account } = await openBoard(page, context, tasks);
  const search = page.getByLabel("Buscar por texto");
  const priority = page.getByLabel("Prioridade");
  const label = page.getByLabel("Etiqueta");
  const severity = page.locator(".today-counter");
  const banner = page.locator(".board-filter-banner");
  const todaySection = page.locator('section[data-column="today"]');

  await search.fill("orçamento");
  await priority.selectOption("high");
  await label.selectOption("Casa");
  await expect(visibleTitles(page)).toHaveText(["Orçamento da casa", "Revisar orçamento"]);
  await expect(severity).toHaveText("3/3");
  await expect(page.locator(".today-filter-help")).toHaveText(
    "Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(banner).toContainText("mostrando 2 de 5 tarefas. O contador de Hoje (3/3)");
  const patchRequests = () => api.requests.filter((request) => request.method === "PATCH");

  const backlogCard = cardByTitle(page, "Orçamento da casa");
  await backlogCard.getByRole("button", { name: "Mover para" }).click();
  const blockedToday = backlogCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(blockedToday).toContainText("3/3 · bloqueado");
  await blockedToday.click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlogCard).toHaveCount(1);
  await expect(counterLocation(backlogCard)).resolves.toBe("backlog");
  await expect(severity).toHaveText("3/3");
  expect(patchRequests()).toHaveLength(0);

  await backlogCard.locator(".drag-handle").dragTo(todaySection);
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlogCard).toHaveCount(1);
  await expect(counterLocation(backlogCard)).resolves.toBe("backlog");
  await expect(severity).toHaveText("3/3");
  expect(patchRequests()).toHaveLength(0);
  await expect(search).toHaveValue("orçamento");
  await expect(priority).toHaveValue("high");
  await expect(label).toHaveValue("Casa");

  const todayCard = cardByTitle(page, "Revisar orçamento");
  await todayCard.getByRole("button", { name: "Editar" }).click();
  const editDialog = page.getByRole("dialog");
  await expect(editDialog.getByRole("heading", { name: "Editar tarefa" })).toBeVisible();
  await editDialog.getByLabel("Título *").fill("Revisar orçamento anual");
  await editDialog.getByRole("button", { name: "Salvar tarefa" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const editedCard = cardByTitle(page, "Revisar orçamento anual");
  await expect(editedCard).toBeFocused();
  await expect(visibleTitles(page)).toHaveText(["Orçamento da casa", "Revisar orçamento anual"]);
  await expect(search).toHaveValue("orçamento");
  await expect(priority).toHaveValue("high");
  await expect(label).toHaveValue("Casa");
  await expect(severity).toHaveText("3/3");

  await editedCard.getByRole("button", { name: "Excluir" }).click();
  const deleteDialog = page.getByRole("dialog");
  await expect(deleteDialog).toContainText("Coluna atual: Hoje (3/3)");
  await expect(deleteDialog).toContainText("cairá de 3/3 para 2/3");
  await deleteDialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editedCard).toHaveCount(0);
  await expect(visibleTitles(page)).toHaveText(["Orçamento da casa"]);
  await expect(severity).toHaveText("2/3");
  await expect(severity).toHaveAttribute("data-limit-state", "neutral");
  await expect(page.locator(".today-filter-help")).toHaveText(
    "Mostrando 0 de 2 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(banner).toContainText("mostrando 1 de 4 tarefas. O contador de Hoje (2/3)");
  await expect(search).toHaveValue("orçamento");
  await expect(priority).toHaveValue("high");
  await expect(label).toHaveValue("Casa");

  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(visibleTitles(page)).toHaveText([
    "Orçamento da casa",
    "Planejar viagem",
    "Responder e-mails",
    "Fazer compras",
  ]);
  await expect(severity).toHaveText("2/3");
  await backlogCard.getByRole("button", { name: "Mover para" }).click();
  const freeToday = backlogCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(freeToday).not.toContainText("bloqueado");
  await freeToday.click();
  await expect(severity).toHaveText("3/3");
  await expect(severity).toHaveAttribute("data-limit-state", "limit");
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Responder e-mails",
    "Fazer compras",
    "Orçamento da casa",
  ]);
  expect(patchRequests()).toHaveLength(1);
  expect(accountTasks(state, account).filter((task) => task.column === "today")).toHaveLength(3);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(search).toHaveValue("");
  await expect(priority).toHaveValue("");
  await expect(label).toHaveValue("");
  await expect(banner).toHaveCount(0);
  await expect(page.locator(".today-filter-help")).toHaveCount(0);
  await expect(visibleTitles(page)).toHaveText([
    "Planejar viagem",
    "Responder e-mails",
    "Fazer compras",
    "Orçamento da casa",
  ]);
  await expect(severity).toHaveText("3/3");
});

async function counterLocation(card: ReturnType<typeof cardByTitle>) {
  return card.locator("xpath=ancestor::section").getAttribute("data-column");
}

test("importação 5/3 mantém total real sob filtro e filtros não persistem ao recarregar", async ({
  page,
  context,
}) => {
  const legacy = JSON.stringify({
    version: 1,
    tasks: [
      { id: "f-h1", title: "Legado Hoje 1", column: "today" },
      { id: "f-h2", title: "Legado Hoje 2", column: "today" },
      { id: "f-h3", title: "Legado Hoje 3", column: "today" },
      { id: "f-h4", title: "Legado Hoje 4", column: "today" },
      { id: "f-h5", title: "Legado Hoje 5", column: "today" },
      { id: "f-b1", title: "Legado Backlog", column: "backlog" },
    ],
  });
  await page.addInitScript(
    ({ value }) => {
      if (window.localStorage.getItem("kanban.board.v1") === null) {
        window.localStorage.setItem("kanban.board.v1", value);
      }
    },
    { value: legacy },
  );
  await openBoard(page, context, []);
  const offer = page.getByRole("dialog");
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(
    offer
      .getByRole("status")
      .filter({ hasText: "6 tarefas importadas e sincronizadas com sua conta." }),
  ).toBeVisible();
  await offer.getByRole("button", { name: "Ver meu quadro" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const search = page.getByLabel("Buscar por texto");
  const severity = page.locator(".today-counter");
  await expect(severity).toHaveText("5/3");
  await expect(severity).toHaveAttribute("data-limit-state", "over");
  await search.fill("Hoje 5");
  await expect(visibleTitles(page)).toHaveText(["Legado Hoje 5"]);
  await expect(severity).toHaveText("5/3");
  await expect(severity).toHaveAttribute("data-limit-state", "over");
  await expect(page.locator(".today-filter-help")).toHaveText(
    "Mostrando 1 de 5 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(page.locator(".board-filter-banner")).toContainText(
    "mostrando 1 de 6 tarefas. O contador de Hoje (5/3)",
  );
  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(search).toHaveValue("");
  await expect(severity).toHaveText("5/3");
  await expect(visibleTitles(page)).toHaveCount(6);
});

test("sair e trocar de conta limpa os filtros sem vazar critérios nem tarefas", async ({
  page,
  context,
}) => {
  const ana = mockAccount("Ana Souza", "ana@exemplo.com");
  const bruno = mockAccount("Bruno Lima", "bruno@exemplo.com");
  const state = createMockAuthState([ana, bruno]);
  setAccountTasks(state, ana, [
    mockTask("Orçamento da Ana", "backlog", undefined, { priority: "high", label: "Casa" }),
    mockTask("Outra tarefa da Ana", "today"),
  ]);
  setAccountTasks(state, bruno, [
    mockTask("Projeto do Bruno", "backlog", undefined, { priority: "medium", label: "Trabalho" }),
  ]);
  await seedSessionCookie(context, state, ana);
  const api = await installMockAuthApi(context, state);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");

  await page.getByLabel("Buscar por texto").fill("orçamento");
  await page.getByLabel("Prioridade").selectOption("high");
  await page.getByLabel("Etiqueta").selectOption("Casa");
  await expect(visibleTitles(page)).toHaveText(["Orçamento da Ana"]);
  await expect(page.locator(".board-filter-banner")).toContainText("mostrando 1 de 2 tarefas");

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.getByLabel("E-mail").fill("bruno@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Bruno Lima");
  await expect(page.getByLabel("Buscar por texto")).toHaveValue("");
  await expect(page.getByLabel("Prioridade")).toHaveValue("");
  await expect(page.getByLabel("Etiqueta")).toHaveValue("");
  await expect(page.locator(".board-filter-banner")).toHaveCount(0);
  await expect(visibleTitles(page)).toHaveText(["Projeto do Bruno"]);
  await expect(page.locator("body")).not.toContainText("Orçamento da Ana");
  await expect(page.locator(".today-filter-help")).toHaveCount(0);
  expect(api.requests.some((request) => request.path === "/api/auth/logout")).toBe(true);
});

test.describe("mobile 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("busca, filtros combinados, nenhum resultado e Limpar filtros sem overflow", async ({
    page,
    context,
  }) => {
    await openBoard(page, context, [
      mockTask("Revisar orçamento mensal", "today", undefined, {
        description: "Conferir despesas fixas",
        priority: "high",
        label: "Casa",
      }),
      mockTask("Responder e-mails", "today", undefined, { priority: "low", label: "Família" }),
      mockTask("Fazer compras", "today"),
      mockTask("Orçamento da casa", "backlog", undefined, { priority: "high", label: "Casa" }),
    ]);
    const search = page.getByLabel("Buscar por texto");
    const priority = page.getByLabel("Prioridade");
    const label = page.getByLabel("Etiqueta");
    const severity = page.locator(".today-counter");
    const noOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

    await expect(search).toBeVisible();
    await expect(priority).toBeVisible();
    await expect(label).toBeVisible();
    expect(await noOverflow()).toBe(true);
    await search.fill("orçamento");
    await priority.selectOption("high");
    await label.selectOption("Casa");
    await expect(visibleTitles(page)).toHaveText(["Orçamento da casa", "Revisar orçamento mensal"]);
    await expect(severity).toHaveText("3/3");
    await expect(page.locator(".today-filter-help")).toHaveText(
      "Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).",
    );
    expect(await noOverflow()).toBe(true);
    const clear = page.getByRole("button", { name: "Limpar filtros" });
    await expect(clear).toBeVisible();
    await search.fill("não existe");
    await expect(page.locator(".filter-empty")).toBeVisible();
    await expect(clear).toHaveCount(1);
    expect(await noOverflow()).toBe(true);
    await clear.tap();
    await expect(visibleTitles(page)).toHaveCount(4);
    await expect(search).toHaveValue("");
    await expect(severity).toHaveText("3/3");
    expect(await noOverflow()).toBe(true);
  });
});
