import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { Client } from "pg";
import { clickCardMenuAction, ensureCreateDialog } from "../e2e/helpers/ui";

const PASSWORD = "uma senha bem longa";
const READY_STATE = '[data-board-phase="ready"]';
const CREATED_FEEDBACK = "Tarefa criada e sincronizada com sua conta.";
const BACKLOG = 'section[data-column="backlog"] .task-title';
const TODAY = 'section[data-column="today"] .task-title';

function uniqueEmail(prefix: string) {
  return `${prefix}-${randomUUID()}@exemplo.com`;
}

function cardByTitle(page: Page, title: string) {
  return page.locator(".task-card").filter({
    has: page.locator(".task-title", { hasText: title }),
  });
}

async function taskIdByTitle(page: Page, title: string): Promise<string> {
  const id = await cardByTitle(page, title).getAttribute("data-task-id");
  if (!id) {
    throw new Error(`Tarefa ${title} sem identificador.`);
  }
  return id;
}

async function moveThroughMenu(page: Page, title: string, destination: string) {
  const card = cardByTitle(page, title);
  await card.getByRole("button", { name: "Mover para" }).click();
  await card.getByRole("menuitem", { name: destination, exact: true }).click();
}

async function registerThroughUi(page: Page, name: string, email: string) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.getByRole("link", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Criar conta" })).toBeVisible();
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText(name);
  await expect(page.locator(".account-email")).toHaveText(email);
}

async function loginThroughUi(page: Page, email: string, name: string) {
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText(name);
  await expect(page.locator(".account-email")).toHaveText(email);
}

async function logoutThroughUi(page: Page) {
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Você saiu com segurança." }),
  ).toBeVisible();
  await expect(page.locator(".board-column, .task-card")).toHaveCount(0);
  await expect(page.locator(".account-name, .account-email")).toHaveCount(0);
}

async function withDatabase<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL é necessário para preparar prazos no PostgreSQL isolado do CI.");
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function expireTimerInDb(taskId: string) {
  await withDatabase(async (client) => {
    const result = await client.query(
      "UPDATE task_timers SET ends_at = clock_timestamp() - interval '1 second' WHERE task_id = $1 AND state = 'running'",
      [taskId],
    );
    if (result.rowCount !== 1) {
      throw new Error("Timer em execução não encontrado no PostgreSQL para encurtar o prazo.");
    }
  });
}

async function focusCyclesInDb(taskId: string): Promise<number | null> {
  return withDatabase(async (client) => {
    const result = await client.query<{ focus_cycles: number }>(
      "SELECT focus_cycles FROM tasks WHERE id = $1",
      [taskId],
    );
    return result.rows[0]?.focus_cycles ?? null;
  });
}

async function timerStateInDb(taskId: string): Promise<string | null> {
  return withDatabase(async (client) => {
    const result = await client.query<{ state: string }>(
      "SELECT state FROM task_timers WHERE task_id = $1",
      [taskId],
    );
    return result.rows[0]?.state ?? null;
  });
}

async function timerRowCountInDb(taskId: string): Promise<number> {
  return withDatabase(async (client) => {
    const result = await client.query<{ count: string }>(
      "SELECT count(*) AS count FROM task_timers WHERE task_id = $1",
      [taskId],
    );
    return Number(result.rows[0]?.count ?? "0");
  });
}

async function taskColumnInDb(taskId: string): Promise<string | null> {
  return withDatabase(async (client) => {
    const result = await client.query<{ column_key: string }>(
      "SELECT column_key FROM tasks WHERE id = $1",
      [taskId],
    );
    return result.rows[0]?.column_key ?? null;
  });
}

async function forceTaskColumnInDb(taskId: string, column: string) {
  await withDatabase(async (client) => {
    const result = await client.query("UPDATE tasks SET column_key = $2 WHERE id = $1", [
      taskId,
      column,
    ]);
    if (result.rowCount !== 1) {
      throw new Error("Tarefa não encontrada no PostgreSQL para ajustar a coluna.");
    }
  });
}

async function themeInDb(email: string): Promise<string | null> {
  return withDatabase(async (client) => {
    const result = await client.query<{ theme: string | null }>(
      "SELECT theme FROM users WHERE email = $1",
      [email],
    );
    return result.rows[0]?.theme ?? null;
  });
}

async function taskRowCountInDb(taskId: string): Promise<number> {
  return withDatabase(async (client) => {
    const result = await client.query<{ count: string }>(
      "SELECT count(*) AS count FROM tasks WHERE id = $1",
      [taskId],
    );
    return Number(result.rows[0]?.count ?? "0");
  });
}

async function refreshFromServer(page: Page) {
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

async function dragCardToColumn(page: Page, title: string, column: "today" | "backlog") {
  await page.evaluate((cardTitle) => {
    const card = [...document.querySelectorAll(".task-card")].find(
      (item) => item.querySelector(".task-title")?.textContent === cardTitle,
    );
    const handle = card?.querySelector(".task-card-main");
    if (!handle) {
      return;
    }
    const rect = handle.getBoundingClientRect();
    const centerY = rect.top + window.scrollY + rect.height / 2;
    window.scrollTo(0, Math.max(0, centerY - 600));
  }, title);
  const source = await cardByTitle(page, title).locator(".task-card-main").boundingBox();
  const target = await page.locator(`section[data-column="${column}"]`).boundingBox();
  if (!source || !target) {
    throw new Error(
      `Não foi possível localizar o card ${title} ou a coluna ${column} para arrastar.`,
    );
  }
  const startX = source.x + source.width / 2;
  const startY = source.y + source.height / 2;
  const endX = target.x + target.width / 2;
  const endY = target.y + 30;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 8, startY + 8, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 12 });
  await page.mouse.up();
}

async function createTaskThroughUi(page: Page, title: string) {
  await ensureCreateDialog(page);
  await page.getByLabel("Título da tarefa").fill(title);
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(page.getByRole("status").filter({ hasText: CREATED_FEEDBACK })).toBeVisible();
  await expect(page.locator(".task-card").filter({ hasText: title })).toHaveCount(1);
}

test("cadastro real, sessão após recarga, criar e mover persistindo, sair e entrar de novo", async ({
  page,
}) => {
  const email = uniqueEmail("ana");
  await registerThroughUi(page, "Ana Souza", email);
  await expect(page.locator(".empty-banner")).toHaveText(
    "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.",
  );

  await createTaskThroughUi(page, "Revisar orçamento mensal");
  await createTaskThroughUi(page, "Responder e-mails");
  await expect(page.locator(BACKLOG)).toHaveText(["Revisar orçamento mensal", "Responder e-mails"]);

  const firstCard = cardByTitle(page, "Revisar orçamento mensal");
  await firstCard.getByRole("button", { name: "Mover para" }).click();
  await firstCard.getByRole("menuitem", { name: "Hoje" }).click();
  await expect(
    page.getByRole("status").filter({
      hasText: "Tarefa movida para Hoje e sincronizada com sua conta.",
    }),
  ).toBeVisible();
  await expect(page.locator(TODAY)).toHaveText(["Revisar orçamento mensal"]);
  await expect(page.locator(BACKLOG)).toHaveText(["Responder e-mails"]);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(".account-email")).toHaveText(email);
  await expect(page.locator(TODAY)).toHaveText(["Revisar orçamento mensal"]);
  await expect(page.locator(BACKLOG)).toHaveText(["Responder e-mails"]);
  await expect(page.locator(".task-card")).toHaveCount(2);

  await logoutThroughUi(page);
  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.locator(READY_STATE)).toHaveCount(0);

  await loginThroughUi(page, email, "Ana Souza");
  await expect(page.locator(TODAY)).toHaveText(["Revisar orçamento mensal"]);
  await expect(page.locator(BACKLOG)).toHaveText(["Responder e-mails"]);
  await expect(page.locator(".task-card")).toHaveCount(2);
});

