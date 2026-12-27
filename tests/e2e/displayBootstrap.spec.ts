import { expect, test } from "@playwright/test";
import { DISPLAY_PREFERENCES_STORAGE_KEY } from "../../src/platform/displayPreferences";

async function abortModuleBundle(page: import("@playwright/test").Page): Promise<string[]> {
  const aborted: string[] = [];

  await page.route("**/*.js", async (route) => {
    aborted.push(route.request().url());
    await route.abort();
  });

  return aborted;
}

async function seedPreferences(
  page: import("@playwright/test").Page,
  value: { textSize: string; motion: string },
): Promise<void> {
  await page.addInitScript(
    ({ key, stored }) => {
      window.localStorage.setItem(key, stored);
    },
    { key: DISPLAY_PREFERENCES_STORAGE_KEY, stored: JSON.stringify(value) },
  );
}

test("the inline bootstrap applies saved preferences before the module bundle loads", async ({
  page,
}) => {
  const aborted = await abortModuleBundle(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedPreferences(page, { textSize: "larger", motion: "system" });

  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.locator("html")).toHaveAttribute("data-text-size", "larger");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await expect(page.locator("#root")).toBeEmpty();
  expect(aborted.length).toBeGreaterThan(0);
});

test("the inline bootstrap keeps text size and defaults motion when matchMedia throws", async ({
  page,
}) => {
  await abortModuleBundle(page);
  await page.addInitScript(
    ({ key, stored }) => {
      window.localStorage.setItem(key, stored);
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: () => {
          throw new Error("matchMedia blocked");
        },
      });
    },
    {
      key: DISPLAY_PREFERENCES_STORAGE_KEY,
      stored: JSON.stringify({ textSize: "larger", motion: "system" }),
    },
  );

  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.locator("html")).toHaveAttribute("data-text-size", "larger");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
  await expect(page.locator("#root")).toBeEmpty();
});
