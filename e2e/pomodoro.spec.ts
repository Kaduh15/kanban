import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountPomodoro,
  accountTasks,
  createGate,
  createMockAuthState,
  expireMockTimer,
  installMockAuthApi,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
  setMockTimerRemaining,
} from "./helpers/mockAuthApi";
import { clickCardMenuAction, openCardMenu } from "./helpers/ui";

const READY_STATE = '[data-board-phase="ready"]';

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

async function refreshFromServer(page: Page) {
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

test("timer no card: iniciar foco, pausar, retomar, zerar e retomar após reset usam as ações do contrato", async ({
  page,
  context,
}) => {
  const { state, account, api } = await openBoard(page, context, [
    mockTask("Revisar orçamento", "today"),
  ]);
  const taskId = accountTasks(state, account)[0]?.id ?? "";
  const card = cardByTitle(page, "Revisar orçamento");

  await expect(card.locator(".timer-mode")).toHaveText("Parado");
  await expect(card.locator(".timer-display")).toHaveText("25:00");
  await expect(card.locator(".focus-cycles")).toHaveText("0 ciclos");
  await expect(card.getByRole("button", { name: "Iniciar", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Som suave: Silenciado" })).toBeVisible();

  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expect(card.getByRole("button", { name: "Pausar", exact: true })).toBeVisible();
  await expect
    .poll(() => accountPomodoro(state, account).timers.get(taskId)?.state)
    .toBe("running");

  await card.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(card.getByRole("button", { name: "Retomar", exact: true })).toBeVisible();
  const paused = accountPomodoro(state, account).timers.get(taskId);
  expect(paused?.remainingMs).toBeGreaterThan(0);
  expect(paused?.remainingMs).toBeLessThanOrEqual(1_500_000);

  await card.getByRole("button", { name: "Retomar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  await clickCardMenuAction(card, "Zerar");
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(card.locator(".timer-display")).toHaveText("25:00");
  await expect(card.getByRole("button", { name: "Iniciar", exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  const actions = api.requests
    .filter((request) => request.method === "POST" && request.path === "/api/pomodoro")
    .map((request) => (request.body as { action: string }).action);
  expect(actions).toEqual(["startFocus", "pause", "resume", "reset", "resume"]);
});

const tasks = [mockTask("Tarefa A", "today"), mockTask("Tarefa B", "backlog")];

test("iniciar em outro card pausa o anterior, preserva o tempo e avisa qual tarefa foi pausada", async ({
  page,
  context,
}) => {
  const boardTasks = [mockTask("Tarefa A", "today"), mockTask("Tarefa B", "doing")];
  const { state, account } = await openBoard(page, context, boardTasks);
  const cardA = cardByTitle(page, "Tarefa A");
  const cardB = cardByTitle(page, "Tarefa B");

  await cardA.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expect(
    page.locator('section[data-column="doing"] .task-title', { hasText: "Tarefa A" }),
  ).toHaveCount(1);
  setMockTimerRemaining(state, account, boardTasks[0]?.id ?? "", 45_000);
  await refreshFromServer(page);
  await expect(cardA.locator(".timer-display")).toHaveText("00:45");

  await cardB.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(page.locator(".pomodoro-notice")).toContainText(
    "A tarefa “Tarefa A” foi pausada para manter um timer ativo por vez.",
  );
  await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(cardA.locator(".timer-display")).toHaveText("00:45");
  await expect(cardA.getByRole("button", { name: "Retomar", exact: true })).toBeVisible();
  await expect(cardB.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  await page.getByRole("button", { name: "Dispensar aviso do timer" }).click();
  await expect(page.locator(".pomodoro-notice")).toHaveCount(0);
});

test("fim do foco mostra salvando, credita +1 uma vez, alerta visual e oferece pausa curta", async ({
  page,
  context,
}) => {
  const { state, account, api } = await openBoard(page, context, [mockTask("Tarefa A", "today")]);
  const taskId = accountTasks(state, account)[0]?.id ?? "";
  const card = cardByTitle(page, "Tarefa A");

  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  api.pomodoroGate = createGate();
  const gate = api.pomodoroGate;
  expireMockTimer(state, account, taskId);
  await refreshFromServer(page);

  await expect(card.locator(".timer-saving")).toHaveText("Salvando ciclo (+1)…");
  await expect(card.locator(".timer-display")).toHaveText("00:00");
  await expect(card.locator(".focus-cycles")).toHaveText("0 ciclos");
  await expect(card.getByRole("button", { name: "Pausar", exact: true })).toBeDisabled();

  gate.open();
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Tarefa A”. +1 ciclo salvo (1 ciclo no total).",
  );
  await expect(card.locator(".focus-cycles")).toHaveText("1 ciclo");
  await expect(card.locator(".timer-display")).toHaveText("00:00");
  await expect(card.getByRole("button", { name: "Iniciar pausa curta" })).toBeVisible();
  await openCardMenu(card);
  await expect(card.getByRole("menuitem", { name: "Iniciar novo foco" })).toBeVisible();
  await expect(card.getByRole("menuitem", { name: "Zerar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => accountTasks(state, account)[0]?.focusCycles).toBe(1);
  const completeCalls = api.requests.filter(
    (request) =>
      request.method === "POST" &&
      request.path === "/api/pomodoro" &&
      (request.body as { action: string }).action === "complete",
  );
  expect(completeCalls).toHaveLength(1);

  await page.getByRole("button", { name: "Dispensar alerta de fim de ciclo" }).click();
  await expect(page.locator(".pomodoro-finish-alert")).toHaveCount(0);

  await card.getByRole("button", { name: "Iniciar pausa curta" }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-mode", "break");
  await expect(card.locator(".timer-display")).toHaveText("05:00");
  await expect(card.locator(".timer-mode")).toHaveText("Pausa curta");
});

test("perda de resposta após concluir o ciclo: Tentar novamente reutiliza o operationId e não soma duas vezes", async ({
  page,
  context,
}) => {
  const { state, account, api } = await openBoard(page, context, [mockTask("Tarefa A", "today")]);
  const taskId = accountTasks(state, account)[0]?.id ?? "";
  const card = cardByTitle(page, "Tarefa A");

  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  api.pomodoroAfterCommitFailuresRemaining = 1;
  expireMockTimer(state, account, taskId);
  await refreshFromServer(page);

  await expect(page.locator(".pomodoro-error")).toContainText(
    "Não foi possível salvar o ciclo concluído.",
  );
  await expect(card.locator(".timer-display")).toHaveText("00:00");
  await expect(card.locator(".focus-cycles")).toHaveText("0 ciclos");
  expect(accountTasks(state, account)[0]?.focusCycles).toBe(1);

  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Tarefa A”. +1 ciclo salvo (1 ciclo no total).",
  );
  await expect(card.locator(".focus-cycles")).toHaveText("1 ciclo");
  await expect(page.locator(".pomodoro-error")).toHaveCount(0);
  expect(accountTasks(state, account)[0]?.focusCycles).toBe(1);

  const completeBodies = api.requests
    .filter(
      (request) =>
        request.method === "POST" &&
        request.path === "/api/pomodoro" &&
        (request.body as { action: string }).action === "complete",
    )
    .map((request) => request.body as { operationId: string; revision: string });
  expect(completeBodies).toHaveLength(2);
  expect(completeBodies[1]?.operationId).toBe(completeBodies[0]?.operationId);
  expect(completeBodies[1]?.revision).toBe(completeBodies[0]?.revision);
});

test("falha ao pausar mantém o timer e Tentar novamente reutiliza o mesmo operationId", async ({
  page,
  context,
}) => {
  const { api } = await openBoard(page, context, tasks);
  const card = cardByTitle(page, "Tarefa A");
  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  api.pomodoroFailuresRemaining = 1;
  await card.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(page.locator(".pomodoro-error")).toContainText(
    "Não foi possível atualizar o timer. Tente novamente.",
  );
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(page.locator(".pomodoro-error")).toHaveCount(0);
  const pauseBodies = api.requests
    .filter(
      (request) =>
        request.method === "POST" &&
        request.path === "/api/pomodoro" &&
        (request.body as { action: string }).action === "pause",
    )
    .map((request) => request.body as { operationId: string });
  expect(pauseBodies).toHaveLength(2);
  expect(pauseBodies[1]?.operationId).toBe(pauseBodies[0]?.operationId);
});

test("som suave: liga por gesto e, com áudio bloqueado, avisa sem quebrar o alerta visual", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const blocked = function BlockedAudioContext() {
      throw new Error("AudioContext bloqueado");
    };
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: blocked,
    });
  });
  const { state, account } = await openBoard(page, context, [mockTask("Tarefa A", "today")]);
  const taskId = accountTasks(state, account)[0]?.id ?? "";
  const card = cardByTitle(page, "Tarefa A");

  await page.getByRole("button", { name: "Som suave: Silenciado" }).click();
  await expect(page.getByRole("button", { name: "Som suave: Ligado" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".pomodoro-audio-warning")).toContainText(
    "O navegador bloqueou o som suave. O alerta visual continua ativo.",
  );

  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  expireMockTimer(state, account, taskId);
  await refreshFromServer(page);
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Tarefa A”. +1 ciclo salvo (1 ciclo no total).",
  );
  await expect(page.locator(".pomodoro-audio-warning")).toBeVisible();
  await page.getByRole("button", { name: "Tentar ligar o som" }).click();
  await expect(page.locator(".pomodoro-audio-warning")).toBeVisible();
  await expect(card.locator(".focus-cycles")).toHaveText("1 ciclo");
});

test("timer oculto pelo filtro: barra com Pausar/Retomar e Voltar ao card limpa o filtro e foca o card", async ({
  page,
  context,
}) => {
  const { state, account } = await openBoard(page, context, tasks);
  const cardA = cardByTitle(page, "Tarefa A");
  await cardA.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  setMockTimerRemaining(state, account, tasks[0]?.id ?? "", 42_000);

  await page.getByLabel("Buscar por texto").fill("Tarefa B");
  const bar = page.locator(".pomodoro-hidden-bar");
  await expect(bar).toContainText("Timer ativo oculto pelo filtro: “Tarefa A” · Foco");
  await expect(cardByTitle(page, "Tarefa A")).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "Pausar", exact: true })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Zerar", exact: true })).toHaveCount(0);

  await bar.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(bar).toContainText("Timer pausado oculto pelo filtro: “Tarefa A” · Foco");
  await expect(bar.getByRole("button", { name: "Retomar", exact: true })).toBeVisible();

  await bar.getByRole("button", { name: "Voltar ao card" }).click();
  await expect(page.getByLabel("Buscar por texto")).toHaveValue("");
  await expect(cardByTitle(page, "Tarefa A")).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(cardByTitle(page, "Tarefa A")).toBeFocused();
  await expect(cardByTitle(page, "Tarefa A").locator(".task-timer")).toHaveAttribute(
    "data-timer-state",
    "paused",
  );
});

test("mover preserva o timer no card e excluir com timer encerra o timer com segurança", async ({
  page,
  context,
}) => {
  const boardTasks = [mockTask("Tarefa A", "today"), mockTask("Tarefa B", "doing")];
  const { state, account } = await openBoard(page, context, boardTasks);
  const taskId = boardTasks[1]?.id ?? "";
  const card = cardByTitle(page, "Tarefa B");
  await card.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  await card.getByRole("button", { name: "Mover para" }).click();
  await page.getByRole("menuitem", { name: "Hoje", exact: true }).click();
  const movedCard = page.locator('section[data-column="today"] .task-card').filter({
    has: page.locator(".task-title", { hasText: "Tarefa B" }),
  });
  await expect(movedCard).toHaveCount(1);
  await expect(movedCard.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  expect(accountPomodoro(state, account).timers.get(taskId)?.state).toBe("running");

  await clickCardMenuAction(movedCard, "Excluir");
  const dialog = page.locator("dialog");
  await expect(dialog).toContainText(
    "O timer desta tarefa será encerrado com segurança e não poderá ser retomado.",
  );
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(`[data-task-id="${taskId}"]`)).toHaveCount(0);
  await expect(page.locator(".pomodoro-hidden-bar")).toHaveCount(0);
  expect(accountPomodoro(state, account).timers.has(taskId)).toBe(false);
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(cardByTitle(page, "Tarefa A").locator(".task-timer")).toHaveAttribute(
    "data-timer-state",
    "idle",
  );
});

test("recarga e troca de conta: timer persiste no servidor e preferência de som e filtros resetam", async ({
  page,
  context,
}) => {
  const accountA = mockAccount("Ana Souza", "ana@exemplo.com");
  const accountB = mockAccount("Bruno Lima", "bruno@exemplo.com");
  const state = createMockAuthState([accountA, accountB]);
  setAccountTasks(state, accountA, [mockTask("Tarefa A", "today")]);
  setAccountTasks(state, accountB, [mockTask("Tarefa B", "backlog")]);
  await seedSessionCookie(context, state, accountA);
  const api = await installMockAuthApi(context, state);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();

  const cardA = cardByTitle(page, "Tarefa A");
  await cardA.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await page.getByRole("button", { name: "Som suave: Silenciado" }).click();
  await expect(page.getByRole("button", { name: "Som suave: Ligado" })).toBeVisible();
  await page.getByLabel("Buscar por texto").fill("Tarefa A");

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(cardByTitle(page, "Tarefa A").locator(".task-timer")).toHaveAttribute(
    "data-timer-state",
    "running",
  );
  await expect(page.getByLabel("Buscar por texto")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Som suave: Silenciado" })).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.getByLabel("E-mail").fill("bruno@exemplo.com");
  await page.getByLabel("Senha").fill("uma senha bem longa");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Bruno Lima");
  const cardB = cardByTitle(page, "Tarefa B");
  await expect(cardB.locator(".task-timer")).toHaveCount(0);
  await openCardMenu(cardB);
  await expect(cardB.getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
  await expect(cardB.getByRole("menuitem", { name: "Iniciar foco" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Som suave: Silenciado" })).toBeVisible();
  expect(accountPomodoro(state, accountA).timers.size).toBe(1);
  expect(accountPomodoro(state, accountB).timers.size).toBe(0);
  expect(api.requests.some((request) => request.path === "/api/pomodoro")).toBe(true);
});

test("mobile 390: timer, controles, barra oculta e fim de ciclo sem overflow horizontal", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  const { state, account } = await openBoard(page, context, tasks);
  const cardA = cardByTitle(page, "Tarefa A");
  await cardA.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

  const noOverflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await noOverflow()).toBe(true);
  await page.getByRole("button", { name: "Som suave: Silenciado" }).tap();
  await expect(page.getByRole("button", { name: "Som suave: Ligado" })).toBeVisible();
  expect(await noOverflow()).toBe(true);

  await page.getByLabel("Buscar por texto").fill("Tarefa B");
  const bar = page.locator(".pomodoro-hidden-bar");
  await expect(bar).toBeVisible();
  expect(await noOverflow()).toBe(true);

  await page.getByRole("button", { name: "Limpar filtros" }).tap();
  await expect(cardA).toBeVisible();
  expireMockTimer(state, account, tasks[0]?.id ?? "");
  await refreshFromServer(page);
  await expect(page.locator(".pomodoro-finish-alert")).toBeVisible();
  await expect(cardA.locator(".focus-cycles")).toHaveText("1 ciclo");
  expect(await noOverflow()).toBe(true);
  await context.close();
});

test("iniciar em Hoje 3/3 só move após confirmação, libera vaga, permanece em Em andamento e limpa Backlog/Concluído", async ({
  page,
  context,
}) => {
  const boardTasks = [
    mockTask("Backlog limpo", "backlog"),
    mockTask("Concluído limpo", "done"),
    mockTask("Hoje 1", "today"),
    mockTask("Hoje 2", "today"),
    mockTask("Hoje 3", "today"),
  ];
  const { state, account, api } = await openBoard(page, context, boardTasks);
  const counter = page.locator(".today-counter");
  const card3 = cardByTitle(page, "Hoje 3");
  const gate = createGate();
  api.pomodoroGate = gate;

  await expect(counter).toHaveText("3/3");
  await expect(counter).toHaveAttribute("data-limit-state", "limit");
  await expect(cardByTitle(page, "Backlog limpo").locator(".task-timer")).toHaveCount(0);
  await expect(cardByTitle(page, "Concluído limpo").locator(".task-timer")).toHaveCount(0);
  await openCardMenu(cardByTitle(page, "Backlog limpo"));
  await expect(cardByTitle(page, "Backlog limpo").getByRole("menuitem")).toHaveText([
    "Editar",
    "Excluir",
  ]);
  await page.keyboard.press("Escape");

  await card3.getByRole("button", { name: "Iniciar", exact: true }).click();
  // Enquanto o servidor não responde, nada se move nem o contador muda.
  await expect(counter).toHaveText("3/3");
  await expect(card3).toBeVisible();
  expect(accountTasks(state, account).find((task) => task.title === "Hoje 3")?.column).toBe(
    "today",
  );
  gate.open();

  const doingSection = page.locator('section[data-column="doing"]');
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje 3"]);
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(card3.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expect(card3).toHaveClass(/task-card-timer-active/);
  await expect(card3).toBeFocused();
  await expect(page.locator(".board-timer-pill")).toContainText("Foco ativo");
  expect(accountTasks(state, account).find((task) => task.title === "Hoje 3")?.column).toBe(
    "doing",
  );

  await card3.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(card3.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje 3"]);
  await clickCardMenuAction(card3, "Zerar");
  await expect(card3.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(card3.locator(".timer-display")).toHaveText("25:00");
  await card3.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card3.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje 3"]);
  const task3 = accountTasks(state, account).find((task) => task.title === "Hoje 3");
  expireMockTimer(state, account, task3?.id ?? "");
  await refreshFromServer(page);
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Hoje 3”. +1 ciclo salvo (1 ciclo no total).",
  );
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje 3"]);
  await expect(card3.locator(".focus-cycles")).toHaveText("1 ciclo");
  expect(accountTasks(state, account).find((task) => task.title === "Hoje 3")?.column).toBe(
    "doing",
  );
});

test("falha incerta ao iniciar em Hoje avisa, reconcilia e reutiliza operationId; TIMER_STALE devolve o card sem timer", async ({
  page,
  context,
}) => {
  const boardTasks = [mockTask("Foco incerto", "today"), mockTask("Foco antigo", "today")];
  const { state, account, api } = await openBoard(page, context, boardTasks);
  const doingSection = page.locator('section[data-column="doing"]');

  api.pomodoroAfterCommitFailuresRemaining = 1;
  await cardByTitle(page, "Foco incerto")
    .getByRole("button", { name: "Iniciar", exact: true })
    .click();
  const error = page.locator(".pomodoro-error");
  await expect(error).toContainText("Não foi possível iniciar o foco.");
  await expect(error).toContainText("O quadro e o timer foram atualizados com o servidor.");
  await expect(doingSection.locator(".task-title")).toHaveText(["Foco incerto"]);
  await expect(cardByTitle(page, "Foco incerto").locator(".task-timer")).toHaveAttribute(
    "data-timer-state",
    "running",
  );
  await expect(page.locator(".today-counter")).toHaveText("1/3");

  await error.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(error).toHaveCount(0);
  const startCalls = api.requests
    .filter(
      (request) =>
        request.method === "POST" &&
        request.path === "/api/pomodoro" &&
        (request.body as { action: string }).action === "startFocus" &&
        (request.body as { taskId: string }).taskId === boardTasks[0]?.id,
    )
    .map((request) => request.body as { operationId: string });
  expect(startCalls).toHaveLength(2);
  expect(startCalls[1]?.operationId).toBe(startCalls[0]?.operationId);
  await expect(doingSection.locator(".task-title")).toHaveText(["Foco incerto"]);
  await expect(cardByTitle(page, "Foco incerto").locator(".task-timer")).toHaveAttribute(
    "data-timer-state",
    "running",
  );

  // Outro aparelho tirou o card de Hoje antes do clique: 409 TIMER_STALE reconcilia o quadro.
  const oldTask = accountTasks(state, account).find((task) => task.title === "Foco antigo");
  state.boards.set(
    account.id,
    (state.boards.get(account.id) ?? []).map((task) =>
      task.id === oldTask?.id ? { ...task, column: "backlog" } : task,
    ),
  );
  await cardByTitle(page, "Foco antigo")
    .getByRole("button", { name: "Iniciar", exact: true })
    .click();
  await expect(page.locator(".pomodoro-notice")).toContainText(
    "O timer mudou em outro aparelho. O estado foi atualizado.",
  );
  await expect(
    page.locator('section[data-column="backlog"] .task-title', { hasText: "Foco antigo" }),
  ).toHaveCount(1);
  await expect(cardByTitle(page, "Foco antigo").locator(".task-timer")).toHaveCount(0);
  expect(accountPomodoro(state, account).timers.has(oldTask?.id ?? "")).toBe(false);
});
