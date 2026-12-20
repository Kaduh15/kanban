import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  createGate,
  createMockAuthState,
  installMockAuthApi,
  type MockTheme,
  mockAccount,
  mockTask,
  seedSessionCookie,
  setAccountTasks,
} from "./helpers/mockAuthApi";

const READY_STATE = '[data-board-phase="ready"]';
const THEME_SAVE_ERROR =
  "Não foi possível salvar a preferência de tema. O tema anterior foi restaurado. Tente novamente.";

async function openAuth(context: BrowserContext) {
  const state = createMockAuthState([]);
  const api = await installMockAuthApi(context, state);
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  return { page, api, state };
}

async function openBoard(context: BrowserContext, theme: MockTheme | null = null) {
  const account = mockAccount("Ana Souza", "ana@exemplo.com");
  account.theme = theme;
  const state = createMockAuthState([account]);
  setAccountTasks(state, account, [
    mockTask("Revisar proposta do cliente", "today", undefined, {
      description: "Checar escopo e prazos finais.",
      priority: "high",
      label: "Produto",
      focusCycles: 1,
    }),
    mockTask("Enviar relatório semanal", "backlog", undefined, {
      description: "Consolidar métricas da semana.",
      priority: "medium",
      label: "Produto",
    }),
  ]);
  await seedSessionCookie(context, state, account);
  const api = await installMockAuthApi(context, state);
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(READY_STATE)).toBeVisible();
  return { page, api, state, account };
}

function themeButton(page: Page) {
  return page.getByRole("button", { name: /^Tema:/ });
}

function themePutRequests(api: Awaited<ReturnType<typeof installMockAuthApi>>) {
  return api.requests.filter((request) => request.path === "/api/me/theme");
}

