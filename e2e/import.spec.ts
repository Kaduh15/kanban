import { expect, type BrowserContext, type Page, test } from "@playwright/test";
import {
  accountTasks,
  createGate,
  createMockAuthState,
  installMockAuthApi,
  mockAccount,
  mockTask,
  setAccountTasks,
  type MockAuthApi,
  type MockAccount,
  type MockTask,
} from "./helpers/mockAuthApi";

const PASSWORD = "uma senha bem longa";
const READY_STATE = '[data-board-phase="ready"]';
const STORAGE_KEY = "kanban.board.v1";
const IMPORT_STATE_KEY = "kanban.import.v1";
const IMPORT_ERROR = "Não foi possível importar as tarefas antigas. Nada foi apagado.";
const CLEANUP_REMOVE_ERROR =
  "As tarefas foram importadas, mas não foi possível remover a cópia local deste navegador. Ela não será importada novamente.";
const CLEANUP_CHANGED_ERROR =
  "As tarefas foram importadas, mas a cópia local foi mantida porque o conteúdo mudou neste navegador. Ela não será importada novamente.";

function rawOf(tasks: readonly MockTask[]) {
  return JSON.stringify({ version: 1, tasks });
}

async function loginWithLegacy(
  page: Page,
  context: BrowserContext,
  raw: string,
  configure?: (
    api: MockAuthApi,
    state: ReturnType<typeof createMockAuthState>,
    account: MockAccount,
  ) => void,
  existingTasks: readonly MockTask[] = [],
) {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, existingTasks);
  const api = await installMockAuthApi(context, state);
  configure?.(api, state, account);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: STORAGE_KEY,
    value: raw,
  });
  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  return { account, state, api };
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

test("oferta mostra quantidade e resumo sem importar nem apagar; Agora não suprime na sessão", async ({
  page,
  context,
}) => {
  const legacy = [
    mockTask("Tarefa antiga em Backlog", "backlog"),
    mockTask("Tarefa antiga em Hoje", "today"),
    mockTask("Tarefa antiga concluída", "done"),
  ];
  const raw = rawOf(legacy);
  const { api, state, account } = await loginWithLegacy(page, context, raw);

  const offer = dialog(page);
  await expect(offer).toBeVisible();
  await expect(offer).toContainText("IMPORTAÇÃO OPCIONAL");
  await expect(offer).toContainText("Encontramos tarefas antigas neste navegador");
  await expect(offer).toContainText(
    "Existem 3 tarefas salvas localmente neste navegador, da versão anterior sem login. Importe para sua conta só se quiser.",
  );
  await expect(offer).toContainText(
    "3 tarefas locais · Backlog (1) · Hoje (1) · Em andamento (0) · Concluído (1)",
  );
  await expect(offer).toContainText(
    "Importar copia as tarefas para sua conta e remove a cópia local após o sucesso. “Agora não” mantém tudo como está.",
  );
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Tarefa antiga em Backlog");
  expect(api.requests.filter((request) => request.path === "/api/tasks/import")).toHaveLength(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);

  await offer.getByRole("button", { name: "Agora não" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".empty-banner")).toBeVisible();
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  expect(accountTasks(state, account)).toHaveLength(0);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  expect(await page.evaluate((key) => localStorage.getItem(key), IMPORT_STATE_KEY)).toBeNull();
});

test("consentimento explícito soma tarefas nas colunas de origem, limpa só após sucesso e persiste", async ({
  page,
  context,
}) => {
  const legacy = [
    mockTask("Antiga Backlog 1", "backlog"),
    mockTask("Antiga Hoje", "today"),
    mockTask("Antiga Backlog 2", "backlog"),
    mockTask("Antiga Concluído", "done"),
  ];
  const raw = rawOf(legacy);
  const existing = mockTask("Já existente", "backlog");
  const { api, state, account } = await loginWithLegacy(page, context, raw, undefined, [existing]);

  const offer = dialog(page);
  await expect(offer).toBeVisible();
  await expect(offer).toContainText(
    "4 tarefas locais · Backlog (2) · Hoje (1) · Em andamento (0) · Concluído (1)",
  );

  const gate = createGate();
  api.importGate = gate;
  await offer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(offer).toContainText("Importando tarefas locais");
  await expect(offer).toContainText("Não feche esta aba.");
  await expect(offer.locator("progress")).toHaveCount(1);
  await expect(offer.getByRole("button", { name: "Importando tarefas..." })).toBeDisabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  expect(accountTasks(state, account)).toEqual([existing]);

  gate.open();
  await expect(offer.getByRole("status")).toHaveText(
    "4 tarefas importadas e sincronizadas com sua conta.",
  );
  await expect(offer).toContainText(
    "4 tarefas locais · Backlog (2) · Hoje (1) · Em andamento (0) · Concluído (1)",
  );
  await expect(offer.getByRole("button", { name: "Ver meu quadro" })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
  expect(await page.evaluate((key) => localStorage.getItem(key), IMPORT_STATE_KEY)).toBeNull();
  api.importGate = null;

  await offer.getByRole("button", { name: "Ver meu quadro" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('section[data-column="backlog"] .task-title')).toHaveText([
    "Já existente",
    "Antiga Backlog 1",
    "Antiga Backlog 2",
  ]);
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Antiga Hoje",
  ]);
  await expect(page.locator('section[data-column="done"] .task-title')).toHaveText([
    "Antiga Concluído",
  ]);
  await expect(page.locator(".task-card")).toHaveCount(5);

  const importBodies = api.requests
    .filter((request) => request.path === "/api/tasks/import" && request.method === "POST")
    .map((request) => request.body as { operationId: string; tasks: MockTask[] });
  expect(importBodies).toHaveLength(1);
  expect(importBodies[0]?.operationId).toMatch(
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/,
  );
  expect(importBodies[0]?.tasks).toEqual(legacy);
  expect(accountTasks(state, account)).toHaveLength(5);
  const importedIds = accountTasks(state, account)
    .filter((task) => task.title.startsWith("Antiga"))
    .map((task) => task.id);
  expect(importedIds).toHaveLength(4);
  expect(new Set(importedIds).size).toBe(4);
  expect(importedIds.some((id) => legacy.some((task) => task.id === id))).toBe(false);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".task-card")).toHaveCount(5);
  await expect(page.locator('section[data-column="backlog"] .task-title')).toHaveText([
    "Já existente",
    "Antiga Backlog 1",
    "Antiga Backlog 2",
  ]);
});

