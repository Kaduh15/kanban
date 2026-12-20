import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountTasks,
  createGate,
  createMockAuthState,
  installMockAuthApi,
  type MockAuthApi,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";
import { ensureCreateDialog } from "./helpers/ui";

const READY_STATE = '[data-board-phase="ready"]';
const BLOCK_WARNING =
  "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.";
const MOBILE_BLOCK_WARNING =
  "Hoje já tem 3 tarefas. Para adicionar outra, mova ou conclua uma tarefa antes.";
const OVER_LIMIT_WARNING =
  "Hoje está com 5/3 tarefas (acima do limite de 3). Nada foi movido ou apagado: todas continuam visíveis e só novas entradas estão bloqueadas.";
const OVER_LIMIT_FOOTER =
  "Acima do limite (5/3) · todas as tarefas seguem visíveis · nada é movido ou apagado · novas entradas bloqueadas até Hoje cair abaixo de 3.";

async function openBoard(
  page: Page,
  context: BrowserContext,
  tasks: ReturnType<typeof mockTask>[],
  configureApi?: (api: MockAuthApi) => void,
) {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, tasks);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  configureApi?.(api);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();
  return { account, state, api };
}

function cardByTitle(page: Page, title: string) {
  return page.locator(".task-card").filter({
    has: page.locator(".task-title", { hasText: title }),
  });
}

function todaySection(page: Page) {
  return page.locator('section[data-column="today"]');
}

test("contador 0/3 durante loading vira 0/3 vazio e estados neutral, limite e acima do limite", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, [mockTask("Tarefa em Hoje", "today")]);
  await seedSessionCookie(context, state, account);
  const gate = createGate();
  const api = await installMockAuthApi(context, state);
  api.tasksGate = gate;
  await page.goto("/");

  await expect(page.locator(".board-loading")).toBeVisible();
  await expect(page.locator(".today-counter")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("0/3");
  await expect(page.locator("body")).not.toContainText("1/3");

  gate.open();
  await expect(page.locator(READY_STATE)).toBeVisible();
  const counter = todaySection(page).locator(".today-counter");
  await expect(counter).toHaveText("1/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection(page).locator(".today-help")).toHaveCount(0);

  await ensureCreateDialog(page);
  await page.getByLabel("Título da tarefa").fill("Segunda em Hoje");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(counter).toHaveText("1/3");
  const secondCard = cardByTitle(page, "Segunda em Hoje");
  await secondCard.getByRole("button", { name: "Mover para" }).click();
  await secondCard.getByRole("menuitem", { name: "Hoje" }).click();
  await expect(counter).toHaveText("2/3");

  await ensureCreateDialog(page);
  await page.getByLabel("Título da tarefa").fill("Terceira em Hoje");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  const thirdCard = cardByTitle(page, "Terceira em Hoje");
  await thirdCard.getByRole("button", { name: "Mover para" }).click();
  await thirdCard.getByRole("menuitem", { name: "Hoje" }).click();
  await expect(counter).toHaveText("3/3");
  await expect(counter).toHaveAttribute("data-limit-state", "limit");
  await expect(todaySection(page)).toHaveAttribute("data-limit-state", "limit");
  await expect(todaySection(page).locator(".today-help")).toHaveText(
    "Limite atingido · libere espaço em Hoje",
  );
  await expect(page.locator(".board-limit-notice")).toHaveCount(0);

  await ensureCreateDialog(page);
  await page.getByLabel("Título da tarefa").fill("Quarta bloqueada");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  const fourth = cardByTitle(page, "Quarta bloqueada");
  await fourth.getByRole("button", { name: "Mover para" }).click();
  const menu = fourth.getByRole("menu");
  const todayItem = menu.getByRole("menuitem", { name: /Hoje/ });
  await expect(todayItem).toContainText("Hoje");
  await expect(todayItem).toContainText("3/3 · bloqueado");
  await expect(todayItem).toHaveAttribute("data-today-blocked", "true");
  await expect(menu).toContainText("Limite atingido: escolher Hoje mantém o card aqui.");
  const patchesBefore = api.requests.filter((request) => request.method === "PATCH").length;
  await todayItem.click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(".board-limit-notice")).toHaveText(BLOCK_WARNING);
  await expect(page.locator(".board-limit-notice")).toHaveAttribute("role", "alert");
  await expect(fourth).toBeFocused();
  await expect(todaySection(page).locator(".task-title")).toHaveCount(3);
  await expect(counter).toHaveText("3/3");
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(patchesBefore);
  expect(accountTasks(state, account).filter((task) => task.column === "today")).toHaveLength(3);
});

