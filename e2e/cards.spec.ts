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
import { clickCardMenuAction, ensureCreateDialog, openCardMenu } from "./helpers/ui";

const READY_STATE = '[data-board-phase="ready"]';
const TITLE_REQUIRED_CREATE = "Informe um título para criar a tarefa.";

async function openBoard(
  page: Page,
  context: BrowserContext,
  tasks: ReturnType<typeof mockTask>[] = [],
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

test("cria card completo com sugestão de etiqueta, exibe legado só com título e persiste", async ({
  page,
  context,
}) => {
  const legacy = mockTask("Legado só título", "backlog");
  const tagged = mockTask("Conta da casa", "doing", undefined, {
    description: "Pagar luz e água",
    priority: "high",
    label: "Casa",
  });
  const other = mockTask("Relatório mensal", "done", undefined, { label: "Trabalho" });
  const { api, state, account } = await openBoard(page, context, [legacy, tagged, other]);

  const legacyCard = cardByTitle(page, "Legado só título");
  await expect(legacyCard.locator(".task-title")).toHaveText("Legado só título");
  await expect(legacyCard.locator(".task-description")).toHaveCount(0);
  await expect(legacyCard.locator(".task-priority")).toHaveCount(0);
  await expect(legacyCard.locator(".task-label")).toHaveCount(0);
  await openCardMenu(legacyCard);
  await expect(legacyCard.getByRole("menuitem", { name: "Editar" })).toBeVisible();
  await expect(legacyCard.getByRole("menuitem", { name: "Excluir" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(legacyCard.getByRole("button", { name: "Mais ações" })).toBeFocused();

  const taggedCard = cardByTitle(page, "Conta da casa");
  await expect(taggedCard.locator(".task-description")).toHaveText("Pagar luz e água");
  await expect(taggedCard.locator(".task-priority")).toHaveText("Alta");
  await expect(taggedCard.locator(".task-label")).toHaveText("#Casa");

  await clickCardMenuAction(taggedCard, "Editar");
  const editDialog = page.getByRole("dialog");
  await expect(editDialog.getByRole("button", { name: "#Casa" })).toBeVisible();
  await expect(editDialog.getByRole("button", { name: "#Trabalho" })).toBeVisible();
  await editDialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  await expect(page.getByRole("button", { name: "− Menos detalhes" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await ensureCreateDialog(page);
  await page.getByLabel("Título da tarefa").fill("Nova completa");
  await page.getByLabel("Descrição curta (opcional)").fill("Levar documentos");
  await page.getByRole("button", { name: "Média" }).click();
  await expect(page.getByRole("button", { name: "Média" })).toHaveAttribute("aria-pressed", "true");

  const labelInput = page.getByLabel("Etiqueta (até 1, opcional · texto livre)");
  await labelInput.focus();
  await expect(page.getByText("SUGESTÕES DAS ETIQUETAS JÁ USADAS NA CONTA:")).toBeVisible();
  const suggestion = page.getByRole("button", { name: "#Casa" });
  await expect(suggestion).toBeVisible();
  await expect(page.getByRole("button", { name: "#Trabalho" })).toBeVisible();
  await suggestion.click();
  await expect(labelInput).toHaveValue("Casa");

  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Tarefa criada e sincronizada com sua conta." }),
  ).toBeVisible();

  const newCard = cardByTitle(page, "Nova completa");
  await expect(newCard.locator(".task-title")).toHaveText("Nova completa");
  await expect(newCard.locator(".task-description")).toHaveText("Levar documentos");
  await expect(newCard.locator(".task-priority")).toHaveText("Média");
  await expect(newCard.locator(".task-label")).toHaveText("#Casa");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("Título da tarefa")).toHaveCount(0);

  const post = api.requests.find(
    (request) => request.path === "/api/tasks" && request.method === "POST",
  );
  expect(post?.body).toMatchObject({
    title: "Nova completa",
    description: "Levar documentos",
    priority: "medium",
    label: "Casa",
  });
  const stored = accountTasks(state, account).find((task) => task.title === "Nova completa");
  expect(stored).toMatchObject({
    description: "Levar documentos",
    priority: "medium",
    label: "Casa",
  });
  expect(stored?.label).not.toContain("#");

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(cardByTitle(page, "Nova completa").locator(".task-description")).toHaveText(
    "Levar documentos",
  );
  await expect(cardByTitle(page, "Nova completa").locator(".task-priority")).toHaveText("Média");
  await expect(cardByTitle(page, "Nova completa").locator(".task-label")).toHaveText("#Casa");
});

test("valida título vazio e limites de 500/30 preservando campos e foco", async ({
  page,
  context,
}) => {
  const { api } = await openBoard(page, context);
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "+ Mais detalhes" }).click();
  const title = page.getByLabel("Título da tarefa");
  const description = page.getByLabel("Descrição curta (opcional)");
  const label = page.getByLabel("Etiqueta (até 1, opcional · texto livre)");

  await description.fill("Descrição preservada");
  await label.fill("Casa");
  await page.getByRole("button", { name: "Alta" }).click();
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  await expect(page.getByText(TITLE_REQUIRED_CREATE)).toBeVisible();
  await expect(title).toBeFocused();
  await expect(title).toHaveAttribute("aria-invalid", "true");
  await expect(description).toHaveValue("Descrição preservada");
  await expect(label).toHaveValue("Casa");
  await expect(page.getByRole("button", { name: "Alta" })).toHaveAttribute("aria-pressed", "true");
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "POST"),
  ).toHaveLength(0);

  await ensureCreateDialog(page);
  await title.fill("Limites");
  await description.fill("a".repeat(501));
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(
    page.getByText("A descrição curta deve ter no máximo 500 caracteres."),
  ).toBeVisible();
  await expect(description).toBeFocused();
  await expect(description).toHaveValue("a".repeat(501));
  await expect(label).toHaveValue("Casa");
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "POST"),
  ).toHaveLength(0);

  await description.fill("a".repeat(500));
  await label.fill("b".repeat(31));
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(page.getByText("A etiqueta deve ter no máximo 30 caracteres.")).toBeVisible();
  await expect(label).toBeFocused();
  await expect(description).toHaveValue("a".repeat(500));
  expect(
    api.requests.filter((request) => request.path === "/api/tasks" && request.method === "POST"),
  ).toHaveLength(0);

  await label.fill("b".repeat(30));
  await ensureCreateDialog(page);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Tarefa criada e sincronizada com sua conta." }),
  ).toBeVisible();
  const post = api.requests.find(
    (request) => request.path === "/api/tasks" && request.method === "POST",
  );
  expect(post?.body).toMatchObject({
    title: "Limites",
    description: "a".repeat(500),
    label: "b".repeat(30),
    priority: "high",
  });
});

