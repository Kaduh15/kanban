import { expect, type Page, test } from "@playwright/test";
import {
  createGate,
  createMockAuthState,
  installMockAuthApi,
  mockAccount,
  seedSessionCookie,
} from "./helpers/mockAuthApi";

const PASSWORD = "uma senha bem longa";
const LOGOUT_PENDING_KEY = "kanban.auth.logout-pending";
const READY_STATE = '[data-board-phase="ready"]';
const SUCCESS_TEXT = "Tudo certo! Abrindo seu quadro...";
const SERVER_ERROR_TEXT = "Não foi possível conectar ao servidor. Tente novamente em instantes.";
const LOGOUT_ERROR_TEXT =
  "Não foi possível encerrar sua sessão no servidor. Verifique sua conexão e tente novamente.";

async function openLogin(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
}

async function loginThroughUi(page: Page, email: string, password: string) {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
}

test("abertura mostra só a verificação de sessão e, sem sessão, Entrar sem quadro nem tarefas locais", async ({
  page,
  context,
}) => {
  const api = await installMockAuthApi(context);
  const gate = createGate();
  api.sessionGate = gate;
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.addInitScript(
    ({ key, value }) => {
      if (!sessionStorage.getItem("__legacySeed")) {
        sessionStorage.setItem("__legacySeed", "1");
        localStorage.setItem(key, value);
      }
    },
    {
      key: "kanban.board.v1",
      value: JSON.stringify({
        version: 1,
        tasks: [{ id: "old-1", title: "Tarefa antiga secreta", column: "backlog" }],
      }),
    },
  );

  await page.goto("/");

  await expect(page.getByText("Verificando sua sessão")).toBeVisible();
  await expect(
    page.getByText("Enquanto verifica, o app não mostra login nem quadro."),
  ).toBeVisible();
  await expect(page.getByText("Nenhum dado da conta aparece antes da confirmação.")).toBeVisible();
  await expect(page.locator("#auth-title")).toHaveCount(0);
  await expect(page.locator(READY_STATE)).toHaveCount(0);
  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.getByText("Tarefa antiga secreta")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entrar" })).toHaveCount(0);

  gate.open();

  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Kanban Foco Diário" })).toBeVisible();
  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.getByText("Tarefa antiga secreta")).toHaveCount(0);
  await expect(
    page.getByText("Sessão mantida neste navegador até você clicar em Sair · sem modo visitante"),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("kanban.board.v1"))).toContain(
    "Tarefa antiga secreta",
  );
  expect(api.requests.filter((request) => request.path === "/api/auth/session")).toHaveLength(1);
  expect(pageErrors).toEqual([]);
});

test("falha ao verificar a sessão mostra erro com Tentar novamente e recupera a conta", async ({
  page,
  context,
}) => {
  const ana = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([ana]);
  await seedSessionCookie(context, state, ana);
  const api = await installMockAuthApi(context, state);
  api.sessionFailuresRemaining = 1;

  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 2, name: "Não foi possível verificar sua sessão" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(SERVER_ERROR_TEXT);
  await expect(page.locator("#auth-title")).toHaveCount(0);
  await expect(page.locator(".board-column")).toHaveCount(0);

  await page.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(".account-email")).toHaveText("ana@exemplo.com");
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".new-task-button")).toBeVisible();
  expect(api.requests.filter((request) => request.path === "/api/auth/session")).toHaveLength(2);
});

