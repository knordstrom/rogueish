import { expect, test } from "@playwright/test";

// The local build target is two seconds. This CI ceiling is deliberately much
// more generous so a slow CI browser does not turn a regression check into a
// flaky timing test. The recorded local measurement is in docs/PERFORMANCE.md.
const FIRST_LOAD_CI_LIMIT_MS = 5000;

test("the local build first load stays within the CI budget", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "rogueish" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  const load = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;

    return navigation
      ? {
          loadMs: navigation.loadEventEnd - navigation.startTime,
          domContentLoadedMs: navigation.domContentLoadedEventEnd - navigation.startTime,
        }
      : null;
  });

  expect(load).not.toBeNull();
  expect(load!.loadMs).toBeGreaterThan(0);
  console.info(
    `[performance] first load from the local build: load ${load!.loadMs.toFixed(2)} ms, ` +
      `DOMContentLoaded ${load!.domContentLoadedMs.toFixed(2)} ms`,
  );
  expect(load!.loadMs).toBeLessThan(FIRST_LOAD_CI_LIMIT_MS);
});