test("edita card legado: Cancelar/Esc não envia, falha preserva formulário e retry reutiliza operationId", async ({
  page,
  context,
}) => {
  const first = mockTask("Primeira", "backlog");
  const legacy = mockTask("Legado", "backlog");
  const third = mockTask("Terceira", "backlog");
  const labeled = mockTask("Referência", "done", undefined, { label: "Casa" });
  const { api, state, account } = await openBoard(page, context, [first, legacy, third, labeled]);

  const legacyCard = cardByTitle(page, "Legado");
  await clickCardMenuAction(legacyCard, "Editar");
  let dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Editar tarefa" })).toBeVisible();
  await expect(dialog.getByLabel("Título *")).toHaveValue("Legado");
  await expect(dialog.getByLabel("Descrição curta (opcional)")).toHaveValue("");
  await expect(dialog.getByLabel("Etiqueta (até 1, opcional · texto livre)")).toHaveValue("");

  await dialog.getByLabel("Título *").fill("Alterada sem salvar");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(legacyCard.locator(".task-title")).toHaveText("Legado");
  await expect(legacyCard.getByRole("button", { name: "Mais ações" })).toBeFocused();
  expect(api.requests.filter((request) => request.method === "PUT")).toHaveLength(0);

  await clickCardMenuAction(legacyCard, "Editar");
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Título *").fill("Também não salva");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(legacyCard.locator(".task-title")).toHaveText("Legado");
  expect(api.requests.filter((request) => request.method === "PUT")).toHaveLength(0);

  await clickCardMenuAction(legacyCard, "Editar");
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Título *").fill("Editada");
  await dialog.getByLabel("Descrição curta (opcional)").fill("Descrição editada");
  await dialog.getByRole("button", { name: "Alta" }).click();
  await dialog.getByLabel("Etiqueta (até 1, opcional · texto livre)").focus();
  await expect(dialog.getByRole("button", { name: "#Casa" })).toBeVisible();
  await dialog.getByRole("button", { name: "#Casa" }).click();
  await expect(dialog.getByLabel("Etiqueta (até 1, opcional · texto livre)")).toHaveValue("Casa");

  api.mutationFailuresRemaining = 1;
  const gate = createGate();
  api.mutationGate = gate;
  await dialog.getByRole("button", { name: "Salvar tarefa" }).click();
  await expect(dialog.getByRole("button", { name: "Salvando…" })).toBeDisabled();
  await expect(dialog.getByLabel("Título *")).toBeDisabled();
  gate.open();
  api.mutationGate = null;

  await expect(dialog.getByRole("alert")).toContainText(
    "Não foi possível salvar as alterações da tarefa.",
  );
  await expect(dialog.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(dialog.getByLabel("Título *")).toHaveValue("Editada");
  await expect(dialog.getByLabel("Descrição curta (opcional)")).toHaveValue("Descrição editada");
  await expect(dialog.getByRole("button", { name: "Alta" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(dialog.getByLabel("Etiqueta (até 1, opcional · texto livre)")).toHaveValue("Casa");
  await expect(legacyCard.locator(".task-title")).toHaveText("Legado");

  await dialog.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const editedCard = page.locator(`.task-card[data-task-id="${legacy.id}"]`);
  await expect(editedCard.locator(".task-title")).toHaveText("Editada");
  await expect(editedCard.locator(".task-description")).toHaveText("Descrição editada");
  await expect(editedCard.locator(".task-priority")).toHaveText("Alta");
  await expect(editedCard.locator(".task-label")).toHaveText("#Casa");
  await expect(editedCard).toBeFocused();
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa atualizada e sincronizada com sua conta.",
  );
  await expect(page.locator('section[data-column="backlog"] .task-title')).toHaveText([
    "Primeira",
    "Editada",
    "Terceira",
  ]);

  const putBodies = api.requests
    .filter((request) => request.method === "PUT")
    .map((request) => request.body as Record<string, unknown>);
  expect(putBodies).toHaveLength(2);
  expect(putBodies[1]).toEqual(putBodies[0]);
  expect(putBodies[0]).toMatchObject({
    title: "Editada",
    description: "Descrição editada",
    priority: "high",
    label: "Casa",
  });
  expect(accountTasks(state, account).find((task) => task.id === legacy.id)).toMatchObject({
    title: "Editada",
    description: "Descrição editada",
    priority: "high",
    label: "Casa",
    column: "backlog",
  });

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(cardByTitle(page, "Editada").locator(".task-description")).toHaveText(
    "Descrição editada",
  );
  await expect(page.locator('section[data-column="backlog"] .task-title')).toHaveText([
    "Primeira",
    "Editada",
    "Terceira",
  ]);
});

test("exclusão: Cancelar/Esc mantém, falha preserva card, retry usa mesmo operationId e Hoje 3/3 → 2/3 libera entrada", async ({
  page,
  context,
}) => {
  const today1 = mockTask("Hoje 1", "today");
  const today2 = mockTask("Hoje 2", "today");
  const today3 = mockTask("Hoje 3", "today");
  const waiting = mockTask("Entrar agora", "backlog");
  const { api, state, account } = await openBoard(page, context, [today1, today2, today3, waiting]);
  const counter = page.locator('section[data-column="today"] .today-counter');
  await expect(counter).toHaveText("3/3");
  const todayCard = cardByTitle(page, "Hoje 1");

  await clickCardMenuAction(todayCard, "Excluir");
  let dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Excluir esta tarefa?" })).toBeVisible();
  await expect(dialog).toContainText("“Hoje 1”");
  await expect(dialog).toContainText("Coluna atual: Hoje (3/3)");
  await expect(dialog).toContainText("cairá de 3/3 para 2/3");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(todayCard.getByRole("button", { name: "Mais ações" })).toBeFocused();
  await expect(todayCard).toHaveCount(1);
  expect(api.requests.filter((request) => request.method === "DELETE")).toHaveLength(0);

  await clickCardMenuAction(todayCard, "Excluir");
  dialog = page.getByRole("dialog");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(todayCard.getByRole("button", { name: "Mais ações" })).toBeFocused();
  await expect(todayCard).toHaveCount(1);
  expect(api.requests.filter((request) => request.method === "DELETE")).toHaveLength(0);

  await clickCardMenuAction(todayCard, "Excluir");
  dialog = page.getByRole("dialog");
  api.mutationFailuresRemaining = 1;
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Não foi possível excluir a tarefa.");
  await expect(dialog.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(todayCard).toHaveCount(1);
  await expect(counter).toHaveText("3/3");

  await dialog.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(todayCard).toHaveCount(0);
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(page.locator(".today-help")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa excluída e sincronizada com sua conta.",
  );
  const deleteBodies = api.requests
    .filter((request) => request.method === "DELETE")
    .map((request) => request.body as Record<string, unknown>);
  expect(deleteBodies).toHaveLength(2);
  expect(deleteBodies[1]).toEqual(deleteBodies[0]);
  expect(accountTasks(state, account).map((task) => task.title)).toEqual([
    "Hoje 2",
    "Hoje 3",
    "Entrar agora",
  ]);

  const waitingCard = cardByTitle(page, "Entrar agora");
  await waitingCard.getByRole("button", { name: "Mover para" }).click();
  const todayOption = waitingCard.getByRole("menuitem", { name: /Hoje/ });
  await expect(todayOption).not.toContainText("bloqueado");
  await todayOption.click();
  await expect(counter).toHaveText("3/3");
  await expect(todayCard).toHaveCount(0);
  await expect(cardByTitle(page, "Entrar agora")).toHaveCount(1);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(counter).toHaveText("3/3");
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Hoje 2",
    "Hoje 3",
    "Entrar agora",
  ]);
  await expect(page.locator(".task-card")).toHaveCount(3);
});

test("exclusão em Hoje acima do limite: 5→4 e 4→3 continuam bloqueando, 3→2 libera e cancelar não envia DELETE", async ({
  page,
  context,
}) => {
  const today = [1, 2, 3, 4, 5].map((index) => mockTask(`Hoje ${index}`, "today"));
  const waiting = mockTask("Aguardando vaga", "backlog");
  const { api, state, account } = await openBoard(page, context, [...today, waiting]);
  const counter = page.locator('section[data-column="today"] .today-counter');
  const waitingCard = cardByTitle(page, "Aguardando vaga");
  const deleteRequests = () => api.requests.filter((request) => request.method === "DELETE");
  const openTodayOption = async () => {
    await waitingCard.getByRole("button", { name: "Mover para" }).click();
    const option = waitingCard.getByRole("menuitem", { name: /Hoje/ });
    await expect(option).toBeVisible();
    return option;
  };

  await expect(counter).toHaveText("5/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");

  // 5 → 4: cancelar mantém tudo; confirmar remove e ainda bloqueia novas entradas.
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
  expect(deleteRequests()).toHaveLength(0);

  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(counter).toHaveText("4/3");
  await expect(counter).toHaveAttribute("data-limit-state", "over");
  await expect(page.locator(".board-limit-banner")).toBeVisible();
  expect(deleteRequests()).toHaveLength(1);
  let option = await openTodayOption();
  await expect(option).toContainText("4/3 · bloqueado");
  await option.click();
  await expect(page.locator(".board-limit-notice")).toContainText(
    "Hoje já tem 4 tarefas (4/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
  );
  await expect(waitingCard).toHaveCount(1);
  await expect(counter).toHaveText("4/3");

  // 4 → 3: cancelar com Esc não envia; confirmar atinge o limite e ainda bloqueia.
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
  expect(deleteRequests()).toHaveLength(1);

  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(counter).toHaveText("3/3");
  await expect(counter).toHaveAttribute("data-limit-state", "limit");
  await expect(page.locator(".board-limit-banner")).toHaveCount(0);
  await expect(page.locator(".today-help")).toHaveText("Limite atingido · libere espaço em Hoje");
  expect(deleteRequests()).toHaveLength(2);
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
  expect(deleteRequests()).toHaveLength(2);

  await clickCardMenuAction(card, "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(counter).toHaveText("2/3");
  await expect(counter).toHaveAttribute("data-limit-state", "neutral");
  await expect(page.locator(".today-help")).toHaveCount(0);
  expect(deleteRequests()).toHaveLength(3);
  option = await openTodayOption();
  await expect(option).not.toContainText("bloqueado");
  await option.click();
  await expect(counter).toHaveText("3/3");
  await expect(cardByTitle(page, "Aguardando vaga")).toHaveCount(1);
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Hoje 1",
    "Hoje 2",
    "Aguardando vaga",
  ]);

  const deleted = deleteRequests().map((request) => request.path);
  expect(deleted).toHaveLength(3);
  expect(new Set(deleted).size).toBe(3);
  await expect(counter).toHaveText("3/3");
  expect(accountTasks(state, account).filter((task) => task.column === "today")).toHaveLength(3);

  await page.reload();
  await expect(page.locator(READY_STATE)).toBeVisible();
  await expect(page.locator('section[data-column="today"] .task-title')).toHaveText([
    "Hoje 1",
    "Hoje 2",
    "Aguardando vaga",
  ]);
});

test("exclusão com resposta perdida após commit mantém card e retry remove uma única vez", async ({
  page,
  context,
}) => {
  const only = mockTask("Excluir com perda", "backlog");
  const { api, state, account } = await openBoard(page, context, [only]);
  await expect(page.locator(".task-card")).toHaveCount(1);
  api.mutationAfterCommitFailuresRemaining = 1;
  const card = cardByTitle(page, "Excluir com perda");
  await clickCardMenuAction(card, "Excluir");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Não foi possível excluir a tarefa.");
  await expect(card).toHaveCount(1);
  await expect(page.locator(".task-card")).toHaveCount(1);

  await dialog.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.locator(".empty-banner")).toBeVisible();
  const deleteBodies = api.requests
    .filter((request) => request.method === "DELETE")
    .map((request) => request.body as Record<string, unknown>);
  expect(deleteBodies).toHaveLength(2);
  expect(deleteBodies[1]).toEqual(deleteBodies[0]);
  expect(accountTasks(state, account)).toHaveLength(0);
});

