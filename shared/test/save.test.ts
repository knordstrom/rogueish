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
  PREVIOUS_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
  validateSaveEnvelope,
} from "../src/index.js";

function validSave() {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    generatorVersion: GENERATOR_VERSION,
    contentVersion: CONTENT_VERSION,
    savedAt: "2026-12-26T00:00:00.000Z",
    game: {
      seed: 12345,
      areas: {},
      cavePlan: {},
      currentArea: "town",
      player: { x: 0, y: 0 },
      visible: [true],
      turns: 0,
      visited: ["town"],
      inventory: [],
      equipment: {},
      groundItems: {},
      advancementVersion: 4,
      character: {
        level: 1,
        xp: 0,
        hp: 20,
        maxHp: 20,
        insight: 1,
        kills: 0,
        name: "Wanderer",
        calling: "scholar",
        classRank: 1,
        classStage: 1,
        classXp: 0,
        specialization: null,
        abilities: {
          strength: { value: 10, practice: 0 },
          dexterity: { value: 10, practice: 0 },
          agility: { value: 10, practice: 0 },
          speed: { value: 10, practice: 0 },
          healthiness: { value: 10, practice: 0 },
          musicality: { value: 10, practice: 0 },
          intelligence: { value: 10, practice: 0 },
          wisdom: { value: 10, practice: 0 },
          luck: { value: 10, practice: 0 },
          charisma: { value: 10, practice: 0 },
          looks: { value: 10, practice: 0 },
        },
        skills: {
          cooking: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          alchemy: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          electronics: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          enchanting: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          weaponsmithing: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          projectile_crafting: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          melee: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          ranged: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          defense: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          athletics: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          stealth: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          lore: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          persuasion: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          performance: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
          survival: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        },
      },
      clock: { day: 1, timestamp: Date.UTC(2026, 0, 1) / 1000 },
      monsters: {},
      restLocked: false,
      sneaking: false,
      sprintRecovery: false,
      portalActive: true,
      coins: 0,
      ending: null,
      flags: { seen: true },
      npcs: {
        town: [
          {
            id: "town_neighbor",
            name: "Mara",
            color: "#d19a66",
            x: 26,
            y: 46,
          },
        ],
      },
      quests: { accepted: {}, completed: [], tracked: null },
      dialogue: null,
      vendorOpen: null,
      vendorSales: {},
      deathCause: null,
      log: [{ turn: 0, message: "Ready.", tone: "info" }],
      playLog: [{ turn: 0, message: "Ready." }],
    },
  };
}

