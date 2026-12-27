import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { closeTabIdentityChannel } from "../../src/platform/identity";
import { clearLocalGame, clearLocalSyncCache } from "../../src/platform/localSave";
import { buildApp, createServerApi } from "./serverApi";
import { completeNewGameWizard } from "./newGameWizardHelpers";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: () => (
    <canvas role="img" aria-label="Map viewport" data-testid="game-canvas">
      Map viewport
    </canvas>
  ),
}));

const LOOK_PROMPT =
  "Choose a direction to look. Press the same direction again to look one square farther; l or Escape exits.";

const apps: Array<ReturnType<typeof buildApp>> = [];

beforeEach(async () => {
  await clearLocalGame();
  await clearLocalSyncCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
  closeTabIdentityChannel();
});

afterEach(async () => {
  cleanup();
  closeTabIdentityChannel();
  for (const app of apps.splice(0)) {
    await app.close();
  }
  await clearLocalGame();
  await clearLocalSyncCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function startRun() {
  render(<App createSeed={() => 12345} sync={false} />);
  await completeNewGameWizard({ name: "Tester" });
}

function message() {
  return screen.getByTestId("site-message");
}

async function enterLookFromActions() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Actions" }));
  const panel = screen.getByRole("region", { name: "Available actions" });
  await user.click(within(panel).getByRole("button", { name: "Look" }));
  return { user, panel };
}

describe("App look mode", () => {
  it("enters look mode with l and shows the prompt without advancing the turn", async () => {
    await startRun();

    fireEvent.keyDown(window, { key: "l" });

    expect(message()).toHaveTextContent("Look");
    expect(message()).toHaveTextContent(LOOK_PROMPT);
    expect(message()).not.toHaveTextContent("You stand on the");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    fireEvent.keyDown(window, { key: "l" });

    expect(message()).toHaveTextContent("You stand on the path in Millbrook.");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
  });

  it("moves from one square to two, stays at two, and resets with a new direction", async () => {
    await startRun();
    fireEvent.keyDown(window, { key: "l" });

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 2 squares away:");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 2 squares away:");
    expect(message()).not.toHaveTextContent("East, 1 square away");

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(message()).toHaveTextContent("South, 1 square away:");
    expect(message()).not.toHaveTextContent("South, 2 squares away");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
  });

  it("looks with Shift + direction instead of sprinting", async () => {
    await startRun();
    fireEvent.keyDown(window, { key: "l" });

    fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });

    expect(message()).toHaveTextContent("East, 1 square away:");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    expect(screen.queryByTestId("status-effects")).not.toBeInTheDocument();
  });

  it("ignores modified directions and unbound keys without leaving look mode", async () => {
    await startRun();
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });

    fireEvent.keyDown(window, { key: "ArrowDown", metaKey: true });
    fireEvent.keyDown(window, { key: "ArrowDown", ctrlKey: true });
    fireEvent.keyDown(window, { key: "ArrowDown", altKey: true });
    fireEvent.keyDown(window, { key: "ArrowDown", shiftKey: true, ctrlKey: true });
    fireEvent.keyDown(window, { key: "q" });
    fireEvent.keyDown(window, { key: "l", ctrlKey: true });

    expect(message()).toHaveTextContent("East, 1 square away:");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(message()).toHaveTextContent("South, 1 square away:");
  });

  it("exits look with l or Escape and then allows movement", async () => {
    await startRun();
    const messageLine = message();

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(messageLine).toHaveTextContent("East, 1 square away:");

    fireEvent.keyDown(window, { key: "l" });
    expect(messageLine).toHaveTextContent("You stand on the path in Millbrook.");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(messageLine).toHaveTextContent("East, 1 square away:");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(messageLine).toHaveTextContent("You stand on the");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");
  });

  it("exits look before closing an open Legend or Actions panel", async () => {
    const user = userEvent.setup();
    await startRun();

    await user.click(screen.getByRole("button", { name: "Legend" }));
    const legend = screen.getByRole("region", { name: "Characters on screen" });
    fireEvent.keyDown(window, { key: "l" });
    expect(message()).toHaveTextContent("Look");
    expect(message()).toHaveTextContent(LOOK_PROMPT);
    expect(legend).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(message()).toHaveTextContent("You stand on the");
    expect(legend).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Characters on screen" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const panel = screen.getByRole("region", { name: "Available actions" });
    await user.click(within(panel).getByRole("button", { name: "Look" }));
    expect(message()).toHaveTextContent(LOOK_PROMPT);
    expect(panel).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(message()).toHaveTextContent("South, 1 square away:");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(message()).toHaveTextContent("You stand on the");
    expect(panel).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Available actions" })).not.toBeInTheDocument();
  });

  it("clears look when opening the Legend or Actions panel", async () => {
    const user = userEvent.setup();
    await startRun();
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    await user.click(screen.getByRole("button", { name: "Legend" }));
    expect(screen.getByRole("region", { name: "Characters on screen" })).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");

    fireEvent.keyDown(window, { key: "l" });
    expect(message()).toHaveTextContent(LOOK_PROMPT);

    await user.click(screen.getByRole("button", { name: "Actions" }));
    expect(screen.getByRole("region", { name: "Available actions" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Characters on screen" })).not.toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");
  });

  it("toggles look from the Look action in the open Actions panel", async () => {
    await startRun();
    const { user, panel } = await enterLookFromActions();
    const look = within(panel).getByRole("button", { name: "Look" });

    expect(message()).toHaveTextContent(LOOK_PROMPT);
    expect(panel).toBeInTheDocument();

    await user.click(look);

    expect(message()).toHaveTextContent("You stand on the path in Millbrook.");
    expect(panel).toBeInTheDocument();
  });

  it("clears look when opening Help and ignores l while Help is open", async () => {
    const user = userEvent.setup();
    await startRun();
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    await user.click(screen.getByRole("button", { name: "Help (?)" }));
    const dialog = screen.getByRole("dialog", { name: "Help & Controls" });
    expect(dialog).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");

    fireEvent.keyDown(window, { key: "l" });

    expect(message()).toHaveTextContent("You stand on the");
    expect(within(message()).queryByText("Look")).not.toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
  });

  it("clears look when opening Display, Overmap, a sidebar tab, or a skill tree", async () => {
    const user = userEvent.setup();
    await startRun();

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await user.click(screen.getByRole("button", { name: "Display" }));
    expect(screen.getByRole("dialog", { name: "Display settings" })).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");
    await user.keyboard("{Escape}");

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await user.click(screen.getByRole("button", { name: "Overmap" }));
    expect(screen.getByRole("dialog", { name: "Overmap" })).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");
    await user.keyboard("{Escape}");

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await user.click(screen.getByRole("tab", { name: "Pack" }));
    expect(screen.getByRole("tab", { name: "Pack" })).toHaveAttribute("aria-selected", "true");
    expect(message()).toHaveTextContent("You stand on the");

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await user.click(screen.getAllByRole("button", { name: /^Open .* tree$/ })[0]!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");
  });

  it("clears look when saving now or opening Games", async () => {
    const user = userEvent.setup();
    const app = buildApp({ dbPath: ":memory:" });
    apps.push(app);
    render(<App createSeed={() => 12345} api={createServerApi(app)} />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "New game", hidden: true })).toBeEnabled(),
    );
    await completeNewGameWizard({ name: "Tester" });
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    await waitFor(() => expect(screen.getByTestId("sync-status")).toHaveTextContent("Saved"));

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    await user.click(screen.getByTestId("save-now"));
    expect(message()).toHaveTextContent("You stand on the");
    await waitFor(() => expect(screen.getByTestId("games-button")).toBeEnabled());

    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    await user.click(screen.getByTestId("games-button"));
    expect(await screen.findByRole("dialog", { name: "Games" })).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");
  });

  it("exits look to pick up with comma", async () => {
    await startRun();

    for (let step = 0; step < 4; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowUp" });
    }
    expect(message()).toHaveTextContent("Underfoot: Grandmother's notes.");

    fireEvent.keyDown(window, { key: "l" });
    expect(message()).toHaveTextContent(LOOK_PROMPT);
    fireEvent.keyDown(window, { key: "," });

    expect(message()).toHaveTextContent("You stand on the floor in Your home.");
    expect(message()).not.toHaveTextContent("Underfoot");
  });

  it("exits look to interact with a", async () => {
    await startRun();
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "ArrowRight" });

    fireEvent.keyDown(window, { key: "l" });
    expect(message()).toHaveTextContent(LOOK_PROMPT);
    fireEvent.keyDown(window, { key: "a" });

    expect(await screen.findByRole("dialog", { name: /Talk to/ })).toBeInTheDocument();
    expect(message()).toHaveTextContent("You stand on the");
  });

  it("exits look to toggle sneaking with z", async () => {
    await startRun();
    fireEvent.keyDown(window, { key: "l" });
    expect(message()).toHaveTextContent(LOOK_PROMPT);

    fireEvent.keyDown(window, { key: "z" });

    expect(message()).toHaveTextContent("You stand on the path in Millbrook.");
    const sidebar = screen.getByTestId("tabbed-sidebar");
    expect(within(sidebar).getByRole("button", { name: "Sneak: on (z)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("looks with numpad movement and ignores keys that are no longer movement defaults", async () => {
    await startRun();
    fireEvent.keyDown(window, { key: "l" });

    fireEvent.keyDown(window, { key: "8" });
    expect(message()).toHaveTextContent("North, 1 square away:");

    fireEvent.keyDown(window, { key: "6" });
    expect(message()).toHaveTextContent("East, 1 square away:");

    for (const key of ["s", "k", "j", "h", "y", "b", "n"]) {
      fireEvent.keyDown(window, { key });
    }

    expect(message()).toHaveTextContent("East, 1 square away:");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
  });
});