test("login valida campos e foco, mostra erro único de credenciais e alterna com Criar conta", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);

  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("Informe seu e-mail.")).toBeVisible();
  await expect(page.getByText("Informe sua senha.")).toBeVisible();
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await expect(page.getByLabel("E-mail")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("E-mail")).toHaveAttribute("aria-describedby", "login-email-error");
  expect(api.requests.filter((request) => request.path === "/api/auth/login")).toHaveLength(0);

  await page.getByLabel("E-mail").fill("ana@");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("Digite um e-mail válido, como nome@exemplo.com.")).toBeVisible();
  await expect(page.getByText("Informe sua senha.")).toBeVisible();
  await expect(page.getByLabel("E-mail")).toBeFocused();
  expect(api.requests.filter((request) => request.path === "/api/auth/login")).toHaveLength(0);

  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill("senha errada");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "E-mail ou senha incorretos. Confira os dados e tente novamente.",
  );
  await expect(page.getByLabel("E-mail")).toHaveValue("ana@exemplo.com");
  await expect(page.getByLabel("Senha")).toHaveValue("");
  await expect(page.getByLabel("Senha")).toBeFocused();
  await expect(page.locator("#auth-title")).toHaveText("Entrar");
  await expect(page.locator(READY_STATE)).toHaveCount(0);
  const loginRequests = api.requests.filter((request) => request.path === "/api/auth/login");
  expect(loginRequests).toHaveLength(1);
  expect(loginRequests[0]?.body).toEqual({ email: "ana@exemplo.com", password: "senha errada" });

  await page.getByRole("link", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Criar conta" })).toBeVisible();
  await expect(page.getByPlaceholder("Como você quer ser chamado")).toBeVisible();
  await expect(page.getByPlaceholder("voce@exemplo.com")).toBeVisible();
  await expect(page.getByPlaceholder("Crie uma senha")).toBeVisible();
  await expect(
    page.getByText(
      "Sua conta é isolada: apenas você vê o próprio quadro · dados salvos no servidor",
    ),
  ).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue("ana@exemplo.com");

  await page.getByRole("link", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue("ana@exemplo.com");
});

test("login bloqueia envio duplicado, anuncia sucesso, separa nome e e-mail e mantém a sessão no quadro da conta", async ({
  page,
  context,
  browser,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);

  const gate = createGate();
  api.loginGate = gate;
  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  const submit = page.getByRole("button", { name: "Entrar" });
  await submit.click();

  await expect(submit).toBeDisabled();
  await expect(page.getByLabel("E-mail")).toBeDisabled();
  await expect(page.getByLabel("Senha")).toBeDisabled();
  await expect
    .poll(() => api.requests.filter((request) => request.path === "/api/auth/login").length)
    .toBe(1);
  await submit.evaluate((element) => (element as HTMLButtonElement).click());
  await page.waitForTimeout(100);
  expect(api.requests.filter((request) => request.path === "/api/auth/login")).toHaveLength(1);

  gate.open();

  await expect(page.getByRole("status").filter({ hasText: SUCCESS_TEXT })).toBeVisible();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".new-task-button")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(".account-email")).toHaveText("ana@exemplo.com");
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(page.locator(".brand h1")).toHaveText("Kanban Foco");
  await expect(page.locator(".brand-subtitle")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Conta de Ana Souza (ana@exemplo.com)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Conta de Ana Souza (ana@exemplo.com)" }).click();
  const accountPopover = page.locator(".account-popover");
  await expect(accountPopover).toBeVisible();
  await expect(accountPopover.locator(".account-name")).toHaveText("Ana Souza");
  await expect(accountPopover.locator(".account-email")).toHaveText("ana@exemplo.com");
  const nameBox = await accountPopover.locator(".account-name").boundingBox();
  const emailBox = await accountPopover.locator(".account-email").boundingBox();
  expect(nameBox).not.toBeNull();
  expect(emailBox).not.toBeNull();
  if (nameBox && emailBox) {
    expect(emailBox.y - (nameBox.y + nameBox.height)).toBeGreaterThanOrEqual(0);
    expect(Math.abs(emailBox.x - nameBox.x)).toBeLessThanOrEqual(1);
  }
  await page.keyboard.press("Escape");
  await expect(accountPopover).toBeHidden();

  const cookies = await context.cookies();
  const cookie = cookies.find((item) => item.name === "kanban_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie?.expires ?? -1).toBeGreaterThan(Date.now() / 1000 + 300 * 24 * 60 * 60);

  await page.reload();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".new-task-button")).toBeVisible();
  await expect(page.locator("#auth-title")).toHaveCount(0);
  expect(api.requests.filter((request) => request.path === "/api/auth/session").length).toBe(2);

  const origin = new URL(page.url()).origin;
  const storageState = await context.storageState();
  const restartedContext = await browser.newContext({ storageState, baseURL: origin });
  try {
    const restartedApi = await installMockAuthApi(restartedContext, state);
    const restartedPage = await restartedContext.newPage();
    await restartedPage.goto("/");
    await expect(restartedPage.locator(".account-name")).toHaveText("Ana Souza");
    await expect(restartedPage.locator(READY_STATE)).toBeVisible();
    await expect(restartedPage.locator(".board-column")).toHaveCount(4);
    await expect(restartedPage.locator("#auth-title")).toHaveCount(0);
    expect(
      restartedApi.requests.filter((request) => request.path === "/api/auth/session"),
    ).toHaveLength(1);
  } finally {
    await restartedContext.close();
  }
});

