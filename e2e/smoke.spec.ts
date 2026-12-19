import { expect, test } from "@playwright/test";

test("abre o app local no Chromium sem erros e mostra Entrar sem sessão", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "SESSION_REQUIRED", message: "Entre para continuar." },
      }),
    }),
  );

  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);

  await expect(page).toHaveTitle("Kanban Foco Diário");
  await expect(page.getByRole("heading", { level: 1, name: "Kanban Foco Diário" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Entrar" })).toBeVisible();
  await expect(page.locator(".board-column")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
