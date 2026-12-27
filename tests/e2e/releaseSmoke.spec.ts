import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// This spec is the cross-browser release smoke. Chromium runs the full e2e
// suite, while the Firefox and WebKit projects run only this file at both
// release viewports. Keep it deterministic, independent, and focused on the
// user experience that must work in every engine.

async function expectNoHorizontalOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.body).toBeLessThanOrEqual(sizes.viewport);
}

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

async function advanceNewGameWizardToReview(page: Page, name: string, calling: string) {
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByRole("textbox", { name: "Character name" }).fill(name);
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: calling }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Spend remaining" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  return dialog;
}

async function startNewRun(page: Page, name: string, calling = "Hearth Cook") {
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = await advanceNewGameWizardToReview(page, name, calling);
  await dialog.getByRole("button", { name: "Start run" }).click();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("games-button")).toBeEnabled();
}

test("loads, starts a seeded run, moves by keyboard, and restores the run from the server after reload", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "rogueish" })).toBeVisible();
  await expect(page.getByTestId("map-pane")).toBeVisible();
  await expect(page.getByTestId("area-label")).toHaveText("No run");
  await expect(page.getByTestId("map-empty")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "New game" }).click();
  const dialog = await advanceNewGameWizardToReview(page, "Release Smoke", "Hearth Cook");
  const seed = dialog.getByRole("textbox", { name: "World seed (optional)" });
  await expect(seed).toBeFocused();
  await seed.fill("0");
  await dialog.getByRole("button", { name: "Start run" }).click();

  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("seed-label")).toHaveText("0");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await expect(page.getByRole("img", { name: "Map viewport" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Keyboard movement works in the new run.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  await waitForSaved(page);
  await expectNoHorizontalOverflow(page);

  // The save service restored the run, seed, and position in a fresh page.
  await page.reload();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("seed-label")).toHaveText("0");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
  await expectNoHorizontalOverflow(page);

  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games.getByRole("heading", { name: "Release Smoke" })).toBeVisible();
  await expect(games.getByText(/Seed 0/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(games).toBeHidden();
});

test("Help, Display, and Admin are keyboard-accessible during a run and block game input", async ({
  page,
}) => {
  await page.goto("/");
  await expectNoHorizontalOverflow(page);

  await startNewRun(page, "Dialogs Run");
  const turn = page.getByTestId("turn-label");
  const helpButton = page.getByTestId("help-button");
  const displayButton = page.getByTestId("display-button");
  const adminButton = page.getByTestId("admin-button");

  // Open each dialog from the keyboard. WebKit follows Safari and does not
  // focus a button on a pointer click, so pointer-opened focus restoration is
  // left to the manual Safari check while this smoke proves the keyboard path.
  // Help: opens, moves focus inside, blocks game keys, returns focus.
  await helpButton.press("Enter");
  const help = page.getByRole("dialog", { name: "Help & Controls" });
  await expect(help).toBeVisible();
  await expect(help.getByRole("button", { name: "Close" })).toBeFocused();
  await expect(page.locator(".workspace")).toHaveAttribute("inert", "");
  await page.keyboard.press("5");
  await page.keyboard.press("z");
  await page.keyboard.press("a");
  await expect(turn).toHaveText("Turn 0");
  await expect(page.getByRole("dialog", { name: /Talk to/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(helpButton).toBeFocused();

  // Display: opens, scales the interface, blocks game keys, returns focus.
  await displayButton.press("Enter");
  const display = page.getByRole("dialog", { name: "Display settings" });
  await expect(display).toBeVisible();
  await expect(display.getByRole("radio", { name: "Normal (default)", exact: true })).toBeFocused();
  await page.keyboard.press("5");
  await page.keyboard.press("z");
  await expect(turn).toHaveText("Turn 0");
  await display.getByRole("radio", { name: "Large", exact: true }).check();
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "large");
  await expectNoHorizontalOverflow(page);
  expect(await display.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await expect(display).toBeHidden();
  await expect(displayButton).toBeFocused();

  // Admin: opens, moves focus inside, blocks game keys, returns focus.
  await adminButton.press("Enter");
  const admin = page.getByRole("dialog", { name: "Admin" });
  await expect(admin).toBeVisible();
  await expect(admin.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("5");
  await page.keyboard.press("z");
  await expect(turn).toHaveText("Turn 0");
  await expect(admin).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();
  await expect(adminButton).toBeFocused();

  // Input is live again after the dialogs close.
  await page.keyboard.press("ArrowRight");
  await expect(turn).toHaveText("Turn 1");
});

test("reaches the Bind ending from a saved Resonator run and shows the run-end summary", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  const snapshot = JSON.parse(readFileSync("tests/e2e/act4-snapshot.json", "utf8")) as unknown;
  const created = await page.request.post("/v1/games", {
    headers: { "idempotency-key": randomUUID() },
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
  await expect(summary.getByRole("heading", { name: "Why it ended" })).toBeVisible();
  await expect(summary).toContainText("You chose to bind the Current.");

  const actions = summary.getByRole("region", { name: "Last 10 play-log entries" });
  await expect(actions.getByRole("listitem")).toHaveCount(10);
  await expect(actions).toContainText("T13");
  await expect(actions).not.toContainText("Study the desk");
  await expect(summary.getByRole("button", { name: "Close" })).toBeFocused();
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("Escape");
  await expect(summary).toBeHidden();
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(0);
});
