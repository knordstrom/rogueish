import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function waitForSaved(page: Page) {
  await expect(page.getByTestId("sync-status")).toHaveText("Saved");
}

async function completeNewGameWizard(page: Page, name: string, calling = "Hearth Cook") {
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByRole("textbox", { name: "Character name" }).fill(name);
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: calling }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Spend remaining" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Start run" }).click();
}

async function startNewRun(page: Page, name = "Run 1", calling = "Hearth Cook") {
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await page.getByRole("button", { name: "New game" }).click();
  await completeNewGameWizard(page, name, calling);
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("games-button")).toBeEnabled();
}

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
  await startNewRun(page);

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
  await startNewRun(page);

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
  await startNewRun(page);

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

test("a server save resumes a run and abandon clears it", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);
  const seed = await page.getByTestId("seed-label").textContent();

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  await page.getByRole("tab", { name: "Pack" }).click();
  await page.getByRole("button", { name: "Equip Walking staff" }).click();
  await expect(page.getByRole("button", { name: "Unequip Weapon" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await waitForSaved(page);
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

test("a player can keep two slots and switch between them", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
  await waitForSaved(page);

  await startNewRun(page, "Run 2");
  await waitForSaved(page);

  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games.getByTestId("game-slot")).toHaveCount(2);
  await expect(games.getByRole("heading", { name: "Run 2" })).toBeVisible();
  await games.getByRole("button", { name: "Play Run 1" }).click();

  await expect(games).toBeHidden();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
  await expectNoHorizontalOverflow(page);
});

test("a recovery code moves the player to a new browser and explicit takeover wins the lease", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await startNewRun(page);
  await waitForSaved(page);
  await page.getByTestId("games-button").click();
  const key = (await page.getByTestId("player-key").textContent()) ?? "";
  expect(key.length).toBeGreaterThan(32);

  const otherContext = await browser.newContext({
    viewport: page.viewportSize() ?? { width: 1280, height: 720 },
  });
  const otherPage = await otherContext.newPage();
  await otherPage.goto(page.url());
  await expect(otherPage.getByRole("button", { name: "New game" })).toBeEnabled();
  await otherPage.getByTestId("games-button").click();
  const games = otherPage.getByRole("dialog", { name: "Games" });
  await otherPage.getByLabel("Use a recovery code").fill(key);
  await otherPage.getByRole("button", { name: "Use code" }).click();
  await expect(games.getByRole("button", { name: "Take over Run 1" })).toBeVisible();
  await games.getByRole("button", { name: "Take over Run 1" }).click();

  await expect(otherPage.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(otherPage.getByTestId("turn-label")).toHaveText("Turn 0");
  await otherContext.close();
});

test("a failed save pauses input until the lease and save are confirmed", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);
  await waitForSaved(page);

  await page.route("**/v1/games/**", async (route) => {
    if (route.request().method() === "PUT") {
      await route.abort();
      return;
    }

    await route.continue();
  });

  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("save-paused")).toBeVisible();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");

  await page.unroute("**/v1/games/**");
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByTestId("save-paused")).toBeHidden();
  await waitForSaved(page);
  await page.reload();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
});

test("refresh restores the confirmed snapshot and offers the tail as a new slot", async ({
  page,
}) => {
  await page.goto("/");
  await startNewRun(page);
  await waitForSaved(page);

  await page.route("**/v1/games/**", async (route) => {
    if (route.request().method() === "PUT") {
      await route.abort();
      return;
    }

    await route.continue();
  });

  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("save-paused")).toBeVisible();
  await page.reload();

  await expect(page.getByRole("heading", { name: "Recover the unsaved tail?" })).toBeVisible();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await page.getByRole("button", { name: "Save as new slot" }).click();
  await expect(page.getByRole("dialog", { name: "Games" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recovered tail" })).toBeVisible();
});

test("same-browser tabs cannot use a live lease", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);
  await waitForSaved(page);

  const secondTab = await page.context().newPage();
  await secondTab.goto(page.url());
  const games = secondTab.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  await expect(games.getByText(/already playing in another tab or browser/)).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await secondTab.close();
});

test("slot quota is reported and the current run stays playable", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page, "Run 1");
  await startNewRun(page, "Run 2");
  await startNewRun(page, "Run 3");
  await waitForSaved(page);

  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games.getByTestId("game-slot")).toHaveCount(3);
  await games.getByRole("button", { name: "New game" }).click();
  await completeNewGameWizard(page, "Run 4");
  await expect(games.getByText(/maximum number of slots/)).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(3);
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
});

test("a window.open clone cannot share the live play lease", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);
  await waitForSaved(page);

  const popupPromise = page.waitForEvent("popup");
  await page.evaluate(() => {
    window.open(window.location.href, "_blank");
  });
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded");
  await expect(popup.getByRole("dialog", { name: "Games" })).toBeVisible({ timeout: 15000 });
  await expect(popup.getByText(/already playing in another tab or browser/)).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await popup.close();
});

test("resting at the campfire advances the day and blocks a repeat", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);
  await expect(page.getByTestId("day-label")).toHaveText("Day 1");
  await expect(page.getByRole("button", { name: "Rest (R)" })).toBeDisabled();

  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  await expect(page.getByRole("button", { name: "Rest (R)" })).toBeEnabled();
  await expect(page.getByTestId("rest-hint")).toContainText("campfire");
  await page.keyboard.press("r");
  await expect(page.getByTestId("day-label")).toHaveText("Day 2");
  await expect(page.getByRole("button", { name: "Rest (R)" })).toBeDisabled();
  await expect(page.getByTestId("rest-hint")).toContainText("meaningful action");

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText(
    "You rest by the campfire until the next day.",
  );
});

test("the first cave encounter can be attacked with a thrown stone", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("ArrowDown");
  }

  await expect(page.getByTestId("area-label")).toHaveText("The Shallows");
  await page.keyboard.press("t");
  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Throwing stone");
  await expect(page.getByTestId("character-status")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("studying at home raises Intelligence on the character sheet", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  // Walk around the house to its front door, then enter the Study.
  for (let step = 0; step < 7; step += 1) {
    await page.keyboard.press("ArrowLeft");
  }
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press("ArrowUp");
  }
  for (let step = 0; step < 7; step += 1) {
    await page.keyboard.press("ArrowRight");
  }
  await page.keyboard.press("ArrowDown");
  await expect(page.getByTestId("area-label")).toHaveText("Your home");
  await page.keyboard.press("ArrowDown");

  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("e");
  }

  const sidebar = page.getByTestId("tabbed-sidebar");
  await expect(sidebar.getByTestId("ability-intelligence")).toContainText("11");
  await expect(sidebar.getByTestId("character-sheet")).toContainText("no upgrade cap");
  await expect(sidebar.getByTestId("skill-cooking")).toBeVisible();
  await expect(sidebar.getByTestId("skill-lore")).toContainText("L2 · +1");
  await sidebar.getByTestId("skill-lore").getByRole("button", { name: "Open Lore tree" }).click();

  const tree = page.getByRole("dialog", { name: "Lore" });
  await expect(tree).toBeVisible();
  await tree.getByRole("button", { name: "Choose Lore: Keen Eye" }).click();
  await tree.getByRole("button", { name: "Close" }).click();
  await expect(sidebar.getByTestId("skill-lore")).toContainText("L2 · +2");
  await expectNoHorizontalOverflow(page);

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(sidebar.getByTestId("log-panel")).toContainText(/study the books\./);
});
