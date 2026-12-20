import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountTasks,
  createGate,
  createMockAuthState,
  installMockAuthApi,
  type MockAccount,
  type MockAuthApi,
  type MockTask,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";
import { ensureCreateDialog } from "./helpers/ui";

const PASSWORD = "uma senha bem longa";
const READY_STATE = '[data-board-phase="ready"]';
const LOAD_ERROR = "Não foi possível carregar seu quadro. Verifique sua conexão e tente novamente.";
const SAVE_ERROR =
  "Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.";

async function openSeededBoard(
  page: Page,
  context: BrowserContext,
  account: MockAccount,
  tasks: readonly MockTask[] = [],
  configureApi?: (api: MockAuthApi) => void,
  state = createMockAuthState([account]),
) {
  setAccountTasks(state, account, tasks);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  configureApi?.(api);
  await page.goto("/");
  return { state, api };
}

test("carregamento do quadro mostra cabeçalho, esqueleto nas quatro colunas e texto da Spec", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const gate = createGate();
  await openSeededBoard(page, context, account, [], (api) => {
    api.tasksGate = gate;
  });

  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(".account-email")).toHaveText("ana@exemplo.com");
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(page.locator(".board-loading")).toContainText(
    "Nenhuma tarefa aparece até a leitura terminar; a sessão não é perdida.",
  );
  await expect(page.locator(".skeleton-column")).toHaveCount(4);
  await expect(page.locator(".new-task-button")).toHaveCount(0);
  await expect(page.locator(".task-card")).toHaveCount(0);

  gate.open();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-loading")).toHaveCount(0);
  await expect(page.locator(".empty-banner")).toHaveText(
    "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.",
  );
});

test("erro ao carregar oferece Tentar novamente e Sair; retry carrega o quadro e Sair encerra a sessão", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const { api } = await openSeededBoard(page, context, account, [], (mock) => {
    mock.tasksFailuresRemaining = 1;
  });

  let alert = page.getByRole("alert");
  await expect(alert).toContainText(LOAD_ERROR);
  await expect(alert.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(alert.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(0);

  await alert.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);

  api.tasksFailuresRemaining = 1;
  await page.reload();
  alert = page.getByRole("alert");
  await expect(alert).toContainText(LOAD_ERROR);

  await alert.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();
  await expect(page.locator(".board-column, .task-card")).toHaveCount(0);
});

test("retorno à aba com erro de gravação preserva banner, rascunho e operationId no retry", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const { api, state } = await openSeededBoard(page, context, account, [], (mock) => {
    mock.mutationFailuresRemaining = 1;
  });

  const input = page.getByLabel("Título da tarefa");
  await ensureCreateDialog(page);
  await input.fill("Tarefa resiliente");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(SAVE_ERROR);
  await expect(input).toHaveValue("Tarefa resiliente");
  await expect(page.locator(".task-card")).toHaveCount(0);
  const firstPost = api.requests.find(
    (request) => request.path === "/api/tasks" && request.method === "POST",
  )?.body;

  const tasksGetsBefore = api.requests.filter(
    (request) => request.path === "/api/tasks" && request.method === "GET",
  ).length;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect
    .poll(
      () =>
        api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
          .length,
    )
    .toBeGreaterThan(tasksGetsBefore);

  await expect(page.locator(".board-loading")).toHaveCount(0);
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(SAVE_ERROR);
  await expect(input).toHaveValue("Tarefa resiliente");
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveCount(0);

  await alert.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa resiliente",
  );
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator(".board-alert")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa criada e sincronizada com sua conta.",
  );

  const postBodies = api.requests
    .filter((request) => request.path === "/api/tasks" && request.method === "POST")
    .map((request) => request.body);
  expect(postBodies).toHaveLength(2);
  expect(postBodies[1]).toEqual(firstPost);
  expect(postBodies[1]).toEqual(postBodies[0]);
  expect(accountTasks(state, account)).toHaveLength(1);

  await page.reload();
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa resiliente",
  );
});

test("retorno à aba atualiza em silêncio sem esqueleto e preserva foco e rascunho", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const existing = mockTask("Tarefa local da conta", "backlog");
  const remote = mockTask("Tarefa de outro aparelho", "today");
  const { state, api } = await openSeededBoard(page, context, account, [existing]);

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa local da conta",
  );
  const input = page.getByLabel("Título da tarefa");
  await ensureCreateDialog(page);
  await input.fill("Rascunho em andamento");
  await input.focus();
  await expect(input).toBeFocused();

  const gate = createGate();
  api.tasksGate = gate;
  setAccountTasks(state, account, [existing, remote]);
  const tasksGetsBefore = api.requests.filter(
    (request) => request.path === "/api/tasks" && request.method === "GET",
  ).length;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect
    .poll(
      () =>
        api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
          .length,
    )
    .toBeGreaterThan(tasksGetsBefore);

  await expect(page.locator(".board-loading")).toHaveCount(0);
  await expect(page.getByText("Nenhuma tarefa aparece até a leitura terminar")).toHaveCount(0);
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa local da conta",
  );
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Rascunho em andamento");

  gate.open();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa de outro aparelho",
  );
  await expect(page.locator(".task-card")).toHaveCount(2);
  await expect(page.locator(".board-loading")).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Rascunho em andamento");
  api.tasksGate = null;
});

