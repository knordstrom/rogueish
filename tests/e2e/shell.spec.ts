import { expect, test } from "@playwright/test";

test("the shell fits the viewport and switches panels", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "rogueish" })).toBeVisible();
  await expect(page.getByTestId("map-pane")).toBeVisible();
  await expect(page.getByTestId("tabbed-sidebar")).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("No run");
  await expect(page.getByTestId("map-empty")).toBeVisible();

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

test("a new run starts, walks, and crosses the portal", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();

  await expect(page.getByTestId("area-label")).toHaveText("Backyard");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await expect(page.getByTestId("seed-label")).toHaveText(/^\d+$/);
  await expect(page.getByTestId("map-empty")).toBeHidden();
  await expect(page.getByRole("img", { name: "Map viewport" })).toBeVisible();

  for (let step = 0; step < 38; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  await expect(page.getByTestId("area-label")).toHaveText("The Under");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 38");

  await page.keyboard.press("ArrowRight");

  await expect(page.getByTestId("area-label")).toHaveText("Backyard");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 39");

  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.body).toBeLessThanOrEqual(sizes.viewport);
});
