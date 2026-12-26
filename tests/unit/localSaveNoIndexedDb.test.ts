import { describe, expect, it } from "vitest";
import { createGame } from "../../src/engine/game";
import { createSave } from "../../src/platform/saveFormat";
import {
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

describe("local cache without IndexedDB", () => {
  it("treats every cache operation as a safe no-op", async () => {
    expect(typeof indexedDB).toBe("undefined");
    const game = createGame(12345);

    await expect(saveLocalGame(game)).resolves.toBeUndefined();
    await expect(loadLocalSave()).resolves.toBeNull();
    await expect(loadLocalGame()).resolves.toBeNull();
    await expect(saveLocalTail("slot", 1, game)).resolves.toBeUndefined();
    await expect(loadLocalTail()).resolves.toBeNull();
    await expect(saveLocalConfirmed("slot", 2, createSave(game))).resolves.toBeUndefined();
    await expect(loadLocalConfirmed()).resolves.toBeNull();
    await expect(clearLocalTail()).resolves.toBeUndefined();
    await expect(clearLocalSyncCache()).resolves.toBeUndefined();
    await expect(clearLocalGame()).resolves.toBeUndefined();
  });
});
