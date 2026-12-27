import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  describeFocusViolations,
  describeStateViolations,
  describeTextEntryBoundaryViolations,
  describeViolations,
  runFocusContrastAudit,
  runStateContrastAudit,
  runTextContrastAudit,
  runTextEntryBoundaryAudit,
} from "./contrastAudit";

type AuditCoverage = {
  text?: string[];
  focus?: string[];
  state?: string[];
  stateRules?: string[];
  inputs?: string[];
  minText?: number;
  minFocus?: number;
  minState?: number;
  minInputs?: number;
};

function requireScanned(
  label: string,
  kind: string,
  result: { checked: number; selectors: string[] },
  needles: string[] | undefined,
  minimum: number | undefined,
  problems: string[],
) {
  const expected = minimum ?? 0;

  if (result.checked < expected) {
    problems.push(
      `[${label}] ${kind} audit scanned ${result.checked} probes; expected at least ${expected}`,
    );
  }

  for (const needle of needles ?? []) {
    if (!result.selectors.some((selector) => selector.includes(needle))) {
      problems.push(`[${label}] ${kind} audit did not scan the expected selector ${needle}`);
    }
  }
}

async function expectReadableText(
  page: Page,
  label: string,
  problems: string[],
  coverage: AuditCoverage = {},
) {
  const text = await runTextContrastAudit(page, label);
  const state = await runStateContrastAudit(page, label);
  const focus = await runFocusContrastAudit(page, label);
  const inputs = await runTextEntryBoundaryAudit(page, label);

  if (text.violations.length > 0) {
    problems.push(describeViolations(text.violations));
  }

  if (state.violations.length > 0) {
    problems.push(describeStateViolations(state.violations));
  }

  if (focus.violations.length > 0) {
    problems.push(describeFocusViolations(focus.violations));
  }

  if (inputs.violations.length > 0) {
    problems.push(describeTextEntryBoundaryViolations(inputs.violations));
  }

  if (focus.notFocusVisible > 0) {
    problems.push(
      `[${label}] ${focus.notFocusVisible} of ${focus.checked} focused controls did not match :focus-visible`,
    );
  }

  requireScanned(label, "text", text, coverage.text, coverage.minText ?? 1, problems);
  requireScanned(label, "focus", focus, coverage.focus, coverage.minFocus ?? 1, problems);
  requireScanned(label, "state", state, coverage.state, coverage.minState, problems);
  requireScanned(label, "input-boundary", inputs, coverage.inputs, coverage.minInputs, problems);

  for (const rule of coverage.stateRules ?? []) {
    if (!state.matchedRules.includes(rule)) {
      problems.push(`[${label}] state audit did not match the expected rule ${rule}`);
    }
  }

  return { text, state, focus, inputs };
}

async function waitForSaved(page: Page) {
  // Wait through the autosave debounce so a stale "Saved" from the previous
  // save cannot let a reload race the queued autosave.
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

async function startNewRun(page: Page, name = "Contrast Run", calling = "Hearth Cook") {
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = await advanceNewGameWizardToReview(page, name, calling);
  await dialog.getByRole("button", { name: "Start run" }).click();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("games-button")).toBeEnabled();
}

type SnapshotFixture = {
  game: {
    currentArea: string;
    dialogue: { npcId: string; nodeId: string } | null;
    vendorOpen: string | null;
    character: { hp: number; maxHp: number };
    deathCause: string | null;
  };
  [key: string]: unknown;
};

function actFourSnapshot(): SnapshotFixture {
  return JSON.parse(readFileSync("tests/e2e/act4-snapshot.json", "utf8")) as SnapshotFixture;
}

async function playSnapshot(
  page: Page,
  label: string,
  mutate: (game: SnapshotFixture["game"]) => void = () => undefined,
) {
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  const snapshot = actFourSnapshot();
  mutate(snapshot.game);
  const created = await page.request.post("/v1/games", {
    headers: { "idempotency-key": randomUUID() },
    data: { label, snapshot },
  });
  expect(created.ok(), await created.text()).toBe(true);

  await page.reload();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(1);
  await games.getByRole("button", { name: `Play ${label}` }).click();
}

