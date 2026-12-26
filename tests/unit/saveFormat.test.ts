import { describe, expect, it } from "vitest";
import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  I5_SAVE_SCHEMA_VERSION,
  I6_SAVE_SCHEMA_VERSION,
  LEGACY_SAVE_SCHEMA_VERSION,
  PREVIOUS_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
} from "@rogueish/shared";
import { createGame, moveGame } from "../../src/engine/game";
import { dispatch } from "../../src/engine/commands";
import { gainClassXp, stageCosts } from "../../src/engine/classes";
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

  it("preserves class stages and selected skill-tree nodes across a save", () => {
    let game = createGame(12345);
    game = {
      ...game,
      character: {
        ...game.character,
        skills: {
          ...game.character.skills,
          melee: { ...game.character.skills.melee, level: 2, practice: 5 },
        },
      },
    };
    game = dispatch(game, {
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1a",
      mode: "regular",
    });
    const cost = stageCosts("scholar")[0]!;
    game = { ...game, character: gainClassXp(game.character, cost + 3).character };

    const result = parseSave(clone(createSave(game)));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.character.classRank).toBe(1);
      expect(result.save.game.character.classStage).toBe(2);
      expect(result.save.game.character.classXp).toBe(3);
      expect(result.save.game.character.skills.melee).toMatchObject({
        level: 2,
        practice: 5,
        picks: { regular: { "1": "melee-t1a" }, insight: [] },
      });
      expect(result.save.game.character.maxHp).toBe(game.character.maxHp);
    }
  });

  it("preserves an insight pick made before the tier's regular pick", () => {
    let game = createGame(12345);
    game = {
      ...game,
      character: {
        ...game.character,
        skills: {
          ...game.character.skills,
          melee: { ...game.character.skills.melee, level: 2 },
        },
      },
    };
    game = dispatch(game, {
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1a",
      mode: "insight",
    });

    expect(game.character.skills.melee.picks).toEqual({
      regular: {},
      insight: ["melee-t1a"],
    });
    const result = parseSave(clone(createSave(game)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.character.skills.melee.picks).toEqual({
        regular: {},
        insight: ["melee-t1a"],
      });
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
      expect(result.save.game.advancementVersion).toBe(3);
      expect(result.save.game.sneaking).toBe(false);
      expect(result.save.game.sprintRecovery).toBe(false);
      expect(result.save.game.character.abilities.strength.value).toBe(10);
      expect(result.save.game.character.name).toBe("Wanderer");
      expect(result.save.game.character.calling).toBe("scholar");
      expect(result.save.game.character.classRank).toBe(1);
      expect(result.save.game.character.classStage).toBe(1);
      expect(result.save.game.character.skills.melee.level).toBe(1);
    }
  });

  it("migrates an I5 save and regenerates its cave monsters", () => {
    const result = parseSave(legacyV2Save());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
      expect(result.save.generatorVersion).toBe(GENERATOR_VERSION);
      expect(result.save.contentVersion).toBe(CONTENT_VERSION);
      expect(result.save.game.advancementVersion).toBe(3);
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
    delete character.name;
    delete character.calling;
    delete character.classRank;
    delete character.classStage;
    delete character.classXp;
    delete character.specialization;
    delete character.skills;
    legacyGame.character = character;
    delete legacyGame.sneaking;
    delete legacyGame.sprintRecovery;
    legacyGame.advancementVersion = 1;
    const caveMonsters = game.monsters["cave-1"];

    const result = parseSave({
      schemaVersion: I6_SAVE_SCHEMA_VERSION,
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
      expect(result.save.game.advancementVersion).toBe(3);
      expect(result.save.game.sneaking).toBe(false);
      expect(result.save.game.sprintRecovery).toBe(false);
      expect(result.save.game.character.name).toBe("Wanderer");
      expect(result.save.game.character.calling).toBe("scholar");
      expect(result.save.game.character.classRank).toBe(1);
      expect(result.save.game.character.skills.melee.level).toBe(1);
      expect(result.save.game.monsters["cave-1"]).toEqual(caveMonsters);
    }
  });

  it("migrates an I7 save, preserving abilities and adding class and skill defaults", () => {
    const game = createGame(12345);
    const legacyGame = { ...game } as Record<string, unknown>;
    const character = { ...game.character } as Record<string, unknown>;
    character.abilities = {
      ...game.character.abilities,
      strength: { value: 15, practice: 3 },
    };
    delete character.name;
    delete character.calling;
    delete character.classRank;
    delete character.classStage;
    delete character.classXp;
    delete character.specialization;
    delete character.skills;
    legacyGame.character = character;
    legacyGame.advancementVersion = 2;

    const result = parseSave({
      schemaVersion: PREVIOUS_SAVE_SCHEMA_VERSION,
      generatorVersion: 6,
      contentVersion: 6,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.character.name).toBe("Wanderer");
      expect(result.save.game.character.calling).toBe("scholar");
      expect(result.save.game.character.classRank).toBe(1);
      expect(result.save.game.character.classStage).toBe(1);
      expect(result.save.game.character.classXp).toBe(0);
      expect(result.save.game.character.specialization).toBeNull();
      expect(result.save.game.character.abilities.strength).toEqual({
        value: 15,
        practice: 3,
      });
      expect(result.save.game.character.skills.athletics).toMatchObject({
        level: 1,
        practice: 0,
        picks: { regular: {}, insight: [] },
      });
      expect(result.save.game.advancementVersion).toBe(3);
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
      {
        ...save,
        game: {
          ...save.game,
          character: { ...save.game.character, name: "<script>" },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          character: { ...save.game.character, calling: "unknown" },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          character: { ...save.game.character, classRank: 0 },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          character: { ...save.game.character, skills: null },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          character: {
            ...save.game.character,
            skills: {
              ...save.game.character.skills,
              melee: { ...save.game.character.skills.melee, level: 0 },
            },
          },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          character: {
            ...save.game.character,
            skills: {
              ...save.game.character.skills,
              melee: {
                ...save.game.character.skills.melee,
                picks: { regular: { "1": "melee-t1a" }, insight: [] },
              },
            },
          },
        },
      },
      {
        ...save,
        game: {
          ...save.game,
          character: {
            ...save.game.character,
            skills: {
              ...save.game.character.skills,
              melee: {
                ...save.game.character.skills.melee,
                level: 2,
                picks: { regular: {}, insight: ["melee-t1a", "melee-t1b"] },
              },
            },
          },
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
