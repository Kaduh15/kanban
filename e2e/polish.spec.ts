import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  accountPomodoro,
  createMockAuthState,
  installMockAuthApi,
  type MockTask,
  type MockTheme,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";
import { openCardMenu } from "./helpers/ui";

const READY_STATE = '[data-board-phase="ready"]';
const SAVE_ERROR =
  "Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.";

async function openBoard(
  page: Page,
  context: BrowserContext,
  tasks: readonly MockTask[],
  theme: MockTheme = "light",
) {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  account.theme = theme;
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, tasks);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();
  return { api, state, account };
}

function cardByTitle(page: Page, title: string) {
  return page.locator(".task-card").filter({
    has: page.locator(".task-title", { hasText: title }),
  });
}

const layoutTasks: readonly MockTask[] = [
  mockTask("Revisar orçamento mensal", "backlog", undefined, {
    description: "Atualizar gastos fixos e metas.",
    priority: "low",
    label: "Pessoal",
  }),
  mockTask("Revisar proposta do cliente", "today", undefined, {
    description: "Checar escopo e prazos finais.",
    priority: "high",
    label: "Produto",
    focusCycles: 1,
  }),
  mockTask("Enviar relatório semanal", "today", undefined, {
    description: "Consolidar métricas da semana.",
    priority: "medium",
    label: "Produto",
  }),
  mockTask("Atualizar roadmap do mês", "doing", undefined, {
    description: "Revisar prioridades com o time.",
    priority: "high",
    label: "Produto",
  }),
  mockTask("Publicar ata da reunião", "done", undefined, {
    priority: "low",
    label: "Produto",
  }),
];