test("pre-run shell, wizard, and dialog overlays have readable text", async ({ page }) => {
  const problems: string[] = [];
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await expect(page.getByTestId("games-button")).toBeEnabled();

  await expectReadableText(page, "pre-run shell", problems, {
    text: [".status-separator", ".map-empty-title"],
    focus: [".overmap-button", ".tab"],
    state: [".tab"],
    stateRules: [".tab[aria-selected='true']"],
    minState: 1,
  });

  await page.getByTestId("help-button").click();
  await expect(page.getByRole("dialog", { name: "Help & Controls" })).toBeVisible();
  await expectReadableText(page, "Help dialog", problems, {
    text: [".help-section", ".help-key-row"],
    focus: [".overlay", ".overlay-close"],
  });
  await page.keyboard.press("Escape");

  await page.getByTestId("display-button").click();
  await expect(page.getByRole("dialog", { name: "Display settings" })).toBeVisible();
  await expectReadableText(page, "Display dialog", problems, {
    text: [".preference-group", ".preference-option"],
    focus: [".overlay", ".preference-option"],
    state: [".preference-option"],
    stateRules: [".preference-option:has(input:checked)"],
    minState: 2,
  });
  await page.keyboard.press("Escape");

  await page.getByTestId("admin-button").click();
  const admin = page.getByRole("dialog", { name: "Admin" });
  await expect(admin).toBeVisible();
  await expectReadableText(page, "Admin dialog", problems, {
    text: [".admin-group", ".admin-copy"],
    focus: [".overlay", ".admin-add-key", ".overlay-close"],
  });
  await admin
    .getByTestId("binding-row-moveUp")
    .getByRole("button", { name: "Add key for Move up" })
    .click();
  await expect(admin.getByTestId("key-capture-status")).toBeVisible();
  await page.keyboard.press("i");
  await expect(admin.getByRole("alert")).toBeVisible();
  await expectReadableText(page, "Admin capture error", problems, {
    text: [".admin-error", ".admin-capture"],
    focus: [".overlay", ".admin-cancel-capture"],
    state: [".admin-capture"],
    stateRules: [".admin-capture"],
    minState: 1,
  });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(admin).toBeHidden();

  await page.getByTestId("games-button").click();
  const emptyGames = page.getByRole("dialog", { name: "Games" });
  await expect(emptyGames).toBeVisible();
  await expectReadableText(page, "Games with no slots", problems, {
    text: [".games-recovery", ".games-recovery-form"],
    focus: [".overlay", ".games-recovery-form"],
    inputs: ["#recovery-code-input"],
    minInputs: 1,
  });
  await emptyGames.getByRole("button", { name: "Close" }).click();
  await expect(emptyGames).toBeHidden();

  await page.getByRole("button", { name: "New game" }).click();
  const wizard = page.getByRole("dialog", { name: "New game" });
  await expect(wizard).toBeVisible();
  await expectReadableText(page, "New game wizard step 1", problems, {
    text: [".wizard-input", ".wizard-hint"],
    focus: [".overlay", ".wizard-input"],
    inputs: ["#wizard-name"],
    minInputs: 1,
  });

  await wizard.getByRole("textbox", { name: "Character name" }).fill("x".repeat(41));
  await expect(wizard.getByRole("alert")).toBeVisible();
  await expectReadableText(page, "New game wizard name error", problems, {
    text: [".wizard-error", ".wizard-input"],
    focus: [".overlay", ".wizard-input"],
    inputs: ["#wizard-name"],
    minInputs: 1,
  });

  await wizard.getByRole("textbox", { name: "Character name" }).fill("Contrast");
  await wizard.getByRole("button", { name: "Next" }).click();
  await wizard.getByRole("button", { name: "Hearth Cook" }).click();
  await expectReadableText(page, "New game wizard step 2", problems, {
    text: [".calling-card", ".calling-favored"],
    focus: [".overlay", ".calling-card"],
    state: [".calling-card"],
    stateRules: [".calling-card--selected"],
    minState: 1,
  });
  await wizard.getByRole("button", { name: "Next" }).click();
  await expectReadableText(page, "New game wizard step 3", problems, {
    text: [".wizard-ability-row", ".wizard-pool"],
    focus: [".overlay", ".pack-button", ".wizard-ability-row"],
  });
  await wizard.getByRole("button", { name: "Spend remaining" }).click();
  await wizard.getByRole("button", { name: "Next" }).click();
  await expectReadableText(page, "New game wizard step 4", problems, {
    text: [".wizard-review", ".wizard-input"],
    focus: [".overlay", ".wizard-input"],
    inputs: ["#wizard-seed"],
    minInputs: 1,
  });

  await wizard.getByRole("textbox", { name: "World seed (optional)" }).fill("4294967296");
  await expect(wizard.getByRole("alert")).toBeVisible();
  await expectReadableText(page, "New game wizard seed error", problems, {
    text: [".wizard-error", ".wizard-input"],
    focus: [".overlay", ".wizard-input"],
    inputs: ["#wizard-seed"],
    minInputs: 1,
  });

  expect(problems, problems.join("\n\n")).toEqual([]);
});