test("retorno à aba relê o quadro atualizado por outra aba da mesma conta", async ({
  page,
  context,
}) => {
  const email = uniqueEmail("ana");
  await registerThroughUi(page, "Ana Souza", email);
  await createTaskThroughUi(page, "Tarefa inicial");
  await expect(page.locator(BACKLOG)).toHaveText(["Tarefa inicial"]);

  const otherPage = await context.newPage();
  try {
    await otherPage.goto("/");
    await expect(otherPage.locator(READY_STATE)).toBeVisible();
    await expect(otherPage.locator(".account-name")).toHaveText("Ana Souza");
    await expect(otherPage.locator(BACKLOG)).toHaveText(["Tarefa inicial"]);

    await createTaskThroughUi(otherPage, "Tarefa criada em outra aba");
    await expect(otherPage.locator(BACKLOG)).toHaveText([
      "Tarefa inicial",
      "Tarefa criada em outra aba",
    ]);

    await page.bringToFront();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator(".task-card")).toHaveCount(2);
    await expect(page.locator(BACKLOG)).toHaveText([
      "Tarefa inicial",
      "Tarefa criada em outra aba",
    ]);
    await expect(page.locator(".account-name")).toHaveText("Ana Souza");
    await expect(page.locator(".board-loading")).toHaveCount(0);
  } finally {
    await otherPage.close();
  }
});

test("isolamento A/B com contas reais: sair, cadastrar B e voltar para A sem vazamento", async ({
  page,
}) => {
  const emailA = uniqueEmail("ana");
  const emailB = uniqueEmail("bruno");

  await registerThroughUi(page, "Ana Souza", emailA);
  await createTaskThroughUi(page, "Tarefa da Ana");
  await logoutThroughUi(page);

  await registerThroughUi(page, "Bruno Lima", emailB);
  await expect(page.locator(".empty-banner")).toBeVisible();
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Tarefa da Ana");
  await expect(page.locator("body")).not.toContainText("Ana Souza");

  await createTaskThroughUi(page, "Tarefa do Bruno");
  const brunoCard = cardByTitle(page, "Tarefa do Bruno");
  await brunoCard.getByRole("button", { name: "Mover para" }).click();
  await brunoCard.getByRole("menuitem", { name: "Hoje" }).click();
  await expect(page.locator(TODAY)).toHaveText(["Tarefa do Bruno"]);
  await logoutThroughUi(page);

  await loginThroughUi(page, emailA, "Ana Souza");
  await expect(page.locator(BACKLOG)).toHaveText(["Tarefa da Ana"]);
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator("body")).not.toContainText("Tarefa do Bruno");
  await expect(page.locator("body")).not.toContainText("Bruno Lima");
  await expect(page.locator("body")).not.toContainText(emailB);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator(".account-name")).toHaveText("Ana Souza");
  await expect(page.locator(BACKLOG)).toHaveText(["Tarefa da Ana"]);
  await expect(page.locator(".task-card")).toHaveCount(1);

  await logoutThroughUi(page);
  await loginThroughUi(page, emailB, "Bruno Lima");
  await expect(page.locator(TODAY)).toHaveText(["Tarefa do Bruno"]);
  await expect(page.locator(".task-card")).toHaveCount(1);
  await expect(page.locator("body")).not.toContainText("Tarefa da Ana");
  await expect(page.locator("body")).not.toContainText("Ana Souza");
  await expect(page.locator("body")).not.toContainText(emailA);
});

test("importação real: oferta após login, Agora não na sessão, consentimento, limpeza e recarga em dois contextos", async ({
  page,
  context,
  browser,
}) => {
  const emailA = uniqueEmail("ana");
  const emailB = uniqueEmail("bruno");
  const legacyA = JSON.stringify({
    version: 1,
    tasks: [
      { id: "old-a1", title: "Antiga backlog A", column: "backlog" },
      { id: "old-a2", title: "Antiga hoje A", column: "today" },
      { id: "old-a3", title: "Antiga concluída A", column: "done" },
    ],
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: "kanban.board.v1",
    value: legacyA,
  });
  await registerThroughUi(page, "Ana Souza", emailA);

  const offer = page.getByRole("dialog");
  await expect(offer).toBeVisible();
  await expect(offer).toContainText("Encontramos tarefas antigas neste navegador");
  await expect(offer).toContainText(
    "Existem 3 tarefas salvas localmente neste navegador, da versão anterior sem login.",
  );
  await expect(offer).toContainText(
    "3 tarefas locais · Backlog (1) · Hoje (1) · Em andamento (0) · Concluído (1)",
  );
  await expect(page.locator(".task-card")).toHaveCount(0);

  await offer.getByRole("button", { name: "Agora não" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".empty-banner")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("kanban.board.v1"))).toBe(legacyA);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("kanban.board.v1"))).toBe(legacyA);

  const importPage = await context.newPage();
  try {
    await importPage.goto("/");
    await expect(importPage.locator(READY_STATE)).toBeVisible();
    const importOffer = importPage.getByRole("dialog");
    await expect(importOffer).toBeVisible();
    await expect(importOffer).toContainText("Existem 3 tarefas salvas localmente neste navegador");
    await importOffer.getByRole("button", { name: "Importar para minha conta" }).click();
    await expect(
      importOffer
        .getByRole("status")
        .filter({ hasText: "3 tarefas importadas e sincronizadas com sua conta." }),
    ).toBeVisible();
    await expect(importOffer).toContainText(
      "3 tarefas locais · Backlog (1) · Hoje (1) · Em andamento (0) · Concluído (1)",
    );
    await expect(importOffer.getByRole("button", { name: "Ver meu quadro" })).toBeVisible();
    expect(await importPage.evaluate(() => localStorage.getItem("kanban.board.v1"))).toBeNull();

    await importOffer.getByRole("button", { name: "Ver meu quadro" }).click();
    await expect(importPage.getByRole("dialog")).toHaveCount(0);
    await expect(importPage.locator(BACKLOG)).toHaveText(["Antiga backlog A"]);
    await expect(importPage.locator(TODAY)).toHaveText(["Antiga hoje A"]);
    await expect(importPage.locator('section[data-column="done"] .task-title')).toHaveText([
      "Antiga concluída A",
    ]);
    await expect(importPage.locator(".task-card")).toHaveCount(3);

    await importPage.reload();
    await expect(importPage.locator(READY_STATE)).toBeVisible();
    await expect(importPage.getByRole("dialog")).toHaveCount(0);
    await expect(importPage.locator(BACKLOG)).toHaveText(["Antiga backlog A"]);
    await expect(importPage.locator(TODAY)).toHaveText(["Antiga hoje A"]);
    await expect(importPage.locator(".task-card")).toHaveCount(3);

    const contextB = await browser.newContext({ baseURL: "http://localhost:5173" });
    try {
      const pageB = await contextB.newPage();
      const legacyB = JSON.stringify({
        version: 1,
        tasks: [
          { id: "old-b1", title: "Antiga backlog B", column: "backlog" },
          { id: "old-b2", title: "Antiga hoje B", column: "today" },
        ],
      });
      await pageB.goto("/");
      await expect(pageB.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
      await pageB.evaluate(({ key, value }) => localStorage.setItem(key, value), {
        key: "kanban.board.v1",
        value: legacyB,
      });
      await registerThroughUi(pageB, "Bruno Lima", emailB);
      const offerB = pageB.getByRole("dialog");
      await expect(offerB).toBeVisible();
      await expect(offerB).toContainText("Existem 2 tarefas salvas localmente neste navegador");
      await expect(offerB).toContainText(
        "2 tarefas locais · Backlog (1) · Hoje (1) · Em andamento (0) · Concluído (0)",
      );
      await offerB.getByRole("button", { name: "Importar para minha conta" }).click();
      await expect(
        offerB
          .getByRole("status")
          .filter({ hasText: "2 tarefas importadas e sincronizadas com sua conta." }),
      ).toBeVisible();
      expect(await pageB.evaluate(() => localStorage.getItem("kanban.board.v1"))).toBeNull();

      await offerB.getByRole("button", { name: "Ver meu quadro" }).click();
      await expect(pageB.getByRole("dialog")).toHaveCount(0);
      await expect(pageB.locator(BACKLOG)).toHaveText(["Antiga backlog B"]);
      await expect(pageB.locator(TODAY)).toHaveText(["Antiga hoje B"]);
      await expect(pageB.locator(".task-card")).toHaveCount(2);
      const bodyB = await pageB.locator("body").innerText();
      expect(bodyB).not.toContain("Antiga backlog A");
      expect(bodyB).not.toContain("Antiga hoje A");
      expect(bodyB).not.toContain("Ana Souza");
      expect(bodyB).not.toContain(emailA);

      await pageB.reload();
      await expect(pageB.locator(READY_STATE)).toBeVisible();
      await expect(pageB.getByRole("dialog")).toHaveCount(0);
      await expect(pageB.locator(BACKLOG)).toHaveText(["Antiga backlog B"]);
      await expect(pageB.locator(TODAY)).toHaveText(["Antiga hoje B"]);
      await expect(pageB.locator(".task-card")).toHaveCount(2);

      await importPage.reload();
      await expect(importPage.locator(READY_STATE)).toBeVisible();
      await expect(importPage.locator(BACKLOG)).toHaveText(["Antiga backlog A"]);
      await expect(importPage.locator(TODAY)).toHaveText(["Antiga hoje A"]);
      await expect(importPage.locator(".task-card")).toHaveCount(3);
      const bodyA = await importPage.locator("body").innerText();
      expect(bodyA).not.toContain("Antiga backlog B");
      expect(bodyA).not.toContain("Bruno Lima");
      expect(bodyA).not.toContain(emailB);
    } finally {
      await contextB.close();
    }
  } finally {
    await importPage.close();
  }
});

