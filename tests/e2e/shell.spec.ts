import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function waitForSaved(page: Page) {
  // Wait through the autosave debounce so a stale "Saved" from the previous
  // save cannot let a reload race the queued autosave and open the
  // tail-recovery dialog. Then give the confirmed-cache write a moment to
  // clear the unconfirmed tail.
  await page.waitForTimeout(350);
  await expect(page.getByTestId("sync-status")).toHaveText("Saved");
  await page.waitForTimeout(150);
  await expect(page.getByTestId("sync-status")).toHaveText("Saved");
}

async function advanceNewGameWizardToReview(page: Page, name: string, calling = "Hearth Cook") {
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByRole("textbox", { name: "Character name" }).fill(name);
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: calling }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Spend remaining" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  return dialog;
}

async function completeNewGameWizard(page: Page, name: string, calling = "Hearth Cook") {
  const dialog = await advanceNewGameWizardToReview(page, name, calling);
  await dialog.getByRole("button", { name: "Start run" }).click();
}

async function startNewRun(page: Page, name = "Run 1", calling = "Hearth Cook") {
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await page.getByRole("button", { name: "New game" }).click();
  await completeNewGameWizard(page, name, calling);
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("games-button")).toBeEnabled();
}

async function completeActOne(page: Page) {
  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("ArrowUp");
  }
  await page.keyboard.press(",");
  await page.keyboard.press("ArrowDown");
  for (let step = 0; step < 7; step += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(page.getByTestId("area-label")).toHaveText("The Shallows");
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

test("a new run accepts an explicit seed, shows it in the top bar and Games, and keeps it after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = await advanceNewGameWizardToReview(page, "Seeded Run");
  const seed = dialog.getByRole("textbox", { name: "World seed (optional)" });

  await expect(seed).toBeFocused();
  await seed.fill("0");
  await seed.press("Enter");

  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("seed-label")).toHaveText("0");
  await waitForSaved(page);
  await expectNoHorizontalOverflow(page);

  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games.getByRole("heading", { name: "Seeded Run" })).toBeVisible();
  await expect(games.getByText(/Seed 0/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(games).toBeHidden();

  await page.reload();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("seed-label")).toHaveText("0");
  await expectNoHorizontalOverflow(page);
});

test("an invalid world seed disables Start run and shows an accessible error", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = await advanceNewGameWizardToReview(page, "Invalid Seed");
  const seed = dialog.getByRole("textbox", { name: "World seed (optional)" });
  const start = dialog.getByRole("button", { name: "Start run" });

  await expect(seed).toBeFocused();
  await expect(start).toBeEnabled();
  await seed.fill("4294967296");

  await expect(start).toBeDisabled();
  const error = dialog.getByRole("alert");
  await expect(error).toBeVisible();
  await expect(error).toContainText("between 0 and 4294967295");
  await expect(seed).toHaveAttribute("aria-invalid", "true");
  await expect(seed).toHaveAccessibleDescription(/between 0 and 4294967295/);

  await seed.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("No run");

  await seed.fill("-1");
  await expect(error).toContainText("whole digits");
  await expect(start).toBeDisabled();

  await seed.fill("4294967295");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(seed).toHaveAttribute("aria-invalid", "false");
  await expect(start).toBeEnabled();
});

test("Enter advances the wizard and only starts a run from the seed step", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = page.getByRole("dialog", { name: "New game" });
  const name = dialog.getByRole("textbox", { name: "Character name" });

  await name.fill("Keyboard Run");
  await name.press("Enter");
  await expect(dialog.getByText("Step 2 of 4")).toBeVisible();

  await dialog.getByRole("button", { name: "Hearth Cook" }).click();
  await dialog.getByRole("button", { name: "Next" }).press("Enter");
  await expect(dialog.getByText("Step 3 of 4")).toBeVisible();

  await dialog.getByRole("button", { name: "Spend remaining" }).click();
  await dialog.getByRole("button", { name: "Next" }).press("Enter");
  await expect(dialog.getByText("Step 4 of 4")).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("No run");

  await dialog.getByRole("textbox", { name: "World seed (optional)" }).press("Enter");
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
});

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

