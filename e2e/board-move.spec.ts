import { expect, type Page, test } from "@playwright/test";

const STORAGE_KEY = "kanban.board.v1";
const WRITE_ERROR_TEXT =
  "Não foi possível salvar as alterações neste navegador. As tarefas continuam nesta tela, mas podem não permanecer ao recarregar.";

type SeedTask = { id: string; title: string; column: string };

interface StoredBoard {
  version: number;
  tasks: SeedTask[];
}

async function createTask(page: Page, title: string) {
  await page.getByLabel("Título da tarefa").fill(title);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await expect(cardByTitle(page, title)).toHaveCount(1);
  await expect(cardByTitle(page, title).locator(".task-title")).toHaveText(title);
}

function cardByTitle(page: Page, title: string) {
  return page.locator(".task-card").filter({
    has: page.locator(".task-title", { hasText: title }),
  });
}

async function readBoard(page: Page): Promise<StoredBoard> {
  const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  return JSON.parse(stored ?? "null") as StoredBoard;
}

async function seedBoard(page: Page, tasks: SeedTask[]) {
  await page.addInitScript(
    ({ key, value }) => {
      if (sessionStorage.getItem("__moveSeed")) {
        return;
      }
      sessionStorage.setItem("__moveSeed", "1");
      localStorage.setItem(key, value);
    },
    { key: STORAGE_KEY, value: JSON.stringify({ version: 1, tasks }) },
  );
}

test("menu Mover para mostra só os três outros destinos, destaca a origem e move preservando identidade", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  await createTask(page, "Revisar orçamento mensal");

  const card = cardByTitle(page, "Revisar orçamento mensal");
  const taskId = await card.getAttribute("data-task-id");
  expect(taskId).toBeTruthy();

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

  await menu.getByRole("menuitem", { name: "Hoje" }).click();

  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("0");
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1");
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e salva neste navegador.",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toBeFocused();
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveAttribute(
    "data-task-id",
    taskId ?? "",
  );

  const board = await readBoard(page);
  expect(board.version).toBe(1);
  expect(board.tasks).toEqual([{ id: taskId, title: "Revisar orçamento mensal", column: "today" }]);

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Revisar orçamento mensal",
  );
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1");
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveAttribute(
    "data-task-id",
    taskId ?? "",
  );
  await expect(page.locator(".board-success")).toHaveCount(0);
});