test("limite de Hoje real: contador, menu, arraste, teclado, 409 entre abas, mobile e liberação", async ({
  page,
  context,
}) => {
  const email = uniqueEmail("limite");
  await registerThroughUi(page, "Ana Souza", email);

  const todaySection = page.locator('section[data-column="today"]');
  const counter = todaySection.locator(".today-counter");
  await expect(counter).toHaveText("0/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection.locator(".today-help")).toHaveCount(0);
  await expect(todaySection.locator(".column-empty")).toHaveText("Nenhuma tarefa em Hoje");

  for (const title of [
    "Hoje 1",
    "Hoje 2",
    "Hoje 3",
    "Disputa aba A",
    "Disputa aba B",
    "Disputa teclado",
  ]) {
    await createTaskThroughUi(page, title);
  }

  await moveThroughMenu(page, "Hoje 1", "Hoje");
  await expect(counter).toHaveText("1/3");
  await moveThroughMenu(page, "Hoje 2", "Hoje");
  await expect(counter).toHaveText("2/3");

  const otherTab = await context.newPage();
  try {
    await otherTab.goto("/");
    await expect(otherTab.locator(READY_STATE)).toBeVisible();
    await expect(otherTab.locator('section[data-column="today"] .today-counter')).toHaveText("2/3");

    await moveThroughMenu(page, "Hoje 3", "Hoje");
    await expect(counter).toHaveText("3/3");
    await expect(counter).toHaveAttribute("data-limit-state", "limit");
    await expect(todaySection.locator(".today-help")).toHaveText(
      "Limite atingido · libere espaço em Hoje",
    );
    await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
      "Hoje 1",
      "Hoje 2",
      "Hoje 3",
    ]);

    const staleCard = cardByTitle(otherTab, "Disputa aba A");
    await staleCard.getByRole("button", { name: "Mover para" }).click();
    const staleToday = staleCard.getByRole("menuitem", { name: /Hoje/ });
    await expect(staleToday).not.toContainText("bloqueado");
    await staleToday.click();

    const otherCounter = otherTab.locator('section[data-column="today"] .today-counter');
    await expect(otherTab.locator(".board-limit-notice")).toHaveText(
      "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
    );
    await expect(otherCounter).toHaveText("3/3");
    await expect(otherCounter).toHaveAttribute("data-limit-state", "limit");
    await expect(otherTab.locator('section[data-column="today"] .today-help')).toHaveText(
      "Limite atingido · libere espaço em Hoje",
    );
    await expect(otherTab.locator(".board-alert-error")).toHaveCount(0);
    await expect(otherTab.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);
    await expect(staleCard).toBeFocused();
    await expect(staleCard.locator(".task-title")).toHaveText("Disputa aba A");
    await expect(otherTab.locator('section[data-column="backlog"] .task-title')).toContainText([
      "Disputa aba A",
      "Disputa aba B",
      "Disputa teclado",
    ]);
    await expect(otherTab.locator('section[data-column="today"] .task-title')).toHaveCount(3);
  } finally {
    await otherTab.close();
  }

  const menuCard = cardByTitle(page, "Disputa aba B");
  await menuCard.getByRole("button", { name: "Mover para" }).click();
  const blockedToday = menuCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(blockedToday).toContainText("3/3 · bloqueado");
  await expect(menuCard.getByRole("menu")).toContainText(
    "Limite atingido: escolher Hoje mantém o card aqui.",
  );
  await blockedToday.click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(menuCard).toBeFocused();
  await expect(menuCard.locator(".task-title")).toHaveText("Disputa aba B");
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-card")).toHaveCount(3);

  const keyboardCard = cardByTitle(page, "Disputa teclado");
  await keyboardCard.getByRole("button", { name: "Mover para" }).focus();
  await page.keyboard.press("Enter");
  await expect(keyboardCard.getByRole("menuitem", { name: /Hoje/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(keyboardCard).toBeFocused();
  await expect(keyboardCard.locator(".task-title")).toHaveText("Disputa teclado");
  await expect(counter).toHaveText("3/3");

  await dragCardToColumn(page, "Disputa aba B", "today");
  await expect(menuCard).toBeFocused();
  await expect(menuCard.locator(".task-title")).toHaveText("Disputa aba B");
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-card")).toHaveCount(3);

  await moveThroughMenu(page, "Hoje 3", "Concluído");
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection.locator(".today-help")).toHaveCount(0);
  await expect(page.locator(".board-limit-notice")).toHaveCount(0);

  await dragCardToColumn(page, "Disputa aba B", "today");
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Hoje 1",
    "Hoje 2",
    "Disputa aba B",
  ]);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e sincronizada com sua conta.",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await createTaskThroughUi(page, "Mobile bloqueada");
  const mobileCard = cardByTitle(page, "Mobile bloqueada");
  await mobileCard.getByRole("button", { name: "Mover para" }).click();
  const mobileToday = mobileCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(mobileToday).toContainText("3/3 · bloqueado");
  await mobileToday.click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas. Para adicionar outra, mova ou conclua uma tarefa antes.",
  );
  await expect(mobileCard.locator(".task-title")).toHaveText("Mobile bloqueada");
  await expect(counter).toHaveText("3/3");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator('section[data-column="today"] .today-counter')).toHaveText("3/3");
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Hoje 1",
    "Hoje 2",
    "Disputa aba B",
  ]);
});