test("erro de servidor no login preserva os campos, foca Tentar novamente e conclui no retry", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  api.loginOverrides.push({
    status: 503,
    body: { error: { code: "UNAVAILABLE", message: "Serviço indisponível." } },
  });
  await openLogin(page);

  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(SERVER_ERROR_TEXT);
  await expect(alert.getByRole("button", { name: "Tentar novamente" })).toBeFocused();
  await expect(page.getByLabel("E-mail")).toHaveValue("ana@exemplo.com");
  await expect(page.getByLabel("Senha")).toHaveValue(PASSWORD);
  await expect(page.locator(READY_STATE)).toHaveCount(0);

  await alert.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(READY_STATE)).toBeVisible();
  const loginRequests = api.requests.filter((request) => request.path === "/api/auth/login");
  expect(loginRequests).toHaveLength(2);
  expect(loginRequests[1]?.body).toEqual({ email: "ana@exemplo.com", password: PASSWORD });
});

test("cadastro valida nome, e-mail e senha, cria a conta e abre o quadro vazio da conta", async ({
  page,
  context,
}) => {
  const state = createMockAuthState();
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await page.getByRole("link", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Criar conta" })).toBeVisible();
  await expect(page.getByText("Use de 15 a 128 caracteres.")).toBeVisible();

  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await expect(page.getByText("Informe seu e-mail.")).toBeVisible();
  await expect(page.getByText("Informe sua senha.")).toBeVisible();
  await expect(page.getByLabel("Nome")).toBeFocused();
  await expect(page.getByLabel("Nome")).toHaveAttribute("aria-invalid", "true");
  expect(api.requests.filter((request) => request.path === "/api/auth/register")).toHaveLength(0);

  await page.getByLabel("Nome").fill("  Bia Lima  ");
  await page.getByLabel("E-mail").fill(" Bia@Exemplo.com ");
  await page.getByLabel("Senha").fill("curta");
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByText("Use uma senha de 15 a 128 caracteres.")).toBeVisible();
  await expect(page.getByLabel("Senha")).toBeFocused();
  await expect(page.getByLabel("Senha")).toHaveAttribute("aria-invalid", "true");
  expect(api.requests.filter((request) => request.path === "/api/auth/register")).toHaveLength(0);

  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByRole("status").filter({ hasText: SUCCESS_TEXT })).toBeVisible();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator(".column-count")).toHaveText(["0", "0/3", "0", "0"]);
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".new-task-button")).toBeVisible();
  await expect(
    page.getByText("Seu quadro está vazio. Crie sua primeira tarefa acima para começar."),
  ).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Bia Lima");
  await expect(page.locator(".account-email")).toHaveText("bia@exemplo.com");
  expect(state.accounts.get("bia@exemplo.com")?.name).toBe("Bia Lima");
  const registerRequests = api.requests.filter((request) => request.path === "/api/auth/register");
  expect(registerRequests).toHaveLength(1);
  expect(registerRequests[0]?.body).toEqual({
    name: "Bia Lima",
    email: "Bia@Exemplo.com",
    password: PASSWORD,
  });

  await page.reload();
  await expect(page.locator(".account-name")).toHaveText("Bia Lima");
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator("#auth-title")).toHaveCount(0);
});