test("the Log tab shows player actions and world events in distinct sections", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  await page.keyboard.press("5");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await page.getByRole("tab", { name: "Log" }).click();

  const playLog = page.getByTestId("play-log");
  await expect(playLog.getByRole("heading", { name: "Play log" })).toBeVisible();
  await expect(playLog).toContainText("T1");
  await expect(playLog).toContainText("Wait");

  const events = page.getByTestId("event-log");
  await expect(events.getByRole("heading", { name: "Events" })).toBeVisible();
  await expect(events).toContainText("You stand in the backyard.");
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

test("ADOM default controls drive wait, look, pack, eat, recipes, movement, interact, and pickup", async ({
  page,
}) => {
  await page.goto("/");
  await startNewRun(page);

  const turn = page.getByTestId("turn-label");
  const area = page.getByTestId("area-label");
  const message = page.getByTestId("site-message");

  await page.keyboard.press("5");
  await expect(turn).toHaveText("Turn 1");
  await page.keyboard.press(".");
  await expect(turn).toHaveText("Turn 2");

  for (const key of ["s", "j", "k", "h", "y", "b", "n"]) {
    await page.keyboard.press(key);
  }
  await page.keyboard.press("a");
  await expect(turn).toHaveText("Turn 2");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.keyboard.press("l");
  await expect(message).toContainText("Choose a direction to look.");
  await expect(turn).toHaveText("Turn 2");
  await page.keyboard.press("l");
  await expect(message).not.toContainText("Choose a direction to look.");

  for (const key of ["i", "w", "d", "u"]) {
    await page.getByRole("tab", { name: "Character" }).click();
    await page.keyboard.press(key);
    await expect(page.getByRole("tab", { name: "Pack" })).toHaveAttribute("aria-selected", "true");
    await expect(turn).toHaveText("Turn 2");
  }

  const pack = page.getByTestId("pack-panel");
  await expect(pack).toContainText("Field ration ×3");
  await page.keyboard.press("e");
  await expect(turn).toHaveText("Turn 3");
  await expect(pack).toContainText("Field ration ×2");
  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("You eat the Field ration.");

  await page.getByRole("tab", { name: "Character" }).click();
  await page.keyboard.press("R");
  await expect(page.getByRole("tab", { name: "Craft" })).toHaveAttribute("aria-selected", "true");
  await expect(turn).toHaveText("Turn 3");
  await page.getByRole("tab", { name: "Character" }).click();

  await page.keyboard.press("8");
  await expect(turn).toHaveText("Turn 4");
  await page.keyboard.press("2");
  await expect(turn).toHaveText("Turn 5");
  await expect(area).toHaveText("Millbrook");

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("a");
  const dialogue = page.getByRole("dialog", { name: /Talk to/ });
  await expect(dialogue).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialogue).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowDown");
  await expect(area).toHaveText("Millbrook");

  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("ArrowUp");
  }
  await expect(area).toHaveText("Your home");
  await expect(message).toContainText("Underfoot: Grandmother's notes.");
  await page.keyboard.press(",");
  await expect(message).not.toContainText("Underfoot: Grandmother's notes.");
});