test("importação real acima do limite 5/3 mantém tudo visível, bloqueia entradas e libera em 2/3", async ({
  page,
}) => {
  const email = uniqueEmail("limite-import");
  const legacy = JSON.stringify({
    version: 1,
    tasks: [
      { id: "h1", title: "Legado Hoje 1", column: "today" },
      { id: "h2", title: "Legado Hoje 2", column: "today" },
      { id: "h3", title: "Legado Hoje 3", column: "today" },
      { id: "h4", title: "Legado Hoje 4", column: "today" },
      { id: "h5", title: "Legado Hoje 5", column: "today" },
      { id: "b1", title: "Legado Backlog", column: "backlog" },
    ],
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: "kanban.board.v1",
    value: legacy,
  });
  await registerThroughUi(page, "Ana Souza", email);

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

  const todaySection = page.locator('section[data-column="today"]');
  const counter = todaySection.locator(".today-counter");
  await expect(counter).toHaveText("5/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");
  await expect(todaySection).toHaveAttribute("data-limit-state", "over");
  await expect(todaySection.locator(".today-help")).toHaveText(
    "Acima do limite · novas entradas bloqueadas",
  );
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Legado Hoje 1",
    "Legado Hoje 2",
    "Legado Hoje 3",
    "Legado Hoje 4",
    "Legado Hoje 5",
  ]);
  await expect(page.locator(".board-limit-banner")).toHaveText(
    "Hoje está com 5/3 tarefas (acima do limite de 3). Nada foi movido ou apagado: todas continuam visíveis e só novas entradas estão bloqueadas.",
  );
  await expect(page.locator(".board-footer")).toHaveText(
    "Acima do limite (5/3) · todas as tarefas seguem visíveis · nada é movido ou apagado · novas entradas bloqueadas até Hoje cair abaixo de 3.",
  );

  const filterSearch = page.getByLabel("Buscar por texto");
  await filterSearch.fill("Legado Hoje 5");
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Legado Hoje 5",
  ]);
  await expect(counter).toHaveText("5/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");
  await expect(todaySection.locator(".today-filter-help")).toHaveText(
    "Mostrando 1 de 5 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(page.locator(".board-filter-banner")).toContainText(
    "Filtro ativo: mostrando 1 de 6 tarefas. O contador de Hoje (5/3) continua exibindo o total real salvo na conta (não apenas os cards filtrados).",
  );
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(filterSearch).toHaveValue("");
  await expect(page.locator(".board-filter-banner")).toHaveCount(0);
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Legado Hoje 1",
    "Legado Hoje 2",
    "Legado Hoje 3",
    "Legado Hoje 4",
    "Legado Hoje 5",
  ]);

  const backlogCard = cardByTitle(page, "Legado Backlog");
  await backlogCard.getByRole("button", { name: "Mover para" }).click();
  const blockedToday = backlogCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(blockedToday).toContainText("5/3 · bloqueado");
  await blockedToday.click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 5 tarefas (5/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlogCard.locator(".task-title")).toHaveText("Legado Backlog");

  await moveThroughMenu(page, "Legado Hoje 1", "Concluído");
  await expect(counter).toHaveText("4/3");
  await expect(todaySection).toHaveAttribute("data-limit-state", "over");
  await moveThroughMenu(page, "Legado Hoje 2", "Concluído");
  await expect(counter).toHaveText("3/3");
  await expect(todaySection).toHaveAttribute("data-limit-state", "limit");
  await expect(page.locator(".board-limit-banner")).toHaveCount(0);
  await expect(page.locator(".board-limit-notice")).toHaveCount(0);
  await expect(todaySection.locator(".task-title")).toHaveCount(3);

  await moveThroughMenu(page, "Legado Hoje 3", "Concluído");
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection.locator(".today-help")).toHaveCount(0);

  await backlogCard.getByRole("button", { name: "Mover para" }).click();
  const freeToday = backlogCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(freeToday).not.toContainText("bloqueado");
  await freeToday.click();
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Legado Hoje 4",
    "Legado Hoje 5",
    "Legado Backlog",
  ]);
  await expect(page.locator(".board-alert-error")).toHaveCount(0);
});

