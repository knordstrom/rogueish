import { describe, expect, it } from "vitest";
import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  I5_SAVE_SCHEMA_VERSION,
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
      advancementVersion: 2,
      character: {
        level: 1,
        xp: 0,
        hp: 20,
        maxHp: 20,
        insight: 1,
        kills: 0,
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
      },
      clock: { day: 1, turnInDay: 0 },
      monsters: {},
      restLocked: false,
      sneaking: false,
      sprintRecovery: false,
      deathCause: null,
      log: [{ turn: 0, message: "Ready.", tone: "info" }],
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

    const previous = {
      ...current,
      schemaVersion: PREVIOUS_SAVE_SCHEMA_VERSION,
      generatorVersion: 5,
      contentVersion: 5,
    };
    expect(validateSaveEnvelope(previous).ok).toBe(false);
    expect(validateSaveEnvelope(previous, { allowLegacy: true }).ok).toBe(true);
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
      { ...valid.game, character: null },
      { ...valid.game, character: { ...valid.game.character, hp: -1 } },
      { ...valid.game, clock: [] },
      { ...valid.game, monsters: [] },
      { ...valid.game, monsters: { town: "bad" } },
      { ...valid.game, restLocked: "yes" },
      { ...valid.game, sneaking: "yes" },
      { ...valid.game, sprintRecovery: "yes" },
      { ...valid.game, character: { ...valid.game.character, abilities: null } },
      { ...valid.game, deathCause: 3 },
      { ...valid.game, log: "bad" },
      { ...valid.game, log: [{ turn: 0, message: "x" }] },
    ];

    for (const game of invalidGames) {
      expect(validateSaveEnvelope({ ...valid, game }).ok).toBe(false);
    }
  });
});
