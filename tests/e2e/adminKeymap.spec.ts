import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

async function advanceNewGameWizardToReview(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByRole("textbox", { name: "Character name" }).fill(name);
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Hearth Cook" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Spend remaining" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  return dialog;
}

async function startNewRun(page: Page, name = "Keymap Run") {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = await advanceNewGameWizardToReview(page, name);
  await dialog.getByRole("button", { name: "Start run" }).click();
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

async function openAdmin(page: Page) {
  await page.getByTestId("admin-button").click();
  const admin = page.getByRole("dialog", { name: "Admin" });
  await expect(admin).toBeVisible();
  return admin;
}

async function addKey(page: Page, admin: Locator, actionId: string, label: string, key: string) {
  const row = admin.getByTestId(`binding-row-${actionId}`);
  await row.getByRole("button", { name: `Add key for ${label}` }).click();
  await expect(admin.getByTestId("key-capture-status")).toBeVisible();
  await page.keyboard.press(key);
}

async function removeKey(admin: Locator, actionId: string, label: string, keyLabel: string) {
  const row = admin.getByTestId(`binding-row-${actionId}`);
  await row.getByRole("button", { name: `Remove ${keyLabel} from ${label}` }).click();
}

test("Admin opens before and during a run, traps focus, and blocks shortcuts", async ({ page }) => {
  await page.goto("/");

  const adminButton = page.getByTestId("admin-button");
  await expect(adminButton).toBeVisible();
  await expect(adminButton).toBeEnabled();
  await expect(adminButton).toHaveAttribute("aria-haspopup", "dialog");

  const admin = await openAdmin(page);
  await expect(admin.getByRole("button", { name: "Close" })).toBeFocused();
  await expect(page.locator(".topbar")).toHaveAttribute("inert", "");
  await expect(page.locator(".workspace")).toHaveAttribute("inert", "");
  await expectNoHorizontalOverflow(page);
  expect(await admin.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  const keyBindingsSection = admin.locator("section.admin-key-bindings");
  await expect(keyBindingsSection).toHaveCount(1);
  expect(
    await keyBindingsSection.evaluate((element) => getComputedStyle(element).flexDirection),
  ).toBe("column");
  const moveUpRow = admin.getByTestId("binding-row-moveUp");
  await moveUpRow.scrollIntoViewIfNeeded();
  const moveUpBindings = moveUpRow.locator(".admin-bindings");
  expect(await moveUpBindings.evaluate((element) => getComputedStyle(element).flexDirection)).toBe(
    "row",
  );
  const firstChip = await moveUpBindings
    .getByRole("button", { name: "Remove ↑ from Move up" })
    .boundingBox();
  const addKey = await moveUpBindings
    .getByRole("button", { name: "Add key for Move up" })
    .boundingBox();
  expect(firstChip).not.toBeNull();
  expect(addKey).not.toBeNull();
  expect(
    Math.abs(firstChip!.y + firstChip!.height / 2 - (addKey!.y + addKey!.height / 2)),
  ).toBeLessThan(8);
  expect(addKey!.x).toBeGreaterThan(firstChip!.x);

  await page.keyboard.press("Shift+Tab");
  await expect(admin.getByRole("button", { name: "Add key for Help" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(admin.getByRole("button", { name: "Close" })).toBeFocused();

  await page.keyboard.press("?");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("z");
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toHaveCount(0);
  await expect(page.getByTestId("map-empty")).toBeVisible();
  await expect(admin).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();
  await expect(adminButton).toBeFocused();

  await page.getByRole("button", { name: "New game" }).click();
  const wizard = await advanceNewGameWizardToReview(page, "Admin Run");
  await wizard.getByRole("button", { name: "Start run" }).click();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");

  const runningAdmin = await openAdmin(page);
  await expect(runningAdmin.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("z");
  await page.keyboard.press("5");
  await page.keyboard.press("?");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await expect(page.getByTestId("status-effects")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toHaveCount(0);
  await expect(runningAdmin).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(runningAdmin).toBeHidden();
  await expect(adminButton).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
});

test("Admin captures keys, rejects conflicts, removes bindings, and cancels capture with Escape", async ({
  page,
}) => {
  await startNewRun(page);
  const admin = await openAdmin(page);
  const moveUp = admin.getByTestId("binding-row-moveUp");

  await moveUp.getByRole("button", { name: "Add key for Move up" }).click();
  await expect(admin.getByTestId("key-capture-status")).toContainText(
    "Press a key for Move up. Escape cancels.",
  );

  await page.keyboard.press("i");
  const error = admin.getByRole("alert");
  await expect(error).toBeVisible();
  await expect(error).toContainText("Inventory");
  await expect(moveUp.getByRole("button", { name: "Remove i from Move up" })).toHaveCount(0);
  await expect(admin.getByTestId("key-capture")).toBeVisible();
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");

  await page.keyboard.press("Escape");
  await expect(admin.getByTestId("key-capture")).toHaveCount(0);
  await expect(admin).toBeVisible();
  await expect(admin.getByTestId("key-bindings-status")).toContainText("Key capture cancelled.");

  await moveUp.getByRole("button", { name: "Add key for Move up" }).click();
  await page.keyboard.press("j");
  await expect(moveUp.getByRole("button", { name: "Remove j from Move up" })).toBeVisible();

  await moveUp.getByRole("button", { name: "Add key for Move up" }).click();
  await page.keyboard.press("k");
  await expect(moveUp.getByRole("button", { name: "Remove k from Move up" })).toBeVisible();

  await moveUp.getByRole("button", { name: "Add key for Move up" }).click();
  await page.keyboard.press("8");
  await expect(admin.getByRole("alert")).toContainText("Move up already uses");

  await page.keyboard.press("Tab");
  await expect(moveUp.getByRole("button", { name: "Add key for Move up" })).toBeFocused();
  await expect(moveUp.getByRole("button", { name: "Remove Tab from Move up" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(admin).toBeVisible();
  await expect(admin.getByTestId("key-capture")).toHaveCount(0);

  await removeKey(admin, "moveUp", "Move up", "↑");
  await expect(moveUp.getByRole("button", { name: "Remove ↑ from Move up" })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);

  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();

  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 0");
  await page.keyboard.press("j");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await page.keyboard.press("k");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
});

test("Admin bindings apply immediately to commands and every shortcut label", async ({ page }) => {
  await startNewRun(page);
  const sidebar = page.getByTestId("tabbed-sidebar");
  const helpButton = page.getByTestId("help-button");

  await expect(helpButton).toHaveAccessibleName("Help (?)");
  await expect(helpButton).toHaveAttribute("aria-keyshortcuts", "?");
  await expect(sidebar.getByRole("button", { name: "Interact (a)" })).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "Sneak: off (z)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rest (r)" })).toBeVisible();

  const admin = await openAdmin(page);
  await removeKey(admin, "help", "Help", "?");
  await addKey(page, admin, "help", "Help", "h");
  await removeKey(admin, "wait", "Wait", "5");
  await removeKey(admin, "wait", "Wait", ".");
  await addKey(page, admin, "wait", "Wait", "q");
  await removeKey(admin, "interact", "Interact", "a");
  await addKey(page, admin, "interact", "Interact", "b");
  await removeKey(admin, "sneak", "Sneak", "z");
  await addKey(page, admin, "sneak", "Sneak", "v");
  await removeKey(admin, "rest", "Rest", "r");
  await addKey(page, admin, "rest", "Rest", "g");
  await removeKey(admin, "look", "Look", "l");
  await addKey(page, admin, "look", "Look", "j");

  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();

  await expect(helpButton).toHaveAccessibleName("Help (h)");
  await expect(helpButton).toHaveAttribute("aria-keyshortcuts", "h");
  await expect(sidebar.getByRole("button", { name: "Interact (b)" })).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "Sneak: off (v)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rest (g)" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Actions" }).click();
  const actions = page.getByRole("region", { name: "Available actions" });
  await expect(actions).toContainText("Wait: q");
  await expect(actions).toContainText("Help: h");
  await expect(actions).not.toContainText("Wait: 5 or .");
  await expect(actions.getByRole("button", { name: "Look" })).toContainText("j");
  await page.keyboard.press("Escape");
  await expect(actions).toBeHidden();

  const message = page.getByTestId("site-message");
  await page.keyboard.press("j");
  await expect(message).toContainText("Choose a direction to look.");
  await expect(message).toContainText("j or Escape exits.");
  await expect(message).not.toContainText("l or Escape exits.");
  await page.keyboard.press("j");
  await expect(message).not.toContainText("Choose a direction to look.");

  await page.keyboard.press("h");
  const help = page.getByRole("dialog", { name: "Help & Controls" });
  await expect(help).toBeVisible();
  await expect(help).toContainText("Press h or choose Help");
  await expect(help).toContainText("q spends one turn without resting");
  await expect(help).toContainText("b interacts with what is available");
  await expect(help).toContainText("v toggles sneaking");
  await expect(help).toContainText("g rests at a bed or campfire");
  await expect(help).toContainText("j enters or exits look mode");
  await expect(help).not.toContainText("5 or . spends one turn");
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toHaveCount(0);
  await page.keyboard.press("q");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await page.keyboard.press("5");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
});

test("Admin persists overrides across reload and resets to ADOM defaults", async ({ page }) => {
  await page.goto("/");

  let admin = await openAdmin(page);
  await removeKey(admin, "help", "Help", "?");
  await addKey(page, admin, "help", "Help", "h");
  await removeKey(admin, "moveUp", "Move up", "↑");
  await addKey(page, admin, "moveUp", "Move up", "j");
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();

  await expect(page.getByTestId("help-button")).toHaveAccessibleName("Help (h)");
  const stored = await page.evaluate(() => window.localStorage.getItem("rogueish.keyBindings"));
  expect(stored).not.toBeNull();
  expect(JSON.parse(stored!)).toMatchObject({ moveUp: ["8", "j"], help: ["h"] });

  await page.reload();
  await expect(page.getByTestId("help-button")).toHaveAccessibleName("Help (h)");

  admin = await openAdmin(page);
  await expect(
    admin.getByTestId("binding-row-moveUp").getByRole("button", { name: "Remove j from Move up" }),
  ).toBeVisible();
  await expect(admin.getByRole("button", { name: "Remove ? from Help" })).toHaveCount(0);

  await admin.getByRole("button", { name: "Reset to ADOM defaults" }).click();
  await expect(admin.getByTestId("key-bindings-status")).toContainText(
    "All key bindings reset to ADOM defaults.",
  );
  await expect(
    admin.getByTestId("binding-row-moveUp").getByRole("button", { name: "Remove ↑ from Move up" }),
  ).toBeVisible();
  await expect(
    admin.getByTestId("binding-row-moveUp").getByRole("button", { name: "Remove j from Move up" }),
  ).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Remove ? from Help" })).toBeVisible();
  expect(await page.evaluate(() => window.localStorage.getItem("rogueish.keyBindings"))).toBeNull();

  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();
  await expect(page.getByTestId("help-button")).toHaveAccessibleName("Help (?)");

  await page.keyboard.press("h");
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toHaveCount(0);
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toBeVisible();
});

test("Admin preserves key case, rejects case-sensitive conflicts, and keeps Shift sprint", async ({
  page,
}) => {
  await startNewRun(page);
  let admin = await openAdmin(page);

  const wait = admin.getByTestId("binding-row-wait");
  await removeKey(admin, "wait", "Wait", "5");
  await removeKey(admin, "wait", "Wait", ".");
  await addKey(page, admin, "wait", "Wait", "q");
  await addKey(page, admin, "wait", "Wait", "Shift+Q");
  await expect(wait.getByRole("button", { name: "Remove q from Wait", exact: true })).toBeVisible();
  await expect(wait.getByRole("button", { name: "Remove Q from Wait", exact: true })).toBeVisible();

  const rest = admin.getByTestId("binding-row-rest");
  await rest.getByRole("button", { name: "Add key for Rest" }).click();
  await expect(admin.getByTestId("key-capture-status")).toBeVisible();
  await page.keyboard.press("Shift+R");
  await expect(admin.getByRole("alert")).toContainText("Recipes");
  await expect(admin.getByRole("alert")).toContainText("R");
  await expect(rest.getByRole("button", { name: "Remove r from Rest", exact: true })).toBeVisible();
  await expect(rest.getByRole("button", { name: "Remove R from Rest", exact: true })).toHaveCount(
    0,
  );

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();

  await page.keyboard.press("q");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 1");
  await page.keyboard.press("Shift+Q");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");
  await page.keyboard.press("5");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 2");

  admin = await openAdmin(page);
  await removeKey(admin, "moveRight", "Move right", "→");
  await removeKey(admin, "moveRight", "Move right", "6");
  await addKey(page, admin, "moveRight", "Move right", "h");
  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();

  await page.keyboard.press("Shift+H");
  await expect(page.getByTestId("turn-label")).toHaveText("Turn 3");
  await expect(page.getByTestId("status-effects")).toContainText("Recovering");
});