test("menu bloqueado por teclado e arraste mantêm origem e foco; liberação automática ao cair abaixo de 3", async ({
  page,
  context,
}) => {
  const seeded = [
    mockTask("Hoje 1", "today"),
    mockTask("Hoje 2", "today"),
    mockTask("Hoje 3", "today"),
    mockTask("Origem teclado", "backlog"),
    mockTask("Origem arraste", "doing"),
  ];
  const { api, state, account } = await openBoard(page, context, seeded);
  const counter = todaySection(page).locator(".today-counter");
  await expect(counter).toHaveText("3/3");

  const keyboardCard = cardByTitle(page, "Origem teclado");
  await keyboardCard.getByRole("button", { name: "Mover para" }).focus();
  await page.keyboard.press("Enter");
  await expect(keyboardCard.getByRole("menu")).toBeVisible();
  await expect(keyboardCard.getByRole("menuitem", { name: /Hoje/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(".board-limit-notice")).toHaveText(BLOCK_WARNING);
  await expect(keyboardCard).toBeFocused();
  await expect(keyboardCard.locator(".task-title")).toHaveText("Origem teclado");
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(0);

  const dragCard = cardByTitle(page, "Origem arraste");
  await dragCard.locator(".task-card-main").dragTo(todaySection(page));
  await expect(page.locator(".board-limit-notice")).toHaveText(BLOCK_WARNING);
  await expect(dragCard).toBeFocused();
  await expect(dragCard.locator(".task-title")).toHaveText("Origem arraste");
  await expect(todaySection(page).locator(".task-title")).toHaveCount(3);
  await expect(counter).toHaveText("3/3");
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(0);

  const leaving = cardByTitle(page, "Hoje 3");
  await leaving.getByRole("button", { name: "Mover para" }).click();
  await leaving.getByRole("menuitem", { name: "Concluído" }).click();
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection(page).locator(".today-help")).toHaveCount(0);
  await expect(page.locator(".board-limit-notice")).toHaveCount(0);

  await keyboardCard.getByRole("button", { name: "Mover para" }).click();
  const todayItem = keyboardCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(todayItem).not.toContainText("bloqueado");
  await expect(todayItem).not.toHaveAttribute("data-today-blocked", "true");
  await todayItem.click();
  await expect(counter).toHaveText("3/3");
  await expect(
    page.getByRole("status").filter({ hasText: "Tarefa movida para Hoje" }),
  ).toBeVisible();
  expect(accountTasks(state, account).filter((task) => task.column === "today")).toHaveLength(3);
});

test("corrida entre duas abas em 2/3: uma entra, outra recebe 409, mantém origem e relê para 3/3 sem retry", async ({
  page,
  context,
}) => {
  const seeded = [
    mockTask("Hoje A", "today"),
    mockTask("Hoje B", "today"),
    mockTask("Disputa aba A", "backlog"),
    mockTask("Disputa aba B", "backlog"),
  ];
  const { api, state, account } = await openBoard(page, context, seeded);
  const secondTab = await context.newPage();
  try {
    await secondTab.goto("/");
    await expect(secondTab.locator(READY_STATE)).toBeVisible();
    await expect(page.locator(".today-counter")).toHaveText("2/3");
    await expect(secondTab.locator(".today-counter")).toHaveText("2/3");

    const cardA = cardByTitle(page, "Disputa aba A");
    await cardA.getByRole("button", { name: "Mover para" }).click();
    await cardA.getByRole("menuitem", { name: "Hoje" }).click();
    await expect(page.locator(".today-counter")).toHaveText("3/3");
    await expect(page.locator('section[data-column="today"] .task-title')).toHaveCount(3);

    const cardB = cardByTitle(secondTab, "Disputa aba B");
    await cardB.getByRole("button", { name: "Mover para" }).click();
    const staleOption = cardB.getByRole("menuitem", { name: /Hoje/ });
    await expect(staleOption).not.toContainText("bloqueado");
    await staleOption.click();

    await expect(secondTab.locator(".board-limit-notice")).toHaveText(BLOCK_WARNING);
    await expect(secondTab.locator(".today-counter")).toHaveText("3/3");
    await expect(secondTab.locator(".today-counter")).toHaveAttribute("data-limit-state", "limit");
    await expect(secondTab.locator(".today-help")).toHaveText(
      "Limite atingido · libere espaço em Hoje",
    );
    await expect(secondTab.locator(".board-alert-error")).toHaveCount(0);
    await expect(secondTab.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);
    await expect(cardB).toBeFocused();
    await expect(cardB.locator(".task-title")).toHaveText("Disputa aba B");
    await expect(secondTab.locator('section[data-column="backlog"] .task-title')).toContainText(
      "Disputa aba B",
    );
    await expect(secondTab.locator('section[data-column="today"] .task-title')).toHaveCount(3);

    await expect(secondTab.locator(".board-limit-notice")).toHaveText(BLOCK_WARNING);
    await expect(page.locator(".board-limit-notice")).toHaveCount(0);
    expect(accountTasks(state, account).filter((task) => task.column === "today")).toHaveLength(3);
    expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(2);
    expect(
      api.requests.filter(
        (request) => request.method === "PATCH" && request.path.includes(seeded[3]?.id ?? ""),
      ),
    ).toHaveLength(1);
  } finally {
    await secondTab.close();
  }
});

test.describe("mobile 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("contador, menu bloqueado e aviso curto por toque sem overflow", async ({
    page,
    context,
  }) => {
    const seeded = [
      mockTask("Hoje 1", "today"),
      mockTask("Hoje 2", "today"),
      mockTask("Hoje 3", "today"),
      mockTask("Backlog mobile", "backlog"),
    ];
    await openBoard(page, context, seeded);
    const counter = todaySection(page).locator(".today-counter");
    await expect(counter).toHaveText("3/3");
    await expect(counter).toBeVisible();
    await expect(todaySection(page).locator(".today-help")).toHaveText(
      "Limite atingido · libere espaço em Hoje",
    );

    const card = cardByTitle(page, "Backlog mobile");
    await card.getByRole("button", { name: "Mover para" }).tap();
    const todayItem = card.getByRole("menuitem", { name: /Hoje/ });
    await expect(todayItem).toContainText("3/3 · bloqueado");
    await todayItem.tap();
    await expect(page.locator(".board-limit-notice")).toHaveText(MOBILE_BLOCK_WARNING);
    await expect(card.locator(".task-title")).toHaveText("Backlog mobile");
    await expect(counter).toHaveText("3/3");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});

