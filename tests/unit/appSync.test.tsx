import "fake-indexeddb/auto";
import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { SaveApiError } from "../../src/platform/api";
import type { RemoteApi } from "../../src/platform/api";
import {
  closeTabIdentityChannel,
  loadPlayerKey,
  storeActiveSlotId,
  storePlayerKey,
} from "../../src/platform/identity";
import { clearLocalGame, clearLocalSyncCache, loadLocalTail } from "../../src/platform/localSave";
import { createSave } from "../../src/platform/saveFormat";
import { createGame } from "../../src/engine/game";
import { makeMonster } from "./combatUtils";
import { buildApp, createServerApi } from "./serverApi";
import { completeNewGameWizard } from "./newGameWizardHelpers";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: () => (
    <canvas role="img" aria-label="Map viewport" data-testid="game-canvas">
      Map viewport
    </canvas>
  ),
}));

const apps: Array<ReturnType<typeof buildApp>> = [];

function setupServer(): {
  app: ReturnType<typeof buildApp>;
  api: RemoteApi;
} {
  const app = buildApp({ dbPath: ":memory:" });
  apps.push(app);
  return { app, api: createServerApi(app) };
}

async function renderConnected(api: RemoteApi) {
  const result = render(<App createSeed={() => 12345} api={api} />);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "New game", hidden: true })).toBeEnabled(),
  );
  return result;
}

async function createRun() {
  await completeNewGameWizard({ name: "Run 1" });
  await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
  await waitFor(() => expect(screen.getByTestId("games-button")).toBeEnabled());
}

async function waitForSaved() {
  await waitFor(() => expect(screen.getByTestId("sync-status")).toHaveTextContent("Saved"));
}