test.describe("polish v2 do quadro logado", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  for (const theme of ["light", "dark"] as const) {
    test(`geometria, colunas reais e timer compacto em 1280x900 (${theme})`, async ({
      page,
      context,
    }) => {
      await openBoard(page, context, layoutTasks, theme);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

      await expect(page.locator(".brand h1")).toHaveText("Kanban Foco");
      await expect(page.locator(".brand-subtitle")).toHaveCount(0);
      await expect(page.locator(".task-form")).toHaveCount(0);
      await expect(page.locator(".new-task-button")).toBeVisible();
      await expect(page.locator(".board-alert, .board-success")).toHaveCount(0);
      await expect(page.locator(".board-column h2")).toHaveText([
        "Backlog",
        "Hoje",
        "Em andamento",
        "Concluído",
      ]);

      const metrics = await page.evaluate(() => {
        const box = (selector: string) =>
          document.querySelector(selector)?.getBoundingClientRect().toJSON() as
            | { x: number; y: number; width: number; height: number; bottom: number }
            | undefined;
        const header = box(".app-header");
        const filters = box(".board-filters");
        const columns = box(".board-columns");
        const footer = box(".board-footer");
        const columnBoxes = [...document.querySelectorAll(".board-column")].map((element) =>
          element.getBoundingClientRect(),
        );
        const filterChildren = [
          ...document.querySelectorAll(
            ".board-filters input, .board-filters select, .board-filters .filter-clear, .filter-select-field label",
          ),
        ];
        return {
          header,
          filters,
          columns,
          footer,
          columnCount: columnBoxes.length,
          minColumnHeight: Math.min(...columnBoxes.map((rect) => rect.height)),
          columnGaps: columnBoxes.slice(1).map((rect, index) => {
            const previous = columnBoxes[index];
            return previous ? Math.round(rect.left - previous.right) : 0;
          }),
          filterChildCenters: filterChildren.map((element) => {
            const rect = element.getBoundingClientRect();
            return Math.round(rect.top + rect.height / 2);
          }),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });

      expect(metrics.overflow).toBe(false);
      expect(metrics.header?.height).toBeGreaterThanOrEqual(52);
      expect(metrics.header?.height).toBeLessThanOrEqual(64);
      expect(Math.round(metrics.header?.x ?? -1)).toBe(0);
      expect(metrics.filters?.x).toBeCloseTo(24, 0);
      expect(metrics.filters?.height).toBeGreaterThanOrEqual(44);
      expect(metrics.filters?.height).toBeLessThanOrEqual(52);
      expect(metrics.columns?.x).toBeCloseTo(24, 0);
      expect(metrics.columns?.y).toBeGreaterThanOrEqual(136);
      expect(metrics.columns?.y).toBeLessThanOrEqual(152);
      expect(metrics.columnCount).toBe(4);
      expect(metrics.columnGaps).toEqual([16, 16, 16]);
      expect(metrics.minColumnHeight).toBeGreaterThanOrEqual(600);
      expect((metrics.footer?.y ?? 0) - (metrics.columns?.bottom ?? 0)).toBeLessThanOrEqual(24);
      const minCenter = Math.min(...metrics.filterChildCenters);
      const maxCenter = Math.max(...metrics.filterChildCenters);
      expect(maxCenter - minCenter).toBeLessThanOrEqual(8);

      // Backlog e Concluído sem caixa de timer; Hoje e Em andamento têm linha compacta.
      await expect(
        cardByTitle(page, "Revisar orçamento mensal").locator(".task-timer"),
      ).toHaveCount(0);
      await expect(cardByTitle(page, "Publicar ata da reunião").locator(".task-timer")).toHaveCount(
        0,
      );
      const idleDoing = cardByTitle(page, "Atualizar roadmap do mês").locator(".task-timer");
      await expect(idleDoing).toBeVisible();
      await expect(idleDoing.locator(".timer-mode")).toHaveText("Parado");
      await expect(idleDoing.locator(".focus-cycles")).toHaveText("0 ciclos");
      await expect(idleDoing.getByRole("button", { name: "Iniciar", exact: true })).toBeVisible();
      const idleToday = cardByTitle(page, "Enviar relatório semanal").locator(".task-timer");
      await expect(idleToday).toBeVisible();
      await expect(idleToday.locator(".timer-mode")).toHaveText("Parado");
      await expect(idleToday.locator(".focus-cycles")).toHaveText("0 ciclos");
      await expect(idleToday.getByRole("button", { name: "Iniciar", exact: true })).toBeVisible();

      const activeCard = cardByTitle(page, "Revisar proposta do cliente");
      await activeCard.getByRole("button", { name: "Iniciar", exact: true }).click();
      await expect(activeCard.locator(".task-timer")).toHaveAttribute(
        "data-timer-state",
        "running",
      );
      await expect(activeCard).toHaveClass(/task-card-timer-active/);
      await expect(
        page.locator('section[data-column="doing"] .task-title', {
          hasText: "Revisar proposta do cliente",
        }),
      ).toHaveCount(1);
      await expect(page.locator(".today-counter")).toHaveText("1/3");
      const timerLayout = await activeCard.evaluate((card) => {
        const timer = card.querySelector(".task-timer") as HTMLElement;
        const button = timer.querySelector("button") as HTMLElement;
        const stripe = getComputedStyle(card, "::before");
        const timerRect = timer.getBoundingClientRect();
        const buttonRect = button.getBoundingClientRect();
        return {
          timerHeight: timerRect.height,
          buttonInsideRow:
            buttonRect.top >= timerRect.top &&
            buttonRect.bottom <= timerRect.bottom &&
            buttonRect.left > timerRect.left + timerRect.width / 2,
          stripeWidth: stripe.width,
          stripeBackground: stripe.backgroundColor,
        };
      });
      expect(timerLayout.timerHeight).toBeLessThanOrEqual(40);
      expect(timerLayout.buttonInsideRow).toBe(true);
      expect(timerLayout.stripeWidth).toBe("2px");
      expect(timerLayout.stripeBackground).not.toBe("rgba(0, 0, 0, 0)");

      const labelColors = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const label = document.querySelector(".task-label") as HTMLElement;
        return {
          labelBackground: getComputedStyle(label).backgroundColor,
          subtle: style.getPropertyValue("--bg-subtle").trim(),
          accentSoft: style.getPropertyValue("--accent-soft").trim(),
        };
      });
      expect(labelColors.labelBackground).not.toBe("rgb(238, 242, 255)");
      expect(labelColors.labelBackground).not.toBe("rgb(30, 27, 75)");
    });
  }

  test("criação abre por + Nova tarefa em diálogo com foco, Esc/Cancelar devolvem foco e falha preserva rascunho", async ({
    page,
    context,
  }) => {
    const { api } = await openBoard(page, context, []);
    const trigger = page.getByRole("button", { name: "+ Nova tarefa", exact: true });
    const dialog = page.locator("dialog.create-task-dialog");
    const title = dialog.getByLabel("Título da tarefa");

    await expect(page.locator(".task-form")).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Nova tarefa" })).toBeVisible();
    await expect(title).toBeFocused();
    await expect(page.locator(".task-form")).toHaveCount(1);

    await title.fill("Rascunho preservado");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(title).toHaveValue("Rascunho preservado");
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await dialog.getByRole("button", { name: "+ Mais detalhes" }).click();
    await expect(dialog.getByLabel("Descrição curta (opcional)")).toBeVisible();
    await expect(dialog.getByLabel("Etiqueta (até 1, opcional · texto livre)")).toBeVisible();
    api.mutationFailuresRemaining = 1;
    await dialog.getByRole("button", { name: "Criar tarefa" }).click();
    await expect(dialog.getByRole("alert")).toContainText(SAVE_ERROR);
    await expect(dialog).toBeVisible();
    await expect(title).toHaveValue("Rascunho preservado");
    await expect(page.locator(".task-card")).toHaveCount(0);

    await dialog.getByRole("button", { name: "Tentar novamente" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Tarefa criada e sincronizada com sua conta." }),
    ).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(cardByTitle(page, "Rascunho preservado")).toHaveCount(1);
    await expect(
      page.getByText("A nova tarefa entra em Backlog e é sincronizada com sua conta."),
    ).toHaveCount(0);
  });

  test("barra de filtros em linha com Limpar filtros sempre presente e pílula do timer ligada ao mesmo timer", async ({
    page,
    context,
  }) => {
    const tasks = [
      mockTask("Foco A", "today"),
      mockTask("Foco B", "today"),
      mockTask("Backlog C", "backlog"),
    ];
    const { state, account } = await openBoard(page, context, tasks);
    const cardA = cardByTitle(page, "Foco A");
    const clear = page.locator(".board-filters .filter-clear");
    const pill = page.locator(".board-timer-pill");

    await expect(clear).toBeVisible();
    await expect(clear).toBeDisabled();
    await expect(pill).toHaveCount(0);
    await expect(page.locator(".filter-status")).toHaveCount(0);
    await expect(page.locator(".board-filters .filter-select-field label").nth(0)).toHaveText(
      "Prioridade",
    );
    await expect(page.locator(".board-filters .filter-select-field label").nth(1)).toHaveText(
      "Etiqueta",
    );

    await cardA.getByRole("button", { name: "Iniciar", exact: true }).click();
    await expect(pill).toBeVisible();
    await expect(pill).toContainText("Foco ativo");
    await expect(pill.locator(".timer-display")).toHaveText("25:00");
    await expect(pill.getByRole("button", { name: "Pausar", exact: true })).toBeVisible();

    await pill.getByRole("button", { name: "Pausar", exact: true }).click();
    await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await expect(pill).toContainText("Foco pausado");
    await expect(pill.getByRole("button", { name: "Retomar", exact: true })).toBeVisible();
    const firstTaskId = tasks[0]?.id ?? "";
    expect(accountPomodoro(state, account).timers.get(firstTaskId)?.state).toBe("paused");

    await pill.getByRole("button", { name: "Retomar", exact: true }).click();
    await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");

    await page.getByLabel("Buscar por texto").fill("Foco B");
    await expect(clear).toBeEnabled();
    await expect(page.locator(".pomodoro-hidden-bar")).toBeVisible();
    await expect(pill).toContainText("Foco ativo");
    await expect(pill.getByRole("button", { name: "Voltar ao card" })).toBeVisible();
    await expect(pill.getByRole("button", { name: "Zerar", exact: true })).toHaveCount(0);
    await expect(cardA).toHaveCount(0);

    await pill.getByRole("button", { name: "Voltar ao card" }).click();
    await expect(page.getByLabel("Buscar por texto")).toHaveValue("");
    await expect(cardA).toBeFocused();
    await expect(cardA.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(page.locator(".pomodoro-hidden-bar")).toHaveCount(0);
    await expect(pill).toBeVisible();
    await expect(clear).toBeDisabled();

    await page.getByLabel("Prioridade").selectOption("high");
    await expect(clear).toBeEnabled();
    await clear.click();
    await expect(clear).toBeDisabled();
    await expect(page.getByLabel("Prioridade")).toHaveValue("");
  });

  test("menu ⋯ agrupa Editar/Excluir e ações secundárias do timer com teclado, foco e confirmação", async ({
    page,
    context,
  }) => {
    const tasks = [
      mockTask("Backlog sem timer", "backlog"),
      mockTask("Andamento sem timer", "doing"),
      mockTask("Hoje com timer", "today"),
    ];
    await openBoard(page, context, tasks);
    const backlogCard = cardByTitle(page, "Backlog sem timer");
    const doingCard = cardByTitle(page, "Andamento sem timer");
    const todayCard = cardByTitle(page, "Hoje com timer");
    const backlogTrigger = backlogCard.getByRole("button", { name: "Mais ações", exact: true });

    await expect(backlogCard.locator(".task-timer")).toHaveCount(0);
    await expect(backlogTrigger).toHaveAttribute("aria-haspopup", "menu");
    await expect(backlogTrigger).toHaveAttribute("aria-expanded", "false");
    await backlogTrigger.click();
    await expect(backlogTrigger).toHaveAttribute("aria-expanded", "true");
    const menu = backlogCard.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText(["Editar", "Excluir"]);
    await expect(menu.getByRole("menuitem", { name: "Editar" })).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "Excluir" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "Editar" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "Excluir" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(menu.getByRole("menuitem", { name: "Editar" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(backlogTrigger).toBeFocused();

    await openCardMenu(backlogCard);
    await backlogCard.getByRole("menuitem", { name: "Editar" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Editar tarefa" })).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(backlogTrigger).toBeFocused();

    await openCardMenu(backlogCard);
    await backlogCard.getByRole("menuitem", { name: "Excluir" }).click();
    dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Excluir esta tarefa?" })).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(backlogTrigger).toBeFocused();

    // Em andamento inicia foco pelo controle compacto; o menu agrupa só os secundários.
    await expect(doingCard.locator(".task-timer")).toBeVisible();
    await doingCard.getByRole("button", { name: "Iniciar", exact: true }).click();
    await expect(doingCard.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(doingCard).toHaveClass(/task-card-timer-active/);
    await expect(doingCard.getByRole("button", { name: "Pausar", exact: true })).toBeVisible();

    await openCardMenu(doingCard);
    await expect(doingCard.getByRole("menuitem")).toHaveText(["Zerar", "Editar", "Excluir"]);
    await doingCard.getByRole("menuitem", { name: "Zerar" }).click();
    await expect(doingCard.locator(".task-timer")).toHaveAttribute("data-timer-state", "paused");
    await expect(doingCard.locator(".timer-display")).toHaveText("25:00");
    await expect(doingCard.locator(".timer-mode")).toHaveText("Parado");
    await expect(doingCard.getByRole("button", { name: "Iniciar", exact: true })).toBeVisible();

    await todayCard.getByRole("button", { name: "Iniciar", exact: true }).click();
    await expect(todayCard).toHaveClass(/task-card-timer-active/);
    await expect(todayCard.locator(".task-timer")).toHaveAttribute("data-timer-state", "running");
    await expect(page.locator(".today-counter")).toHaveText("0/3");
    await expect(
      page.locator('section[data-column="doing"] .task-title', { hasText: "Hoje com timer" }),
    ).toHaveCount(1);
  });

  test("identidade compacta expansível, som e tema acessíveis no cabeçalho; 390px sem overflow", async ({
    page,
    context,
  }) => {
    await openBoard(page, context, [mockTask("Tarefa A", "today")]);
    const identity = page.getByRole("button", { name: "Conta de Ana Souza (ana@exemplo.com)" });
    const popover = page.locator(".account-popover");
    await expect(identity).toHaveAttribute("aria-expanded", "false");
    await expect(popover).toBeHidden();
    await expect(page.locator(".account-name")).toHaveText("Ana Souza");
    await expect(page.locator(".account-email")).toHaveText("ana@exemplo.com");
    await identity.click();
    await expect(identity).toHaveAttribute("aria-expanded", "true");
    await expect(popover).toBeVisible();
    await expect(popover.locator(".account-name")).toBeVisible();
    await expect(popover.locator(".account-email")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(identity).toBeFocused();
    await identity.click();
    await page.locator(".brand").click();
    await expect(popover).toBeHidden();

    await expect(page.getByRole("button", { name: "Som suave: Silenciado" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Tema: Claro/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mais ações", exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: "Som suave: Silenciado" }).click();
    await expect(page.getByRole("button", { name: "Som suave: Ligado" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(READY_STATE)).toBeVisible();
    const mobileMetrics = await page.evaluate(() => {
      const headerButtons = [...document.querySelectorAll<HTMLElement>(".app-header button")].map(
        (button) => {
          const rect = button.getBoundingClientRect();
          return {
            name: button.getAttribute("aria-label") ?? button.textContent?.trim(),
            w: rect.width,
            h: rect.height,
          };
        },
      );
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        headerButtons,
      };
    });
    expect(mobileMetrics.overflow).toBe(false);
    for (const button of mobileMetrics.headerButtons) {
      expect(button.h, JSON.stringify(button)).toBeGreaterThanOrEqual(44);
    }
  });
});