test("404 em edição ou exclusão reconcilia pelo GET e nunca recria a tarefa apagada", async ({
  page,
  context,
}) => {
  const first = mockTask("Removida externamente A", "backlog");
  const second = mockTask("Removida externamente B", "doing");
  const { state, account } = await openBoard(page, context, [first, second]);
  await expect(page.locator(".task-card")).toHaveCount(2);
  setAccountTasks(state, account, []);

  await clickCardMenuAction(cardByTitle(page, "Removida externamente A"), "Editar");
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Descrição curta (opcional)").fill("Tentativa em tarefa ausente");
  await dialog.getByRole("button", { name: "Salvar tarefa" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "A tarefa não existe mais na sua conta. O quadro foi atualizado.",
  );
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);

  const remaining = mockTask("Removida externamente C", "done");
  setAccountTasks(state, account, [remaining]);
  await page.reload();
  await expect(page.locator(".task-card")).toHaveCount(1);
  setAccountTasks(state, account, []);
  await clickCardMenuAction(cardByTitle(page, "Removida externamente C"), "Excluir");
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "A tarefa não existe mais na sua conta. O quadro foi atualizado.",
  );
  await expect(page.locator(".task-card")).toHaveCount(0);
});

test.describe("mobile 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("cria, edita e exclui com diálogos acessíveis por toque sem overflow", async ({
    page,
    context,
  }) => {
    const seeded = mockTask("Tarefa mobile", "backlog", undefined, {
      description: "Descrição no celular",
      priority: "low",
      label: "Casa",
    });
    const { account, state } = await openBoard(page, context, [seeded]);

    await ensureCreateDialog(page);
    await page.getByRole("button", { name: "+ Mais detalhes" }).tap();
    await page.getByLabel("Título da tarefa").fill("Criada no celular");
    await page.getByLabel("Descrição curta (opcional)").fill("Descrição criada");
    await page.getByRole("button", { name: "Alta" }).tap();
    await page.getByLabel("Etiqueta (até 1, opcional · texto livre)").fill("Casa");
    await ensureCreateDialog(page);
    await page.getByRole("button", { name: "Criar tarefa" }).tap();
    await expect(cardByTitle(page, "Criada no celular")).toHaveCount(1);

    const card = cardByTitle(page, "Criada no celular");
    await clickCardMenuAction(card, "Editar", true);
    let dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Título *").fill("Editada no celular");
    await dialog.getByRole("button", { name: "Baixa" }).tap();
    await dialog.getByRole("button", { name: "Salvar tarefa" }).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const edited = cardByTitle(page, "Editada no celular");
    await expect(edited.locator(".task-description")).toHaveText("Descrição criada");
    await expect(edited.locator(".task-priority")).toHaveText("Baixa");
    await expect(edited.locator(".task-label")).toHaveText("#Casa");

    await clickCardMenuAction(edited, "Excluir", true);
    dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Confirmar exclusão" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancelar" })).toHaveAttribute(
      "class",
      /secondary-button/,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await dialog.getByRole("button", { name: "Cancelar" }).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(edited).toHaveCount(1);

    await clickCardMenuAction(edited, "Excluir", true);
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Confirmar exclusão" }).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(edited).toHaveCount(0);
    await expect(cardByTitle(page, "Tarefa mobile")).toHaveCount(1);
    expect(accountTasks(state, account).map((task) => task.title)).toEqual(["Tarefa mobile"]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});
