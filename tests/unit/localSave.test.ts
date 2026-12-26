import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CONTENT_VERSION, GENERATOR_VERSION, SAVE_SCHEMA_VERSION } from "@rogueish/shared";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import {
  clearLocalGame,
  loadLocalGame,
  loadLocalSave,
  saveLocalGame,
} from "../../src/platform/localSave";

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
