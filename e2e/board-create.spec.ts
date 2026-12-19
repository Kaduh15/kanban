import { expect, test } from "@playwright/test";

const STORAGE_KEY = "kanban.board.v1";
const READ_ERROR_TEXT =
  "Não foi possível ler as tarefas salvas neste navegador. As tarefas atuais continuam nesta tela, mas nenhuma alteração será gravada até a leitura funcionar.";
const WRITE_ERROR_TEXT =
  "Não foi possível salvar as alterações neste navegador. As tarefas continuam nesta tela, mas podem não permanecer ao recarregar.";
const EMPTY_BANNER_TEXT =
  "Seu quadro está vazio. Escreva o título de uma tarefa acima e clique em Criar tarefa para começar.";
const CREATED_FEEDBACK = "Tarefa criada em Backlog e salva neste navegador.";

test("quadro vazio mostra quatro colunas, contagens zeradas e orientação sem gravar estado inicial", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  await expect(page.getByRole("heading", { level: 1, name: "Kanban Foco Diário" })).toBeVisible();
  for (const label of ["Backlog", "Hoje", "Em andamento", "Concluído"]) {
    await expect(page.getByRole("heading", { level: 2, name: label })).toBeVisible();
  }
  for (const column of ["backlog", "today", "doing", "done"]) {
    await expect(page.locator(`section[data-column="${column}"] .column-count`)).toHaveText("0");
  }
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
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
  expect(pageErrors).toEqual([]);
});

test("cria tarefa em Backlog somente após salvar, limpa o campo e mantém tudo ao recarregar", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  const input = page.getByLabel("Título da tarefa");
  await input.fill("  Revisar orçamento mensal  ");
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  const success = page.getByRole("status").filter({ hasText: CREATED_FEEDBACK });
  await expect(success).toBeVisible();
  await expect(input).toHaveValue("");
  await expect(page.getByText(EMPTY_BANNER_TEXT)).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("1");
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("0");

  const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  expect(stored).not.toBeNull();
  const board = JSON.parse(stored ?? "null") as {
    version: number;
    tasks: Array<{ id: string; title: string; column: string }>;
  };
  expect(board.version).toBe(1);
  expect(board.tasks).toHaveLength(1);
  expect(board.tasks[0]).toMatchObject({
    title: "Revisar orçamento mensal",
    column: "backlog",
  });
  expect(board.tasks[0]?.id).toBeTruthy();

  await page.reload();

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("1");
  await expect(page.getByText(EMPTY_BANNER_TEXT)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: CREATED_FEEDBACK })).toHaveCount(0);
});

test("acrescenta tarefas no fim de Backlog e renderiza o título como texto literal", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  const input = page.getByLabel("Título da tarefa");
  const createButton = page.getByRole("button", { name: "Criar tarefa" });

  await input.fill("Primeira tarefa");
  await createButton.click();
  await input.fill("<b>Segunda & tarefa</b>");
  await createButton.click();

  const cards = page.locator(`section[data-column="backlog"] .task-card`);
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).locator(".task-title")).toHaveText("Primeira tarefa");
  await expect(cards.nth(1).locator(".task-title")).toHaveText("<b>Segunda & tarefa</b>");
  await expect(cards.nth(1).locator("b")).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("2");

  const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  const board = JSON.parse(stored ?? "null") as {
    tasks: Array<{ title: string; column: string }>;
  };
  expect(board.tasks.map((task) => task.title)).toEqual([
    "Primeira tarefa",
    "<b>Segunda & tarefa</b>",
  ]);

  await page.reload();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(2);
});

test("título vazio mostra erro inline, foco no campo e não cria nem grava tarefa", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  const input = page.getByLabel("Título da tarefa");
  const createButton = page.getByRole("button", { name: "Criar tarefa" });

  await createButton.click();

  await expect(page.getByText("Informe um título para criar a tarefa.")).toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await input.fill("   ");
  await createButton.click();

  await expect(page.getByText("Informe um título para criar a tarefa.")).toBeVisible();
  await expect(input).toBeFocused();
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await input.fill("Tarefa válida");
  await expect(page.getByText("Informe um título para criar a tarefa.")).toHaveCount(0);
  await expect(input).toHaveAttribute("aria-invalid", "false");

  await createButton.click();
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa válida",
  );
  await expect(page.getByRole("status").filter({ hasText: CREATED_FEEDBACK })).toBeVisible();
});