test("shows the standing-site message and keeps input live while the on-screen legend is open", async ({
  page,
}) => {
  await page.goto("/");
  await startNewRun(page);

  await expect(page.getByTestId("site-message")).toContainText(
    "You stand on the path in Millbrook.",
  );

  const mapBox = await page.getByTestId("map-surface").boundingBox();
  expect(mapBox?.height).toBeGreaterThanOrEqual(24 * 12);

  const toggle = page.getByRole("button", { name: "Legend" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();

  const legend = page.getByRole("region", { name: "Characters on screen" });
  await expect(legend).toBeVisible();
  await expect(legend).toContainText("You (Run 1)");
  await expect(legend).toContainText("Path");
  await expect(legend).toContainText("Grass");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await expect(legend).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  await toggle.click();
  await expect(legend).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  await toggle.click();
  await expect(legend).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("ArrowUp");
  }
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 4");
  await expect(legend).toBeVisible();
  await expect(legend).toContainText("Floor");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("Escape");
  await expect(legend).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  await expect(page.getByTestId("site-message")).toContainText(
    "You stand on the floor in Your home. Underfoot: Grandmother's notes.",
  );
});

test("opens the actions panel and performs available context actions", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  const mapBox = await page.getByTestId("map-surface").boundingBox();
  expect(mapBox?.height).toBeGreaterThanOrEqual(24 * 12);

  await page.getByRole("button", { name: "Actions" }).click();
  const panel = page.getByRole("region", { name: "Available actions" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Perform with the hand drum");
  await expect(panel).toContainText("Sneak");
  await expectNoHorizontalOverflow(page);

  const panelBox = await panel.boundingBox();
  expect(panelBox).not.toBeNull();
  expect(panelBox!.x).toBeGreaterThan(mapBox!.x + mapBox!.width / 2);
  expect(panelBox!.y).toBeGreaterThan(mapBox!.y + mapBox!.height / 2);
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(mapBox!.x + mapBox!.width);
  expect(panelBox!.y + panelBox!.height).toBeLessThanOrEqual(mapBox!.y + mapBox!.height);

  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  await panel.getByRole("button", { name: "Sneak" }).click();
  await expect(panel.getByRole("button", { name: "Stop sneaking" })).toBeVisible();
  await panel.getByRole("button", { name: "Stop sneaking" }).click();
  await expect(panel.getByRole("button", { name: "Sneak" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: "Actions" })).toBeFocused();

  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press("ArrowUp");
  }

  await page.getByRole("button", { name: "Actions" }).click();
  await panel.getByRole("button", { name: "Pick up Grandmother's notes" }).click();
  await expect(page.getByTestId("site-message")).toContainText(
    "You stand on the floor in Your home.",
  );
  await expect(panel.getByRole("button", { name: "Pick up Grandmother's notes" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("look inspects adjacent and distance-two squares without taking a turn", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  await page.getByRole("button", { name: "Actions" }).click();
  const panel = page.getByRole("region", { name: "Available actions" });
  await expect(panel).toBeVisible();

  await panel.getByRole("button", { name: "Look" }).click();
  const message = page.getByTestId("site-message");
  await expect(message).toContainText("Look");
  await expect(message).toContainText("Choose a direction to look.");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");

  await page.keyboard.press("ArrowRight");
  await expect(message).toContainText("East, 1 square away:");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");

  await page.keyboard.press("ArrowRight");
  await expect(message).toContainText("East, 2 squares away:");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");

  await page.keyboard.press("ArrowDown");
  await expect(message).toContainText("South, 1 square away:");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");

  await page.keyboard.press("Escape");
  await expect(message).toContainText("You stand on the");
  await expect(panel).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
});

test("a new run completes Act 1, crosses the portal, and returns", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  await completeActOne(page);
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 13");

  await page.getByRole("button", { name: "Overmap" }).click();
  const overmap = page.getByRole("dialog", { name: "Overmap" });
  await expect(overmap.getByRole("heading", { name: "The Shallows" })).toBeVisible();
  await expect(overmap.getByText(/Cave · depth 1 · The Shallows/)).toBeVisible();
  await page.keyboard.press("Escape");

  await page.keyboard.press("ArrowLeft");

  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 14");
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

test("Display settings scale interface text, persist, and fit both viewports", async ({ page }) => {
  await page.goto("/");

  const displayButton = page.getByRole("button", { name: "Display" });
  const dialog = page.getByRole("dialog", { name: "Display settings" });
  const root = page.locator("html");
  const fontSize = () =>
    page
      .getByTestId("help-button")
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

  await expect(root).toHaveAttribute("data-text-size", "normal");
  await displayButton.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Normal (default)", exact: true })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "System (default)", exact: true })).toBeChecked();
  await expect(
    dialog.getByText(/Map glyphs and their spacing on the map canvas keep their current size/),
  ).toBeVisible();

  const normalFont = await fontSize();
  await dialog.getByRole("radio", { name: "Large", exact: true }).check();
  await expect(root).toHaveAttribute("data-text-size", "large");
  const largeFont = await fontSize();
  expect(largeFont).toBeGreaterThan(normalFont);
  await expectNoHorizontalOverflow(page);

  await dialog.getByRole("radio", { name: "Larger", exact: true }).check();
  await expect(root).toHaveAttribute("data-text-size", "larger");
  const largerFont = await fontSize();
  expect(largerFont).toBeGreaterThan(largeFont);
  await expectNoHorizontalOverflow(page);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(
    await page.locator(".topbar").evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(displayButton).toBeFocused();

  await page.reload();
  await expect(root).toHaveAttribute("data-text-size", "larger");
  await expectNoHorizontalOverflow(page);
  await displayButton.click();
  await expect(dialog.getByRole("radio", { name: "Larger", exact: true })).toBeChecked();
  await page.keyboard.press("Escape");

  await startNewRun(page);
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expectNoHorizontalOverflow(page);
  expect(
    await page.locator(".topbar").evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
});

test("Display settings is keyboard accessible before and during a run and blocks game input", async ({
  page,
}) => {
  await page.goto("/");

  const displayButton = page.getByRole("button", { name: "Display" });
  const dialog = page.getByRole("dialog", { name: "Display settings" });

  await displayButton.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Normal (default)", exact: true })).toBeFocused();
  await expect(page.locator(".topbar")).toHaveAttribute("inert", "");
  await expect(page.locator(".workspace")).toHaveAttribute("inert", "");
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(displayButton).toBeFocused();

  await startNewRun(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  await displayButton.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press(",");
  await page.keyboard.press("z");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
  await dialog.getByRole("radio", { name: "Reduced", exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(displayButton).toBeFocused();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 3");
});

test("System reduced motion snaps the map camera, and explicit Full uses easing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const root = page.locator("html");
  const displayButton = page.getByRole("button", { name: "Display" });
  const dialog = page.getByRole("dialog", { name: "Display settings" });

  await expect(root).toHaveAttribute("data-motion", "reduced");
  await displayButton.click();
  await expect(dialog.getByRole("radio", { name: "System (default)", exact: true })).toBeChecked();
  await expect(dialog.getByTestId("motion-status")).toHaveText(
    "Following your browser. Reduced motion is on in this browser.",
  );
  await page.keyboard.press("Escape");

  await startNewRun(page);
  const canvas = page.locator("canvas");
  await expect.poll(async () => Number(await canvas.getAttribute("data-camera-x"))).toBe(0);
  await expect.poll(async () => Number(await canvas.getAttribute("data-camera-target-x"))).toBe(0);

  await page.evaluate(() => {
    const mapCanvas = document.querySelector("canvas");

    if (!(mapCanvas instanceof HTMLCanvasElement)) {
      throw new Error("Map canvas is missing");
    }

    const samples: Array<{ x: number; targetX: number }> = [];
    (
      window as unknown as { __cameraSamples: Array<{ x: number; targetX: number }> }
    ).__cameraSamples = samples;
    const observer = new MutationObserver(() => {
      samples.push({
        x: Number(mapCanvas.dataset.cameraX),
        targetX: Number(mapCanvas.dataset.cameraTargetX),
      });
    });
    observer.observe(mapCanvas, { attributes: true, attributeFilter: ["data-camera-x"] });
  });

  for (let step = 0; step < 16; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  await expect(page.getByTestId("turn-label")).toHaveText("Turn 16");
  await page.waitForFunction(() => {
    const samples =
      (
        window as unknown as {
          __cameraSamples?: Array<{ x: number; targetX: number }>;
        }
      ).__cameraSamples ?? [];
    return samples.some((sample) => sample.targetX > 0);
  });

  const snapped = await page.evaluate(() => {
    const samples =
      (
        window as unknown as {
          __cameraSamples?: Array<{ x: number; targetX: number }>;
        }
      ).__cameraSamples ?? [];
    return samples.find((sample) => sample.targetX > 0) ?? null;
  });
  expect(snapped).not.toBeNull();
  expect(snapped?.x).toBe(snapped?.targetX);

  await displayButton.click();
  await dialog.getByRole("radio", { name: "Full", exact: true }).check();
  await expect(root).toHaveAttribute("data-motion", "full");
  await page.keyboard.press("Escape");

  const baselineTarget = Number(await canvas.getAttribute("data-camera-target-x"));
  await page.evaluate(() => {
    (
      window as unknown as {
        __cameraSamples?: Array<{ x: number; targetX: number }>;
      }
    ).__cameraSamples!.length = 0;
  });
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction((baseline) => {
    const samples =
      (
        window as unknown as {
          __cameraSamples?: Array<{ x: number; targetX: number }>;
        }
      ).__cameraSamples ?? [];
    return samples.some((sample) => sample.targetX !== baseline);
  }, baselineTarget);

  const eased = await page.evaluate((baseline) => {
    const samples =
      (
        window as unknown as {
          __cameraSamples?: Array<{ x: number; targetX: number }>;
        }
      ).__cameraSamples ?? [];
    return samples.find((sample) => sample.targetX !== baseline) ?? null;
  }, baselineTarget);
  expect(eased).not.toBeNull();
  expect(eased!.x).toBeLessThan(eased!.targetX);

  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("rogueish.displayPreferences") ?? "null"),
    ),
  ).toEqual({ textSize: "normal", motion: "full" });
});

test("explicit motion choices persist across reloads", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const root = page.locator("html");
  const displayButton = page.getByRole("button", { name: "Display" });
  const dialog = page.getByRole("dialog", { name: "Display settings" });

  await displayButton.click();
  await dialog.getByRole("radio", { name: "Full", exact: true }).check();
  await expect(root).toHaveAttribute("data-motion", "full");
  await page.reload();

  await expect(root).toHaveAttribute("data-motion", "full");
  await displayButton.click();
  await expect(dialog.getByRole("radio", { name: "Full", exact: true })).toBeChecked();
  await expect(dialog.getByTestId("motion-status")).toHaveText("Reduced motion is off.");
  await page.keyboard.press("Escape");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await displayButton.click();
  await dialog.getByRole("radio", { name: "Reduced", exact: true }).check();
  await expect(root).toHaveAttribute("data-motion", "reduced");
  await page.reload();

  await expect(root).toHaveAttribute("data-motion", "reduced");
  await displayButton.click();
  await expect(dialog.getByRole("radio", { name: "Reduced", exact: true })).toBeChecked();
  await expect(dialog.getByTestId("motion-status")).toHaveText("Reduced motion is on.");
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

test("keyboard focus wraps and reclaims to controls scrolled out of view", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "1024x768", "checks the 1024x768 layout");

  await page.goto("/");
  await startNewRun(page, "Run 1");
  await startNewRun(page, "Run 2");
  await startNewRun(page, "Run 3");
  await waitForSaved(page);

  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  const close = games.getByRole("button", { name: "Close" });
  const lastButton = games.getByRole("button").last();
  await expect(close).toBeFocused();
  await expect(lastButton).not.toBeInViewport();

  await page.keyboard.press("Shift+Tab");
  await expect(lastButton).toBeFocused();
  await expect(lastButton).toBeInViewport();

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(close).toBeFocused();
  await expect(close).toBeInViewport();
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
  await page.addInitScript(() => {
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((values: Uint32Array) => {
      if (values.length === 1) {
        values[0] = 12345;
        return values;
      }

      return original(values);
    }) as typeof crypto.getRandomValues;
  });

  await page.goto("/");
  await startNewRun(page);
  await expect(page.getByTestId("day-label")).toHaveText("Day 1");
  await expect(page.getByTestId("clock-label")).toHaveText(/\d{2}:\d{2}/);
  await expect(page.getByTestId("date-label")).toHaveText(/[A-Z][a-z]{2} \d{1,2}, \d{4}/);
  await expect(page.getByTestId("day-phase")).toHaveAccessibleName(/^(Daytime|Nighttime)$/);
  await expect(page.getByRole("button", { name: "Rest (r)" })).toBeDisabled();

  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  await expect(page.getByRole("button", { name: "Rest (r)" })).toBeEnabled();
  await expect(page.getByTestId("rest-hint")).toContainText("campfire");
  await page.keyboard.press("r");
  await expect(page.getByTestId("day-label")).toHaveText("Day 2");
  await expect(page.getByRole("button", { name: "Rest (r)" })).toBeDisabled();
  await expect(page.getByTestId("rest-hint")).toContainText("meaningful action");

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText(
    "You rest by the campfire until the next day.",
  );
});

test("cooks a meal, forges and equips a weapon, and shows hunger", async ({ page }) => {
  await page.addInitScript(() => {
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((values: Uint32Array) => {
      if (values.length === 1) {
        values[0] = 12345;
        return values;
      }

      return original(values);
    }) as typeof crypto.getRandomValues;
  });

  await page.goto("/");
  await startNewRun(page, "Craft Run", "Garage Smith");
  await expect(page.getByTestId("hunger-label")).toHaveText("Hunger: Sated");

  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  await page.getByRole("tab", { name: "Craft" }).click();
  const warm = page.getByRole("button", { name: "Craft Warm ration" });
  await expect(warm).toBeEnabled();
  await warm.click();

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Warm ration (fine)");
  await page.getByRole("tab", { name: "Craft" }).click();

  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press("ArrowRight");
  }

  const knife = page.getByRole("button", { name: "Craft Iron knife" });
  await expect(knife).toBeEnabled();
  await knife.click();

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Iron knife (fine)");

  await page.getByRole("tab", { name: "Pack" }).click();
  await page.getByRole("button", { name: /Equip .*Iron knife/ }).click();
  await expect(page.getByTestId("pack-panel")).toContainText("Iron knife");
  await expect(page.getByTestId("hunger-label")).toHaveText("Hunger: Sated");
  await expectNoHorizontalOverflow(page);
});

test("brews and drinks a potion", async ({ page }) => {
  await page.addInitScript(() => {
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((values: Uint32Array) => {
      if (values.length === 1) {
        values[0] = 2;
        return values;
      }

      return original(values);
    }) as typeof crypto.getRandomValues;
  });

  await page.goto("/");
  await startNewRun(page, "Brew Run", "Hobby Alchemist");

  await page.getByRole("tab", { name: "Craft" }).click();
  const steady = page.getByRole("button", { name: "Craft Steadying tonic" });
  await expect(steady).toBeEnabled();
  await steady.click();

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Steadying tonic");

  await page.getByRole("tab", { name: "Pack" }).click();
  await page.getByRole("button", { name: /Drink .*Steadying tonic/ }).click();
  await expect(page.getByTestId("status-effects")).toContainText("Well fed");
  await expectNoHorizontalOverflow(page);
});

test("crafts and equips a powered light", async ({ page }) => {
  await page.addInitScript(() => {
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((values: Uint32Array) => {
      if (values.length === 1) {
        values[0] = 1;
        return values;
      }

      return original(values);
    }) as typeof crypto.getRandomValues;
  });

  await page.goto("/");
  await startNewRun(page, "Tinker Run", "Tinkerer");

  await page.getByRole("tab", { name: "Craft" }).click();
  const lantern = page.getByRole("button", { name: "Craft Signal lantern" });
  await expect(lantern).toBeEnabled();
  await lantern.click();

  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Signal lantern");

  await page.getByRole("tab", { name: "Pack" }).click();
  await page.getByRole("button", { name: /Use .*Signal lantern/ }).click();
  await expect(page.getByTestId("pack-panel")).toContainText("Light");
  await expect(page.getByTestId("pack-panel")).toContainText("Signal lantern");
  await expectNoHorizontalOverflow(page);
});

test("reaches the Act 4 ending from a saved Resonator run", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  const snapshot = JSON.parse(readFileSync("tests/e2e/act4-snapshot.json", "utf8")) as unknown;
  const created = await page.request.post("/v1/games", {
    headers: { "idempotency-key": "act4-e2e-seed" },
    data: { label: "Act 4", snapshot },
  });
  expect(created.ok()).toBe(true);

  await page.reload();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(1);
  await games.getByRole("button", { name: "Play Act 4" }).click();

  await expect(page.getByTestId("area-label")).toHaveText("The Resonator");
  await page.keyboard.press("a");
  await expect(page.getByRole("dialog")).toContainText("Hollow Warden");
  await page.getByRole("button", { name: /Bind the Current/ }).click();

  const summary = page.getByRole("dialog", { name: "The Current Bound" });
  await expect(summary).toBeVisible();
  await expect(summary.getByText("Ending", { exact: true })).toBeVisible();
  await expect(summary.getByRole("heading", { name: "What happened" })).toBeVisible();
  await expect(summary).toContainText(
    "The Current folds back into the Hollow Warden's emptied frame.",
  );
  await expect(summary.getByRole("heading", { name: "Why it ended" })).toBeVisible();
  await expect(summary).toContainText("You chose to bind the Current.");
  await expect(summary).toContainText("Level 2 · 220 XP · 2 insight");
  await expect(summary).toContainText("0 kills · 13 turns · day 1");

  const actions = summary.getByRole("region", { name: "Last 10 play-log entries" });
  const actionItems = actions.getByRole("listitem");
  await expect(actionItems).toHaveCount(10);
  await expect(actionItems.first()).toContainText("T5");
  await expect(actionItems.first()).toContainText("Wait");
  await expect(actionItems.last()).toContainText("T13");
  await expect(actionItems.last()).toContainText(
    "Dialogue: Bind the Current into the Warden and end the drain.",
  );
  await expect(actions).not.toContainText("Study the desk");
  await expect(summary.getByRole("button", { name: "Close" })).toBeFocused();
  await expectNoHorizontalOverflow(page);

  await summary.getByRole("button", { name: "Close" }).click();
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(0);
});

test("shows the run-end reason and last play-log entries for a dead saved run", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  const snapshot = JSON.parse(readFileSync("tests/e2e/act4-snapshot.json", "utf8")) as {
    game: { character: Record<string, unknown>; deathCause: string | null };
  };
  snapshot.game.character = { ...snapshot.game.character, hp: 0 };
  snapshot.game.deathCause = "Slain by a cave rat.";

  const created = await page.request.post("/v1/games", {
    headers: { "idempotency-key": "run-end-death-e2e-seed" },
    data: { label: "Dead Run", snapshot },
  });
  expect(created.ok()).toBe(true);

  await page.reload();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(1);
  await games.getByRole("button", { name: "Play Dead Run" }).click();

  const summary = page.getByRole("dialog", { name: "The run ends" });
  await expect(summary).toBeVisible();
  await expect(summary.getByText("Run ended", { exact: true })).toBeVisible();
  await expect(summary).toHaveAccessibleDescription("This run has ended.");
  await expect(summary.getByRole("heading", { name: "Why it ended" })).toBeVisible();
  await expect(summary.getByText("Slain by a cave rat.")).toHaveCount(1);
  await expect(summary).toContainText("Level 2 · 110 XP · 2 insight");
  await expect(summary).toContainText("0 kills · 12 turns · day 1");

  const actions = summary.getByRole("region", { name: "Last 10 play-log entries" });
  const actionItems = actions.getByRole("listitem");
  await expect(actionItems).toHaveCount(10);
  await expect(actionItems.first()).toContainText("T3");
  await expect(actionItems.first()).toContainText("Study the desk");
  await expect(actionItems.last()).toContainText("T12");
  await expect(actionItems.last()).toContainText("Dialogue: I will find it.");
  await expect(actions).not.toContainText("Pick up Field ration");
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("Escape");
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(0);
});

test("the first cave encounter can be attacked with a thrown stone", async ({ page }) => {
  await page.addInitScript(() => {
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((values: Uint32Array) => {
      if (values.length === 1) {
        values[0] = 2;
        return values;
      }

      return original(values);
    }) as typeof crypto.getRandomValues;
  });

  await page.goto("/");
  await startNewRun(page);

  await completeActOne(page);
  await page.keyboard.press("t");
  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Throwing stone");
  await expect(page.getByTestId("character-status")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("accepts and completes a neighbor side quest and tracks it in the journal", async ({
  page,
}) => {
  await page.goto("/");
  await startNewRun(page);
  await expect(page.getByTestId("coins-label")).toContainText("12");

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("a");
  const dialogue = page.getByRole("dialog", { name: /Talk to/ });
  await expect(dialogue).toBeVisible();
  await dialogue.getByRole("button", { name: "Do you need a hand?" }).click();
  await dialogue.getByRole("button", { name: "I can do that." }).click();
  await dialogue.getByRole("button", { name: "I will be back." }).click();
  await expect(dialogue).toBeHidden();

  await page.getByRole("tab", { name: "Journal" }).click();
  await expect(page.getByTestId("tabbed-sidebar")).toContainText("A Neighbor's Errand");

  await page.keyboard.press("a");
  const deliverDialogue = page.getByRole("dialog", { name: /Talk to/ });
  await deliverDialogue.getByRole("button", { name: "I brought what you asked for." }).click();
  await expect(deliverDialogue).toContainText("They take what you brought");
  await deliverDialogue.getByRole("button", { name: "Leave." }).click();

  await page.getByRole("tab", { name: "Journal" }).click();
  await expect(page.getByTestId("tabbed-sidebar")).toContainText("Completed quests");
  await expect(page.getByTestId("tabbed-sidebar")).toContainText("A Neighbor's Errand");
  await expect(page.getByTestId("coins-label")).toContainText("20");
  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.getByTestId("log-panel")).toContainText("Quest complete: A Neighbor's Errand.");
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
    await page.keyboard.press("a");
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

test("the map canvas renders the world in color rather than monochrome", async ({ page }) => {
  await page.goto("/");
  await startNewRun(page);

  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();

  type CanvasScan = {
    cameraReady: boolean;
    total: number;
    colored: number;
    green: number;
    brownOrOrange: number;
  };

  const scanCanvas = async (): Promise<CanvasScan> =>
    canvas.evaluate((element) => {
      const mapCanvas = element as HTMLCanvasElement;
      const context = mapCanvas.getContext("2d");

      if (!context || mapCanvas.width === 0 || mapCanvas.height === 0) {
        return { cameraReady: false, total: 0, colored: 0, green: 0, brownOrOrange: 0 };
      }

      // Scan the backing store, not the CSS box, so device pixel ratio changes
      // the number of pixels examined without changing any threshold.
      const pixels = context.getImageData(0, 0, mapCanvas.width, mapCanvas.height).data;
      let colored = 0;
      let green = 0;
      let brownOrOrange = 0;

      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index + 3] === 0) {
          continue;
        }

        const red = pixels[index]!;
        const greenChannel = pixels[index + 1]!;
        const blue = pixels[index + 2]!;
        const high = Math.max(red, greenChannel, blue);
        const low = Math.min(red, greenChannel, blue);

        // The void background is #070c11 (chroma 10); anything within that
        // spread is background or an anti-aliased edge, not a colored pixel.
        if (high - low < 32) {
          continue;
        }

        colored += 1;

        if (greenChannel >= red + 16 && greenChannel >= blue + 16) {
          green += 1;
        } else if (red >= greenChannel && greenChannel >= blue && red - blue >= 24) {
          brownOrOrange += 1;
        }
      }

      return {
        cameraReady:
          mapCanvas.dataset.cameraX !== undefined && mapCanvas.dataset.cameraY !== undefined,
        total: mapCanvas.width * mapCanvas.height,
        colored,
        green,
        brownOrOrange,
      };
    });

  // The camera attributes are written on every map frame, so polling for them
  // confirms an actual draw has completed rather than a cleared canvas.
  await expect
    .poll(
      async () => {
        const scan = await scanCanvas();
        return scan.cameraReady ? scan.colored : 0;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0);

  const scan = await scanCanvas();

  expect(scan.total).toBeGreaterThan(0);
  // The town start is always grass around the player, and the player's skin
  // tone is always one of the brown palette colors, regardless of seed.
  expect(scan.colored).toBeGreaterThan(1_500);
  expect(scan.green).toBeGreaterThan(250);
  expect(scan.brownOrOrange).toBeGreaterThan(250);
});

test("Help opens before and during a run, blocks input, and keeps its content keyboard-scrollable", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  const helpButton = page.getByRole("button", { name: "Help (?)" });
  const help = page.getByRole("dialog", { name: "Help & Controls" });
  const close = help.getByRole("button", { name: "Close" });

  await expect(helpButton).toBeEnabled();
  await helpButton.click();
  await expect(help).toBeVisible();
  await expect(close).toBeFocused();
  await expect(page.locator(".topbar")).toHaveAttribute("inert", "");
  await expect(page.locator(".workspace")).toHaveAttribute("inert", "");
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(helpButton).toBeFocused();

  await page.keyboard.press("?");
  await expect(help).toBeVisible();
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(helpButton).toBeFocused();

  await page.getByRole("button", { name: "New game" }).click();
  const wizard = page.getByRole("dialog", { name: "New game" });
  const wizardName = wizard.getByRole("textbox", { name: "Character name" });
  await expect(wizardName).toBeFocused();
  await page.keyboard.type("?");
  await expect(wizardName).toHaveValue("?");
  await expect(help).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(wizard).toBeHidden();

  await startNewRun(page);

  await helpButton.click();
  await expect(help).toBeVisible();
  await expect(close).toBeFocused();
  await expect(page.locator(".workspace")).toHaveAttribute("inert", "");
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("z");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await expect(page.getByTestId("status-effects")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(helpButton).toBeFocused();

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  await page.keyboard.press("?");
  await expect(help).toBeVisible();
  await expect(close).toBeFocused();
  await expect(page.locator(".workspace")).toHaveAttribute("inert", "");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press(",");
  await page.keyboard.press("z");
  await page.keyboard.press("a");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
  await expect(page.getByTestId("status-effects")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: /Talk to/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(helpButton).toBeFocused();

  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("area-label")).toHaveText("Your home");
  await expect(page.getByTestId("site-message")).toContainText("Underfoot: Grandmother's notes.");

  await helpButton.click();
  await expect(help).toBeVisible();
  await page.keyboard.press(",");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("z");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 6");
  await expect(page.getByTestId("site-message")).toContainText("Underfoot: Grandmother's notes.");
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(page.getByTestId("area-label")).toHaveText("Your home");
  await expect(helpButton).toBeFocused();

  if (testInfo.project.name === "1024x768") {
    await helpButton.click();
    await expect(help).toBeVisible();
    await expect(close).toBeFocused();
    expect(await help.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
      true,
    );
    await page.keyboard.press("End");
    await expect.poll(() => help.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(help.getByRole("heading", { name: "Saving and slots" })).toBeInViewport();
    await page.keyboard.press("Escape");
  }
});
