import type { Page } from "@playwright/test";

export const TEST_USER = {
  id: "user-ana",
  name: "Ana Souza",
  email: "ana@exemplo.com",
  theme: null,
} as const;

export async function mockActiveSession(page: Page, user: Record<string, unknown> = TEST_USER) {
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user }),
    }),
  );
}