test("falha de leitura bloqueia escrita, preserva rascunho e recupera ao tentar novamente", async ({
  page,
}) => {
  const seed = JSON.stringify({
    version: 1,
    tasks: [{ id: "seed-1", title: "Tarefa existente", column: "today" }],
  });

  await page.addInitScript(
    ({ key, seedValue }) => {
      if (sessionStorage.getItem("__readFailureSeeded") === "1") {
        return;
      }
      sessionStorage.setItem("__readFailureSeeded", "1");
      const testWindow = window as Window & {
        __failReads?: boolean;
        __setCalls?: string[];
        __raw?: () => string | null;
      };
      const originalGet = Storage.prototype.getItem;
      const originalSet = Storage.prototype.setItem;
      testWindow.__setCalls = [];
      originalSet.call(localStorage, key, seedValue);
      testWindow.__raw = () => originalGet.call(localStorage, key);
      testWindow.__failReads = true;

      Storage.prototype.getItem = function getItem(storageKey: string) {
        if (testWindow.__failReads && storageKey === key) {
          throw new DOMException("Acesso bloqueado", "SecurityError");
        }
        return originalGet.call(this, storageKey);
      };
      Storage.prototype.setItem = function setItem(storageKey: string, value: string) {
        if (storageKey === key) {
          testWindow.__setCalls?.push(value);
        }
        return originalSet.call(this, storageKey, value);
      };
    },
    { key: STORAGE_KEY, seedValue: seed },
  );

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(READ_ERROR_TEXT);
  await expect(alert.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  for (const label of ["Backlog", "Hoje", "Em andamento", "Concluído"]) {
    await expect(page.getByRole("heading", { level: 2, name: label })).toBeVisible();
  }
  expect(
    await page.evaluate(
      () => (window as Window & { __raw?: () => string | null }).__raw?.() ?? null,
    ),
  ).toBe(seed);

  const input = page.getByLabel("Título da tarefa");
  await input.fill("Rascunho preservado");
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(input).toHaveValue("Rascunho preservado");
  expect(
    await page.evaluate(
      () => (window as Window & { __raw?: () => string | null }).__raw?.() ?? null,
    ),
  ).toBe(seed);
  expect(
    await page.evaluate(
      () => (window as Window & { __setCalls?: string[] }).__setCalls?.length ?? 0,
    ),
  ).toBe(0);

  await page.evaluate(() => {
    (window as Window & { __failReads?: boolean }).__failReads = false;
  });
  await alert.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa existente",
  );
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1");
  await expect(input).toHaveValue("Rascunho preservado");
  expect(
    await page.evaluate(
      () => (window as Window & { __setCalls?: string[] }).__setCalls?.length ?? 0,
    ),
  ).toBe(0);

  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(page.getByRole("status").filter({ hasText: CREATED_FEEDBACK })).toBeVisible();
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Rascunho preservado",
  );

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Tarefa existente",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Rascunho preservado",
  );
});

test("dados corrompidos mostram erro de leitura e não sobrescrevem o storage", async ({ page }) => {
  const corrupted = "{corrompido";

  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: STORAGE_KEY, value: corrupted },
  );

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(READ_ERROR_TEXT);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(corrupted);

  await page.getByLabel("Título da tarefa").fill("Não deve salvar");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(page.locator(".task-card")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(corrupted);

  await alert.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("alert")).toContainText(READ_ERROR_TEXT);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(corrupted);
});

test("falha de escrita mantém tarefa em memória, alerta e retry salva sem duplicar", async ({
  page,
}) => {
  await page.addInitScript((key) => {
    const testWindow = window as Window & { __failWrites?: boolean };
    const originalSet = Storage.prototype.setItem;
    testWindow.__failWrites = true;
    Storage.prototype.setItem = function setItem(storageKey: string, value: string) {
      if (testWindow.__failWrites && storageKey === key) {
        throw new DOMException("Quota excedida", "QuotaExceededError");
      }
      return originalSet.call(this, storageKey, value);
    };
  }, STORAGE_KEY);

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  const input = page.getByLabel("Título da tarefa");
  await input.fill("Tarefa sem cota");
  await page.getByRole("button", { name: "Criar tarefa" }).click();

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa sem cota",
  );
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("1");
  await expect(input).toHaveValue("");
  await expect(page.getByRole("alert")).toContainText(WRITE_ERROR_TEXT);
  await expect(page.getByText(CREATED_FEEDBACK)).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("alert")).toContainText(WRITE_ERROR_TEXT);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await page.evaluate(() => {
    (window as Window & { __failWrites?: boolean }).__failWrites = false;
  });
  await page.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText(CREATED_FEEDBACK)).toBeVisible();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);

  const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  const board = JSON.parse(stored ?? "null") as {
    version: number;
    tasks: Array<{ title: string; column: string }>;
  };
  expect(board.version).toBe(1);
  expect(board.tasks).toHaveLength(1);
  expect(board.tasks[0]).toMatchObject({ title: "Tarefa sem cota", column: "backlog" });

  await page.reload();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa sem cota",
  );
  await expect(page.getByText(CREATED_FEEDBACK)).toHaveCount(0);
});

test("retry de escrita grava a lista mais recente com duas tarefas sem duplicar", async ({
  page,
}) => {
  await page.addInitScript((key) => {
    const testWindow = window as Window & { __failWrites?: boolean };
    const originalSet = Storage.prototype.setItem;
    testWindow.__failWrites = true;
    Storage.prototype.setItem = function setItem(storageKey: string, value: string) {
      if (testWindow.__failWrites && storageKey === key) {
        throw new DOMException("Quota excedida", "QuotaExceededError");
      }
      return originalSet.call(this, storageKey, value);
    };
  }, STORAGE_KEY);

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  const input = page.getByLabel("Título da tarefa");
  const createButton = page.getByRole("button", { name: "Criar tarefa" });

  await input.fill("Primeira pendente");
  await createButton.click();
  await input.fill("Segunda pendente");
  await createButton.click();

  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(2);
  await expect(page.getByRole("alert")).toContainText(WRITE_ERROR_TEXT);
  await expect(page.getByText(CREATED_FEEDBACK)).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await page.evaluate(() => {
    (window as Window & { __failWrites?: boolean }).__failWrites = false;
  });
  await page.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText(CREATED_FEEDBACK)).toBeVisible();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(2);

  const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  const board = JSON.parse(stored ?? "null") as {
    tasks: Array<{ title: string; column: string }>;
  };
  expect(board.tasks.map((task) => task.title)).toEqual(["Primeira pendente", "Segunda pendente"]);

  await page.reload();
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(2);
});