test("menu opera por teclado, fecha com Esc restaurando o foco e clique externo não move", async ({
  page,
}) => {
  const seed: SeedTask[] = [{ id: "seed-1", title: "Tarefa teclado", column: "today" }];
  await seedBoard(page, seed);
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  const card = cardByTitle(page, "Tarefa teclado");
  const trigger = card.getByRole("button", { name: "Mover para" });

  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = card.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveText(["Backlog", "Em andamento", "Concluído"]);
  await expect(menu.getByRole("menuitem", { name: "Backlog" })).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Em andamento" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Concluído" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "Em andamento" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(menu.getByRole("menuitem", { name: "Backlog" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem", { name: "Concluído" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect((await readBoard(page)).tasks).toEqual(seed);
  await expect(page.locator(`section[data-column="today"]`)).not.toHaveClass(/column-source/);

  await trigger.click();
  await expect(card.getByRole("menu")).toBeVisible();
  await page.getByRole("heading", { level: 1, name: "Kanban Foco Diário" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect((await readBoard(page)).tasks).toEqual(seed);

  await trigger.click();
  await expect(card.getByRole("menuitem", { name: "Backlog" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Tarefa teclado",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(0);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toBeFocused();
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Backlog e salva neste navegador.",
  );
  expect((await readBoard(page)).tasks).toEqual([
    { id: "seed-1", title: "Tarefa teclado", column: "backlog" },
  ]);
});

test.describe("toque", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("menu abre e move por toque", async ({ page }) => {
    await seedBoard(page, [{ id: "touch-1", title: "Tarefa toque", column: "backlog" }]);
    await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

    const card = cardByTitle(page, "Tarefa toque");
    const trigger = card.getByRole("button", { name: "Mover para" });
    await trigger.tap();

    const menu = card.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveText(["Hoje", "Em andamento", "Concluído"]);
    await menu.getByRole("menuitem", { name: "Concluído" }).tap();

    await expect(page.locator(`section[data-column="done"] .task-title`)).toHaveText(
      "Tarefa toque",
    );
    await expect(page.locator(`section[data-column="done"] .column-count`)).toHaveText("1");
    await expect(page.locator(".board-success")).toHaveText(
      "Tarefa movida para Concluído e salva neste navegador.",
    );
    expect((await readBoard(page)).tasks).toEqual([
      { id: "touch-1", title: "Tarefa toque", column: "done" },
    ]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });
});

test("arraste nativo pelo marcador move, soltar na mesma coluna não altera e recarga persiste", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  await createTask(page, "Primeira tarefa");
  const firstId = await cardByTitle(page, "Primeira tarefa").getAttribute("data-task-id");

  await cardByTitle(page, "Primeira tarefa")
    .locator(".drag-handle")
    .dragTo(page.locator(`section[data-column="today"]`));

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Primeira tarefa",
  );
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1");
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e salva neste navegador.",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveAttribute(
    "data-task-id",
    firstId ?? "",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toBeFocused();

  await createTask(page, "Segunda tarefa");
  const secondId = await cardByTitle(page, "Segunda tarefa").getAttribute("data-task-id");
  expect(secondId).toBeTruthy();
  expect(secondId).not.toBe(firstId);

  await page.reload();
  await expect(page.locator(".board-success")).toHaveCount(0);
  const storedBeforeSameColumn = await page.evaluate(
    (key) => localStorage.getItem(key),
    STORAGE_KEY,
  );

  await cardByTitle(page, "Segunda tarefa")
    .locator(".drag-handle")
    .dragTo(page.locator(`section[data-column="backlog"]`));

  await expect(page.locator(`section[data-column="backlog"] .task-title`)).toHaveText(
    "Segunda tarefa",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(
    storedBeforeSameColumn,
  );

  await cardByTitle(page, "Segunda tarefa")
    .locator(".drag-handle")
    .dragTo(page.locator(`section[data-column="today"]`));

  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(2);
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText([
    "Primeira tarefa",
    "Segunda tarefa",
  ]);
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("2");
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("0");
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e salva neste navegador.",
  );

  const board = await readBoard(page);
  expect(board.tasks).toEqual([
    { id: firstId, title: "Primeira tarefa", column: "today" },
    { id: secondId, title: "Segunda tarefa", column: "today" },
  ]);

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText([
    "Primeira tarefa",
    "Segunda tarefa",
  ]);
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("2");
  await expect(page.locator(".board-success")).toHaveCount(0);
});

test("quarta tarefa em Hoje não é bloqueada, identidade e ordem são preservadas", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  const titles = ["Tarefa 1", "Tarefa 2", "Tarefa 3", "Tarefa 4"];

  for (const title of titles) {
    await createTask(page, title);
  }
  const initialBoard = await readBoard(page);
  const idsByTitle = new Map(initialBoard.tasks.map((task) => [task.title, task.id]));
  expect(initialBoard.tasks).toHaveLength(4);

  for (const title of titles) {
    const card = cardByTitle(page, title);
    await card.getByRole("button", { name: "Mover para" }).click();
    await card.getByRole("menuitem", { name: "Hoje" }).click();
  }

  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("4");
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("0");
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(titles);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e salva neste navegador.",
  );
  await expect(page.getByRole("alert")).toHaveCount(0);

  const boardAfterFour = await readBoard(page);
  expect(boardAfterFour.tasks).toEqual(
    titles.map((title) => ({ id: idsByTitle.get(title), title, column: "today" })),
  );

  const cardTwo = cardByTitle(page, "Tarefa 2");
  await cardTwo.getByRole("button", { name: "Mover para" }).click();
  await cardTwo.getByRole("menuitem", { name: "Concluído" }).click();

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText([
    "Tarefa 1",
    "Tarefa 3",
    "Tarefa 4",
  ]);
  await expect(page.locator(`section[data-column="done"] .task-title`)).toHaveText("Tarefa 2");
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("3");
  await expect(page.locator(`section[data-column="done"] .column-count`)).toHaveText("1");
  await expect(page.locator(`section[data-column="done"] .task-card`)).toHaveAttribute(
    "data-task-id",
    idsByTitle.get("Tarefa 2") ?? "",
  );

  const boardAfterDone = await readBoard(page);
  expect(boardAfterDone.tasks).toEqual([
    { id: idsByTitle.get("Tarefa 1"), title: "Tarefa 1", column: "today" },
    { id: idsByTitle.get("Tarefa 3"), title: "Tarefa 3", column: "today" },
    { id: idsByTitle.get("Tarefa 4"), title: "Tarefa 4", column: "today" },
    { id: idsByTitle.get("Tarefa 2"), title: "Tarefa 2", column: "done" },
  ]);

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText([
    "Tarefa 1",
    "Tarefa 3",
    "Tarefa 4",
  ]);
  await expect(page.locator(`section[data-column="done"] .task-title`)).toHaveText("Tarefa 2");
  expect((await readBoard(page)).tasks).toEqual(boardAfterDone.tasks);
});

test("falha de escrita ao mover mantém em memória, alerta e retry salva sem duplicar", async ({
  page,
}) => {
  const seed: SeedTask[] = [{ id: "move-1", title: "Mover sem cota", column: "backlog" }];
  await page.addInitScript(
    ({ key, value }) => {
      const testWindow = window as Window & { __failWrites?: boolean };
      const originalSet = Storage.prototype.setItem;
      if (sessionStorage.getItem("__moveWriteSeed")) {
        return;
      }
      sessionStorage.setItem("__moveWriteSeed", "1");
      originalSet.call(localStorage, key, value);
      testWindow.__failWrites = true;
      Storage.prototype.setItem = function setItem(storageKey: string, storageValue: string) {
        if (testWindow.__failWrites && storageKey === key) {
          throw new DOMException("Quota excedida", "QuotaExceededError");
        }
        return originalSet.call(this, storageKey, storageValue);
      };
    },
    { key: STORAGE_KEY, value: JSON.stringify({ version: 1, tasks: seed }) },
  );

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");
  const card = cardByTitle(page, "Mover sem cota");
  await card.getByRole("button", { name: "Mover para" }).click();
  await card.getByRole("menuitem", { name: "Hoje" }).click();

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Mover sem cota",
  );
  await expect(page.locator(`section[data-column="today"] .column-count`)).toHaveText("1");
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("0");
  await expect(page.getByRole("alert")).toContainText(WRITE_ERROR_TEXT);
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect((await readBoard(page)).tasks).toEqual(seed);

  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("alert")).toContainText(WRITE_ERROR_TEXT);
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  expect((await readBoard(page)).tasks).toEqual(seed);

  await page.evaluate(() => {
    (window as Window & { __failWrites?: boolean }).__failWrites = false;
  });
  await page.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Hoje e salva neste navegador.",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  expect((await readBoard(page)).tasks).toEqual([
    { id: "move-1", title: "Mover sem cota", column: "today" },
  ]);

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText(
    "Mover sem cota",
  );
  await expect(page.locator(".board-success")).toHaveCount(0);
});