test.describe("tema claro/escuro e polish", () => {
  test("prévia antes do login segue prefers-color-scheme e alterna sem armazenamento local", async ({
    browser,
  }) => {
    const darkContext = await browser.newContext({ colorScheme: "dark" });
    const { page: darkPage } = await openAuth(darkContext);
    await expect(darkPage.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await darkPage.evaluate(() => document.documentElement.style.colorScheme)).toBe("dark");
    await expect(themeButton(darkPage)).toHaveAccessibleName("Tema: Escuro. Alternar para Claro");
    await themeButton(darkPage).click();
    await expect(darkPage.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await darkPage.evaluate(() => document.documentElement.style.colorScheme)).toBe("light");
    await expect(themeButton(darkPage)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");
    expect(await darkPage.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    await darkPage.reload();
    await expect(darkPage.locator("html")).toHaveAttribute("data-theme", "dark");
    await darkContext.close();

    const lightContext = await browser.newContext({ colorScheme: "light" });
    const { page: lightPage } = await openAuth(lightContext);
    await expect(lightPage.locator("html")).toHaveAttribute("data-theme", "light");
    await lightPage.getByRole("link", { name: "Criar conta" }).click();
    await expect(lightPage.getByLabel("Nome")).toBeVisible();
    await expect(themeButton(lightPage)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");
    await lightContext.close();
  });

  test("salva o tema por conta com prévia imediata, uma escrita por vez e persiste ao recarregar", async ({
    context,
  }) => {
    const { page, api, account } = await openBoard(context, null);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(themeButton(page)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");

    const gate = createGate();
    api.themeGate = gate;
    await themeButton(page).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(themeButton(page)).toBeDisabled();
    await expect(themeButton(page)).toHaveAttribute("aria-busy", "true");

    await themeButton(page).evaluate((element) => (element as HTMLButtonElement).click());
    const pending = themePutRequests(api);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.body).toEqual({ theme: "dark" });

    gate.open();
    api.themeGate = null;
    await expect(themeButton(page)).toBeEnabled();
    await expect(themeButton(page)).not.toHaveAttribute("aria-busy", "true");
    expect(account.theme).toBe("dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(themeButton(page)).toHaveAccessibleName("Tema: Escuro. Alternar para Claro");

    await page.reload();
    await expect(page.locator(READY_STATE)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.getByLabel("E-mail").fill("ana@exemplo.com");
    await page.getByLabel("Senha").fill("uma senha bem longa");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator(READY_STATE)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("falha restaura o tema confirmado, anuncia e Tentar novamente reaplica a escolha", async ({
    context,
  }) => {
    const { page, api, account } = await openBoard(context, "light");
    api.themeFailuresRemaining = 1;
    const gate = createGate();
    api.themeGate = gate;
    await themeButton(page).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(themeButton(page)).toBeDisabled();
    gate.open();
    api.themeGate = null;
    const alert = page.getByRole("alert");
    await expect(alert).toContainText(THEME_SAVE_ERROR);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(account.theme).toBe("light");
    expect(themePutRequests(api)).toHaveLength(1);

    await alert.getByRole("button", { name: "Tentar novamente" }).click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(account.theme).toBe("dark");
    expect(themePutRequests(api)).toHaveLength(2);
  });

  test("falha de rede também restaura o confirmado sem sobrescrever o estado da conta", async ({
    context,
  }) => {
    const { page, api, account } = await openBoard(context, "dark");
    api.themeNetworkFailuresRemaining = 1;
    await themeButton(page).click();
    await expect(page.getByRole("alert")).toContainText(THEME_SAVE_ERROR);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(account.theme).toBe("dark");
    await expect(themeButton(page)).toBeEnabled();
  });

  test("401 ao salvar encerra a sessão e remove a sobrescrita do tema", async ({ context }) => {
    const { page, api, account } = await openBoard(context, "dark");
    api.themeSessionExpiredRemaining = 1;
    await themeButton(page).click();
    await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("status")).toContainText("Sua sessão terminou. Entre novamente.");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(account.theme).toBe("dark");
  });

  test("resposta atrasada de uma sessão encerrada é descartada pela geração", async ({
    context,
  }) => {
    const { page, api, account } = await openBoard(context, "light");
    const gate = createGate();
    api.themeGate = gate;
    await themeButton(page).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    gate.open();
    api.themeGate = null;
    await page.waitForTimeout(150);
    expect(account.theme).toBe("dark");
    await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("revalidação A→B sem broadcast limpa prévia/erro/retry e ignora PUT atrasado de A", async ({
    browser,
  }) => {
    const context = await browser.newContext({ colorScheme: "light" });
    const accountA = mockAccount("Ana Souza", "ana@exemplo.com");
    accountA.theme = "light";
    const accountB = mockAccount("Bia Lima", "bia@exemplo.com");
    accountB.theme = "light";
    const state = createMockAuthState([accountA, accountB]);
    setAccountTasks(state, accountA, [mockTask("Tarefa da Ana", "today")]);
    setAccountTasks(state, accountB, [mockTask("Tarefa da Bia", "backlog")]);
    await seedSessionCookie(context, state, accountA);
    const api = await installMockAuthApi(context, state);
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator(READY_STATE)).toBeVisible();
    await expect(page.locator(".account-name")).toHaveText("Ana Souza");

    api.themeFailuresRemaining = 1;
    await themeButton(page).click();
    await expect(page.getByRole("alert")).toContainText(THEME_SAVE_ERROR);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    const gate = createGate();
    api.themeGate = gate;
    await page.getByRole("alert").getByRole("button", { name: "Tentar novamente" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(themeButton(page)).toBeDisabled();
    expect(themePutRequests(api)).toHaveLength(2);

    await context.clearCookies();
    await seedSessionCookie(context, state, accountB);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".account-name")).toHaveText("Bia Lima");
    await expect(page.locator(".account-email")).toHaveText("bia@exemplo.com");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(themeButton(page)).toBeEnabled();
    await expect(themeButton(page)).not.toHaveAttribute("aria-busy", "true");
    await expect(themeButton(page)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);

    gate.open();
    api.themeGate = null;
    await page.waitForTimeout(250);
    expect(accountA.theme).toBe("dark");
    expect(accountB.theme).toBe("light");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator(".account-name")).toHaveText("Bia Lima");
    await expect(themeButton(page)).toBeEnabled();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);
    await expect(themeButton(page)).toHaveAccessibleName("Tema: Claro. Alternar para Escuro");
    expect(themePutRequests(api)).toHaveLength(2);
    await context.close();
  });

  test("layout em claro e escuro: nomes reais das colunas, desktop/tablet/390 sem overflow e alvos de toque", async ({
    browser,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      for (const viewport of [
        { width: 1280, height: 900, label: "desktop" },
        { width: 820, height: 1100, label: "tablet" },
        { width: 390, height: 844, label: "mobile" },
      ]) {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          hasTouch: viewport.label === "mobile",
        });
        const { page } = await openBoard(context, theme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        expect(
          await page.locator(".board-column h2").allInnerTexts(),
          `${theme} ${viewport.label}`,
        ).toEqual(["Backlog", "Hoje", "Em andamento", "Concluído"]);
        const metrics = await page.evaluate(() => {
          const columns = getComputedStyle(document.querySelector(".board-columns") as Element)
            .gridTemplateColumns.split(" ")
            .filter(Boolean);
          const smallTargets = [
            ...document.querySelectorAll<HTMLElement>(
              ".board-column button, .board-columns ~ * button, .task-form button, .board-filters button",
            ),
          ]
            .filter((element) => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0 && rect.height < 44;
            })
            .map((element) => ({
              text: element.textContent?.trim(),
              height: element.getBoundingClientRect().height,
            }));
          return {
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            columnCount: columns.length,
            smallTargets,
          };
        });
        expect(metrics.overflow, `${theme} ${viewport.label} overflow`).toBe(false);
        if (viewport.label === "desktop") {
          expect(metrics.columnCount).toBe(4);
        } else if (viewport.label === "tablet") {
          expect(metrics.columnCount).toBe(2);
        } else {
          expect(metrics.columnCount).toBe(1);
          expect(metrics.smallTargets, `${theme} mobile alvos`).toEqual([]);
        }
        await context.close();
      }
    }
  });

  test("login claro mantém margem do subtítulo e cadastro mantém Nome em 390px", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const { page } = await openAuth(context);
    const subtitle = page.locator(".auth-subtitle");
    await expect(subtitle).toHaveText("Use seu e-mail e senha para acessar seu quadro.");
    const box = await subtitle.boundingBox();
    const panel = await page.locator(".auth-panel").boundingBox();
    expect(box && panel && box.x + box.width <= panel.x + panel.width - 16).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
    await page.getByRole("link", { name: "Criar conta" }).click();
    await expect(page.getByLabel("Nome")).toBeVisible();
    const heights = await page.evaluate(() => {
      const elements = [
        ...document.querySelectorAll<HTMLElement>(
          ".auth-page button, .auth-page input, .auth-page a",
        ),
      ];
      return elements
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        })
        .map((element) => ({
          text: element.textContent?.trim() || element.getAttribute("aria-label"),
          height: element.getBoundingClientRect().height,
        }));
    });
    expect(heights.filter((item) => item.height < 44)).toEqual([]);
    await context.close();
  });
});
