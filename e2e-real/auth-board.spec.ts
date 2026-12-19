import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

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

async function createTaskThroughUi(page: Page, title: string) {
  await page.getByLabel("Título da tarefa").fill(title);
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