test("cards completos reais: criar com opcionais e sugestão, editar legado, Esc, excluir em Hoje 3/3 → 2/3 e persistir", async ({
  page,
}) => {
  const email = uniqueEmail("cards");
  const legacy = JSON.stringify({
    version: 1,
    tasks: [
      { id: "cards-legacy", title: "Legado só título", column: "backlog" },
      { id: "cards-h1", title: "Hoje 1", column: "today" },
      { id: "cards-h2", title: "Hoje 2", column: "today" },
      { id: "cards-h3", title: "Hoje 3", column: "today" },
    ],
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: "kanban.board.v1",
    value: legacy,
  });
  await registerThroughUi(page, "Ana Souza", email);

  const offer = page.getByRole("dialog");
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Importar para minha conta" }).click();
  await expect(
    offer
      .getByRole("status")
      .filter({ hasText: "4 tarefas importadas e sincronizadas com sua conta." }),
  ).toBeVisible();
  await offer.getByRole("button", { name: "Ver meu quadro" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const todayCounter = page.locator('section[data-column="today"] .today-counter');
  await expect(todayCounter).toHaveText("3/3");
  const legacyCard = cardByTitle(page, "Legado só título");
  await expect(legacyCard.locator(".task-title")).toHaveText("Legado só título");
  await expect(legacyCard.locator(".task-description")).toHaveCount(0);
  await expect(legacyCard.locator(".task-priority")).toHaveCount(0);
  await expect(legacyCard.locator(".task-label")).toHaveCount(0);

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  await page.getByLabel("Título da tarefa").fill("Nova completa real");
  await page.getByLabel("Descrição curta (opcional)").fill("Descrição persistida no PostgreSQL");
  await page.getByRole("button", { name: "Alta" }).click();
  await page.getByLabel("Etiqueta (até 1, opcional · texto livre)").fill("Casa");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Tarefa criada e sincronizada com sua conta." }),
  ).toBeVisible();
  const newCard = cardByTitle(page, "Nova completa real");
  await expect(newCard.locator(".task-description")).toHaveText(
    "Descrição persistida no PostgreSQL",
  );
  await expect(newCard.locator(".task-priority")).toHaveText("Alta");
  await expect(newCard.locator(".task-label")).toHaveText("#Casa");

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(cardByTitle(page, "Nova completa real").locator(".task-description")).toHaveText(
    "Descrição persistida no PostgreSQL",
  );
  await expect(cardByTitle(page, "Nova completa real").locator(".task-priority")).toHaveText(
    "Alta",
  );
  await expect(cardByTitle(page, "Nova completa real").locator(".task-label")).toHaveText("#Casa");
  await expect(todayCounter).toHaveText("3/3");

  const legacyAfterReload = cardByTitle(page, "Legado só título");
  await clickCardMenuAction(legacyAfterReload, "Editar");
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Editar tarefa" })).toBeVisible();
  await expect(dialog.getByLabel("Título *")).toHaveValue("Legado só título");
  await expect(dialog.getByLabel("Descrição curta (opcional)")).toHaveValue("");
  await expect(dialog.getByRole("button", { name: "#Casa" })).toBeVisible();
  await dialog.getByLabel("Título *").fill("Descartada pelo Esc");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(legacyAfterReload.locator(".task-title")).toHaveText("Legado só título");
  await expect(legacyAfterReload.getByRole("button", { name: "Mais ações" })).toBeFocused();

  await clickCardMenuAction(legacyAfterReload, "Editar");
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Título *").fill("Legado editado");
  await dialog.getByLabel("Descrição curta (opcional)").fill("Editado no real");
  await dialog.getByRole("button", { name: "Média" }).click();
  await dialog.getByRole("button", { name: "#Casa" }).click();
  await expect(dialog.getByLabel("Etiqueta (até 1, opcional · texto livre)")).toHaveValue("Casa");
  await dialog.getByRole("button", { name: "Salvar tarefa" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const editedCard = cardByTitle(page, "Legado editado");
  await expect(editedCard.locator(".task-description")).toHaveText("Editado no real");
  await expect(editedCard.locator(".task-priority")).toHaveText("Média");
  await expect(editedCard.locator(".task-label")).toHaveText("#Casa");
  await expect(editedCard).toBeFocused();
  await expect(page.locator('section[data-column="backlog"] .task-title')).toHaveText([
    "Legado editado",
    "Nova completa real",
  ]);

  const todayCard = cardByTitle(page, "Hoje 1");
  await clickCardMenuAction(todayCard, "Excluir");
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Excluir esta tarefa?" })).toBeVisible();
  await expect(dialog).toContainText("Coluna atual: Hoje (3/3)");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(todayCard).toHaveCount(1);
  await expect(todayCounter).toHaveText("3/3");

  await clickCardMenuAction(todayCard, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(todayCard).toHaveCount(0);
  await expect(todayCounter).toHaveText("2/3");
  await expect(todayCounter).toHaveAttribute("data-limit-state", "neutral");
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa excluída e sincronizada com sua conta.",
  );

  await createTaskThroughUi(page, "Entrar em Hoje");
  const waiting = cardByTitle(page, "Entrar em Hoje");
  await waiting.getByRole("button", { name: "Mover para" }).click();
  const todayOption = waiting.getByRole("menuitem", { name: /Hoje/ });
  await expect(todayOption).not.toContainText("bloqueado");
  await todayOption.click();
  await expect(todayCounter).toHaveText("3/3");
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Hoje 2",
    "Hoje 3",
    "Entrar em Hoje",
  ]);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(todayCounter).toHaveText("3/3");
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Hoje 2",
    "Hoje 3",
    "Entrar em Hoje",
  ]);
  await expect(page.locator('section[data-column="backlog"] .task-title')).toHaveText([
    "Legado editado",
    "Nova completa real",
  ]);
  await expect(cardByTitle(page, "Legado editado").locator(".task-label")).toHaveText("#Casa");
  await expect(cardByTitle(page, "Nova completa real").locator(".task-description")).toHaveText(
    "Descrição persistida no PostgreSQL",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileCard = cardByTitle(page, "Nova completa real");
  await clickCardMenuAction(mobileCard, "Editar");
  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Salvar tarefa" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("exclusão real em Hoje acima do limite: 5→4 e 4→3 seguem bloqueando, 3→2 libera e cancelar não envia DELETE", async ({
  page,
}) => {
  const email = uniqueEmail("exclusao-limite");
  const legacy = JSON.stringify({
    version: 1,
    tasks: [
      { id: "del-h1", title: "Hoje 1", column: "today" },
      { id: "del-h2", title: "Hoje 2", column: "today" },
      { id: "del-h3", title: "Hoje 3", column: "today" },
      { id: "del-h4", title: "Hoje 4", column: "today" },
      { id: "del-h5", title: "Hoje 5", column: "today" },
      { id: "del-b1", title: "Aguardando vaga", column: "backlog" },
    ],
  });
  let deleteRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "DELETE") {
      deleteRequests += 1;
    }
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: "kanban.board.v1",
    value: legacy,
  });
  await registerThroughUi(page, "Ana Souza", email);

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

  const todaySection = page.locator('section[data-column="today"]');
  const counter = todaySection.locator(".today-counter");
  const waitingCard = cardByTitle(page, "Aguardando vaga");
  const openTodayOption = async () => {
    await waitingCard.getByRole("button", { name: "Mover para" }).click();
    const option = waitingCard.getByRole("menuitem", { name: /Hoje/ });
    await expect(option).toBeVisible();
    return option;
  };
  await expect(counter).toHaveText("5/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");

  // 5 → 4: cancelar mantém; confirmar remove e novas entradas continuam bloqueadas.
  let card = cardByTitle(page, "Hoje 5");
  await clickCardMenuAction(card, "Excluir");
  let dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Coluna atual: Hoje (5/3)");
  await expect(dialog).toContainText("cairá de 5/3 para 4/3");
  await expect(dialog).toContainText("ainda é 3 ou mais");
  await expect(dialog).toContainText("novas entradas em Hoje continuarão bloqueadas");
  await expect(dialog).not.toContainText("nova entrada em Hoje será liberada");
  await expect(dialog).not.toContainText("nova vaga");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(1);
  await expect(counter).toHaveText("5/3");
  expect(deleteRequests).toBe(0);

  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(counter).toHaveText("4/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");
  await expect(page.locator(".board-limit-banner")).toBeVisible();
  expect(deleteRequests).toBe(1);
  let option = await openTodayOption();
  await expect(option).toContainText("4/3 · bloqueado");
  await option.click();
  await expect(page.locator(".board-limit-notice")).toContainText(
    "Hoje já tem 4 tarefas (4/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(waitingCard).toHaveCount(1);
  await expect(counter).toHaveText("4/3");

  // 4 → 3: Esc não envia; confirmar atinge o limite e ainda bloqueia.
  card = cardByTitle(page, "Hoje 4");
  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Coluna atual: Hoje (4/3)");
  await expect(dialog).toContainText("cairá de 4/3 para 3/3");
  await expect(dialog).toContainText("ainda é 3 ou mais");
  await expect(dialog).toContainText("novas entradas em Hoje continuarão bloqueadas");
  await expect(dialog).not.toContainText("nova entrada em Hoje será liberada");
  await expect(dialog).not.toContainText("nova vaga");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(1);
  await expect(counter).toHaveText("4/3");
  expect(deleteRequests).toBe(1);

  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(counter).toHaveText("3/3");
  await expect(counter).toHaveAttribute("data-limit-state", "limit");
  await expect(page.locator(".board-limit-banner")).toHaveCount(0);
  await expect(todaySection.locator(".today-help")).toHaveText(
    "Limite atingido · libere espaço em Hoje",
  );
  expect(deleteRequests).toBe(2);
  option = await openTodayOption();
  await expect(option).toContainText("3/3 · bloqueado");
  await option.click();
  await expect(page.locator(".board-limit-notice")).toContainText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(waitingCard).toHaveCount(1);
  await expect(counter).toHaveText("3/3");

  // 3 → 2: cancelar mantém; confirmar libera a nova entrada.
  card = cardByTitle(page, "Hoje 3");
  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Coluna atual: Hoje (3/3)");
  await expect(dialog).toContainText("cairá de 3/3 para 2/3");
  await expect(dialog).toContainText("uma nova entrada em Hoje será liberada");
  await expect(dialog).not.toContainText("continuarão bloqueadas");
  await expect(dialog).not.toContainText("nova vaga");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(1);
  await expect(counter).toHaveText("3/3");
  expect(deleteRequests).toBe(2);

  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection.locator(".today-help")).toHaveCount(0);
  expect(deleteRequests).toBe(3);
  option = await openTodayOption();
  await expect(option).not.toContainText("bloqueado");
  await option.click();
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Hoje 1",
    "Hoje 2",
    "Aguardando vaga",
  ]);
  await expect(page.locator(".board-alert-error")).toHaveCount(0);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Hoje 1",
    "Hoje 2",
    "Aguardando vaga",
  ]);
  await expect(page.locator(BACKLOG)).toHaveCount(0);
  expect(deleteRequests).toBe(3);
});