test("perda de resposta após confirmação mantém a cópia local e o retry após recarga reutiliza o operationId sem duplicar", async ({
  page,
  context,
}) => {
  const legacy = [mockTask("Importada A", "today"), mockTask("Importada B", "doing")];
  const raw = rawOf(legacy);
  const { api, state, account } = await loginWithLegacy(page, context, raw, (mock) => {
    mock.importAfterCommitFailuresRemaining = 1;
  });

  const offer = dialog(page);
  await offer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(offer.getByRole("alert")).toContainText(IMPORT_ERROR);
  await expect(offer).toContainText(
    "As tarefas antigas continuam salvas neste navegador. Você pode tentar novamente ou continuar sem importar.",
  );
  await expect(offer.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(offer.getByRole("button", { name: "Agora não" })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  expect(accountTasks(state, account)).toHaveLength(2);
  const firstBody = api.requests.find(
    (request) => request.path === "/api/tasks/import" && request.method === "POST",
  )?.body;
  const pending = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), IMPORT_STATE_KEY)) ?? "{}",
  ) as { accounts?: Record<string, { operationId?: string }> };
  expect(pending.accounts?.[account.id]?.operationId).toBe(
    (firstBody as { operationId: string }).operationId,
  );

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  const reloadedOffer = dialog(page);
  await expect(reloadedOffer).toBeVisible();
  await expect(reloadedOffer).toContainText("2 tarefas locais · Backlog (0) · Hoje (1)");
  await reloadedOffer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(reloadedOffer.getByRole("status")).toHaveText(
    "2 tarefas importadas e sincronizadas com sua conta.",
  );

  const bodies = api.requests
    .filter((request) => request.path === "/api/tasks/import" && request.method === "POST")
    .map((request) => request.body);
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toEqual(bodies[0]);
  expect(accountTasks(state, account)).toHaveLength(2);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await reloadedOffer.getByRole("button", { name: "Ver meu quadro" }).click();
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Importada A",
  ]);
  await expect(page.locator('section[data-column="doing"] .task-title')).toHaveText([
    "Importada B",
  ]);
  await expect(page.locator(".task-card")).toHaveCount(2);
});

test("lote local inválido não abre oferta, não chama a API e preserva a chave", async ({
  page,
  context,
}) => {
  const raw = JSON.stringify({
    version: 1,
    tasks: [{ ...mockTask("Tarefa inválida", "backlog"), extra: true }],
  });
  const { api } = await loginWithLegacy(page, context, raw);

  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".empty-banner")).toBeVisible();
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(api.requests.filter((request) => request.path === "/api/tasks/import")).toHaveLength(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  expect(await page.evaluate((key) => localStorage.getItem(key), IMPORT_STATE_KEY)).toBeNull();
});

test("cópia local alterada durante o envio não é removida e o sucesso avisa a pessoa", async ({
  page,
  context,
}) => {
  const legacy = [mockTask("Antiga A", "backlog"), mockTask("Antiga B", "today")];
  const raw = rawOf(legacy);
  const changed = rawOf([...legacy, mockTask("Criada em outra aba", "done")]);
  const { api, state, account } = await loginWithLegacy(page, context, raw);

  const offer = dialog(page);
  const gate = createGate();
  api.importGate = gate;
  await offer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(page.locator('progress[aria-label="Importando tarefas locais"]')).toHaveCount(1);
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: STORAGE_KEY,
    value: changed,
  });
  gate.open();

  await expect(offer.getByRole("status")).toHaveText(
    "2 tarefas importadas e sincronizadas com sua conta.",
  );
  await expect(offer.getByRole("alert")).toContainText(CLEANUP_CHANGED_ERROR);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(changed);
  expect(accountTasks(state, account).map((task) => task.title)).toEqual(["Antiga A", "Antiga B"]);
  api.importGate = null;

  await offer.getByRole("button", { name: "Ver meu quadro" }).click();
  await expect(dialog(page)).toHaveCount(0);
});

