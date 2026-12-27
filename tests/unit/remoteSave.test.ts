import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, moveGame } from "../../src/engine/game";
import { SaveApiError } from "../../src/platform/api";
import type { RemoteApi } from "../../src/platform/api";
import { closeTabIdentityChannel } from "../../src/platform/identity";
import {
  clearLocalGame,
  clearLocalSyncCache,
  loadLocalConfirmed,
  loadLocalSave,
  loadLocalTail,
  saveLocalGame,
} from "../../src/platform/localSave";
import { RemoteSaveController } from "../../src/platform/RemoteSaveController";
import { createSave } from "../../src/platform/saveFormat";
import { buildApp, createServerApi } from "./serverApi";

const apps: Array<ReturnType<typeof buildApp>> = [];
const controllers: RemoteSaveController[] = [];

async function waitFor(check: () => boolean, timeout = 3000): Promise<void> {
  const started = Date.now();

  while (Date.now() - started < timeout) {
    if (check()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error("condition was not reached");
}

function setup(createSeed: () => number = () => 12345): {
  app: ReturnType<typeof buildApp>;
  api: RemoteApi;
  controller: RemoteSaveController;
} {
  const app = buildApp({ dbPath: ":memory:" });
  apps.push(app);
  const api = createServerApi(app);
  const controller = new RemoteSaveController({ api, createSeed });
  controllers.push(controller);
  return { app, api, controller };
}

async function startController(createSeed: () => number = () => 12345): Promise<{
  app: ReturnType<typeof buildApp>;
  api: RemoteApi;
  controller: RemoteSaveController;
}> {
  const resources = setup(createSeed);
  resources.controller.start();
  await waitFor(() => resources.controller.getSnapshot().connected);
  return resources;
}

beforeEach(async () => {
  await clearLocalGame();
  await clearLocalSyncCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
  closeTabIdentityChannel();
});

afterEach(async () => {
  for (const controller of controllers.splice(0)) {
    controller.stop();
  }

  for (const app of apps.splice(0)) {
    await app.close();
  }

  closeTabIdentityChannel();
  await clearLocalGame();
  await clearLocalSyncCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("RemoteSaveController", () => {
  it("registers, creates a run, autosaves, caches confirmed state, and saves on demand", async () => {
    const { api, controller } = await startController();

    expect(controller.getSnapshot().playerKey.length).toBeGreaterThan(32);
    expect(controller.getSnapshot().slots).toEqual([]);
    expect(controller.getSnapshot().status).toBe("saved");

    await controller.createNewGame();
    const created = controller.getSnapshot();

    expect(created.activeSlotId).not.toBeNull();
    expect(created.game?.seed).toBe(12345);
    expect(created.revision).toBe(1);
    expect(created.slots).toHaveLength(1);

    controller.applyGame((game) => moveGame(game, 0, 1));
    expect(controller.getSnapshot().status).toBe("saving");
    await waitFor(() => controller.getSnapshot().status === "saved");

    const saved = controller.getSnapshot();
    expect(saved.revision).toBe(2);
    expect(saved.game?.turns).toBe(1);

    const confirmed = await loadLocalConfirmed();
    expect(confirmed?.slotId).toBe(created.activeSlotId);
    expect(confirmed?.revision).toBe(2);
    expect(confirmed?.save.game.turns).toBe(1);
    expect(await loadLocalTail()).toBeNull();

    const list = await api.getGames();
    expect(list.slots[0]?.revision).toBe(2);

    await controller.saveNow();
    expect(controller.getSnapshot().status).toBe("saved");
    expect(controller.getSnapshot().revision).toBe(3);
  });

  it("pauses on a lost response, blocks actions, then recovers atomically", async () => {
    const { api, controller } = await startController();
    await controller.createNewGame();
    const slotId = controller.getSnapshot().activeSlotId!;
    const originalSave = api.saveGame;
    let loseResponse = true;

    api.saveGame = async (id, body, idempotencyKey) => {
      if (loseResponse) {
        loseResponse = false;
        await originalSave(id, body, idempotencyKey);
        throw new SaveApiError(0, "timeout", "The save service did not answer in time.");
      }

      return originalSave(id, body, idempotencyKey);
    };

    controller.applyGame((game) => moveGame(game, 0, 1));
    await waitFor(() => controller.getSnapshot().status === "paused");
    expect(controller.getSnapshot().pauseReason).toContain("did not answer");

    const serverAfterLostResponse = await api.loadGame(slotId);
    expect(serverAfterLostResponse.slot.revision).toBe(2);
    expect((serverAfterLostResponse.snapshot.game as { turns: number }).turns).toBe(1);

    const frozen = controller.getSnapshot().game;
    controller.applyGame((game) => moveGame(game, 0, 1));
    expect(controller.getSnapshot().game).toBe(frozen);
    expect(controller.getSnapshot().game?.turns).toBe(1);

    await controller.saveNow();
    expect(controller.getSnapshot().status).toBe("saved");
    expect(controller.getSnapshot().revision).toBe(2);

    const list = await api.getGames();
    expect(list.slots[0]?.revision).toBe(2);
  });

  it("restores the confirmed snapshot on refresh and offers the tail as a new slot", async () => {
    const { api, controller } = await startController();
    await controller.createNewGame();
    const slotId = controller.getSnapshot().activeSlotId!;
    const originalSave = api.saveGame;
    api.saveGame = async () => {
      throw new SaveApiError(0, "timeout", "The save service did not answer in time.");
    };

    controller.applyGame((game) => moveGame(game, 0, 1));
    await waitFor(() => controller.getSnapshot().status === "paused");
    expect(controller.getSnapshot().game?.turns).toBe(1);
    expect((await loadLocalTail())?.save.game.turns).toBe(1);
    expect((await api.loadGame(slotId)).slot.revision).toBe(1);

    controller.stop();
    closeTabIdentityChannel();

    const refreshed = new RemoteSaveController({
      api,
      createSeed: () => 12345,
    });
    controllers.push(refreshed);
    refreshed.start();
    await waitFor(() => refreshed.getSnapshot().connected);
    await waitFor(() => refreshed.getSnapshot().game !== null);

    expect(refreshed.getSnapshot().game?.turns).toBe(0);
    expect(refreshed.getSnapshot().tail?.save.game.turns).toBe(1);
    expect(refreshed.getSnapshot().activeSlotId).toBe(slotId);

    const beforeSlots = refreshed.getSnapshot().slots.length;
    await refreshed.saveTailAsNewSlot();
    expect(refreshed.getSnapshot().tail).toBeNull();
    expect(refreshed.getSnapshot().slots).toHaveLength(beforeSlots + 1);
    expect((await api.getGames()).slots).toHaveLength(beforeSlots + 1);

    api.saveGame = originalSave;
  });

  it("imports an existing I4 local save as the first server slot and starts it", async () => {
    await saveLocalGame(createGame(777));
    const { controller } = await startController();

    await waitFor(() => controller.getSnapshot().game !== null);
    const state = controller.getSnapshot();

    expect(state.slots).toHaveLength(1);
    expect(state.activeSlotId).not.toBeNull();
    expect(state.game?.seed).toBe(777);
    expect(state.legacyImportAvailable).toBe(false);
    expect(await loadLocalSave()).toBeNull();

    await controller.abandonCurrent();
    expect(controller.getSnapshot().slots).toEqual([]);
    expect(controller.getSnapshot().game).toBeNull();
  });

  it("uses an explicit seed for a new run without consuming the random seed source", async () => {
    const createSeed = vi.fn(() => 12345);
    const { api, controller } = await startController(createSeed);

    await controller.createNewGame(undefined, 0);

    expect(controller.getSnapshot().game?.seed).toBe(0);
    expect(createSeed).not.toHaveBeenCalled();
    expect((await api.getGames()).slots[0]?.seed).toBe(0);
  });

  it("switches, parks, resumes, and deletes runs conditionally", async () => {
    let seed = 100;
    const { api, controller } = await startController(() => seed++);

    await controller.createNewGame();
    const first = controller.getSnapshot().activeSlotId!;
    expect(controller.getSnapshot().game?.seed).toBe(100);

    controller.applyGame((game) => moveGame(game, 0, 1));
    await controller.createNewGame();
    const second = controller.getSnapshot().activeSlotId!;
    expect(second).not.toBe(first);
    expect(controller.getSnapshot().game?.seed).toBe(101);
    expect(controller.getSnapshot().slots).toHaveLength(2);

    const afterSwitch = await api.loadGame(first);
    expect((afterSwitch.snapshot.game as { turns: number }).turns).toBe(1);

    await controller.park();
    expect(controller.getSnapshot().game).toBeNull();
    expect(controller.getSnapshot().activeSlotId).toBeNull();
    expect(controller.getSnapshot().lease).toBeNull();
    expect(controller.getSnapshot().gamesOpen).toBe(true);
    expect((await api.getGames()).lease).toBeNull();

    await controller.playSlot(first);
    expect(controller.getSnapshot().game?.seed).toBe(100);
    expect(controller.getSnapshot().activeSlotId).toBe(first);
    expect(controller.getSnapshot().gamesOpen).toBe(false);

    await controller.deleteSlot(second);
    expect(controller.getSnapshot().slots.map((slot) => slot.id)).toEqual([first]);
    expect((await api.getGames()).slots.map((slot) => slot.id)).toEqual([first]);

    await controller.deleteSlot(first);
    expect(controller.getSnapshot().game).toBeNull();
    expect(controller.getSnapshot().slots).toEqual([]);
  });

  it("recovers another browser's player and takes over the active lease only explicitly", async () => {
    const { app } = await startController();
    const firstController = controllers[0]!;
    await firstController.createNewGame();
    const key = firstController.getSnapshot().playerKey;
    const slotId = firstController.getSnapshot().activeSlotId!;

    firstController.stop();
    closeTabIdentityChannel();
    window.localStorage.clear();
    window.sessionStorage.clear();
    await clearLocalSyncCache();

    const secondApi = createServerApi(app);
    const secondController = new RemoteSaveController({
      api: secondApi,
      createSeed: () => 222,
    });
    controllers.push(secondController);
    secondController.start();
    await waitFor(() => secondController.getSnapshot().connected);
    expect(secondController.getSnapshot().slots).toEqual([]);

    await secondController.useRecoveryCode(key);
    expect(secondController.getSnapshot().playerKey).toBe(key);
    expect(secondController.getSnapshot().slots.map((slot) => slot.id)).toEqual([slotId]);
    expect(secondController.getSnapshot().activeSlotId).toBeNull();

    await secondController.playSlot(slotId);
    expect(secondController.getSnapshot().activeSlotId).toBeNull();
    expect(secondController.getSnapshot().error).toBeTruthy();

    await secondController.playSlot(slotId, true);
    expect(secondController.getSnapshot().activeSlotId).toBe(slotId);
    expect(secondController.getSnapshot().game?.seed).toBeDefined();
    expect((await secondApi.getGames()).lease?.slotId).toBe(slotId);
  });

  it("confirms heartbeats and pauses when the lease heartbeat fails", async () => {
    const { api, controller } = await startController();
    await controller.createNewGame();
    const internal = controller as unknown as {
      heartbeat: () => Promise<void>;
    };

    await internal.heartbeat();
    expect(controller.getSnapshot().status).toBe("saved");

    api.leaseGame = async () => {
      throw new SaveApiError(0, "timeout", "The lease heartbeat timed out.");
    };
    await internal.heartbeat();
    expect(controller.getSnapshot().status).toBe("paused");
    expect(controller.getSnapshot().pauseReason).toContain("heartbeat timed out");
  });

  it("imports a legacy local save manually when the server already has slots", async () => {
    const { api, controller } = await startController();
    await controller.createNewGame();
    await controller.park();
    controller.stop();
    closeTabIdentityChannel();

    await saveLocalGame(createGame(777));
    const refreshed = new RemoteSaveController({ api, createSeed: () => 999 });
    controllers.push(refreshed);
    refreshed.start();
    await waitFor(() => refreshed.getSnapshot().connected);
    await waitFor(() => refreshed.getSnapshot().legacyImportAvailable);
    expect(refreshed.getSnapshot().slots).toHaveLength(1);
    expect(refreshed.getSnapshot().activeSlotId).toBeNull();

    await refreshed.importLegacySave();
    expect(refreshed.getSnapshot().slots).toHaveLength(2);
    expect(refreshed.getSnapshot().game?.seed).toBe(777);
    expect(refreshed.getSnapshot().legacyImportAvailable).toBe(false);

    await refreshed.importLegacySave();
    expect(refreshed.getSnapshot().error).toContain("No local save");
  });

  it("guards recovery and empty-slot actions, and rejects a missing slot", async () => {
    const { controller } = await startController();

    await controller.useRecoveryCode("not-a-player");
    expect(controller.getSnapshot().error).toBeTruthy();
    expect(controller.getSnapshot().busy).toBe(false);

    await controller.saveTailAsNewSlot();
    await controller.discardTail();
    await controller.saveNow();
    await controller.park();
    expect(controller.getSnapshot().gamesOpen).toBe(true);
    await controller.abandonCurrent();
    await controller.openGames();
    controller.closeGames();
    await controller.deleteSlot("missing");
    expect(controller.getSnapshot().status).toBe("paused");

    await controller.createNewGame();
    expect(controller.getSnapshot().game).toBeNull();

    const first = await (async () => {
      const { controller: other } = await startController();
      await other.createNewGame();
      return other;
    })();
    const active = first.getSnapshot().activeSlotId!;
    await first.useRecoveryCode("blocked");
    expect(first.getSnapshot().error).toContain("Park the current run");
    await first.playSlot(active);
    expect(first.getSnapshot().error).toContain("Park the current run");
  });

  it("recovers an existing player through registration and refuses to take over a live lease on boot", async () => {
    const { app, controller } = await startController();
    await controller.createNewGame();
    controller.stop();
    closeTabIdentityChannel();
    window.sessionStorage.clear();

    const otherApi = createServerApi(app);
    const newcomer = new RemoteSaveController({ api: otherApi, createSeed: () => 12345 });
    controllers.push(newcomer);
    newcomer.start();
    await waitFor(() => newcomer.getSnapshot().connected);
    await waitFor(() => newcomer.getSnapshot().gamesOpen);

    expect(newcomer.getSnapshot().error).toContain("another tab or browser");
    expect(newcomer.getSnapshot().activeSlotId).toBeNull();
  });

  it("coalesces an in-flight save with later input without blocking that input", async () => {
    const { api, controller } = await startController();
    await controller.createNewGame();
    const slotId = controller.getSnapshot().activeSlotId!;
    const originalSave = api.saveGame;
    let releaseFirst: (() => void) | null = null;
    let calls = 0;

    api.saveGame = async (id, body, idempotencyKey) => {
      calls += 1;

      if (calls === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }

      return originalSave(id, body, idempotencyKey);
    };

    controller.applyGame((game) => moveGame(game, 0, 1));
    await waitFor(() => calls === 1);
    controller.applyGame((game) => moveGame(game, 0, 1));
    expect(controller.getSnapshot().game?.turns).toBe(2);
    expect(controller.getSnapshot().status).toBe("saving");

    releaseFirst!();
    await waitFor(() => controller.getSnapshot().status === "saved");
    await waitFor(() => controller.getSnapshot().revision === 3);

    const loaded = await api.loadGame(slotId);
    expect(loaded.slot.revision).toBe(3);
    expect((loaded.snapshot.game as { turns: number }).turns).toBe(2);
  });

  it("ends the run on an Act 4 ending and reports the ending", async () => {
    let seed = 700;
    const { api, controller } = await startController(() => seed++);

    await controller.createNewGame();
    controller.applyGame((game) => ({ ...game, ending: "seal" }));

    await waitFor(() => controller.getSnapshot().runSummary !== null);
    const ended = controller.getSnapshot();
    expect(ended.game).toBeNull();
    expect(ended.runSummary).toMatchObject({ ending: "seal", label: "Run 1" });
    expect(ended.runSummary?.epilogue).toContain("Resonator");
    expect(ended.slots).toHaveLength(0);
    expect((await api.getGames()).slots).toHaveLength(0);
  });

  it("finalizes an already-ended slot when it is resumed", async () => {
    let seed = 800;
    const { api, controller } = await startController(() => seed++);
    const ended = { ...createGame(seed++), ending: "bind" as const };
    const created = await api.createGame("Ended", createSave(ended));

    await controller.playSlot(created.slot.id);
    await waitFor(() => controller.getSnapshot().runSummary !== null);
    const summary = controller.getSnapshot();

    expect(summary.game).toBeNull();
    expect(summary.runSummary).toMatchObject({ ending: "bind", label: "Ended" });
    expect((await api.getGames()).slots).toHaveLength(0);
  });

  it("ends the run on death, clears only the active slot, and releases its lease", async () => {
    let seed = 500;
    const { api, controller } = await startController(() => seed++);

    await controller.createNewGame();
    const first = controller.getSnapshot().activeSlotId!;
    await controller.createNewGame();
    const active = controller.getSnapshot().activeSlotId!;
    expect(active).not.toBe(first);

    controller.applyGame((game) => ({
      ...game,
      character: { ...game.character, hp: 0 },
      deathCause: "Slain by a test monster.",
    }));

    await waitFor(() => controller.getSnapshot().runSummary !== null);
    const ended = controller.getSnapshot();

    expect(ended.game).toBeNull();
    expect(ended.runSummary).toMatchObject({
      label: "Run 2",
      cause: "Slain by a test monster.",
    });
    expect(ended.slots.map((slot) => slot.id)).toEqual([first]);
    expect(ended.lease).toBeNull();

    const server = await api.getGames();
    expect(server.slots.map((slot) => slot.id)).toEqual([first]);
    expect(server.lease).toBeNull();
    expect((await api.loadGame(first)).slot.id).toBe(first);

    controller.dismissRunSummary();
    expect(controller.getSnapshot().runSummary).toBeNull();
    expect(controller.getSnapshot().gamesOpen).toBe(true);
  });
});