test("retry após duas movimentações falhas grava a lista mais recente sem duplicar", async ({
  page,
}) => {
  const seed: SeedTask[] = [
    { id: "m1", title: "Mover A", column: "backlog" },
    { id: "m2", title: "Mover B", column: "backlog" },
  ];
  await page.addInitScript(
    ({ key, value }) => {
      const testWindow = window as Window & { __failWrites?: boolean };
      const originalSet = Storage.prototype.setItem;
      if (sessionStorage.getItem("__moveWriteSeed")) {
        return;
      }
      sessionStorage.setItem("__moveWriteSeed", "1");
      originalSet.call(localStorage, key, value);
      testWindow.__failWrites = true;
      Storage.prototype.setItem = function setItem(storageKey: string, storageValue: string) {
        if (testWindow.__failWrites && storageKey === key) {
          throw new DOMException("Quota excedida", "QuotaExceededError");
        }
        return originalSet.call(this, storageKey, storageValue);
      };
    },
    { key: STORAGE_KEY, value: JSON.stringify({ version: 1, tasks: seed }) },
  );

  await page.goto("http://127.0.0.1:4785/e2e/harness/board.html");

  for (const [title, destination] of [
    ["Mover A", "Hoje"],
    ["Mover B", "Em andamento"],
  ] as const) {
    const card = cardByTitle(page, title);
    await card.getByRole("button", { name: "Mover para" }).click();
    await card.getByRole("menuitem", { name: destination }).click();
  }

  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText("Mover A");
  await expect(page.locator(`section[data-column="doing"] .task-title`)).toHaveText("Mover B");
  await expect(page.locator(`section[data-column="backlog"] .column-count`)).toHaveText("0");
  await expect(page.getByRole("alert")).toContainText(WRITE_ERROR_TEXT);
  await expect(page.locator(".board-success")).toHaveCount(0);
  expect((await readBoard(page)).tasks).toEqual(seed);

  await page.evaluate(() => {
    (window as Window & { __failWrites?: boolean }).__failWrites = false;
  });
  await page.getByRole("button", { name: "Tentar novamente" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator(".board-success")).toHaveText(
    "Tarefa movida para Em andamento e salva neste navegador.",
  );
  await expect(page.locator(`section[data-column="today"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="doing"] .task-card`)).toHaveCount(1);
  await expect(page.locator(`section[data-column="backlog"] .task-card`)).toHaveCount(0);

  const board = await readBoard(page);
  expect(board.tasks).toEqual([
    { id: "m1", title: "Mover A", column: "today" },
    { id: "m2", title: "Mover B", column: "doing" },
  ]);

  await page.reload();
  await expect(page.locator(`section[data-column="today"] .task-title`)).toHaveText("Mover A");
  await expect(page.locator(`section[data-column="doing"] .task-title`)).toHaveText("Mover B");
  expect((await readBoard(page)).tasks).toEqual(board.tasks);
});
