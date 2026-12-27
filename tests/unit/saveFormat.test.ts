import { describe, expect, it } from "vitest";
import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  I5_SAVE_SCHEMA_VERSION,
  I6_SAVE_SCHEMA_VERSION,
  I7_SAVE_SCHEMA_VERSION,
  I9_SAVE_SCHEMA_VERSION,
  I10_SAVE_SCHEMA_VERSION,
  I11_SAVE_SCHEMA_VERSION,
  I12_SAVE_SCHEMA_VERSION,
  I13_SAVE_SCHEMA_VERSION,
  I16_SAVE_SCHEMA_VERSION,
  LEGACY_SAVE_SCHEMA_VERSION,
  PREVIOUS_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
} from "@rogueish/shared";
import { ADVANCEMENT_VERSION } from "../../src/content/advancement";
import { createGame, moveGame } from "../../src/engine/game";
import { dispatch } from "../../src/engine/commands";
import { gainClassXp, stageCosts } from "../../src/engine/classes";
import { createStarterKit } from "../../src/engine/items";
import { createSave, parseSave } from "../../src/platform/saveFormat";
import { pickupItems } from "../../src/engine/game";
import { newHeroGame } from "./i9Helpers";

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
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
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
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
      expect(result.save.game.character.level).toBe(1);
      expect(result.save.game.monsters["cave-1"]?.length).toBeGreaterThan(0);
      expect(result.save.game.monsters.town).toEqual([]);
      expect(result.save.game.log).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ message: "Quest started: The Emberfall Table." }),
        ]),
      );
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
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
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
    delete legacyGame.portalActive;
    delete legacyGame.coins;
    delete legacyGame.flags;
    delete legacyGame.npcs;
    delete legacyGame.quests;
    delete legacyGame.dialogue;
    delete legacyGame.vendorOpen;
    delete legacyGame.vendorSales;
    legacyGame.advancementVersion = 2;

    const result = parseSave({
      schemaVersion: I7_SAVE_SCHEMA_VERSION,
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
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
    }
  });

  it("round-trips a partial Act 1 quest with NPCs, coins, and the quest log", () => {
    let game = newHeroGame();
    for (let step = 0; step < 4; step += 1) {
      game = moveGame(game, 0, -1);
    }
    game = pickupItems(game);

    const parsed = parseSave(JSON.parse(JSON.stringify(createSave(game))));

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.save.game.portalActive).toBe(false);
      expect(parsed.save.game.quests.accepted["ring_in_the_yard"]?.progress["find_notes"]).toBe(1);
      expect(parsed.save.game.npcs.town?.length).toBe(2);
      expect(parsed.save.game.coins).toBe(game.coins);
      expect(parsed.save.game.dialogue).toBeNull();
    }
  });

  it("migrates an I11 save, preserving charges and deriving Act 4", () => {
    let game = createGame(12345);
    game = moveGame(game, 0, 1);
    const legacyGame = { ...game } as Record<string, unknown>;
    legacyGame.act = 3;
    legacyGame.quests = {
      accepted: {},
      completed: [
        "ring_in_the_yard",
        "first_crossing",
        "emberfall",
        "current_falters",
        "hold_the_line",
      ],
      tracked: null,
    };
    legacyGame.inventory = [{ id: "ward_charm", count: 1, quality: "plain", charges: 2 }];
    legacyGame.knownRecipes = [
      "warm_ration",
      "mushroom_skillet",
      "ash_club",
      "iron_knife",
      "healing_tonic",
      "steadying_tonic",
      "short_bow",
      "wooden_arrows",
    ];
    const character = legacyGame.character as {
      skills: Record<
        string,
        {
          level: number;
          picks: { regular: Record<string, string>; insight: string[] };
        }
      >;
    };
    character.skills.electronics!.level = 4;
    character.skills.electronics!.picks.regular["1"] = "electronics-t1a";
    character.skills.electronics!.picks.regular["2"] = "electronics-t2a";

    const result = parseSave({
      schemaVersion: I11_SAVE_SCHEMA_VERSION,
      generatorVersion: 9,
      contentVersion: 10,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.act).toBe(4);
      expect(result.save.game.inventory[0]?.charges).toBe(2);
      expect(result.save.game.knownRecipes).toEqual(
        expect.arrayContaining([
          "signal_lantern",
          "power_cell",
          "rune_shard",
          "ward_charm",
          "spark_core",
        ]),
      );
    }
  });

  it("migrates an I12 save, adding the ending field and preserving Act 4", () => {
    let game = createGame(12345);
    game = moveGame(game, 0, 1);
    const legacyGame = { ...game } as Record<string, unknown>;
    delete legacyGame.ending;
    legacyGame.act = 3;
    legacyGame.quests = {
      accepted: {},
      completed: [
        "ring_in_the_yard",
        "first_crossing",
        "emberfall",
        "current_falters",
        "hold_the_line",
      ],
      tracked: null,
    };

    const result = parseSave({
      schemaVersion: I12_SAVE_SCHEMA_VERSION,
      generatorVersion: 10,
      contentVersion: 11,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.ending).toBeNull();
      expect(result.save.game.act).toBe(4);
    }
  });

  it("migrates an I13 save, adding an empty play log", () => {
    let game = createGame(12345);
    game = moveGame(game, 0, 1);
    const legacyGame = { ...game } as Record<string, unknown>;
    delete legacyGame.playLog;

    const result = parseSave({
      schemaVersion: I13_SAVE_SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      contentVersion: CONTENT_VERSION,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
      expect(result.save.game.playLog).toEqual([]);
    }
  });

  it("migrates an I16 save, converting its turn clock to a calendar timestamp", () => {
    const game = createGame(12345);
    const legacyGame = { ...game } as Record<string, unknown>;
    legacyGame.clock = { day: 3, turnInDay: 100 };

    const result = parseSave({
      schemaVersion: I16_SAVE_SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      contentVersion: CONTENT_VERSION,
      savedAt: "2027-06-15T12:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
      expect(result.save.game.clock.day).toBe(3);
      const date = new Date(result.save.game.clock.timestamp * 1000);
      expect(date.getUTCFullYear()).toBe(2027);
      expect(date.getUTCHours()).toBe(12);
    }
  });

  it("round-trips play log entries", () => {
    const game = {
      ...createGame(12345),
      playLog: [
        { turn: 1, message: "Move north" },
        { turn: 2, message: "Attack Cave rat (east)" },
      ],
    };
    const result = parseSave(clone(createSave(game)));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.playLog).toEqual(game.playLog);
    }
  });

  it("migrates an I10 save, adding act and resistance and backfilling I11 recipes", () => {
    let game = createGame(12345);
    game = moveGame(game, 0, 1);
    const legacyGame = { ...game } as Record<string, unknown>;
    delete legacyGame.act;
    delete legacyGame.resistanceTurns;
    legacyGame.knownRecipes = [
      "warm_ration",
      "mushroom_skillet",
      "ash_club",
      "iron_knife",
      "hearth_feast",
    ];
    legacyGame.quests = {
      accepted: {},
      completed: ["ring_in_the_yard", "first_crossing", "emberfall"],
      tracked: null,
    };

    const result = parseSave({
      schemaVersion: I10_SAVE_SCHEMA_VERSION,
      generatorVersion: 8,
      contentVersion: 9,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.act).toBe(2);
      expect(result.save.game.resistanceTurns).toBe(0);
      expect(result.save.game.knownRecipes).toEqual(
        expect.arrayContaining([
          "hearth_feast",
          "healing_tonic",
          "steadying_tonic",
          "short_bow",
          "wooden_arrows",
        ]),
      );
    }
  });

  it("migrates an I9 save, adding satiety, known recipes, and node harvests", () => {
    let game = createGame(12345);
    game = moveGame(game, 0, 1);
    const legacyGame = { ...game } as Record<string, unknown>;
    delete legacyGame.satiety;
    delete legacyGame.knownRecipes;
    delete legacyGame.nodeHarvests;
    legacyGame.advancementVersion = 4;
    legacyGame.quests = {
      accepted: {},
      completed: ["ring_in_the_yard", "first_crossing"],
      tracked: null,
    };
    const legacyCharacter = legacyGame.character as typeof game.character;
    legacyGame.character = {
      ...legacyCharacter,
      skills: {
        ...legacyCharacter.skills,
        cooking: {
          ...legacyCharacter.skills.cooking,
          level: 4,
          picks: { regular: { "1": "cooking-t1a", "2": "cooking-t2a" }, insight: [] },
        },
      },
    };

    const result = parseSave({
      schemaVersion: I9_SAVE_SCHEMA_VERSION,
      generatorVersion: 7,
      contentVersion: 8,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
      expect(result.save.game.satiety).toBe(100);
      expect(result.save.game.knownRecipes).toEqual([
        "warm_ration",
        "mushroom_skillet",
        "ash_club",
        "iron_knife",
        "healing_tonic",
        "steadying_tonic",
        "short_bow",
        "wooden_arrows",
        "signal_lantern",
        "power_cell",
        "rune_shard",
        "ward_charm",
        "hearth_feast",
        "herbal_tea",
      ]);
      expect(result.save.game.nodeHarvests).toEqual({});
      expect(result.save.game.quests.accepted["emberfall"]).toBeDefined();
    }
  });

  it("migrates an I8 save, preserving the character and adding NPC, quest, and economy state", () => {
    let game = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      game = moveGame(game, 0, 1);
    }

    const legacyGame = { ...game } as Record<string, unknown>;
    delete legacyGame.portalActive;
    delete legacyGame.coins;
    delete legacyGame.flags;
    delete legacyGame.npcs;
    delete legacyGame.quests;
    delete legacyGame.dialogue;
    delete legacyGame.vendorOpen;
    delete legacyGame.vendorSales;
    legacyGame.advancementVersion = 3;

    const result = parseSave({
      schemaVersion: PREVIOUS_SAVE_SCHEMA_VERSION,
      generatorVersion: 6,
      contentVersion: 7,
      savedAt: "2026-12-26T00:00:00.000Z",
      game: legacyGame,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.save.game.advancementVersion).toBe(ADVANCEMENT_VERSION);
      expect(result.save.game.portalActive).toBe(true);
      expect(result.save.game.coins).toBeGreaterThan(0);
      expect(result.save.game.npcs.town?.length).toBeGreaterThan(0);
      expect(result.save.game.quests.completed).toEqual(["ring_in_the_yard", "first_crossing"]);
      expect(result.save.game.dialogue).toBeNull();
      expect(result.save.game.vendorOpen).toBeNull();
      expect(result.save.game.character.name).toBe("Wanderer");
    }
  });

  it("round-trips and validates I10 satiety, recipes, and node harvests", () => {
    let game = createGame(12345);
    game = {
      ...game,
      satiety: 42,
      wellFedTurns: 4,
      resistanceTurns: 6,
      act: 4,
      knownRecipes: [...game.knownRecipes, "hearth_feast"],
      inventory: [...game.inventory, { id: "ward_charm", count: 1, quality: "plain", charges: 2 }],
      nodeHarvests: { "town:20,46": 2 },
    };
    const parsed = parseSave(clone(createSave(game)));

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.save.game.satiety).toBe(42);
      expect(parsed.save.game.wellFedTurns).toBe(4);
      expect(parsed.save.game.resistanceTurns).toBe(6);
      expect(parsed.save.game.act).toBe(4);
      expect(parsed.save.game.inventory.find((stack) => stack.id === "ward_charm")?.charges).toBe(
        2,
      );
      expect(parsed.save.game.knownRecipes).toContain("hearth_feast");
      expect(parsed.save.game.nodeHarvests).toEqual({ "town:20,46": 2 });
    }

    for (const patch of [
      { satiety: -1 },
      { satiety: 101 },
      { wellFedTurns: -1 },
      { resistanceTurns: -1 },
      { act: 0 },
      { act: 5 },
      { ending: "neither" as never },
      {
        inventory: [{ id: "ward_charm", count: 1, quality: "plain" as const, charges: -1 }],
      },
      { inventory: [{ id: "ward_charm", count: 1, quality: "plain" as const }] },
      {
        inventory: [{ id: "ward_charm", count: 1, quality: "plain" as const, charges: 4 }],
      },
      { knownRecipes: ["not-a-recipe"] },
      { nodeHarvests: { "town:20,46": -1 } },
    ]) {
      expect(parseSave(clone(createSave({ ...game, ...patch }))).ok).toBe(false);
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

type CurrentSaveRecord = {
  schemaVersion: number;
  generatorVersion: number;
  contentVersion: number;
  savedAt: string;
  game: Record<string, unknown>;
};

function parseMutated(mutate: (game: Record<string, unknown>) => void) {
  const save = JSON.parse(JSON.stringify(createSave(createGame(12345)))) as CurrentSaveRecord;
  mutate(save.game);
  return parseSave(save);
}

describe("I9 save-state validation", () => {
  it("accepts dialogue and vendor states separately", () => {
    const dialogueGame = createGame(12345);
    dialogueGame.dialogue = { npcId: "town_neighbor", nodeId: "start" };
    dialogueGame.vendorSales = { town_vendor: { day: 1, sold: { field_ration: 1 } } };

    expect(parseSave(JSON.parse(JSON.stringify(createSave(dialogueGame)))).ok).toBe(true);

    const vendorGame = createGame(12345);
    vendorGame.vendorOpen = "town_vendor";
    vendorGame.vendorSales = { town_vendor: { day: 1, sold: { field_ration: 1 } } };

    expect(parseSave(JSON.parse(JSON.stringify(createSave(vendorGame)))).ok).toBe(true);
  });

  it("rejects malformed NPC, quest, dialogue, vendor, flag, coin, and portal state", () => {
    const cases: Array<[string, (game: Record<string, unknown>) => void]> = [
      ["portalActive", (game) => (game.portalActive = "yes")],
      ["coins", (game) => (game.coins = -1)],
      ["flags", (game) => (game.flags = { seen: 1 })],
      ["npcs record", (game) => (game.npcs = [])],
      [
        "npcs array",
        (game) => {
          const npcs = game.npcs as { town: unknown };
          npcs.town = {};
        },
      ],
      [
        "npcs unknown area",
        (game) => {
          const npcs = game.npcs as Record<string, unknown>;
          npcs.nowhere = [];
        },
      ],
      [
        "npc id",
        (game) => {
          const npc = (game.npcs as { town: Array<Record<string, unknown>> }).town[0]!;
          npc.id = "nobody";
        },
      ],
      [
        "npc name",
        (game) => {
          const npc = (game.npcs as { town: Array<Record<string, unknown>> }).town[0]!;
          npc.name = "";
        },
      ],
      [
        "npc color",
        (game) => {
          const npc = (game.npcs as { town: Array<Record<string, unknown>> }).town[0]!;
          npc.color = "brown";
        },
      ],
      [
        "npc bounds",
        (game) => {
          const npc = (game.npcs as { town: Array<Record<string, unknown>> }).town[0]!;
          npc.x = 9999;
        },
      ],
      [
        "npc duplicate",
        (game) => {
          const town = (game.npcs as { town: Array<Record<string, unknown>> }).town;
          town[1]!.x = town[0]!.x;
          town[1]!.y = town[0]!.y;
        },
      ],
      ["quests record", (game) => (game.quests = null)],
      [
        "quests accepted record",
        (game) => {
          (game.quests as { accepted: unknown }).accepted = [];
        },
      ],
      [
        "quests completed array",
        (game) => {
          (game.quests as { completed: unknown }).completed = {};
        },
      ],
      [
        "quests tracked type",
        (game) => {
          (game.quests as { tracked: unknown }).tracked = 3;
        },
      ],
      [
        "quests completed unknown",
        (game) => {
          (game.quests as { completed: unknown[] }).completed = ["nope"];
        },
      ],
      [
        "quests completed duplicate",
        (game) => {
          (game.quests as { completed: unknown[] }).completed = [
            "ring_in_the_yard",
            "ring_in_the_yard",
          ];
        },
      ],
      [
        "quests accepted unknown",
        (game) => {
          (game.quests as { accepted: Record<string, unknown> }).accepted["nope"] = {
            progress: {},
          };
        },
      ],
      [
        "quests accepted completed",
        (game) => {
          (game.quests as { completed: string[] }).completed.push("ring_in_the_yard");
        },
      ],
      [
        "quests accepted entry",
        (game) => {
          (game.quests as { accepted: Record<string, unknown> }).accepted["side_hunt"] = {};
        },
      ],
      [
        "quests progress record",
        (game) => {
          const progress = (
            game.quests as {
              accepted: Record<string, { progress: unknown }>;
            }
          ).accepted["ring_in_the_yard"]!;
          progress.progress = [];
        },
      ],
      [
        "quests progress negative",
        (game) => {
          const progress = (
            game.quests as {
              accepted: Record<string, { progress: Record<string, unknown> }>;
            }
          ).accepted["ring_in_the_yard"]!;
          progress.progress["find_notes"] = -1;
        },
      ],
      [
        "quests progress high",
        (game) => {
          const progress = (
            game.quests as {
              accepted: Record<string, { progress: Record<string, unknown> }>;
            }
          ).accepted["ring_in_the_yard"]!;
          progress.progress["find_notes"] = 2;
        },
      ],
      [
        "quests progress type",
        (game) => {
          const progress = (
            game.quests as {
              accepted: Record<string, { progress: Record<string, unknown> }>;
            }
          ).accepted["ring_in_the_yard"]!;
          progress.progress["find_notes"] = "1";
        },
      ],
      [
        "quests tracked unknown",
        (game) => {
          (game.quests as { tracked: unknown }).tracked = "nope";
        },
      ],
      ["dialogue record", (game) => (game.dialogue = [])],
      ["dialogue npc id", (game) => (game.dialogue = { npcId: 1, nodeId: "start" })],
      ["dialogue node id", (game) => (game.dialogue = { npcId: "town_neighbor", nodeId: 1 })],
      ["dialogue unknown npc", (game) => (game.dialogue = { npcId: "nobody", nodeId: "start" })],
      [
        "dialogue unknown node",
        (game) => (game.dialogue = { npcId: "town_neighbor", nodeId: "nope" }),
      ],
      ["vendor open type", (game) => (game.vendorOpen = 3)],
      ["vendor open unknown", (game) => (game.vendorOpen = "nobody")],
      ["vendor sales record", (game) => (game.vendorSales = [])],
      [
        "vendor sales entry",
        (game) => {
          (game.vendorSales as Record<string, unknown>).town_vendor = [];
        },
      ],
      [
        "vendor sales day type",
        (game) => {
          (game.vendorSales as Record<string, { day: unknown }>).town_vendor = {
            day: "1",
          };
        },
      ],
      [
        "vendor sales day low",
        (game) => {
          (game.vendorSales as Record<string, { day: unknown }>).town_vendor = {
            day: 0,
          };
        },
      ],
      [
        "vendor sales sold record",
        (game) => {
          (game.vendorSales as Record<string, { sold: unknown }>).town_vendor = {
            sold: [],
          };
        },
      ],
      [
        "vendor sales item",
        (game) => {
          (game.vendorSales as Record<string, { sold: Record<string, unknown> }>).town_vendor = {
            sold: { nope: 1 },
          };
        },
      ],
      [
        "vendor sales negative",
        (game) => {
          (game.vendorSales as Record<string, { sold: Record<string, unknown> }>).town_vendor = {
            sold: { field_ration: -1 },
          };
        },
      ],
    ];

    for (const [label, mutate] of cases) {
      expect(parseMutated(mutate).ok, label).toBe(false);
    }
  });
});

describe("play log save-state validation", () => {
  it("requires a valid play log on current saves", () => {
    const cases: Array<[string, (game: Record<string, unknown>) => void]> = [
      [
        "missing",
        (game) => {
          delete game.playLog;
        },
      ],
      ["not array", (game) => (game.playLog = "bad")],
      ["null entry", (game) => (game.playLog = [null])],
      ["entry record", (game) => (game.playLog = [[]])],
      ["negative turn", (game) => (game.playLog = [{ turn: -1, message: "x" }])],
      ["turn type", (game) => (game.playLog = [{ turn: "0", message: "x" }])],
      ["message type", (game) => (game.playLog = [{ turn: 0, message: 1 }])],
      ["missing message", (game) => (game.playLog = [{ turn: 0 }])],
    ];

    for (const [label, mutate] of cases) {
      expect(parseMutated(mutate).ok, label).toBe(false);
    }
  });
});