test("e-mail já cadastrado mostra banner, preserva o e-mail e Ir para Entrar conclui o login", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await page.getByRole("link", { name: "Criar conta" }).click();

  await page.getByLabel("Nome").fill("Outra Pessoa");
  await page.getByLabel("E-mail").fill(" ANA@exemplo.com ");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(
    "Este e-mail já tem uma conta. Entre com ele ou use outro e-mail.",
  );
  await expect(page.locator("#auth-title")).toHaveText("Criar conta");
  await expect(page.getByLabel("E-mail")).toHaveValue("ANA@exemplo.com");
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await expect(page.getByLabel("Senha")).toHaveValue("");
  await expect(page.locator(READY_STATE)).toHaveCount(0);
  expect(state.accounts.size).toBe(1);
  expect(api.requests.filter((request) => request.path === "/api/auth/register")).toHaveLength(1);

  await alert.getByRole("button", { name: "Ir para Entrar" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue("ANA@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(READY_STATE)).toBeVisible();
});

test("Sair limpa a tela na hora, fica pendente até o 204, avisa e revoga a sessão", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await loginThroughUi(page, "ana@exemplo.com", PASSWORD);

  const gate = createGate();
  api.logoutGate = gate;
  await page.getByRole("button", { name: "Sair" }).click();

  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveCount(0);
  await expect(page.locator(".account-email")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.getByText("Encerrando sua sessão...")).toBeVisible();
  await expect(page.locator("#login-email")).toBeDisabled();
  await expect(page.locator("#login-password")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Criar conta" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBe("1");
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("Ana Souza");
  expect(bodyText).not.toContain("ana@exemplo.com");
  expect(bodyText).not.toContain("Você saiu com segurança.");

  gate.open();

  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();
  await expect(page.locator("#login-email")).toBeEnabled();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "Criar conta" })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBeNull();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(state.sessions.size).toBe(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toHaveCount(0);
  await expect(page.locator("#login-email")).toBeEnabled();
  await expect(page.locator(READY_STATE)).toHaveCount(0);
});

test("saída offline mantém tela limpa e bloqueada, sobrevive à recarga e só libera após 204", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await loginThroughUi(page, "ana@exemplo.com", PASSWORD);
  const sessionRequestsBefore = api.requests.filter(
    (request) => request.path === "/api/auth/session",
  ).length;

  api.logoutNetworkFailuresRemaining = 1;
  await page.getByRole("button", { name: "Sair" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(LOGOUT_ERROR_TEXT);
  await expect(alert.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBe("1");
  await expect(page.locator("#login-email")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeDisabled();
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("Ana Souza");
  expect(bodyText).not.toContain("ana@exemplo.com");
  expect(state.sessions.size).toBe(1);

  await page.reload();

  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(LOGOUT_ERROR_TEXT);
  await expect(page.locator("#login-email")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeDisabled();
  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBe("1");
  expect(api.requests.filter((request) => request.path === "/api/auth/session")).toHaveLength(
    sessionRequestsBefore,
  );
  expect(state.sessions.size).toBe(1);

  api.logoutFailuresRemaining = 1;
  await page.getByRole("alert").getByRole("button", { name: "Tentar novamente" }).click();

  await expect
    .poll(() => api.requests.filter((request) => request.path === "/api/auth/logout").length)
    .toBe(2);
  await expect(page.getByRole("alert")).toContainText(LOGOUT_ERROR_TEXT);
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBe("1");
  await expect(page.locator("#login-email")).toBeDisabled();
  await expect(page.locator(READY_STATE)).toHaveCount(0);
  expect(state.sessions.size).toBe(1);

  await page.getByRole("alert").getByRole("button", { name: "Tentar novamente" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();
  await expect(page.locator("#login-email")).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBeNull();
  expect(state.sessions.size).toBe(0);
  expect(api.requests.filter((request) => request.path === "/api/auth/logout")).toHaveLength(3);

  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.locator("#login-email")).toBeEnabled();
  await expect(page.locator(READY_STATE)).toHaveCount(0);
});

test("múltiplas abas: Sair limpa a outra aba na hora e entrar em outra conta troca sem vazar dados", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([
    mockAccount("Ana Souza", "ana@exemplo.com"),
    mockAccount("Bruno Lima", "bruno@exemplo.com"),
  ]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await loginThroughUi(page, "ana@exemplo.com", PASSWORD);

  const otherTab = await context.newPage();
  try {
    await otherTab.goto("/");
    await expect(otherTab.locator(".account-name")).toHaveText("Ana Souza");
    await expect(otherTab.locator(READY_STATE)).toBeVisible();
    await expect(otherTab.locator("#auth-title")).toHaveCount(0);

    const gate = createGate();
    api.logoutGate = gate;
    await page.getByRole("button", { name: "Sair" }).click();

    await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
    await expect(otherTab.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
    await expect(otherTab.locator(".board-column, .board-columns")).toHaveCount(0);
    await expect(otherTab.locator(".account-name")).toHaveCount(0);
    await expect(otherTab.getByText("Encerrando sua sessão...")).toBeVisible();
    await expect(otherTab.locator("#login-email")).toBeDisabled();
    const otherText = await otherTab.locator("body").innerText();
    expect(otherText).not.toContain("Ana Souza");
    expect(otherText).not.toContain("ana@exemplo.com");

    gate.open();

    await expect(
      page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
    ).toBeVisible();
    await expect(
      otherTab.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
    ).toBeVisible();
    await expect(otherTab.locator("#login-email")).toBeEnabled();
    await expect(otherTab.locator("#login-password")).toBeEnabled();
    expect(state.sessions.size).toBe(0);

    await page.getByLabel("E-mail").fill("bruno@exemplo.com");
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator(".account-name")).toHaveText("Bruno Lima");
    await expect(page.locator(READY_STATE)).toBeVisible();

    await expect(otherTab.locator(".account-name")).toHaveText("Bruno Lima");
    await expect(otherTab.locator(".account-email")).toHaveText("bruno@exemplo.com");
    await expect(otherTab.locator(READY_STATE)).toBeVisible();
    await expect(otherTab.locator(".board-column")).toHaveCount(4);
    await expect(otherTab.locator(".task-card")).toHaveCount(0);
    await expect(otherTab.locator("#auth-title")).toHaveCount(0);
    const switchedText = await otherTab.locator("body").innerText();
    expect(switchedText).not.toContain("Ana Souza");
    expect(switchedText).not.toContain("ana@exemplo.com");
    expect(await page.locator("body").innerText()).not.toContain("Ana Souza");
  } finally {
    await otherTab.close();
  }
});

test("revalidar ao voltar à aba com 503 mantém a sessão e com 401 limpa os dados", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await loginThroughUi(page, "ana@exemplo.com", PASSWORD);

  expect(api.requests.filter((request) => request.path === "/api/auth/session")).toHaveLength(1);
  api.sessionFailuresRemaining = 1;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect
    .poll(() => api.requests.filter((request) => request.path === "/api/auth/session").length)
    .toBe(2);
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toHaveCount(0);

  state.sessions.clear();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Sua sessão terminou. Entre novamente." }),
  ).toBeVisible();
  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveCount(0);
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("Ana Souza");
  expect(bodyText).not.toContain("ana@exemplo.com");

  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(READY_STATE)).toBeVisible();
});

test("resposta tardia de revalidação não restaura o quadro depois de clicar em Sair", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([mockAccount("Ana Souza", "ana@exemplo.com")]);
  const api = await installMockAuthApi(context, state);
  await openLogin(page);
  await loginThroughUi(page, "ana@exemplo.com", PASSWORD);

  const sessionGate = createGate();
  const logoutGate = createGate();
  api.sessionGate = sessionGate;
  api.logoutGate = logoutGate;

  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect
    .poll(() => api.requests.filter((request) => request.path === "/api/auth/session").length)
    .toBe(2);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.getByText("Encerrando sua sessão...")).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBe("1");

  sessionGate.open();
  await page.waitForTimeout(250);

  await expect(page.locator(".board-column, .board-columns")).toHaveCount(0);
  await expect(page.locator(".account-name")).toHaveCount(0);
  await expect(page.locator("#login-email")).toBeDisabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBe("1");
  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toHaveCount(0);

  logoutGate.open();

  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();
  await expect(page.locator("#login-email")).toBeEnabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), LOGOUT_PENDING_KEY)).toBeNull();
});

