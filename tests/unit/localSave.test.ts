import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CONTENT_VERSION, GENERATOR_VERSION, SAVE_SCHEMA_VERSION } from "@rogueish/shared";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import {
  LOCAL_SAVE_DB_NAME,
  LOCAL_SAVE_STORE_NAME,
  LOCAL_TAIL_KEY,
  clearLocalGame,
  clearLocalSyncCache,
  clearLocalTail,
  loadLocalConfirmed,
  loadLocalGame,
  loadLocalSave,
  loadLocalTail,
  saveLocalConfirmed,
  saveLocalGame,
  saveLocalTail,
} from "../../src/platform/localSave";
import { createSave } from "../../src/platform/saveFormat";

beforeEach(async () => {
  await clearLocalGame();
});

describe("local save cache", () => {
  it("stores and restores the current game with version metadata", async () => {
    const game = createGame(12345);

    await saveLocalGame(game);

    const save = await loadLocalSave();

    expect(save).not.toBeNull();
    expect(save?.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(save?.generatorVersion).toBe(GENERATOR_VERSION);
    expect(save?.contentVersion).toBe(CONTENT_VERSION);
    expect(save?.game).toEqual(game);
    expect(await loadLocalGame()).toEqual(game);
  });

  it("clears the cache", async () => {
    await saveLocalGame(createGame(12345));
    expect(await loadLocalSave()).not.toBeNull();

    await clearLocalGame();

    expect(await loadLocalSave()).toBeNull();
    expect(await loadLocalGame()).toBeNull();
  });

  it("rejects an invalid cached save safely and removes it", async () => {
    await saveLocalGame({} as GameState);
    expect(await loadLocalSave()).toBeNull();
    expect(await loadLocalSave()).toBeNull();
  });

  it("keeps the newest queued save", async () => {
    const first = createGame(12345);
    const second = createGame(54321);

    void saveLocalGame(first);
    void saveLocalGame(second);

    expect((await loadLocalGame())?.seed).toBe(54321);
  });
});

describe("split remote cache", () => {
  it("keeps the tail until a confirmation and can retain a newer tail", async () => {
    const first = createGame(4242);
    const second = {
      ...first,
      turns: first.turns + 1,
    };

    await saveLocalTail("slot-1", 4, first);
    expect((await loadLocalTail())?.save.game).toEqual(first);
    expect((await loadLocalTail())?.slotId).toBe("slot-1");

    await saveLocalConfirmed("slot-1", 5, createSave(second), false);
    expect((await loadLocalConfirmed())?.revision).toBe(5);
    expect((await loadLocalTail())?.save.game.turns).toBe(0);

    await saveLocalConfirmed("slot-1", 6, createSave(second));
    expect(await loadLocalTail()).toBeNull();

    await saveLocalTail("slot-1", 7, first);
    await clearLocalTail();
    expect(await loadLocalTail()).toBeNull();
  });

  it("clears both sides and safely rejects a malformed cached record", async () => {
    await saveLocalTail("slot-1", 1, createGame(1));
    await saveLocalConfirmed("slot-1", 2, createSave(createGame(2)));
    await clearLocalSyncCache();
    expect(await loadLocalTail()).toBeNull();
    expect(await loadLocalConfirmed()).toBeNull();

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(LOCAL_SAVE_DB_NAME, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(LOCAL_SAVE_STORE_NAME, "readwrite");
      transaction
        .objectStore(LOCAL_SAVE_STORE_NAME)
        .put({ slotId: "slot-1", revision: 1, save: { invalid: true } }, LOCAL_TAIL_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();

    expect(await loadLocalTail()).toBeNull();
  });
});