test("retorno à aba com 503 mantém as tarefas visíveis e 401 limpa e volta para Entrar", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const { state, api } = await openSeededBoard(page, context, account, [
    mockTask("Tarefa visível", "backlog"),
  ]);
  await expect(page.locator(".task-card")).toHaveCount(1);

  api.tasksFailuresRemaining = 1;
  const tasksGetsBefore = api.requests.filter(
    (request) => request.path === "/api/tasks" && request.method === "GET",
  ).length;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect
    .poll(
      () =>
        api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
          .length,
    )
    .toBeGreaterThan(tasksGetsBefore);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".board-loading")).toHaveCount(0);
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa visível",
  );
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.getByText(LOAD_ERROR)).toHaveCount(0);

  state.sessions.clear();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Sua sessão terminou. Entre novamente." }),
  ).toBeVisible();
  await expect(page.locator(".board-column, .task-card")).toHaveCount(0);
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("Tarefa visível");
  expect(body).not.toContain("Ana Souza");
});

test("voltar à aba relê o quadro da API e 401 na revalidação limpa os dados", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const existing = mockTask("Tarefa local da conta", "backlog");
  const remote = mockTask("Tarefa de outro aparelho", "today");
  const { state, api } = await openSeededBoard(page, context, account, [existing]);

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa local da conta",
  );
  const getCallsBefore = api.requests.filter(
    (request) => request.path === "/api/tasks" && request.method === "GET",
  ).length;

  setAccountTasks(state, account, [existing, remote]);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa de outro aparelho",
  );
  await expect(page.locator(".task-card")).toHaveCount(2);
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "GET")
      .length,
  ).toBeGreaterThan(getCallsBefore);

  state.sessions.clear();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Sua sessão terminou. Entre novamente." }),
  ).toBeVisible();
  await expect(page.locator(".board-column, .task-card")).toHaveCount(0);
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("Tarefa local da conta");
  expect(body).not.toContain("Tarefa de outro aparelho");
  expect(body).not.toContain("Ana Souza");
});

test("401 ao salvar limpa o quadro e volta para Entrar com aviso neutro", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const { state } = await openSeededBoard(page, context, account, [
    mockTask("Tarefa visível", "backlog"),
  ]);
  await expect(page.locator(".task-card")).toHaveCount(1);

  await ensureCreateDialog(page);
  await page.getByLabel("Título da tarefa").fill("Não deve aparecer");
  state.sessions.clear();
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Sua sessão terminou. Entre novamente." }),
  ).toBeVisible();
  await expect(page.locator(".board-column, .task-card")).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toContain("Tarefa visível");
});

test("troca de conta A → sair → B isola as tarefas da API e limpa a tela anterior", async ({
  page,
  context,
}) => {
  const ana = mockAccount("Ana Souza", "ana@exemplo.com");
  const bruno = mockAccount("Bruno Lima", "bruno@exemplo.com");
  const state = createMockAuthState([ana, bruno]);
  setAccountTasks(state, ana, [mockTask("Tarefa da Ana", "backlog")]);
  setAccountTasks(state, bruno, [mockTask("Tarefa do Bruno", "today")]);
  const api = await installMockAuthApi(context, state);
  const logoutGate = createGate();
  api.logoutGate = logoutGate;

  await page.goto("/");
  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa da Ana",
  );
  await expect(page.getByText("Tarefa do Bruno")).toHaveCount(0);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.locator(".board-column, .task-card")).toHaveCount(0);
  await expect(page.locator(".account-name, .account-email")).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toContain("Tarefa da Ana");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  logoutGate.open();
  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();

  await page.getByLabel("E-mail").fill("bruno@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Bruno Lima");
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa do Bruno",
  );
  await expect(page.locator(".task-card")).toHaveCount(1);
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("Tarefa da Ana");
  expect(body).not.toContain("Ana Souza");
  expect(body).not.toContain("ana@exemplo.com");

  await page.reload();
  await expect(page.locator(".account-name")).toHaveText("Bruno Lima");
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa do Bruno",
  );
  expect(accountTasks(state, ana)).toHaveLength(1);
  expect(accountTasks(state, bruno)).toHaveLength(1);
});

test("falha após confirmação no criar mantém título, reutiliza operationId e não duplica tarefa", async ({
  page,
  context,
}) => {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const { api, state } = await openSeededBoard(page, context, account, [], (mock) => {
    mock.mutationAfterCommitFailuresRemaining = 1;
  });

  const input = page.getByLabel("Título da tarefa");
  await ensureCreateDialog(page);
  await input.fill("Tarefa resiliente");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(SAVE_ERROR);
  await expect(input).toHaveValue("Tarefa resiliente");
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveCount(0);

  await alert.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa resiliente",
  );
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator(".board-alert")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa criada e sincronizada com sua conta.",
  );
  const postBodies = api.requests
    .filter((request) => request.path === "/api/tasks" && request.method === "POST")
    .map((request) => request.body as { operationId: string; title: string });
  expect(postBodies).toHaveLength(2);
  expect(postBodies[1]).toEqual(postBodies[0]);
  expect(accountTasks(state, account)).toHaveLength(1);
  expect(accountTasks(state, account)[0]?.title).toBe("Tarefa resiliente");

  await page.reload();
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa resiliente",
  );
});

test.describe("mobile 390px", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("quadro autenticado sem overflow e com Sair confortável", async ({ page, context }) => {
    const account = mockAccount("Ana Souza", "ana@exemplo.com");
    await openSeededBoard(page, context, account, [mockTask("Tarefa mobile", "backlog")]);
    await expect(page.locator(READY_STATE)).toBeVisible();
    await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
      "Tarefa mobile",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
    const logoutBox = await page.getByRole("button", { name: "Sair" }).boundingBox();
    expect(logoutBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});