test("importação com 5/3 mantém todas visíveis, bloqueia novas entradas e libera ao cair para 2/3", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([account]);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();

  const legacy = JSON.stringify({
    version: 1,
    tasks: [
      { id: "l1", title: "Legado Hoje 1", column: "today" },
      { id: "l2", title: "Legado Hoje 2", column: "today" },
      { id: "l3", title: "Legado Hoje 3", column: "today" },
      { id: "l4", title: "Legado Hoje 4", column: "today" },
      { id: "l5", title: "Legado Hoje 5", column: "today" },
      { id: "l6", title: "Legado Backlog", column: "backlog" },
    ],
  });
  await page.evaluate((value) => localStorage.setItem("kanban.board.v1", value), legacy);
  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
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

  const counter = todaySection(page).locator(".today-counter");
  await expect(counter).toHaveText("5/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");
  await expect(todaySection(page)).toHaveAttribute("data-limit-state", "over");
  await expect(todaySection(page).locator(".today-help")).toHaveText(
    "Acima do limite · novas entradas bloqueadas",
  );
  await expect(todaySection(page).locator(".task-title")).toHaveCount(5);
  await expect(page.locator(".board-limit-banner")).toHaveText(OVER_LIMIT_WARNING);
  await expect(page.locator(".board-footer")).toHaveText(OVER_LIMIT_FOOTER);

  const backlog = cardByTitle(page, "Legado Backlog");
  await backlog.getByRole("button", { name: "Mover para" }).click();
  await expect(backlog.getByRole("menuitem", { name: /Hoje/ })).toContainText("5/3 · bloqueado");
  await backlog.getByRole("menuitem", { name: /Hoje/ }).click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 5 tarefas (5/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlog.locator(".task-title")).toHaveText("Legado Backlog");
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(0);

  for (const [index, expected] of [
    ["Legado Hoje 1", "4/3"],
    ["Legado Hoje 2", "3/3"],
  ] as const) {
    const card = cardByTitle(page, index);
    await card.getByRole("button", { name: "Mover para" }).click();
    await card.getByRole("menuitem", { name: "Concluído" }).click();
    await expect(counter).toHaveText(expected);
  }
  await expect(todaySection(page)).toHaveAttribute("data-limit-state", "limit");
  await expect(page.locator(".board-limit-banner")).toHaveCount(0);
  await expect(page.locator(".board-limit-notice")).toHaveCount(0);
  await expect(page.locator(".board-footer")).toHaveText(
    "Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado",
  );

  const third = cardByTitle(page, "Legado Hoje 3");
  await third.getByRole("button", { name: "Mover para" }).click();
  await third.getByRole("menuitem", { name: "Concluído" }).click();
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");

  await backlog.getByRole("button", { name: "Mover para" }).click();
  await expect(backlog.getByRole("menuitem", { name: /Hoje/ })).not.toContainText("bloqueado");
  await backlog.getByRole("menuitem", { name: /Hoje/ }).click();
  await expect(counter).toHaveText("3/3");
  await expect(todaySection(page).locator(".task-title")).toHaveCount(3);
  await expect(page.locator(".board-alert-error")).toHaveCount(0);
});