beforeEach(async () => {
  await clearLocalGame();
  await clearLocalSyncCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
  closeTabIdentityChannel();
  Reflect.deleteProperty(navigator, "clipboard");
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
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("App save service", () => {
  it("creates a server slot only after the wizard is confirmed, using the character name", async () => {
    const { api } = setupServer();

    await renderConnected(api);
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    await screen.findByRole("dialog", { name: "New game" });
    expect((await api.getGames()).slots).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "New game" })).not.toBeInTheDocument();
    expect((await api.getGames()).slots).toEqual([]);

    await completeNewGameWizard({ name: "Mira" });
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));

    const created = await api.getGames();
    expect(created.slots).toHaveLength(1);
    expect(created.slots[0]).toMatchObject({
      label: "Mira",
      characterName: "Mira",
      calling: "scholar",
      classRank: 1,
      classStage: 1,
      level: 1,
      act: 1,
    });
  });

  it("creates a server-backed run with an explicit world seed and stores it in the save", async () => {
    const { api } = setupServer();

    await renderConnected(api);
    await completeNewGameWizard({ name: "Seeded", seed: "4294967295" });
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));

    const created = await api.getGames();
    expect(created.slots).toHaveLength(1);
    expect(created.slots[0]).toMatchObject({
      label: "Seeded",
      characterName: "Seeded",
      seed: 4294967295,
    });
    expect(screen.getByTestId("seed-label")).toHaveTextContent("4294967295");

    const loaded = await api.loadGame(created.slots[0]!.id);
    expect(loaded.slot.seed).toBe(4294967295);
    expect((loaded.snapshot.game as { seed: number }).seed).toBe(4294967295);
  });

  it("saves player actions on the server and restores them into the Log tab", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    const first = await renderConnected(api);
    await createRun();
    await waitForSaved();

    fireEvent.keyDown(window, { key: "5" });
    await waitFor(() => expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1"));

    const slot = (await api.getGames()).slots[0]!;
    await waitFor(async () => {
      const loaded = await api.loadGame(slot.id);
      expect((loaded.snapshot.game as { playLog: unknown }).playLog).toContainEqual({
        turn: 1,
        message: "Wait",
      });
    });

    first.unmount();
    await renderConnected(api);
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    await user.click(screen.getByRole("tab", { name: "Log" }));
    expect(screen.getByTestId("play-log")).toHaveTextContent("Wait");
    expect(screen.getByTestId("event-log")).toHaveTextContent("You stand in the backyard.");
  });

  it("isolates the Games dialog while the wizard is open and restores it on cancel", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    await renderConnected(api);
    await createRun();
    await waitForSaved();

    const topbar = screen.getByRole("banner");
    await user.click(screen.getByTestId("games-button"));
    const games = screen.getByRole("dialog", { name: "Games" });
    expect(topbar).toHaveAttribute("inert");
    expect(topbar).toHaveAttribute("aria-hidden", "true");

    const newGameButton = within(games).getByRole("button", { name: "New game" });
    await user.click(newGameButton);
    const wizard = await screen.findByRole("dialog", { name: "New game" });

    expect(games).toHaveAttribute("inert");
    expect(games).toHaveAttribute("aria-hidden", "true");
    expect(wizard).not.toHaveAttribute("aria-hidden");

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New game" })).not.toBeInTheDocument(),
    );
    expect(games).not.toHaveAttribute("inert");
    expect(games).not.toHaveAttribute("aria-hidden");
    expect(newGameButton).toHaveFocus();
    expect(topbar).toHaveAttribute("inert");
    expect(topbar).toHaveAttribute("aria-hidden", "true");

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument(),
    );
    expect(topbar).not.toHaveAttribute("inert");
    expect(topbar).not.toHaveAttribute("aria-hidden");
    expect(screen.getByTestId("games-button")).toHaveFocus();
  });

  it("creates a server run, saves on demand, copies the code, and parks, plays, and deletes it", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    await renderConnected(api);
    await createRun();
    await waitForSaved();

    await user.click(screen.getByTestId("save-now"));
    await waitFor(() => expect(screen.getByTestId("games-button")).toBeEnabled());
    await user.click(screen.getByTestId("games-button"));

    const dialog = screen.getByRole("dialog", { name: "Games" });
    const key = within(dialog).getByTestId("player-key").textContent ?? "";
    expect(
      within(dialog).getByText("Scholar · Novice stage 1 · Level 1 · Act 1"),
    ).toBeInTheDocument();
    expect(key.length).toBeGreaterThan(32);
    expect(within(dialog).getAllByTestId("game-slot")).toHaveLength(1);
    expect(
      within(dialog).getByText("Revision 2 · Last played", { exact: false }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Use code" })).toBeDisabled();

    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    await user.click(within(dialog).getByRole("button", { name: "Copy recovery code" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(key));
    expect(within(dialog).getByText("Copied")).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error("clipboard unavailable"));
    await user.click(within(dialog).getByRole("button", { name: "Copy recovery code" }));
    await waitFor(() =>
      expect(within(dialog).getByText(/Clipboard unavailable/)).toBeInTheDocument(),
    );

    await user.click(within(dialog).getByRole("button", { name: "Park Run 1" }));
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("No run"));
    expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Play Run 1" })).toBeEnabled());

    await user.click(screen.getByRole("button", { name: "Play Run 1" }));
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument();

    await user.click(screen.getByTestId("games-button"));
    const secondDialog = screen.getByRole("dialog", { name: "Games" });
    await user.click(within(secondDialog).getByRole("button", { name: "Delete Run 1" }));
    await waitFor(() => expect(screen.getByText(/No saved runs yet/)).toBeInTheDocument());
    expect(screen.getByTestId("area-label")).toHaveTextContent("No run");
  });

  it("deletes all player data from the danger zone and continues with a fresh identity", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    await renderConnected(api);
    await createRun();
    await waitForSaved();
    await user.click(screen.getByTestId("games-button"));

    const games = screen.getByRole("dialog", { name: "Games" });
    const oldKey = within(games).getByTestId("player-key").textContent ?? "";
    expect(loadPlayerKey()).toBe(oldKey);
    expect(within(games).getAllByTestId("game-slot")).toHaveLength(1);

    await user.click(within(games).getByRole("button", { name: "Delete all player data" }));
    const confirm = screen.getByRole("dialog", { name: "Delete all player data?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete all data permanently" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "All player data deleted" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("status")).toHaveTextContent(/old recovery code is invalid/i);
    expect(within(games).queryByTestId("game-slot")).not.toBeInTheDocument();
    expect(loadPlayerKey()).toBeNull();
    await expect(api.getGames()).rejects.toMatchObject({ statusCode: 401 });
    await expect(api.createSession(oldKey)).rejects.toMatchObject({
      statusCode: 401,
      code: "unknown_player",
    });

    await user.click(screen.getByRole("button", { name: "Continue with a new identity" }));

    await waitFor(() => expect(screen.getByText(/No saved runs yet/)).toBeInTheDocument());
    const newKey = loadPlayerKey();
    expect(newKey).not.toBeNull();
    expect(newKey).not.toBe(oldKey);
    const freshDialog = screen.getByRole("dialog", { name: "Games" });
    expect(within(freshDialog).getByTestId("player-key")).toHaveTextContent(newKey!);
    expect(
      screen.queryByRole("heading", { name: "All player data deleted" }),
    ).not.toBeInTheDocument();
    expect((await api.getGames()).slots).toEqual([]);
    await expect(api.createSession(oldKey)).rejects.toMatchObject({
      statusCode: 401,
      code: "unknown_player",
    });
  });

  it("cancels deleting all player data and leaves the player and run intact", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    await renderConnected(api);
    await createRun();
    await waitForSaved();
    await user.click(screen.getByTestId("games-button"));

    const games = screen.getByRole("dialog", { name: "Games" });
    const key = within(games).getByTestId("player-key").textContent ?? "";
    await user.click(within(games).getByRole("button", { name: "Delete all player data" }));
    const confirm = screen.getByRole("dialog", { name: "Delete all player data?" });
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByRole("dialog", { name: "Delete all player data?" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument();
    expect(within(games).getByTestId("player-key")).toHaveTextContent(key);
    expect(within(games).getAllByTestId("game-slot")).toHaveLength(1);
    expect(loadPlayerKey()).toBe(key);
    expect((await api.getGames()).slots).toHaveLength(1);
  });

  it("shows a delete-all error, keeps the player, and allows a retry", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();
    const originalDeletePlayer = api.deletePlayer;
    api.deletePlayer = async () => {
      throw new SaveApiError(401, "unauthenticated", "The session has expired or is invalid.");
    };

    await renderConnected(api);
    await createRun();
    await waitForSaved();
    await user.click(screen.getByTestId("games-button"));

    const games = screen.getByRole("dialog", { name: "Games" });
    const key = within(games).getByTestId("player-key").textContent ?? "";
    await user.click(within(games).getByRole("button", { name: "Delete all player data" }));
    const confirm = screen.getByRole("dialog", { name: "Delete all player data?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete all data permanently" }));

    await waitFor(() =>
      expect(within(confirm).getByRole("alert")).toHaveTextContent(
        "Your data was not deleted. You can try again.",
      ),
    );
    expect(screen.getByRole("dialog", { name: "Delete all player data?" })).toBeInTheDocument();
    expect(loadPlayerKey()).toBe(key);
    expect(within(games).getAllByTestId("game-slot")).toHaveLength(1);
    expect((await api.getGames()).slots).toHaveLength(1);

    api.deletePlayer = originalDeletePlayer;
    await waitFor(() =>
      expect(
        within(confirm).getByRole("button", { name: "Delete all data permanently" }),
      ).toBeEnabled(),
    );
    await user.click(within(confirm).getByRole("button", { name: "Delete all data permanently" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "All player data deleted" })).toBeInTheDocument(),
    );
    expect(loadPlayerKey()).toBeNull();
  });

  it("keeps accepting game input while a save request is in flight", async () => {
    const { api } = setupServer();
    const originalSave = api.saveGame;
    let releaseFirst: () => void = () => undefined;
    const firstSaveBlocked = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let saveCalls = 0;

    await renderConnected(api);
    await createRun();
    await waitForSaved();

    api.saveGame = async (id, body, idempotencyKey) => {
      saveCalls += 1;

      if (saveCalls === 1) {
        await firstSaveBlocked;
      }

      return originalSave(id, body, idempotencyKey);
    };

    try {
      fireEvent.keyDown(window, { key: "ArrowRight" });
      await waitFor(() => expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1"));
      await waitFor(() => expect(saveCalls).toBe(1));
      expect(screen.getByTestId("sync-status")).toHaveTextContent("Saving");

      fireEvent.keyDown(window, { key: "ArrowRight" });
      await waitFor(() => expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2"));
      expect(screen.getByTestId("sync-status")).toHaveTextContent("Saving");

      releaseFirst();
      await waitForSaved();
      expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");
    } finally {
      releaseFirst();
      api.saveGame = originalSave;
    }
  });

  it("pauses on a failed save, ignores movement, and retries the lease and save", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();
    const originalSave = api.saveGame;

    await renderConnected(api);
    await createRun();
    await waitForSaved();

    api.saveGame = async () => {
      throw new SaveApiError(0, "timeout", "The save service did not answer in time.");
    };
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByTestId("save-paused")).toBeInTheDocument());
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(screen.getByTestId("help-button")).toBeDisabled();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");

    api.saveGame = originalSave;
    await user.click(screen.getByRole("button", { name: "Retry save" }));
    await waitFor(() => expect(screen.queryByTestId("save-paused")).not.toBeInTheDocument());
    await waitForSaved();
    expect(screen.getByTestId("help-button")).toBeEnabled();
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
  });

  it("blocks movement and shortcuts while the legend is open and a failed save pauses the run, then resumes on Retry", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();
    const originalSave = api.saveGame;

    await renderConnected(api);
    await createRun();
    await waitForSaved();

    const legendToggle = screen.getByRole("button", { name: "Legend" });
    await user.click(legendToggle);
    expect(screen.getByRole("region", { name: "Characters on screen" })).toBeInTheDocument();
    expect(legendToggle).toHaveAttribute("aria-expanded", "true");

    api.saveGame = async () => {
      throw new SaveApiError(0, "timeout", "The save service did not answer in time.");
    };
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByTestId("save-paused")).toBeInTheDocument());
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(screen.getByRole("region", { name: "Characters on screen" })).toBeInTheDocument();
    expect(legendToggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "z" });
    const sidebar = screen.getByTestId("tabbed-sidebar");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(within(sidebar).getByRole("button", { name: "Sneak: off (z)" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    api.saveGame = originalSave;
    await user.click(screen.getByRole("button", { name: "Retry save" }));
    await waitFor(() => expect(screen.queryByTestId("save-paused")).not.toBeInTheDocument());
    await waitForSaved();
    await waitFor(() => expect(screen.getByRole("button", { name: "New game" })).toBeEnabled());
    expect(legendToggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2"));

    fireEvent.keyDown(window, { key: "z" });
    expect(within(sidebar).getByRole("button", { name: "Sneak: on (z)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("restores the confirmed snapshot and offers an interrupted tail as a new slot", async () => {
    const { api } = setupServer();

    const first = await renderConnected(api);
    await createRun();
    await waitForSaved();
    api.saveGame = async () => {
      throw new SaveApiError(0, "timeout", "The save service did not answer in time.");
    };
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByTestId("save-paused")).toBeInTheDocument());
    expect((await loadLocalTail())?.save.game.turns).toBe(1);
    first.unmount();

    await renderConnected(api);
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Recover the unsaved tail?" }),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("games-button")).toBeInTheDocument();
    expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    await userEvent.setup().click(screen.getByRole("button", { name: "Save as new slot" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Recover the unsaved tail?" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Recovered tail" })).toBeInTheDocument(),
    );
  });

  it("recovers a player into a new browser and takes over the active lease", async () => {
    const user = userEvent.setup();
    const { app, api } = setupServer();

    const first = await renderConnected(api);
    await createRun();
    await waitForSaved();
    await user.click(screen.getByTestId("games-button"));
    const key = screen.getByTestId("player-key").textContent ?? "";
    first.unmount();

    closeTabIdentityChannel();
    window.localStorage.clear();
    window.sessionStorage.clear();
    await clearLocalGame();
    await clearLocalSyncCache();

    const secondApi = createServerApi(app);
    await renderConnected(secondApi);
    await user.click(screen.getByTestId("games-button"));
    const dialog = screen.getByRole("dialog", { name: "Games" });
    await user.type(within(dialog).getByLabelText("Use a recovery code"), key);
    await user.click(within(dialog).getByRole("button", { name: "Use code" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Take over Run 1" })).toBeInTheDocument(),
    );

    await user.click(within(dialog).getByRole("button", { name: "Take over Run 1" }));
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument();
  });

  it("closes Games with Escape, ignores an empty pickup, and can abandon with the header action", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    await renderConnected(api);
    await createRun();
    await waitForSaved();

    fireEvent.keyDown(window, { key: "," });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    await user.click(screen.getByTestId("games-button"));
    expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "," });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument(),
    );

    fireEvent.keyDown(window, { key: "Escape" });
    await user.click(screen.getByRole("button", { name: "Abandon" }));
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("No run"));
    await waitForSaved();

    await user.click(screen.getByTestId("games-button"));
    await waitFor(() => expect(screen.getByText(/No saved runs yet/)).toBeInTheDocument());
  });

  it("offers help before a run and ignores the shortcut while Games or its text input has focus", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();

    await renderConnected(api);

    const helpButton = screen.getByTestId("help-button");
    expect(helpButton).toBeEnabled();
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    await user.click(screen.getByTestId("games-button"));
    const games = await screen.findByRole("dialog", { name: "Games" });
    const recoveryCode = within(games).getByLabelText("Use a recovery code");

    await user.type(recoveryCode, "?");
    expect(recoveryCode).toHaveValue("?");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument(),
    );

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
  });

  it("shows connecting and offline states, then reconnects from Games", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();
    const originalGetGames = api.getGames;
    let rejectGames: (error: unknown) => void = () => undefined;
    let gamesPending = false;
    api.getGames = () =>
      new Promise((_resolve, reject) => {
        rejectGames = reject;
        gamesPending = true;
      });

    render(<App createSeed={() => 12345} api={api} />);
    await waitFor(() =>
      expect(screen.getByText("Connecting to the save service...")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("sync-status")).toHaveTextContent("Connecting");
    await waitFor(() => expect(gamesPending).toBe(true));

    rejectGames(new SaveApiError(0, "network_error", "The save service is unreachable."));
    await waitFor(() => expect(screen.getByTestId("sync-status")).toHaveTextContent("Offline"));
    expect(screen.getByText(/The save service is unreachable/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New game" })).toBeDisabled();

    api.getGames = originalGetGames;
    await user.click(screen.getByTestId("games-button"));
    await user.click(screen.getByRole("button", { name: "Reconnect" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "New game" })).toBeEnabled());
  });

  it("boots under StrictMode effect replay", async () => {
    const { api } = setupServer();

    render(
      <StrictMode>
        <App createSeed={() => 12345} api={api} />
      </StrictMode>,
    );

    await waitFor(() => expect(screen.getByRole("button", { name: "New game" })).toBeEnabled());
    await waitForSaved();
    expect(screen.getByTestId("map-empty")).toBeInTheDocument();
  });

  it("shows the run-end summary when a live server run dies and clears its slot", async () => {
    const user = userEvent.setup();
    const { api } = setupServer();
    const key = "unit-test-player-code-0123456789abcdef0123456789abcdef";
    await api.registerPlayer(key);
    const game = createGame(12345);
    game.character = { ...game.character, hp: 1 };
    game.monsters = {
      ...game.monsters,
      town: [
        makeMonster("cave_rat", game.player.x + 1, game.player.y, {
          hp: 1000,
          maxHp: 1000,
        }),
      ],
    };
    const created = await api.createGame("Prepared run", createSave(game));
    storePlayerKey(key);
    storeActiveSlotId(created.slot.id);

    render(<App createSeed={() => 12345} api={api} />);
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    await waitForSaved();

    for (let step = 0; step < 30; step += 1) {
      await user.keyboard("{ArrowRight}");
    }

    await waitFor(
      () => expect(screen.getByRole("heading", { name: "The run ends" })).toBeInTheDocument(),
      { timeout: 5000 },
    );
    expect(screen.getByText("Slain by a cave rat.")).toBeInTheDocument();
    const server = await api.getGames();
    expect(server.slots).toEqual([]);
    expect(server.lease).toBeNull();

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument());
    expect(screen.getByText(/No saved runs yet/)).toBeInTheDocument();
  });
});