test("run shell, every sidebar tab, map overlays, and the skill tree have readable text", async ({
  page,
}) => {
  const problems: string[] = [];
  await page.goto("/");
  await startNewRun(page);

  await expectReadableText(page, "run shell", problems, {
    text: [".character-status", ".site-message"],
    focus: [".overmap-button", ".tab", ".map-legend-toggle", ".map-actions-toggle"],
    state: [".tab"],
    stateRules: [".tab[aria-selected='true']"],
    minState: 1,
  });

  await page.keyboard.press("z");
  await expect(page.getByTestId("status-effects")).toBeVisible();
  await expectReadableText(page, "run shell with status effects", problems, {
    text: [".status-effects"],
    focus: [".tab"],
    state: [".tab"],
    stateRules: [".tab[aria-selected='true']"],
    minState: 1,
  });
  await page.keyboard.press("z");

  const tabCoverage: Record<string, AuditCoverage> = {
    Character: {
      text: [".character-sheet", ".skill-list"],
      focus: [".pack-button"],
      state: [".tab"],
      stateRules: [".tab[aria-selected='true']"],
      minState: 1,
    },
    Pack: {
      text: [".pack-panel", ".pack-section"],
      focus: [".pack-button"],
      state: [".tab"],
      stateRules: [".tab[aria-selected='true']"],
      minState: 1,
    },
    Journal: {
      text: [".journal-panel", ".journal-section"],
      focus: [".tab"],
      state: [".tab"],
      stateRules: [".tab[aria-selected='true']"],
      minState: 1,
    },
    Log: {
      text: [".log-panel", ".log-section"],
      focus: [".tab"],
      state: [".tab"],
      stateRules: [".tab[aria-selected='true']"],
      minState: 1,
    },
    Craft: {
      text: [".craft-panel", ".craft-group"],
      focus: [".tab"],
      state: [".tab"],
      stateRules: [".tab[aria-selected='true']"],
      minState: 1,
    },
  };

  for (const tab of ["Character", "Pack", "Journal", "Log", "Craft"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expectReadableText(page, `${tab} sidebar tab`, problems, tabCoverage[tab]);
  }

  await page.getByTestId("legend-toggle").click();
  await expect(page.getByTestId("legend-panel")).toBeVisible();
  await expectReadableText(page, "map legend", problems, {
    text: [".legend-entry", ".legend-label"],
    focus: [".map-legend-toggle", ".map-legend-panel"],
    state: [".map-legend-toggle"],
    stateRules: [".map-legend-toggle[aria-expanded='true']"],
    minState: 1,
  });

  await page.getByTestId("actions-toggle").click();
  await expect(page.getByTestId("actions-panel")).toBeVisible();
  await expectReadableText(page, "actions panel", problems, {
    text: [".actions-hint", ".actions-subtitle"],
    focus: [".map-actions-toggle", ".map-actions-panel"],
    state: [".map-actions-toggle"],
    stateRules: [".map-actions-toggle[aria-expanded='true']"],
    minState: 1,
  });

  await page.getByRole("tab", { name: "Character" }).click();
  await page
    .getByTestId("tabbed-sidebar")
    .getByRole("button", { name: "Open Cooking tree" })
    .click();
  const tree = page.getByRole("dialog", { name: "Cooking" });
  await expect(tree).toBeVisible();
  await expectReadableText(page, "skill tree", problems, {
    text: [".skill-tree-tier", ".skill-node"],
    focus: [".overlay", ".overlay-close"],
  });
  await tree.getByRole("button", { name: "Close" }).click();
  await expect(tree).toBeHidden();

  await page.getByRole("button", { name: "Overmap" }).click();
  const overmap = page.getByRole("dialog", { name: "Overmap" });
  await expect(overmap).toBeVisible();
  await expectReadableText(page, "Overmap", problems, {
    text: [".site-card", ".site-kind"],
    focus: [".overlay", ".overlay-close"],
    state: [".site-card"],
    stateRules: [".site-card--current"],
    minState: 1,
  });
  await page.keyboard.press("Escape");
  await expect(overmap).toBeHidden();

  expect(problems, problems.join("\n\n")).toEqual([]);
});

test("Games, its confirmation dialog, and server errors have readable text", async ({ page }) => {
  const problems: string[] = [];
  await page.goto("/");
  await startNewRun(page, "Contrast One");
  await startNewRun(page, "Contrast Two");
  await waitForSaved(page);

  await page.getByTestId("games-button").click();
  const games = page.getByRole("dialog", { name: "Games" });
  await expect(games).toBeVisible();
  await expect(games.getByTestId("game-slot")).toHaveCount(2);
  await expectReadableText(page, "Games screen", problems, {
    text: [".games-recovery", ".games-card", ".games-slot-state"],
    focus: [".overlay", ".games-recovery-form", ".games-card"],
    state: [".games-card"],
    stateRules: [".games-card--active"],
    minState: 1,
    inputs: ["#recovery-code-input"],
    minInputs: 1,
  });

  await games.getByRole("button", { name: "Delete all player data" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete all player data?" });
  await expect(confirm).toBeVisible();
  await expectReadableText(page, "Games delete confirmation", problems, {
    text: [".overlay-copy", "#delete-player-title"],
    focus: [".overlay"],
  });
  await confirm.getByRole("button", { name: "Cancel" }).click();

  expect(problems, problems.join("\n\n")).toEqual([]);
});

for (const overlay of [
  {
    name: "dialogue",
    label: "Contrast Dialogue",
    mutate: (game: SnapshotFixture["game"]) => {
      game.dialogue = { npcId: "town_neighbor", nodeId: "start" };
      game.vendorOpen = null;
    },
    dialog: /Talk to/,
  },
  {
    name: "vendor",
    label: "Contrast Vendor",
    mutate: (game: SnapshotFixture["game"]) => {
      game.dialogue = null;
      game.vendorOpen = "town_vendor";
    },
    dialog: /Millbrook Supply/,
  },
]) {
  test(`${overlay.name} overlay has readable text`, async ({ page }) => {
    const problems: string[] = [];
    await page.goto("/");
    await playSnapshot(page, overlay.label, overlay.mutate);
    const dialog = page.getByRole("dialog", { name: overlay.dialog });
    await expect(dialog).toBeVisible();
    await expectReadableText(page, `${overlay.name} overlay`, problems, {
      text:
        overlay.name === "dialogue"
          ? [".dialogue-text", ".dialogue-choice"]
          : [".vendor-row", ".vendor-price"],
      focus: [".overlay", overlay.name === "dialogue" ? ".dialogue-choice" : ".pack-button"],
    });
    expect(problems, problems.join("\n\n")).toEqual([]);
  });
}

test("run-end summary has readable text", async ({ page }) => {
  const problems: string[] = [];
  await page.goto("/");
  await playSnapshot(page, "Contrast Ending");

  await expect(page.getByTestId("area-label")).toHaveText("The Resonator");

  await page.getByRole("tab", { name: "Journal" }).click();
  await expectReadableText(page, "completed quest journal", problems, {
    text: [".journal-panel", ".journal-section"],
    focus: [".tab"],
    state: [".journal-quest"],
    stateRules: [".journal-quest--completed"],
    minState: 1,
  });

  await page.keyboard.press("a");
  await expect(page.getByRole("dialog")).toContainText("Hollow Warden");
  await page.getByRole("button", { name: /Bind the Current/ }).click();

  const summary = page.getByRole("dialog", { name: "The Current Bound" });
  await expect(summary).toBeVisible();
  await expectReadableText(page, "run-end summary", problems, {
    text: [".run-end-reason", ".overlay-copy"],
    focus: [".overlay", ".overlay-close"],
  });
  expect(problems, problems.join("\n\n")).toEqual([]);
});

test("save-paused and tail-recovery warnings have readable text", async ({ page }) => {
  const problems: string[] = [];
  await page.goto("/");
  await startNewRun(page, "Contrast Pause");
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
  await expectReadableText(page, "save paused banner", problems, {
    text: [".save-paused", ".save-paused-title"],
    focus: [".save-paused"],
  });

  await page.reload();
  await expect(page.getByRole("dialog", { name: "Recover the unsaved tail?" })).toBeVisible();
  await expectReadableText(page, "tail recovery dialog", problems, {
    text: [".overlay-copy", ".site-card"],
    focus: [".overlay"],
  });

  expect(problems, problems.join("\n\n")).toEqual([]);
});

test("the audit detects injected deficiencies, applies large-text thresholds, and exempts disabled controls", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  await page.evaluate(() => {
    const add = (tag: "button" | "p" | "li", id: string, text: string, style: string) => {
      const element = document.createElement(tag);
      element.id = id;
      element.textContent = text;
      element.style.cssText =
        "position:fixed;left:4px;z-index:9999;margin:0;padding:4px;font-size:16px;" + style;
      document.body.append(element);
      return element;
    };

    add(
      "p",
      "contrast-low-probe",
      "Deliberately low contrast",
      "top:4px;color:#222222;background:#333333;",
    );
    add(
      "p",
      "contrast-large-probe",
      "Large text may use 3:1",
      "top:40px;color:#777777;background:#222222;font-size:24px;",
    );
    const disabled = add(
      "button",
      "contrast-disabled-probe",
      "Disabled control is exempt",
      "top:80px;color:#222222;background:#333333;",
    ) as HTMLButtonElement;
    disabled.disabled = true;
    add(
      "button",
      "contrast-focus-probe",
      "Probe focus button",
      "top:120px;color:#ffffff;background:#000000;border:1px solid #ffffff;",
    );

    const baseline = add(
      "li",
      "contrast-state-baseline",
      "Probe baseline",
      "top:160px;color:#ffffff;background:#0e1720;border:1px solid #223140;",
    );
    baseline.className = "journal-quest";

    const state = add(
      "li",
      "contrast-state-probe",
      "Probe state",
      "top:200px;color:#ffffff;background:#0e1720;border:1px solid #223140;border-top-color:#e6b45d;border-bottom-color:#222222;",
    );
    state.className = "journal-quest journal-quest--completed";

    const entry = document.createElement("input");
    entry.id = "contrast-input-probe";
    entry.type = "text";
    entry.value = "Boundary value";
    entry.setAttribute("aria-label", "Boundary probe");
    entry.tabIndex = -1;
    entry.style.cssText =
      "position:fixed;left:4px;top:240px;z-index:9999;margin:0;padding:4px;font-size:16px;" +
      "color:#ffffff;background:#222222;border:1px solid #222222;";
    document.body.append(entry);

    const style = document.createElement("style");
    style.textContent = "#contrast-focus-probe:focus-visible { outline: 2px solid #222222; }";
    document.head.append(style);
  });

  const text = await runTextContrastAudit(page, "self-check text");
  expect(text.violations.map((violation) => violation.text)).toEqual(["Deliberately low contrast"]);
  expect(text.skipped.disabled).toBeGreaterThanOrEqual(1);

  const state = await runStateContrastAudit(page, "self-check state");
  expect(
    state.violations
      .filter((violation) => violation.text === "Probe state")
      .map((violation) => violation.side),
  ).toEqual(["bottom"]);

  const focus = await runFocusContrastAudit(page, "self-check focus");
  expect(focus.violations.some((violation) => violation.text === "Probe focus button")).toBe(true);

  const boundaries = await runTextEntryBoundaryAudit(page, "self-check boundaries");
  expect(boundaries.violations.some((violation) => violation.text === "Boundary probe")).toBe(true);
});

test("the text scan covers textareas, selects, placeholder opacity, and computed !important colours", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = `
      #contrast-placeholder-probe::placeholder { color: #ffffff; opacity: 0.3; }
      #contrast-important-probe { color: #222222 !important; }
    `;
    document.head.append(style);

    const textarea = document.createElement("textarea");
    textarea.id = "contrast-textarea-probe";
    textarea.value = "Textarea probe value";
    textarea.style.cssText =
      "position:fixed;left:4px;top:4px;z-index:9999;color:#ffffff;background:#000000;" +
      "border:1px solid #55718b;font-size:16px;";
    document.body.append(textarea);

    const select = document.createElement("select");
    select.id = "contrast-select-probe";
    select.style.cssText =
      "position:fixed;left:4px;top:40px;z-index:9999;color:#ffffff;background:#000000;" +
      "border:1px solid #55718b;font-size:16px;";
    select.innerHTML = "<option>Select probe value</option><option>Other</option>";
    document.body.append(select);

    const placeholder = document.createElement("input");
    placeholder.id = "contrast-placeholder-probe";
    placeholder.type = "text";
    placeholder.placeholder = "Placeholder probe";
    placeholder.style.cssText =
      "position:fixed;left:4px;top:80px;z-index:9999;color:#ffffff;background:#000000;" +
      "border:1px solid #55718b;font-size:16px;";
    document.body.append(placeholder);

    const important = document.createElement("p");
    important.id = "contrast-important-probe";
    important.textContent = "Important colour probe";
    important.style.cssText =
      "position:fixed;left:4px;top:120px;z-index:9999;margin:0;padding:4px;color:#ffffff;" +
      "background:#333333;font-size:16px;";
    document.body.append(important);
  });

  const text = await runTextContrastAudit(page, "self-check text coverage");
  const texts = text.violations.map((violation) => violation.text);

  expect(texts).toContain("Placeholder probe");
  expect(texts).toContain("Important colour probe");
  expect(
    text.selectors.some((selector) => selector.includes("textarea#contrast-textarea-probe")),
  ).toBe(true);
  expect(text.selectors.some((selector) => selector.includes("select#contrast-select-probe"))).toBe(
    true,
  );

  const placeholderViolation = text.violations.find(
    (violation) => violation.text === "Placeholder probe",
  );
  expect(placeholderViolation?.kind).toBe("placeholder");
  expect(placeholderViolation?.required).toBe(4.5);
});
