/**
 * Smoke test — verifies the app shell responds with HTTP 200.
 *
 * This is intentionally minimal. It only checks that the web process
 * starts and the root route is reachable.
 *
 * Expand this file in Phase 1 / step 1.2 once the auth flow is in place.
 */
import { test, expect } from "@playwright/test";

test("root page returns 200", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
});