test("bloqueio local relê em silêncio sem PATCH e libera quando outra aba reduz Hoje para 2/3", async ({
  page,
  context,
}) => {
  const seeded = [
    mockTask("Hoje 1", "today"),
    mockTask("Hoje 2", "today"),
    mockTask("Hoje 3", "today"),
    mockTask("Aguardando vaga", "backlog"),
  ];
  const { api, state, account } = await openBoard(page, context, seeded);
  const secondTab = await context.newPage();
  try {
    await secondTab.goto("/");
    await expect(secondTab.locator(READY_STATE)).toBeVisible();
    const otherCounter = secondTab.locator('section[data-column="today"] .today-counter');
    await expect(otherCounter).toHaveText("3/3");

    const leaving = cardByTitle(page, "Hoje 3");
    await leaving.getByRole("button", { name: "Mover para" }).click();
    await leaving.getByRole("menuitem", { name: "Concluído" }).click();
    await expect(page.locator(".today-counter")).toHaveText("2/3");

    const getsBeforeBlock = api.requests.filter(
      (request) => request.path === "/api/tasks" && request.method === "GET",
    ).length;
    const gate = createGate();
    api.tasksGate = gate;
    const waiting = cardByTitle(secondTab, "Aguardando vaga");
    await waiting.getByRole("button", { name: "Mover para" }).click();
    await waiting.getByRole("menuitem", { name: /Hoje/ }).click();

    await expect(secondTab.locator(".board-limit-notice")).toHaveText(BLOCK_WARNING);
    await expect(otherCounter).toHaveText("3/3");
    await expect(secondTab.locator(".board-loading")).toHaveCount(0);
    await expect(waiting).toBeFocused();
    await expect(waiting.locator(".task-title")).toHaveText("Aguardando vaga");
    expect(
      api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
        .length,
    ).toBe(getsBeforeBlock + 1);

    gate.open();
    api.tasksGate = null;
    await expect(otherCounter).toHaveText("2/3");
    await expect(otherCounter).toHaveAttribute("data-limit-state", "neutral");
    await expect(secondTab.locator(".board-limit-notice")).toHaveCount(0);
    await expect(secondTab.locator('section[data-column="today"] .today-help')).toHaveCount(0);
    await expect(waiting).toBeFocused();
    await expect(waiting.locator(".task-title")).toHaveText("Aguardando vaga");
    expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(1);
    expect(
      api.requests.filter(
        (request) => request.method === "PATCH" && request.path.includes(seeded[3]?.id ?? ""),
      ),
    ).toHaveLength(0);

    await waiting.getByRole("button", { name: "Mover para" }).click();
    const freeToday = waiting.getByRole("menuitem", { name: /Hoje/ });
    await expect(freeToday).not.toContainText("bloqueado");
    await freeToday.click();
    await expect(otherCounter).toHaveText("3/3");
    await expect(secondTab.locator('section[data-column="today"] .task-title')).toHaveCount(3);
    expect(accountTasks(state, account).filter((task) => task.column === "today")).toHaveLength(3);
  } finally {
    await secondTab.close();
  }
});
