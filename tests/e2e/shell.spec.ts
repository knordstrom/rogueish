import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function expectNoHorizontalOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.body).toBeLessThanOrEqual(sizes.viewport);
}

test("the shell fits the viewport and switches panels", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "rogueish" })).toBeVisible();
  await expect(page.getByTestId("map-pane")).toBeVisible();
  await expect(page.getByTestId("tabbed-sidebar")).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("No run");
  await expect(page.getByTestId("map-empty")).toBeVisible();
  await expect(page.getByRole("button", { name: "Overmap" })).toBeDisabled();

  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();

  if (viewport && viewport.width >= 1280) {
    await expect(page.getByTestId("character-pane")).toBeVisible();
  } else {
    await expect(page.getByTestId("character-pane")).toBeHidden();
  }

  await expectNoHorizontalOverflow(page);

  await page.getByRole("tab", { name: "Journal" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Quests and story notes");
});

test("a new run enters the home, shows the overmap, and exits", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();

  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await expect(page.getByTestId("seed-label")).toHaveText(/^\d+$/);
  await expectNoHorizontalOverflow(page);
  await expect(page.getByTestId("map-empty")).toBeHidden();
  await expect(page.getByRole("img", { name: "Map viewport" })).toBeVisible();

  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("ArrowUp");
  }

  await expect(page.getByTestId("area-label")).toHaveText("Your home");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4");

  await page.getByRole("button", { name: "Overmap" }).click();
  const overmap = page.getByRole("dialog", { name: "Overmap" });
  await expect(overmap).toBeVisible();
  await expect(overmap.getByRole("heading", { name: "Millbrook" })).toBeVisible();
  await expect(overmap.getByRole("heading", { name: "Your home" })).toBeVisible();
  const overmapBox = await overmap.boundingBox();
  expect(overmapBox?.height).toBeGreaterThanOrEqual((page.viewportSize()?.height ?? 0) - 1);
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("Escape");
  await expect(overmap).toBeHidden();

  await page.keyboard.press("ArrowDown");
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 5");
});

test("a new run walks across the portal and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();

  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("ArrowDown");
  }

  await expect(page.getByTestId("area-label")).toHaveText("The Shallows");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4");

  await page.getByRole("button", { name: "Overmap" }).click();
  const overmap = page.getByRole("dialog", { name: "Overmap" });
  await expect(overmap.getByRole("heading", { name: "The Shallows" })).toBeVisible();
  await expect(overmap.getByText(/Cave · depth 1 · The Shallows/)).toBeVisible();
  await page.keyboard.press("Escape");

  await page.keyboard.press("ArrowLeft");

  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 5");
});

test("the town camera follows across a viewport boundary", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();

  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect.poll(async () => Number(await canvas.getAttribute("data-camera-x"))).toBe(0);

  for (let step = 0; step < 16; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  await expect(page.getByTestId("turn-label")).toHaveText("Turn 16");
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-camera-x")))
    .toBeGreaterThan(0);
});

test("the local cache resumes a run and abandon clears it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  const seed = await page.getByTestId("seed-label").textContent();

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  await page.getByRole("tab", { name: "Pack" }).click();
  await page.getByRole("button", { name: "Equip Walking staff" }).click();
  await expect(page.getByRole("button", { name: "Unequip Weapon" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.waitForTimeout(600);
  await page.reload();

  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("seed-label")).toHaveText(seed ?? "");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 3");
  await page.getByRole("tab", { name: "Pack" }).click();
  await expect(page.getByRole("button", { name: "Unequip Weapon" })).toBeVisible();
  await expect(page.getByText("Walking staff", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Abandon" }).click();
  await expect(page.getByTestId("area-label")).toHaveText("No run");
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.getByTestId("area-label")).toHaveText("No run");
  await expect(page.getByTestId("map-empty")).toBeVisible();
});