test("busca e filtros reais: 1 visível de 3 em Hoje bloqueia quarta entrada, editar/excluir sob filtro e Limpar filtros restauram", async ({
  page,
}) => {
  const email = uniqueEmail("filtros");
  await registerThroughUi(page, "Ana Souza", email);
  const created = page.getByRole("status").filter({
    hasText: "Tarefa criada e sincronizada com sua conta.",
  });

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  await page.getByLabel("Título da tarefa").fill("Revisar orçamento mensal");
  await page.getByLabel("Descrição curta (opcional)").fill("Conferir despesas fixas do mês");
  await page.getByRole("button", { name: "Alta" }).click();
  await page.getByLabel("Etiqueta (até 1, opcional · texto livre)").fill("Casa");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(created).toBeVisible();

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  await page.getByLabel("Título da tarefa").fill("Responder e-mails da escola");
  await page.getByLabel("Descrição curta (opcional)").fill("Confirmar reunião de quinta");
  await page.getByRole("button", { name: "Baixa" }).click();
  await page.getByLabel("Etiqueta (até 1, opcional · texto livre)").fill("Família");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(created).toBeVisible();

  await createTaskThroughUi(page, "Fazer compras da semana");

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  await page.getByLabel("Título da tarefa").fill("Orçamento da casa");
  await page.getByLabel("Descrição curta (opcional)").fill("Revisar contas do mês");
  await page.getByRole("button", { name: "Alta" }).click();
  await page.getByLabel("Etiqueta (até 1, opcional · texto livre)").fill("Casa");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(created).toBeVisible();

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  await page.getByLabel("Título da tarefa").fill("Planejar viagem de férias");
  await page.getByLabel("Descrição curta (opcional)").fill("Listar datas e orçamento estimado");
  await page.getByRole("button", { name: "Média" }).click();
  await page.getByLabel("Etiqueta (até 1, opcional · texto livre)").fill("Pessoal");
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(created).toBeVisible();
  await expect(page.locator(".task-card")).toHaveCount(5);

  await moveThroughMenu(page, "Revisar orçamento mensal", "Hoje");
  await moveThroughMenu(page, "Responder e-mails da escola", "Hoje");
  await moveThroughMenu(page, "Fazer compras da semana", "Hoje");
  const todaySection = page.locator('section[data-column="today"]');
  const counter = todaySection.locator(".today-counter");
  const search = page.getByLabel("Buscar por texto");
  const priority = page.getByLabel("Prioridade");
  const label = page.getByLabel("Etiqueta");
  const visibleTitles = page.locator(".task-card .task-title");
  await expect(counter).toHaveText("3/3");
  await expect(counter).toHaveAttribute("data-limit-state", "limit");

  await search.fill("ORÇAMENTO");
  await priority.selectOption("high");
  await label.selectOption("Casa");
  await expect(visibleTitles).toHaveText(["Orçamento da casa", "Revisar orçamento mensal"]);
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".today-filter-help")).toHaveText(
    "Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(page.locator(".board-filter-banner")).toHaveText(
    "Filtro ativo: mostrando 2 de 5 tarefas. O contador de Hoje (3/3) continua exibindo o total real salvo na conta (não apenas os cards filtrados).",
  );

  const backlogCard = cardByTitle(page, "Orçamento da casa");
  await backlogCard.getByRole("button", { name: "Mover para" }).click();
  const blocked = backlogCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(blocked).toContainText("3/3 · bloqueado");
  await blocked.click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlogCard.locator(".task-title")).toHaveText("Orçamento da casa");
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".task-title")).toHaveText(["Revisar orçamento mensal"]);

  await dragCardToColumn(page, "Orçamento da casa", "today");
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlogCard.locator(".task-title")).toHaveText("Orçamento da casa");
  await expect(counter).toHaveText("3/3");
  await expect(search).toHaveValue("ORÇAMENTO");
  await expect(priority).toHaveValue("high");
  await expect(label).toHaveValue("Casa");

  await search.fill("não existe");
  const emptyResult = page.locator(".filter-empty");
  await expect(emptyResult).toBeVisible();
  await expect(emptyResult.locator(".filter-empty-title")).toHaveText(
    "Nenhuma tarefa encontrada para “não existe” + Alta + #Casa.",
  );
  await expect(counter).toHaveText("3/3");
  await expect(todaySection.locator(".today-filter-help")).toHaveText(
    "Mostrando 0 de 3 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(page.locator(".board-filter-banner")).toContainText("mostrando 0 de 5 tarefas");
  await expect(page.getByRole("button", { name: "Limpar filtros" })).toHaveCount(1);
  await expect(emptyResult.getByRole("button", { name: "Limpar filtros" })).toHaveCount(0);
  await page.locator(".board-filters").getByRole("button", { name: "Limpar filtros" }).click();
  await expect(search).toHaveValue("");
  await expect(priority).toHaveValue("");
  await expect(label).toHaveValue("");
  await expect(visibleTitles).toHaveCount(5);
  await expect(counter).toHaveText("3/3");

  await search.fill("orçamento");
  await priority.selectOption("high");
  await label.selectOption("Casa");
  const todayCard = cardByTitle(page, "Revisar orçamento mensal");
  await clickCardMenuAction(todayCard, "Editar");
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Título *").fill("Revisar orçamento anual");
  await dialog.getByRole("button", { name: "Salvar tarefa" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const editedCard = cardByTitle(page, "Revisar orçamento anual");
  await expect(editedCard.locator(".task-title")).toHaveText("Revisar orçamento anual");
  await expect(editedCard).toBeFocused();
  await expect(search).toHaveValue("orçamento");
  await expect(priority).toHaveValue("high");
  await expect(label).toHaveValue("Casa");
  await expect(visibleTitles).toHaveText(["Orçamento da casa", "Revisar orçamento anual"]);

  await clickCardMenuAction(editedCard, "Excluir");
  dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Coluna atual: Hoje (3/3)");
  await expect(dialog).toContainText("cairá de 3/3 para 2/3");
  await expect(dialog).toContainText("uma nova entrada em Hoje será liberada");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editedCard).toHaveCount(0);
  await expect(visibleTitles).toHaveText(["Orçamento da casa"]);
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(todaySection.locator(".today-filter-help")).toHaveText(
    "Mostrando 0 de 2 tarefas salvas em Hoje (filtro ativo).",
  );
  await expect(page.locator(".board-filter-banner")).toContainText(
    "mostrando 1 de 4 tarefas. O contador de Hoje (2/3)",
  );
  await expect(search).toHaveValue("orçamento");

  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(visibleTitles).toHaveText([
    "Orçamento da casa",
    "Planejar viagem de férias",
    "Responder e-mails da escola",
    "Fazer compras da semana",
  ]);
  await expect(search).toHaveValue("");
  await expect(priority).toHaveValue("");
  await expect(label).toHaveValue("");
  await expect(page.locator(".board-filter-banner")).toHaveCount(0);
  await expect(counter).toHaveText("2/3");

  await moveThroughMenu(page, "Orçamento da casa", "Hoje");
  await expect(counter).toHaveText("3/3");
  await expect(counter).toHaveAttribute("data-limit-state", "limit");
  await expect(todaySection.locator(".task-title")).toHaveText([
    "Responder e-mails da escola",
    "Fazer compras da semana",
    "Orçamento da casa",
  ]);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(counter).toHaveText("3/3");
  await expect(search).toHaveValue("");
  await expect(priority).toHaveValue("");
  await expect(label).toHaveValue("");
  await expect(page.locator(".board-filter-banner")).toHaveCount(0);
  await expect(visibleTitles).toHaveText([
    "Planejar viagem de férias",
    "Responder e-mails da escola",
    "Fazer compras da semana",
    "Orçamento da casa",
  ]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await search.fill("orçamento");
  await expect(visibleTitles).toHaveText(["Planejar viagem de férias", "Orçamento da casa"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(visibleTitles).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("Pomodoro real em dois aparelhos: iniciar em Hoje move para Em andamento, troca pausa anterior, recarga, filtro, movimento manual, fim com crédito único, pausa curta e exclusão", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("pomodoro");
  await registerThroughUi(page, "Ana Souza", email);
  await createTaskThroughUi(page, "Foco A");
  await createTaskThroughUi(page, "Foco B");
  await moveThroughMenu(page, "Foco A", "Hoje");
  await moveThroughMenu(page, "Foco B", "Hoje");

  const todaySection = page.locator('section[data-column="today"]');
  const doingSection = page.locator('section[data-column="doing"]');
  await expect(todaySection.locator(".task-title")).toHaveText(["Foco A", "Foco B"]);
  await expect(todaySection.locator(".today-counter")).toHaveText("2/3");

  const secondContext = await browser.newContext();
  const pageB = await secondContext.newPage();
  try {
    const cardA = () => cardByTitle(page, "Foco A");
    const cardB = () => cardByTitle(page, "Foco B");
    const taskAId = await cardA().getAttribute("data-task-id");
    if (!taskAId) {
      throw new Error("Tarefa Foco A sem identificador.");
    }
    await cardA().getByRole("button", { name: "Iniciar", exact: true }).click();
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco A"]);
    await expect(todaySection.locator(".today-counter")).toHaveText("1/3");
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(cardA().locator(".focus-cycles")).toHaveText("0 ciclos");
    await expect(cardA()).toBeFocused();
    expect(await taskColumnInDb(taskAId)).toBe("doing");

    await pageB.goto("/");
    await loginThroughUi(pageB, email, "Ana Souza");
    const cardAOnB = () => cardByTitle(pageB, "Foco A");
    const cardBOnB = () => cardByTitle(pageB, "Foco B");
    await expect(pageB.locator('section[data-column="doing"] .task-title')).toHaveText(["Foco A"]);
    await expect(cardAOnB().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(cardBOnB().locator(".task-timer")).toHaveAttribute("data-timer-state", "idle");

    // Iniciar Foco B em Hoje também move para o fim de Em andamento e pausa Foco A.
    await cardBOnB().getByRole("button", { name: "Iniciar", exact: true }).click();
    await expect(pageB.locator(".pomodoro-notice")).toContainText(
      "A tarefa “Foco A” foi pausada para manter um timer ativo por vez.",
    );
    await expect(pageB.locator('section[data-column="doing"] .task-title')).toHaveText([
      "Foco A",
      "Foco B",
    ]);
    await expect(pageB.locator('section[data-column="today"] .today-counter')).toHaveText("0/3");
    await expect(cardBOnB().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await refreshFromServer(page);
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await expect(cardA().getByRole("button", { name: "Retomar", exact: true })).toBeVisible();
    await expect(cardB().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco A", "Foco B"]);

    await cardA().getByRole("button", { name: "Retomar", exact: true }).click();
    await expect(page.locator(".pomodoro-notice")).toContainText(
      "A tarefa “Foco B” foi pausada para manter um timer ativo por vez.",
    );
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco A", "Foco B"]);
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await refreshFromServer(pageB);
    await expect(cardBOnB().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await expect(cardAOnB().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

    await page.getByLabel("Buscar por texto").fill("Foco B");
    const hiddenBar = page.locator(".pomodoro-hidden-bar");
    await expect(hiddenBar).toContainText("Timer ativo oculto pelo filtro: “Foco A” · Foco");
    await hiddenBar.getByRole("button", { name: "Pausar", exact: true }).click();
    await expect(hiddenBar).toContainText("Timer pausado oculto pelo filtro: “Foco A”");
    await expect(hiddenBar.getByRole("button", { name: "Retomar", exact: true })).toBeVisible();
    await hiddenBar.getByRole("button", { name: "Voltar ao card" }).click();
    await expect(page.getByLabel("Buscar por texto")).toHaveValue("");
    await expect(cardA()).toBeFocused();
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");

    // Movimento manual de um timer pausado preserva controles e respeita o contador de Hoje.
    await moveThroughMenu(page, "Foco A", "Hoje");
    await expect(todaySection.locator(".task-title")).toHaveText(["Foco A"]);
    await expect(todaySection.locator(".today-counter")).toHaveText("1/3");
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await moveThroughMenu(page, "Foco A", "Em andamento");
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco B", "Foco A"]);
    await expect(todaySection.locator(".today-counter")).toHaveText("0/3");
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await expect(cardA().locator(".focus-cycles")).toHaveText("0 ciclos");

    await cardA().getByRole("button", { name: "Retomar", exact: true }).click();
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expireTimerInDb(taskAId);
    await Promise.all([refreshFromServer(page), refreshFromServer(pageB)]);
    await expect(page.locator(".pomodoro-finish-alert")).toContainText(
      "Foco concluído em “Foco A”. +1 ciclo salvo (1 ciclo no total).",
    );
    await expect(pageB.locator(".pomodoro-finish-alert")).toContainText(
      "Foco concluído em “Foco A”. +1 ciclo salvo (1 ciclo no total).",
    );
    await expect(cardA().locator(".focus-cycles")).toHaveText("1 ciclo");
    await expect(cardAOnB().locator(".focus-cycles")).toHaveText("1 ciclo");
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco B", "Foco A"]);
    expect(await focusCyclesInDb(taskAId)).toBe(1);
    expect(await timerStateInDb(taskAId)).toBe("finished");
    expect(await taskColumnInDb(taskAId)).toBe("doing");

    await cardA().getByRole("button", { name: "Iniciar pausa curta" }).click();
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-mode", "break");
    await expect(cardA().locator(".timer-display")).toHaveText("05:00");
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco B", "Foco A"]);
    await expireTimerInDb(taskAId);
    await refreshFromServer(page);
    await expect(page.locator(".pomodoro-finish-alert")).toContainText(
      "Pausa curta concluída em “Foco A”.",
    );
    await expect(cardA().locator(".focus-cycles")).toHaveText("1 ciclo");
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco B", "Foco A"]);
    expect(await focusCyclesInDb(taskAId)).toBe(1);

    await cardA().getByRole("button", { name: "Iniciar novo foco" }).click();
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-mode", "focus");
    await expect(cardA().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(doingSection.locator(".task-title")).toHaveText(["Foco B", "Foco A"]);
    await pageB.reload();
    await expect(pageB.locator(READY_STATE)).toBeVisible();
    await expect(cardByTitle(pageB, "Foco A").locator(".task-timer")).toHaveAttribute(
      "data-timer-state",
      "running",
    );
    await expect(cardByTitle(pageB, "Foco A").locator(".focus-cycles")).toHaveText("1 ciclo");

    await clickCardMenuAction(cardA(), "Excluir");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(
      "O timer desta tarefa será encerrado com segurança e não poderá ser retomado.",
    );
    await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(cardA()).toHaveCount(0);
    expect(await timerRowCountInDb(taskAId)).toBe(0);
    expect(await taskRowCountInDb(taskAId)).toBe(0);
    await refreshFromServer(pageB);
    await expect(cardByTitle(pageB, "Foco A")).toHaveCount(0);
    await expect(pageB.locator(".pomodoro-hidden-bar")).toHaveCount(0);
    await expect(cardBOnB().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await expect(pageB.locator('section[data-column="doing"] .task-title')).toHaveText(["Foco B"]);
  } finally {
    await secondContext.close();
  }
});

test("Pomodoro real em Hoje: 4/3 → 3/3 continua bloqueado, 3/3 → 2/3 libera vaga, ordem em Em andamento e pausa/reset/fim preservam a coluna", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("pomodoro-hoje");
  await registerThroughUi(page, "Ana Souza", email);
  for (const title of ["Hoje A", "Hoje B", "Hoje C", "Hoje D", "Quinta"]) {
    await createTaskThroughUi(page, title);
  }
  await moveThroughMenu(page, "Hoje A", "Hoje");
  await moveThroughMenu(page, "Hoje B", "Hoje");
  await moveThroughMenu(page, "Hoje C", "Hoje");
  const todaySection = page.locator('section[data-column="today"]');
  const doingSection = page.locator('section[data-column="doing"]');
  const backlogSection = page.locator('section[data-column="backlog"]');
  await expect(todaySection.locator(".today-counter")).toHaveText("3/3");

  // Modela importação legada acima do limite: 4 tarefas em Hoje.
  const taskDId = await cardByTitle(page, "Hoje D").getAttribute("data-task-id");
  if (!taskDId) {
    throw new Error("Tarefa Hoje D sem identificador.");
  }
  await forceTaskColumnInDb(taskDId, "today");
  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(todaySection.locator(".today-counter")).toHaveText("4/3");
  await expect(todaySection.locator(".today-counter")).toHaveAttribute("data-limit-state", "over");

  // Iniciar em Hoje com 4/3 move para Em andamento, mas Hoje fica em 3/3 e ainda bloqueia.
  await cardByTitle(page, "Hoje A").getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje A"]);
  await expect(todaySection.locator(".today-counter")).toHaveText("3/3");
  await expect(todaySection.locator(".today-counter")).toHaveAttribute("data-limit-state", "limit");
  expect(await taskColumnInDb(await taskIdByTitle(page, "Hoje A"))).toBe("doing");

  const quinta = cardByTitle(page, "Quinta");
  await quinta.getByRole("button", { name: "Mover para" }).click();
  const blockedToday = quinta.getByRole("menuitem", { name: /Hoje/ });
  await expect(blockedToday).toContainText("3/3 · bloqueado");
  await blockedToday.click();
  await expect(page.locator(".board-limit-notice")).toHaveText(
    "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(backlogSection.locator(".task-title")).toHaveText(["Quinta"]);
  await expect(todaySection.locator(".today-counter")).toHaveText("3/3");

  // Iniciar outra tarefa de Hoje (3/3 → 2/3) libera a vaga; Em andamento preserva a ordem.
  await cardByTitle(page, "Hoje B").getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(todaySection.locator(".today-counter")).toHaveText("2/3");
  await expect(todaySection.locator(".today-counter")).toHaveAttribute(
    "data-limit-state",
    "neutral",
  );
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje A", "Hoje B"]);
  await expect(page.locator(".pomodoro-notice")).toContainText(
    "A tarefa “Hoje A” foi pausada para manter um timer ativo por vez.",
  );

  const cardB = () => cardByTitle(page, "Hoje B");
  await cardB().getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(cardB().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje A", "Hoje B"]);
  await clickCardMenuAction(cardB(), "Zerar");
  await expect(cardB().locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
  await expect(cardB().locator(".timer-display")).toHaveText("25:00");
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje A", "Hoje B"]);
  await cardB().getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(cardB().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje A", "Hoje B"]);

  await moveThroughMenu(page, "Quinta", "Hoje");
  await expect(todaySection.locator(".task-title")).toHaveText(["Hoje C", "Hoje D", "Quinta"]);
  await expect(todaySection.locator(".today-counter")).toHaveText("3/3");
  await expect(todaySection.locator(".today-counter")).toHaveAttribute("data-limit-state", "limit");
  await expect(page.locator(".board-limit-notice")).toHaveCount(0);

  // Concluir o ciclo mantém a tarefa em Em andamento, mesmo com Hoje em 3/3.
  const taskBId = await taskIdByTitle(page, "Hoje B");
  await expireTimerInDb(taskBId);
  await refreshFromServer(page);
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Hoje B”. +1 ciclo salvo (1 ciclo no total).",
  );
  await expect(doingSection.locator(".task-title")).toHaveText(["Hoje A", "Hoje B"]);
  await expect(cardB().locator(".focus-cycles")).toHaveText("1 ciclo");
  expect(await taskColumnInDb(taskBId)).toBe("doing");
  expect(await focusCyclesInDb(taskBId)).toBe(1);
});

test("Pomodoro real: áudio bloqueado avisa sem quebrar o alerta visual e resposta perdida ao concluir reutiliza o operationId sem crédito duplicado", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: function BlockedAudioContext() {
        throw new Error("AudioContext bloqueado");
      },
    });
  });
  const email = uniqueEmail("pomodoro-audio");
  await registerThroughUi(page, "Ana Souza", email);
  await createTaskThroughUi(page, "Ciclo único");
  await moveThroughMenu(page, "Ciclo único", "Em andamento");
  const card = () => cardByTitle(page, "Ciclo único");
  const taskId = await card().getAttribute("data-task-id");
  if (!taskId) {
    throw new Error("Tarefa Ciclo único sem identificador.");
  }

  await page.getByRole("button", { name: "Som suave: Silenciado" }).click();
  await expect(page.getByRole("button", { name: "Som suave: Ligado" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const audioWarning = page.locator(".pomodoro-audio-warning");
  await expect(audioWarning).toContainText(
    "O navegador bloqueou o som suave. O alerta visual continua ativo.",
  );

  await card().getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(card().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expect(
    page.locator('section[data-column="doing"] .task-title', { hasText: "Ciclo único" }),
  ).toHaveCount(1);
  await expireTimerInDb(taskId);
  await refreshFromServer(page);
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Ciclo único”. +1 ciclo salvo (1 ciclo no total).",
  );
  await expect(audioWarning).toBeVisible();
  await audioWarning.getByRole("button", { name: "Tentar ligar o som" }).click();
  await expect(audioWarning).toBeVisible();
  await expect(page.locator(".pomodoro-finish-alert")).toBeVisible();
  expect(await focusCyclesInDb(taskId)).toBe(1);

  const completeOperations: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/pomodoro")) {
      try {
        const body = JSON.parse(request.postData() ?? "{}") as {
          action?: string;
          taskId?: string;
          operationId?: string;
        };
        if (body.action === "complete" && body.taskId === taskId && body.operationId) {
          completeOperations.push(body.operationId);
        }
      } catch {
        // Corpo não JSON não faz parte do contrato do Pomodoro.
      }
    }
  });
  let dropped = false;
  await page.route("**/api/pomodoro", async (route) => {
    const request = route.request();
    if (!dropped && request.method() === "POST") {
      let action: string | undefined;
      try {
        action = (JSON.parse(request.postData() ?? "{}") as { action?: string }).action;
      } catch {
        action = undefined;
      }
      if (action === "complete") {
        dropped = true;
        await route.fetch();
        await route.abort("failed");
        return;
      }
    }
    await route.continue();
  });
  await clickCardMenuAction(card(), "Iniciar novo foco");
  await expect(card().locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
  await expireTimerInDb(taskId);
  await refreshFromServer(page);
  const pomodoroError = page.locator(".pomodoro-error");
  await expect(pomodoroError).toContainText("Não foi possível salvar o ciclo concluído.");
  await expect(card().locator(".timer-display")).toHaveText("00:00");
  await expect(card().locator(".focus-cycles")).toHaveText("1 ciclo");
  expect(await focusCyclesInDb(taskId)).toBe(2);
  await page.unroute("**/api/pomodoro");

  await pomodoroError.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(".pomodoro-finish-alert")).toContainText(
    "Foco concluído em “Ciclo único”. +1 ciclo salvo (2 ciclos no total).",
  );
  await expect(card().locator(".focus-cycles")).toHaveText("2 ciclos");
  await expect(pomodoroError).toHaveCount(0);
  expect(await focusCyclesInDb(taskId)).toBe(2);
  expect(completeOperations).toHaveLength(2);
  expect(completeOperations[1]).toBe(completeOperations[0]);
});

test("tema real por conta: persiste no PostgreSQL, sincroniza entre aparelhos, falha restaura e isola A/B", async ({
  browser,
}) => {
  const contextA = await browser.newContext({
    colorScheme: "light",
    viewport: { width: 1280, height: 900 },
  });
  const pageA = await contextA.newPage();
  const emailA = uniqueEmail("tema-a");
  const emailB = uniqueEmail("tema-b");
  const themeToggle = (target: Page) => target.getByRole("button", { name: /^Tema:/ });

  await registerThroughUi(pageA, "Ana Tema", emailA);
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(themeToggle(pageA)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");

  await themeToggle(pageA).click();
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(themeToggle(pageA)).toHaveAccessibleName("Tema: Escuro. Alternar para Claro");
  await expect.poll(() => themeInDb(emailA), { timeout: 10_000 }).toBe("dark");
  await expect(themeToggle(pageA)).not.toHaveAttribute("aria-busy", "true");

  await pageA.reload();
  await expect(pageA.locator(READY_STATE)).toBeVisible();
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await pageA.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  const contextB = await browser.newContext({
    colorScheme: "light",
    viewport: { width: 1280, height: 900 },
  });
  const pageB = await contextB.newPage();
  await pageB.goto("/");
  await loginThroughUi(pageB, emailA, "Ana Tema");
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(themeToggle(pageB)).toHaveAccessibleName("Tema: Escuro. Alternar para Claro");

  let failOnce = true;
  await pageB.route("**/api/me/theme", async (route) => {
    if (failOnce) {
      failOnce = false;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await themeToggle(pageB).click();
  const alert = pageB.getByRole("alert");
  await expect(alert).toContainText(
    "Não foi possível salvar a preferência de tema. O tema anterior foi restaurado. Tente novamente.",
  );
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await themeInDb(emailA)).toBe("dark");

  await alert.getByRole("button", { name: "Tentar novamente" }).click();
  await expect.poll(() => themeInDb(emailA), { timeout: 10_000 }).toBe("light");
  await expect(pageB.getByRole("alert")).toHaveCount(0);
  await expect(pageB.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(themeToggle(pageB)).not.toHaveAttribute("aria-busy", "true");
  await pageB.unroute("**/api/me/theme");

  await pageA.reload();
  await expect(pageA.locator(READY_STATE)).toBeVisible();
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "light");

  await themeToggle(pageA).click();
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(() => themeInDb(emailA), { timeout: 10_000 }).toBe("dark");
  await expect(themeToggle(pageA)).not.toHaveAttribute("aria-busy", "true");

  await logoutThroughUi(pageA);
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "light");

  await registerThroughUi(pageA, "Bia Tema", emailB);
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(themeToggle(pageA)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");
  expect(await themeInDb(emailB)).toBeNull();

  await logoutThroughUi(pageA);
  await loginThroughUi(pageA, emailA, "Ana Tema");
  await expect(pageA.locator("html")).toHaveAttribute("data-theme", "dark");

  await contextA.close();
  await contextB.close();
});