test("dados locais antigos oferecem importação após login e Agora não suprime na sessão sem apagar", async ({
  page,
  context,
}) => {
  const state = createMockAuthState([
    mockAccount("Ana Souza", "ana@exemplo.com"),
    mockAccount("Bruno Lima", "bruno@exemplo.com"),
  ]);
  await installMockAuthApi(context, state);
  const legacySeed = JSON.stringify({
    version: 1,
    tasks: [
      { id: "old-1", title: "Tarefa antiga secreta", column: "backlog" },
      { id: "old-2", title: "Outra tarefa legada", column: "done" },
    ],
  });
  await page.addInitScript(
    ({ key, value }) => {
      const testWindow = window as Window & {
        __boardWrites?: string[];
        __rawBoard?: () => string | null;
      };
      testWindow.__boardWrites = [];
      if (!sessionStorage.getItem("__legacyRegressionSeed")) {
        sessionStorage.setItem("__legacyRegressionSeed", "1");
        localStorage.setItem(key, value);
      }
      const originalSet = Storage.prototype.setItem;
      const rawGet = Storage.prototype.getItem.bind(localStorage);
      testWindow.__rawBoard = () => rawGet(key);
      Storage.prototype.setItem = function setItem(storageKey: string, storedValue: string) {
        if (storageKey === key) {
          testWindow.__boardWrites?.push(String(storedValue));
        }
        return originalSet.call(this, storageKey, storedValue);
      };
    },
    { key: "kanban.board.v1", value: legacySeed },
  );

  const expectLegacyHiddenAndIntact = async (target: Page) => {
    await expect(target.locator(".task-card")).toHaveCount(0);
    await expect(target.getByText("Tarefa antiga secreta")).toHaveCount(0);
    await expect(target.getByText("Outra tarefa legada")).toHaveCount(0);
    expect(
      await target.evaluate(
        () => (window as Window & { __rawBoard?: () => string | null }).__rawBoard?.() ?? null,
      ),
    ).toBe(legacySeed);
    expect(
      await target.evaluate(
        () => (window as Window & { __boardWrites?: string[] }).__boardWrites?.length ?? 0,
      ),
    ).toBe(0);
  };

  await openLogin(page);
  await expectLegacyHiddenAndIntact(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  const anaOffer = page.getByRole("dialog");
  await expect(anaOffer).toContainText("Encontramos tarefas antigas neste navegador");
  await expect(anaOffer).toContainText(
    "Existem 2 tarefas salvas localmente neste navegador, da versão anterior sem login.",
  );
  await expectLegacyHiddenAndIntact(page);

  await anaOffer.getByRole("button", { name: "Agora não" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".empty-banner")).toBeVisible();
  await expectLegacyHiddenAndIntact(page);

  await page.reload();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectLegacyHiddenAndIntact(page);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expectLegacyHiddenAndIntact(page);

  await page.getByLabel("E-mail").fill("bruno@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Bruno Lima");
  await expect(page.locator(".account-email")).toHaveText("bruno@exemplo.com");
  await expect(page.locator(".board-column")).toHaveCount(4);
  await expect(page.locator("body")).not.toContainText("Ana Souza");
  await expect(page.locator("body")).not.toContainText("ana@exemplo.com");
  const brunoOffer = page.getByRole("dialog");
  await expect(brunoOffer).toContainText("Existem 2 tarefas salvas localmente neste navegador");
  await expectLegacyHiddenAndIntact(page);
  await brunoOffer.getByRole("button", { name: "Agora não" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectLegacyHiddenAndIntact(page);
});

test.describe("mobile 390px", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("Entrar e Criar conta sem overflow horizontal e com alvos de toque confortáveis", async ({
    page,
    context,
  }) => {
    await installMockAuthApi(context);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const emailBox = await page.getByLabel("E-mail").boundingBox();
    const submitBox = await page.getByRole("button", { name: "Entrar" }).boundingBox();
    expect(emailBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(submitBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.getByRole("link", { name: "Criar conta" }).tap();
    await expect(page.getByRole("heading", { level: 2, name: "Criar conta" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const passwordBox = await page.getByLabel("Senha").boundingBox();
    expect(passwordBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole("button", { name: "Criar conta" })).toBeInViewport();
  });
});
