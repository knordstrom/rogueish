import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { KEY_BINDINGS_STORAGE_KEY } from "../../src/platform/keyBindings";
import { completeNewGameWizard } from "./newGameWizardHelpers";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: () => (
    <canvas role="img" aria-label="Map viewport" data-testid="game-canvas">
      Map viewport
    </canvas>
  ),
}));

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

async function startRun() {
  render(<App createSeed={() => 12345} sync={false} />);
  await completeNewGameWizard({ name: "Tester" });
}

async function openAdmin(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByTestId("admin-button"));
  return screen.getByRole("dialog", { name: "Admin" });
}

function row(admin: HTMLElement, action: string): HTMLElement {
  return within(admin).getByTestId(`binding-row-${action}`);
}

async function remap(
  user: ReturnType<typeof userEvent.setup>,
  admin: HTMLElement,
  action: string,
  label: string,
  fromKey: string,
  toKey: string,
) {
  const actionRow = row(admin, action);
  await user.click(
    within(actionRow).getByRole("button", { name: `Remove ${fromKey} from ${label}` }),
  );
  await user.click(within(actionRow).getByRole("button", { name: `Add key for ${label}` }));
  fireEvent.keyDown(window, { key: toKey });
}

describe("App Admin key bindings", () => {
  it("opens before and during a run, isolates the modal, blocks shortcuts, and restores focus", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    const adminButton = screen.getByTestId("admin-button");
    expect(adminButton).toHaveAccessibleName("Admin");
    expect(adminButton).toBeEnabled();
    expect(adminButton).toHaveAttribute("aria-haspopup", "dialog");

    await user.click(adminButton);

    let admin = screen.getByRole("dialog", { name: "Admin" });
    expect(within(admin).getByRole("button", { name: "Close" })).toHaveFocus();
    expect(document.querySelector(".topbar")).toHaveAttribute("inert");
    expect(document.querySelector(".workspace")).toHaveAttribute("inert");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "?" });
    fireEvent.keyDown(window, { key: "z" });

    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByTestId("map-empty")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Admin" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Admin" })).not.toBeInTheDocument();
    expect(adminButton).toHaveFocus();

    await completeNewGameWizard({ name: "Tester" });
    await user.click(adminButton);
    admin = screen.getByRole("dialog", { name: "Admin" });
    expect(within(admin).getByRole("button", { name: "Close" })).toHaveFocus();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "z" });
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "5" });
    fireEvent.keyDown(window, { key: "?" });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    expect(screen.queryByTestId("status-effects")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Admin" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Admin" })).not.toBeInTheDocument();
    expect(adminButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
  });

  it("adds and removes bindings, rejects conflicts and duplicates, and cancels capture with Escape", async () => {
    const user = userEvent.setup();
    await startRun();

    const admin = await openAdmin(user);
    const moveUp = row(admin, "moveUp");

    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    expect(within(admin).getByTestId("key-capture-status")).toHaveTextContent(
      "Press a key for Move up. Escape cancels.",
    );

    fireEvent.keyDown(window, { key: "i" });
    expect(within(admin).getByRole("alert")).toHaveTextContent("Inventory");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    expect(within(moveUp).queryByRole("button", { name: "Remove i from Move up" })).toBeNull();
    expect(within(admin).getByTestId("key-capture")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "j" });
    expect(
      within(moveUp).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();

    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    fireEvent.keyDown(window, { key: "k" });
    expect(
      within(moveUp).getByRole("button", { name: "Remove k from Move up" }),
    ).toBeInTheDocument();

    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    fireEvent.keyDown(window, { key: "8" });
    expect(within(admin).getByRole("alert")).toHaveTextContent("Move up already uses");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Admin" })).toBeInTheDocument();
    expect(within(admin).queryByTestId("key-capture")).not.toBeInTheDocument();

    await user.click(within(moveUp).getByRole("button", { name: "Remove ↑ from Move up" }));
    expect(within(moveUp).queryByRole("button", { name: "Remove ↑ from Move up" })).toBeNull();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Admin" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    fireEvent.keyDown(window, { key: "j" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    fireEvent.keyDown(window, { key: "k" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");
  });

  it("preserves key case and applies changed bindings immediately", async () => {
    const user = userEvent.setup();
    await startRun();

    const admin = await openAdmin(user);
    const wait = row(admin, "wait");

    await user.click(within(wait).getByRole("button", { name: "Remove 5 from Wait" }));
    await user.click(within(wait).getByRole("button", { name: "Remove . from Wait" }));
    await user.click(within(wait).getByRole("button", { name: "Add key for Wait" }));
    fireEvent.keyDown(window, { key: "q" });
    await user.click(within(wait).getByRole("button", { name: "Add key for Wait" }));
    fireEvent.keyDown(window, { key: "Q", shiftKey: true });

    expect(within(wait).getByRole("button", { name: "Remove q from Wait" })).toBeInTheDocument();
    expect(within(wait).getByRole("button", { name: "Remove Q from Wait" })).toBeInTheDocument();

    const rest = row(admin, "rest");
    await user.click(within(rest).getByRole("button", { name: "Add key for Rest" }));
    fireEvent.keyDown(window, { key: "R", shiftKey: true });
    expect(within(admin).getByRole("alert")).toHaveTextContent("Recipes");
    expect(within(rest).getByRole("button", { name: "Remove r from Rest" })).toBeInTheDocument();
    expect(within(rest).queryByRole("button", { name: "Remove R from Rest" })).toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Admin" })).not.toBeInTheDocument();

    const turn = screen.getByTestId("turn-label");
    fireEvent.keyDown(window, { key: "q" });
    expect(turn).toHaveTextContent("Turn 1");
    fireEvent.keyDown(window, { key: "Q", shiftKey: true });
    expect(turn).toHaveTextContent("Turn 2");
    fireEvent.keyDown(window, { key: "5" });
    expect(turn).toHaveTextContent("Turn 2");

    fireEvent.keyDown(window, { key: "R" });
    expect(screen.getByRole("tab", { name: "Craft" })).toHaveAttribute("aria-selected", "true");
  });

  it("updates top bar, actions, character, status, look, and Help labels when bindings change", async () => {
    const user = userEvent.setup();
    await startRun();

    const sidebar = screen.getByTestId("tabbed-sidebar");
    expect(screen.getByRole("button", { name: "Help (?)" })).toHaveAttribute(
      "aria-keyshortcuts",
      "?",
    );
    expect(within(sidebar).getByRole("button", { name: "Interact (a)" })).toBeInTheDocument();
    expect(within(sidebar).getByRole("button", { name: "Sneak: off (z)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeInTheDocument();

    const admin = await openAdmin(user);
    await remap(user, admin, "help", "Help", "?", "h");
    await remap(user, admin, "wait", "Wait", "5", "q");
    await user.click(
      within(row(admin, "wait")).getByRole("button", { name: "Remove . from Wait" }),
    );
    await remap(user, admin, "interact", "Interact", "a", "b");
    await remap(user, admin, "sneak", "Sneak", "z", "v");
    await remap(user, admin, "rest", "Rest", "r", "g");
    await remap(user, admin, "look", "Look", "l", "j");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Admin" })).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Help (h)" })).toHaveAttribute(
      "aria-keyshortcuts",
      "h",
    );
    expect(within(sidebar).getByRole("button", { name: "Interact (b)" })).toBeInTheDocument();
    expect(within(sidebar).queryByRole("button", { name: "Interact (a)" })).toBeNull();
    expect(within(sidebar).getByRole("button", { name: "Sneak: off (v)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rest (g)" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const actions = screen.getByRole("region", { name: "Available actions" });
    expect(actions).toHaveTextContent("Wait: q");
    expect(actions).toHaveTextContent("Pick up: , or ;");
    expect(actions).toHaveTextContent("Help: h");
    expect(actions).toHaveTextContent("Recipes: R");
    expect(within(actions).getByRole("button", { name: "Look" })).toHaveTextContent("j");
    expect(actions).not.toHaveTextContent("Wait: 5 or .");
    await user.click(screen.getByRole("button", { name: "Actions" }));

    fireEvent.keyDown(window, { key: "j" });
    const message = screen.getByTestId("site-message");
    expect(message).toHaveTextContent("Choose a direction to look.");
    expect(message).toHaveTextContent("j or Escape exits.");
    expect(message).not.toHaveTextContent("l or Escape exits.");
    fireEvent.keyDown(window, { key: "j" });
    expect(screen.getByTestId("site-message")).not.toHaveTextContent("Choose a direction to look.");

    fireEvent.keyDown(window, { key: "h" });
    const help = screen.getByRole("dialog", { name: "Help & Controls" });
    expect(help).toHaveAccessibleDescription(/Press h or choose Help/);
    expect(help).toHaveTextContent("q spends one turn without resting");
    expect(help).toHaveTextContent("b interacts with what is available");
    expect(help).toHaveTextContent("v toggles sneaking");
    expect(help).toHaveTextContent("g rests at a bed or campfire");
    expect(help).toHaveTextContent("j enters or exits look mode");
    expect(help).not.toHaveTextContent("5 or . spends one turn");
    await user.keyboard("{Escape}");

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "q" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    fireEvent.keyDown(window, { key: "5" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
  });

  it("persists only overrides across a reload and resets to ADOM defaults", async () => {
    const user = userEvent.setup();
    const view = render(<App createSeed={() => 12345} sync={false} />);

    const admin = await openAdmin(user);
    const moveUp = row(admin, "moveUp");
    await user.click(within(moveUp).getByRole("button", { name: "Remove ↑ from Move up" }));
    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    fireEvent.keyDown(window, { key: "j" });

    const help = row(admin, "help");
    await user.click(within(help).getByRole("button", { name: "Remove ? from Help" }));
    await user.click(within(help).getByRole("button", { name: "Add key for Help" }));
    fireEvent.keyDown(window, { key: "h" });

    expect(JSON.parse(window.localStorage.getItem(KEY_BINDINGS_STORAGE_KEY)!)).toEqual({
      moveUp: ["8", "j"],
      help: ["h"],
    });
    expect(window.localStorage.length).toBe(1);

    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Help (h)" })).toBeInTheDocument();

    view.unmount();
    render(<App createSeed={() => 12345} sync={false} />);

    expect(screen.getByRole("button", { name: "Help (h)" })).toBeInTheDocument();
    const reopened = await openAdmin(user);
    const persistedMoveUp = row(reopened, "moveUp");
    expect(
      within(persistedMoveUp).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();
    expect(
      within(persistedMoveUp).queryByRole("button", { name: "Remove ↑ from Move up" }),
    ).toBeNull();

    await user.click(within(reopened).getByRole("button", { name: "Reset to ADOM defaults" }));
    expect(window.localStorage.getItem(KEY_BINDINGS_STORAGE_KEY)).toBeNull();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Help (?)" })).toBeInTheDocument();
    const defaultAdmin = await openAdmin(user);
    expect(
      within(row(defaultAdmin, "moveUp")).getByRole("button", { name: "Remove ↑ from Move up" }),
    ).toBeInTheDocument();
    expect(
      within(row(defaultAdmin, "moveUp")).queryByRole("button", { name: "Remove j from Move up" }),
    ).toBeNull();
  });

  it("lets an exact shifted-key action win over the movement fallback in look mode", async () => {
    const user = userEvent.setup();
    await startRun();

    const admin = await openAdmin(user);
    const moveUp = row(admin, "moveUp");
    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    fireEvent.keyDown(window, { key: "j" });

    const wait = row(admin, "wait");
    await user.click(within(wait).getByRole("button", { name: "Remove 5 from Wait" }));
    await user.click(within(wait).getByRole("button", { name: "Remove . from Wait" }));
    await user.click(within(wait).getByRole("button", { name: "Add key for Wait" }));
    fireEvent.keyDown(window, { key: "J", shiftKey: true });

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Admin" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "l" });
    expect(screen.getByTestId("site-message")).toHaveTextContent("Choose a direction to look.");

    fireEvent.keyDown(window, { key: "J", shiftKey: true });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(screen.getByTestId("site-message")).not.toHaveTextContent("Choose a direction to look.");
  });

  it("keeps Shift sprint and look mode working with remapped movement keys", async () => {
    const user = userEvent.setup();
    await startRun();

    const admin = await openAdmin(user);
    await remap(user, admin, "look", "Look", "l", "j");
    await remap(user, admin, "moveRight", "Move right", "→", "h");
    const moveRight = row(admin, "moveRight");
    await user.click(within(moveRight).getByRole("button", { name: "Remove 6 from Move right" }));
    const moveUp = row(admin, "moveUp");
    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    fireEvent.keyDown(window, { key: "k" });

    await user.keyboard("{Escape}");

    fireEvent.keyDown(window, { key: "H", shiftKey: true });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(screen.getByTestId("status-effects")).toHaveTextContent("Recovering");

    fireEvent.keyDown(window, { key: "j" });
    expect(screen.getByTestId("site-message")).toHaveTextContent("Choose a direction to look.");
    fireEvent.keyDown(window, { key: "k" });
    expect(screen.getByTestId("site-message")).toHaveTextContent("square away");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    fireEvent.keyDown(window, { key: "j" });
    expect(screen.getByTestId("site-message")).not.toHaveTextContent("Choose a direction to look.");
  });
});
