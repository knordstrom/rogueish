import { expect, test } from "@playwright/test";

test("the shell fits the viewport and switches panels", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "rogueish" })).toBeVisible();
  await expect(page.getByTestId("map-pane")).toBeVisible();
  await expect(page.getByTestId("tabbed-sidebar")).toBeVisible();

  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();

  if (viewport && viewport.width >= 1280) {
    await expect(page.getByTestId("character-pane")).toBeVisible();
  } else {
    await expect(page.getByTestId("character-pane")).toBeHidden();
  }

  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.body).toBeLessThanOrEqual(sizes.viewport);

  await page.getByRole("tab", { name: "Journal" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Quests and story notes");
});