describe("save envelope validation", () => {
  it("accepts the current envelope and returns it", () => {
    const value = validSave();
    expect(validateSaveEnvelope(value)).toEqual({ ok: true, save: value });
  });

  it("rejects non-objects and unsupported versions", () => {
    for (const value of [null, [], "save", 2]) {
      expect(validateSaveEnvelope(value).ok).toBe(false);
    }

    for (const patch of [
      { schemaVersion: 3 },
      { generatorVersion: 5 },
      { contentVersion: 5 },
      { savedAt: 123 },
    ]) {
      expect(validateSaveEnvelope({ ...validSave(), ...patch }).ok).toBe(false);
    }
  });

  it("reads the previous I5 envelope only when asked for legacy loads", () => {
    const current = validSave();
    const legacy = {
      ...current,
      schemaVersion: I5_SAVE_SCHEMA_VERSION,
      generatorVersion: 4,
      contentVersion: 4,
      game: {
        seed: 1,
        areas: {},
        cavePlan: {},
        currentArea: "town",
        player: { x: 0, y: 0 },
        visible: [true],
        turns: 0,
        visited: ["town"],
        inventory: [],
        equipment: {},
        groundItems: {},
      },
    };

    expect(validateSaveEnvelope(legacy).ok).toBe(false);
    expect(validateSaveEnvelope(legacy, { allowLegacy: true }).ok).toBe(true);
    expect(validateSaveEnvelope({ ...legacy, schemaVersion: 1 }, { allowLegacy: true }).ok).toBe(
      false,
    );

    const i6 = {
      ...current,
      schemaVersion: I6_SAVE_SCHEMA_VERSION,
      generatorVersion: 5,
      contentVersion: 5,
    };
    expect(validateSaveEnvelope(i6).ok).toBe(false);
    expect(validateSaveEnvelope(i6, { allowLegacy: true }).ok).toBe(true);

    const i7 = {
      ...current,
      schemaVersion: I7_SAVE_SCHEMA_VERSION,
      generatorVersion: 6,
      contentVersion: 6,
    };
    expect(validateSaveEnvelope(i7).ok).toBe(false);
    expect(validateSaveEnvelope(i7, { allowLegacy: true }).ok).toBe(true);

    const i8 = {
      ...current,
      schemaVersion: PREVIOUS_SAVE_SCHEMA_VERSION,
      generatorVersion: 6,
      contentVersion: 7,
    };
    expect(validateSaveEnvelope(i8).ok).toBe(false);
    expect(validateSaveEnvelope(i8, { allowLegacy: true }).ok).toBe(true);

    const i9 = {
      ...current,
      schemaVersion: I9_SAVE_SCHEMA_VERSION,
      generatorVersion: 7,
      contentVersion: 8,
    };
    expect(validateSaveEnvelope(i9).ok).toBe(false);
    expect(validateSaveEnvelope(i9, { allowLegacy: true }).ok).toBe(true);

    const i10 = {
      ...current,
      schemaVersion: I10_SAVE_SCHEMA_VERSION,
      generatorVersion: 8,
      contentVersion: 9,
    };
    expect(validateSaveEnvelope(i10).ok).toBe(false);
    expect(validateSaveEnvelope(i10, { allowLegacy: true }).ok).toBe(true);

    const i11 = {
      ...current,
      schemaVersion: I11_SAVE_SCHEMA_VERSION,
      generatorVersion: 9,
      contentVersion: 10,
    };
    expect(validateSaveEnvelope(i11).ok).toBe(false);
    expect(validateSaveEnvelope(i11, { allowLegacy: true }).ok).toBe(true);

    const i12 = {
      ...current,
      schemaVersion: I12_SAVE_SCHEMA_VERSION,
      generatorVersion: 10,
      contentVersion: 11,
    };
    expect(validateSaveEnvelope(i12).ok).toBe(false);
    expect(validateSaveEnvelope(i12, { allowLegacy: true }).ok).toBe(true);

    const gameWithoutPlayLog: Record<string, unknown> = { ...current.game };
    delete gameWithoutPlayLog.playLog;
    const i13 = {
      ...current,
      schemaVersion: I13_SAVE_SCHEMA_VERSION,
      generatorVersion: 11,
      contentVersion: 12,
      game: gameWithoutPlayLog,
    };
    expect(validateSaveEnvelope(i13).ok).toBe(false);
    expect(validateSaveEnvelope(i13, { allowLegacy: true }).ok).toBe(true);

    const i16 = {
      ...current,
      schemaVersion: I16_SAVE_SCHEMA_VERSION,
      generatorVersion: 11,
      contentVersion: 12,
    };
    expect(validateSaveEnvelope(i16).ok).toBe(false);
    expect(validateSaveEnvelope(i16, { allowLegacy: true }).ok).toBe(true);
  });

  it("rejects malformed game state field by field", () => {
    const valid = validSave();
    const invalidGames = [
      null,
      [],
      {},
      { ...valid.game, areas: [] },
      { ...valid.game, cavePlan: [] },
      { ...valid.game, seed: -1 },
      { ...valid.game, seed: "1" },
      { ...valid.game, currentArea: 1 },
      { ...valid.game, player: null },
      { ...valid.game, player: { x: 0.5, y: 0 } },
      { ...valid.game, player: { x: 0, y: "0" } },
      { ...valid.game, visible: "yes" },
      { ...valid.game, visible: [1] },
      { ...valid.game, turns: -1 },
      { ...valid.game, turns: "1" },
      { ...valid.game, visited: "town" },
      { ...valid.game, visited: [1] },
      { ...valid.game, inventory: {} },
      { ...valid.game, equipment: [] },
      { ...valid.game, groundItems: [] },
      { ...valid.game, advancementVersion: 0 },
      { ...valid.game, ending: "neither" },
      { ...valid.game, character: null },
      { ...valid.game, character: { ...valid.game.character, hp: -1 } },
      { ...valid.game, clock: [] },
      { ...valid.game, clock: { day: 1 } },
      { ...valid.game, monsters: [] },
      { ...valid.game, monsters: { town: "bad" } },
      { ...valid.game, restLocked: "yes" },
      { ...valid.game, portalActive: "yes" },
      { ...valid.game, coins: -1 },
      { ...valid.game, flags: [] },
      { ...valid.game, npcs: [] },
      { ...valid.game, quests: null },
      { ...valid.game, dialogue: { npcId: 1, nodeId: "x" } },
      { ...valid.game, vendorOpen: 2 },
      {
        ...valid.game,
        dialogue: { npcId: "town_neighbor", nodeId: "start" },
        vendorOpen: "town_vendor",
      },
      { ...valid.game, vendorSales: [] },
      { ...valid.game, sneaking: "yes" },
      { ...valid.game, sprintRecovery: "yes" },
      { ...valid.game, character: { ...valid.game.character, abilities: null } },
      { ...valid.game, character: { ...valid.game.character, name: "" } },
      { ...valid.game, character: { ...valid.game.character, calling: 2 } },
      { ...valid.game, character: { ...valid.game.character, classRank: 0 } },
      { ...valid.game, character: { ...valid.game.character, classXp: -1 } },
      { ...valid.game, character: { ...valid.game.character, specialization: 2 } },
      { ...valid.game, character: { ...valid.game.character, skills: null } },
      {
        ...valid.game,
        character: {
          ...valid.game.character,
          skills: {
            ...valid.game.character.skills,
            melee: { level: 1, practice: 0, picks: null },
          },
        },
      },
      { ...valid.game, deathCause: 3 },
      { ...valid.game, log: "bad" },
      { ...valid.game, log: [{ turn: 0, message: "x" }] },
      { ...valid.game, playLog: undefined },
      { ...valid.game, playLog: "bad" },
      { ...valid.game, playLog: [null] },
      { ...valid.game, playLog: [{ turn: -1, message: "x" }] },
      { ...valid.game, playLog: [{ turn: "0", message: "x" }] },
      { ...valid.game, playLog: [{ turn: 0 }] },
      { ...valid.game, playLog: [{ message: "x" }] },
    ];

    for (const game of invalidGames) {
      expect(validateSaveEnvelope({ ...valid, game }).ok).toBe(false);
    }
  });
});
