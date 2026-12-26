import { describe, expect, it } from "vitest";
import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  I5_SAVE_SCHEMA_VERSION,
  LEGACY_SAVE_SCHEMA_VERSION,
  PREVIOUS_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
} from "@rogueish/shared";
import { createGame, moveGame } from "../../src/engine/game";
import { createStarterKit } from "../../src/engine/items";
import { createSave, parseSave } from "../../src/platform/saveFormat";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function legacySave() {
  const game = createGame(12345);
  const legacyGame = { ...game } as Record<string, unknown>;
  delete legacyGame.inventory;
  delete legacyGame.equipment;
  delete legacyGame.groundItems;
  delete legacyGame.advancementVersion;
  delete legacyGame.character;
  delete legacyGame.clock;
  delete legacyGame.monsters;
  delete legacyGame.restLocked;
  delete legacyGame.deathCause;
  delete legacyGame.log;

  return {
    schemaVersion: LEGACY_SAVE_SCHEMA_VERSION,
    generatorVersion: 3,
    contentVersion: 3,
    savedAt: "2026-12-26T00:00:00.000Z",
    game: legacyGame,
  };
}

function legacyV2Save() {
  let game = createGame(12345);

  for (let step = 0; step < 4; step += 1) {
    game = moveGame(game, 0, 1);
  }

  const legacyGame = { ...game } as Record<string, unknown>;
  delete legacyGame.advancementVersion;
  delete legacyGame.character;
  delete legacyGame.clock;
  delete legacyGame.monsters;
  delete legacyGame.restLocked;
  delete legacyGame.deathCause;
  delete legacyGame.log;

  return {
    schemaVersion: I5_SAVE_SCHEMA_VERSION,
    generatorVersion: 4,
    contentVersion: 4,
    savedAt: "2026-12-26T00:00:00.000Z",
    game: legacyGame,
  };
}

describe("save format", () => {
  it("records the schema, generator, and content versions", () => {
    const save = createSave(createGame(12345), "2026-12-26T00:00:00.000Z");

    expect(save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(save.generatorVersion).toBe(GENERATOR_VERSION);
    expect(save.contentVersion).toBe(CONTENT_VERSION);
    expect(save.savedAt).toBe("2026-12-26T00:00:00.000Z");
    expect(save.game.inventory.length).toBeGreaterThan(0);
  });

  it("round-trips through JSON", () => {
    const game = createGame(12345);
    const save = createSave(game, "2026-12-26T00:00:00.000Z");
    const result = parseSave(clone(save));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game).toEqual(game);
      expect(result.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    }
  });

  it("migrates a legacy save and injects items and loot", () => {
    const result = parseSave(legacySave());

    expect(result.ok).toBe(true);
    if (result.ok) {
      const kit = createStarterKit();
      expect(result.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
      expect(result.save.generatorVersion).toBe(GENERATOR_VERSION);
      expect(result.save.contentVersion).toBe(CONTENT_VERSION);
      expect(result.save.game.inventory).toEqual(kit.inventory);
      expect(result.save.game.equipment).toEqual(kit.equipment);
      expect(Object.keys(result.save.game.groundItems).length).toBeGreaterThan(0);
      expect(result.save.game.groundItems.town!.length).toBeGreaterThan(0);
      expect(result.save.game.character.level).toBe(1);
      expect(result.save.game.clock.day).toBe(1);
      expect(result.save.game.monsters.town).toEqual([]);
      expect(result.save.game.advancementVersion).toBe(2);
      expect(result.save.game.sneaking).toBe(false);
      expect(result.save.game.sprintRecovery).toBe(false);
      expect(result.save.game.character.abilities.strength.value).toBe(10);
    }
  });

  it("migrates an I5 save and regenerates its cave monsters", () => {
    const result = parseSave(legacyV2Save());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
      expect(result.save.generatorVersion).toBe(GENERATOR_VERSION);
      expect(result.save.contentVersion).toBe(CONTENT_VERSION);
      expect(result.save.game.advancementVersion).toBe(2);
      expect(result.save.game.character.level).toBe(1);
      expect(result.save.game.monsters["cave-1"]?.length).toBeGreaterThan(0);
      expect(result.save.game.monsters.town).toEqual([]);
      expect(result.save.game.log).toEqual([]);
      expect(result.save.game.character.abilities.strength.value).toBe(10);
    }
  });

  it("migrates an I6 save, preserves progress, and injects ability scores", () => {
    let game = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      game = moveGame(game, 0, 1);
    }

    game.character = {
      ...game.character,
      level: 2,
      xp: 100,
      hp: 25,
      maxHp: 25,
    };
    const legacyGame = { ...game } as Record<string, unknown>;
    const character = { ...game.character } as Record<string, unknown>;
    delete character.abilities;
    legacyGame.character = character;
    delete legacyGame.sneaking;
    delete legacyGame.sprintRecovery;
    legacyGame.advancementVersion = 1;
    const caveMonsters = game.monsters["cave-1"];

    const result = parseSave({
      schemaVersion: PREVIOUS_SAVE_SCHEMA_VERSION,
      generatorVersion: 5,
      contentVersion: 5,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.character).toMatchObject({
        level: 2,
        xp: 100,
        hp: 25,
        maxHp: 25,
      });
      expect(result.save.game.character.abilities.strength).toEqual({
        value: 10,
        practice: 0,
      });
      expect(result.save.game.advancementVersion).toBe(2);
      expect(result.save.game.sneaking).toBe(false);
      expect(result.save.game.sprintRecovery).toBe(false);
      expect(result.save.game.monsters["cave-1"]).toEqual(caveMonsters);
    }
  });

  it("rejects malformed and untrusted saves without throwing", () => {
    const save = createSave(createGame(12345), "2026-12-26T00:00:00.000Z");
    const malformed = [
      null,
      "not a save",
      {},
      { ...save, schemaVersion: 0 },
      { ...save, schemaVersion: SAVE_SCHEMA_VERSION + 1 },
      { ...save, generatorVersion: "4" },
      { ...save, savedAt: 123 },
      { ...save, game: { ...save.game, sneaking: "yes" } },
      { ...save, game: { ...save.game, sprintRecovery: "yes" } },
      {
        ...save,
        game: {
          ...save.game,
          character: { ...save.game.character, abilities: null },
        },
      },
      { ...save, game: null },
      { ...save, game: { ...save.game, inventory: [{ id: "storm_lantern" }] } },
      { ...save, game: { ...save.game, areas: {} } },
      { ...save, game: { ...save.game, currentArea: "missing" } },
      {
        ...save,
        game: {
          ...save.game,
          areas: {
            ...save.game.areas,
            town: {
              ...save.game.areas.town,
              map: { ...save.game.areas.town!.map, tiles: ["lava"] },
            },
          },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          inventory: [{ id: "unknown_item", count: 1, quality: "plain" }],
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          equipment: {
            ...save.game.equipment,
            light: { id: "storm_lantern", count: 0, quality: "plain" },
          },
        },
      },
      { ...legacySave(), game: { ...legacySave().game, seed: "nope" } },
    ];

    for (const value of malformed) {
      const result = parseSave(value);
      expect(result.ok).toBe(false);
    }
  });
});
