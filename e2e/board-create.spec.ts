import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountTasks,
  createMockAuthState,
  installMockAuthApi,
  type MockTask,
  mockAccount,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";
import { ensureCreateDialog } from "./helpers/ui";

const READY_STATE = '[data-board-phase="ready"]';
const STORAGE_KEY = "kanban.board.v1";
const EMPTY_BANNER_TEXT = "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.";
const CREATED_FEEDBACK = "Tarefa criada e sincronizada com sua conta.";

async function openBoard(page: Page, context: BrowserContext, tasks: MockTask[] = []) {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, tasks);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();
  return { account, state, api };
}

test("quadro vazio da conta mostra quatro colunas, contagens zeradas e orientação sem gravar dados locais", async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const { api } = await openBoard(page, context);

  await expect(page.getByRole("heading", { level: 1, name: "Kanban Foco" })).toBeVisible();
  await expect(page.locator(".brand-subtitle")).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(".account-email")).toHaveText("ana@exemplo.com");
  await expect(page.getByRole("button", { name: "+ Nova tarefa" })).toBeVisible();
  await expect(page.locator(".task-form")).toHaveCount(0);
  for (const label of ["Backlog", "Hoje", "Em andamento", "Concluído"]) {
    await expect(page.getByRole("heading", { level: 2, name: label })).toBeVisible();
  }
  for (const column of ["backlog", "doing", "done"]) {
    await expect(page.locator(`section[data-column="${column}"] .column-count`)).toHaveText("0");
  }
  await expect(page.locator('section[data-column="today"] .column-count')).toHaveText("0/3");
  await expect(page.locator(`section[data-column="backlog"] .column-empty`)).toHaveText(
    "Nenhuma tarefa em Backlog",
  );
  await expect(page.locator(`section[data-column="today"] .column-empty`)).toHaveText(
    "Nenhuma tarefa em Hoje",
  );
  await expect(page.locator(`section[data-column="doing"] .column-empty`)).toHaveText(
    "Nenhuma tarefa em andamento",
  );
  await expect(page.locator(`section[data-column="done"] .column-empty`)).toHaveText(
    "Nenhuma tarefa concluída",
  );
  await expect(page.getByText(EMPTY_BANNER_TEXT)).toBeVisible();
  await expect(
    page.getByText(
      "Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado",
    ),
  ).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
  expect(api.requests.filter((request) => request.path === "/api/tasks")).toHaveLength(1);
  expect(api.requests.some((request) => request.path.startsWith("/api/tasks/"))).toBe(false);
  expect(pageErrors).toEqual([]);
});

test("cria tarefa na API, confirma só após resposta, fecha o diálogo e mantém ao recarregar", async ({
  page,
  context,
}) => {
  const { account, state, api } = await openBoard(page, context);
  const input = page.getByLabel("Título da tarefa");
  await ensureCreateDialog(page);
  await input.fill("  Revisar orçamento mensal  ");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  const success = page.getByRole("status").filter({ hasText: CREATED_FEEDBACK });
  await expect(success).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(input).toHaveCount(0);
  await expect(page.getByText(EMPTY_BANNER_TEXT)).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("1");
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("0/3");

  const postRequests = api.requests.filter(
    (request) => request.path === "/api/tasks" && request.method === "POST",
  );
  expect(postRequests).toHaveLength(1);
  const postBody = postRequests[0]?.body as { operationId: string; title: string };
  expect(postBody.title).toBe("Revisar orçamento mensal");
  expect(postBody.operationId).toMatch(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/);
  expect(accountTasks(state, account)).toEqual([
    {
      id: expect.any(String),
      title: "Revisar orçamento mensal",
      column: "backlog",
      description: null,
      priority: null,
      label: null,
    },
  ]);
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
      .length,
  ).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("1");
  await expect(page.getByText(EMPTY_BANNER_TEXT)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: CREATED_FEEDBACK })).toHaveCount(0);
});

test("acrescenta tarefas no fim de Backlog e renderiza o título como texto literal", async ({
  page,
  context,
}) => {
  const { account, state } = await openBoard(page, context);
  const input = page.getByLabel("Título da tarefa");
  const createButton = page.getByRole("button", { name: "Criar tarefa" });

  await ensureCreateDialog(page);
  await input.fill("Primeira tarefa");
  await ensureCreateDialog(page);
  await createButton.click();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);
  await ensureCreateDialog(page);
  await input.fill("<b>Segunda & tarefa</b>");
  await ensureCreateDialog(page);
  await createButton.click();

  const cards = page.locator(`section[data-column="backlog"] .task-card`);
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).locator(".task-title")).toHaveText("Primeira tarefa");
  await expect(cards.nth(1).locator(".task-title")).toHaveText("<b>Segunda & tarefa</b>");
  await expect(cards.nth(1).locator("b")).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("2");
  expect(accountTasks(state, account).map((task) => task.title)).toEqual([
    "Primeira tarefa",
    "<b>Segunda & tarefa</b>",
  ]);

  await page.reload();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(2);
});

test("título vazio mostra erro inline, foco no campo e não cria nem chama a API", async ({
  page,
  context,
}) => {
  const { api } = await openBoard(page, context);
  const input = page.getByLabel("Título da tarefa");
  const createButton = page.getByRole("button", { name: "Criar tarefa" });

  await ensureCreateDialog(page);
  await createButton.click();

  await expect(page.getByText("Informe um título para criar a tarefa.")).toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "POST"),
  ).toHaveLength(0);
});
