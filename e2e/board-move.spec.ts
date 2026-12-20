import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountTasks,
  createGate,
  createMockAuthState,
  installMockAuthApi,
  type MockTask,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";
import { ensureCreateDialog } from "./helpers/ui";

const READY_STATE = '[data-board-phase="ready"]';

async function openBoard(
  page: Page,
  context: BrowserContext,
  tasks: readonly MockTask[],
  configureApi?: (api: Awaited<ReturnType<typeof installMockAuthApi>>) => void,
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

test("menu Mover para mostra só os três outros destinos, move via PATCH e preserva após recarregar", async ({
  page,
  context,
}) => {
  const seeded = mockTask("Revisar orçamento mensal", "backlog");
  const { account, state, api } = await openBoard(page, context, [seeded]);

  const card = cardByTitle(page, "Revisar orçamento mensal");
  const trigger = card.getByRole("button", { name: "Mover para" });
  await trigger.click();

  const menu = card.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitem")).toHaveCount(3);
  await expect(menu.getByRole("menuitem")).toHaveText(["Hoje", "Em andamento", "Concluído"]);
  await expect(page.locator(`section[data-column="backlog"]`)).toHaveClass(/column-source/);
  await expect(page.locator(`section[data-column="backlog"]`)).toHaveAttribute(
    "data-menu-open",
    "true",
  );
  await expect(page.locator(`section[data-column="today"]`)).not.toHaveClass(/column-source/);

  const gate = createGate();
  api.mutationGate = gate;
  await menu.getByRole("menuitem", { name: "Hoje" }).click();

  await expect(card.getByRole("button", { name: "Mover para" })).toBeDisabled();
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect(api.requests.filter((request) => request.path.startsWith("/api/tasks/"))).toHaveLength(1);
  gate.open();

  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("0");
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1/3");
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e sincronizada com sua conta.",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toBeFocused();
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveAttribute(
    "data-task-id",
    seeded.id,
  );

  const patchRequests = api.requests.filter((request) => request.method === "PATCH");
  expect(patchRequests).toHaveLength(1);
  expect(patchRequests[0]?.path).toBe(`/api/tasks/${seeded.id}`);
  const patchBody = patchRequests[0]?.body as { operationId: string; column: string };
  expect(patchBody.column).toBe("today");
  expect(patchBody.operationId).toMatch(
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/,
  );
  expect(accountTasks(state, account)).toEqual([
    { id: seeded.id, title: "Revisar orçamento mensal", column: "today" },
  ]);
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
      .length,
  ).toBeGreaterThanOrEqual(2);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
});

test("menu opera por teclado, fecha com Esc restaurando o foco e clique externo não move", async ({
  page,
  context,
}) => {
  const { api } = await openBoard(page, context, [mockTask("Tarefa teclado", "backlog")]);
  const card = cardByTitle(page, "Tarefa teclado");
  const trigger = card.getByRole("button", { name: "Mover para" });
  await trigger.focus();
  await page.keyboard.press("Enter");

  const menu = card.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Hoje" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Em andamento" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(menu.getByRole("menuitem", { name: "Hoje" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(0);

  await trigger.click();
  await page.locator(".app-header").click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(0);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa teclado",
  );

  await trigger.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.locator(`section[data-column="done"] .task-title`)).toHaveText(
    "Tarefa teclado",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(`section[data-column="done"] .task-card`)).toBeFocused();
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Concluído e sincronizada com sua conta.",
  );
});

test.describe("toque", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("menu abre e move por toque", async ({ page, context }) => {
    const { state, account } = await openBoard(page, context, [
      mockTask("Tarefa toque", "backlog"),
    ]);
    const card = cardByTitle(page, "Tarefa toque");
    await card.getByRole("button", { name: "Mover para" }).tap();

    const menu = card.getByRole("menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Concluído" }).tap();

    await expect(page.locator(`section[data-column="done"] .task-title`)).toHaveText(
      "Tarefa toque",
    );
    await expect(page.locator(".board-success")).toHaveText(
      "Tarefa movida para Concluído e sincronizada com sua conta.",
    );
    expect(accountTasks(state, account)[0]?.column).toBe("done");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
  });
});

test("arraste nativo pelo marcador move, soltar na mesma coluna não chama a API e recarga persiste", async ({
  page,
  context,
}) => {
  const first = mockTask("Primeira tarefa", "backlog");
  const { api } = await openBoard(page, context, [first]);

  const firstCard = cardByTitle(page, "Primeira tarefa");
  await firstCard.locator(".task-card-main").dragTo(page.locator(`section[data-column="today"]`));

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Primeira tarefa",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1/3");
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e sincronizada com sua conta.",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveAttribute(
    "data-task-id",
    first.id,
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toBeFocused();

  const input = page.getByLabel("Título da tarefa");
  await ensureCreateDialog(page);
  await input.fill("Segunda tarefa");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(cardByTitle(page, "Segunda tarefa")).toHaveCount(1);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-success")).toHaveCount(0);
  const patchCountBeforeSameColumn = api.requests.filter(
    (request) => request.method === "PATCH",
  ).length;

  await cardByTitle(page, "Segunda tarefa")
    .locator(".task-card-main")
    .dragTo(page.locator(`section[data-column="backlog"]`));

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Segunda tarefa",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect(api.requests.filter((request) => request.method === "PATCH")).toHaveLength(
    patchCountBeforeSameColumn,
  );

  await cardByTitle(page, "Segunda tarefa")
    .locator(".task-card-main")
    .dragTo(page.locator(`section[data-column="today"]`));

  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(2);
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText([
    "Primeira tarefa",
    "Segunda tarefa",
  ]);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e sincronizada com sua conta.",
  );

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText([
    "Primeira tarefa",
    "Segunda tarefa",
  ]);
});

test("falha ao mover mantém o card na origem, repete com o mesmo operationId e conclui uma única vez", async ({
  page,
  context,
}) => {
  const seeded = mockTask("Tarefa com retry", "backlog");
  const { api, state, account } = await openBoard(page, context, [seeded], (mock) => {
    mock.mutationAfterCommitFailuresRemaining = 1;
  });

  const card = cardByTitle(page, "Tarefa com retry");
  await card.getByRole("button", { name: "Mover para" }).click();
  await card.getByRole("menuitem", { name: "Hoje" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(
    "Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveCount(0);

  await alert.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa com retry",
  );
  await expect(page.locator(".board-alert")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e sincronizada com sua conta.",
  );
  const patchBodies = api.requests
    .filter((request) => request.method === "PATCH")
    .map((request) => request.body as { operationId: string; column: string });
  expect(patchBodies).toHaveLength(2);
  expect(patchBodies[1]).toEqual(patchBodies[0]);
  expect(accountTasks(state, account)).toHaveLength(1);
  expect(accountTasks(state, account)[0]?.column).toBe("today");

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
});