test("falha ao limpar a cópia local avisa, não reenvia o lote confirmado e mostra o quadro da conta", async ({
  page,
  context,
}) => {
  const legacy = [mockTask("Importada única", "today")];
  const raw = rawOf(legacy);
  const { api, state, account } = await loginWithLegacy(page, context, raw);

  await page.evaluate(() => {
    const original = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function removeItem(key: string) {
      if (key === "kanban.board.v1") {
        throw new DOMException("Bloqueado", "SecurityError");
      }
      return original.call(this, key);
    };
  });

  const offer = dialog(page);
  await offer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(offer.getByRole("status")).toHaveText(
    "1 tarefa importada e sincronizada com sua conta.",
  );
  await expect(offer.getByRole("alert")).toContainText(CLEANUP_REMOVE_ERROR);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  expect(accountTasks(state, account)).toHaveLength(1);

  await offer.getByRole("button", { name: "Ver meu quadro" }).click();
  await expect(dialog(page)).toHaveCount(0);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);

  const freshPage = await context.newPage();
  try {
    await freshPage.goto("/");
    await expect(freshPage.locator(READY_STATE)).toBeVisible();
    const confirmed = dialog(freshPage);
    await expect(confirmed).toBeVisible();
    await expect(confirmed).toContainText("Importação já confirmada");
    await expect(confirmed.getByRole("alert")).toContainText(CLEANUP_REMOVE_ERROR);
    await expect(confirmed.getByRole("button", { name: "Importar para minha conta" })).toHaveCount(
      0,
    );
    await expect(confirmed.getByRole("button", { name: "Ver meu quadro" })).toBeVisible();
  } finally {
    await freshPage.close();
  }

  expect(
    api.requests.filter(
      (request) => request.path === "/api/tasks/import" && request.method === "POST",
    ),
  ).toHaveLength(1);
  expect(accountTasks(state, account)).toHaveLength(1);
});

test("oferta antiga em segunda aba não reenvia lote confirmado nem sobrescreve o recibo", async ({
  page,
  context,
}) => {
  const legacy = [mockTask("Importada em duas abas", "backlog")];
  const raw = rawOf(legacy);
  const { api, state, account } = await loginWithLegacy(page, context, raw);
  const firstOffer = dialog(page);
  await expect(firstOffer).toBeVisible();

  const secondTab = await context.newPage();
  try {
    await secondTab.goto("/");
    await expect(secondTab.locator(READY_STATE)).toBeVisible();
    const staleOffer = dialog(secondTab);
    await expect(staleOffer).toBeVisible();
    await expect(
      staleOffer.getByRole("button", { name: "Importar para minha conta" }),
    ).toBeVisible();

    await page.evaluate(() => {
      const original = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function removeItem(key: string) {
        if (key === "kanban.board.v1") {
          throw new DOMException("Bloqueado", "SecurityError");
        }
        return original.call(this, key);
      };
    });

    await firstOffer.getByRole("button", { name: "Importar para minha conta" }).click();
    await expect(firstOffer.getByRole("status")).toHaveText(
      "1 tarefa importada e sincronizada com sua conta.",
    );
    await expect(firstOffer.getByRole("alert")).toContainText(CLEANUP_REMOVE_ERROR);
    const receipt = await page.evaluate((key) => localStorage.getItem(key), IMPORT_STATE_KEY);
    expect(receipt).toContain('"confirmed":{"imported":1}');

    await staleOffer.getByRole("button", { name: "Importar para minha conta" }).click();
    await expect(staleOffer).toContainText("Importação já confirmada");
    await expect(staleOffer.getByRole("alert")).toContainText(CLEANUP_REMOVE_ERROR);
    await expect(staleOffer.getByRole("button", { name: "Importar para minha conta" })).toHaveCount(
      0,
    );
    await expect(staleOffer.getByRole("button", { name: "Ver meu quadro" })).toBeVisible();
    expect(await secondTab.evaluate((key) => localStorage.getItem(key), IMPORT_STATE_KEY)).toBe(
      receipt,
    );
    expect(await secondTab.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(raw);
  } finally {
    await secondTab.close();
  }

  expect(
    api.requests.filter(
      (request) => request.path === "/api/tasks/import" && request.method === "POST",
    ),
  ).toHaveLength(1);
  expect(accountTasks(state, account).map((task) => task.title)).toEqual([
    "Importada em duas abas",
  ]);
});
