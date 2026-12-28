export const SAVE_SCHEMA_VERSION = 12;
export const I16_SAVE_SCHEMA_VERSION = 11;
export const I13_SAVE_SCHEMA_VERSION = 10;
export const I12_SAVE_SCHEMA_VERSION = 9;
export const I11_SAVE_SCHEMA_VERSION = 8;
export const I10_SAVE_SCHEMA_VERSION = 7;
export const I9_SAVE_SCHEMA_VERSION = 6;
export const PREVIOUS_SAVE_SCHEMA_VERSION = 5;
export const I7_SAVE_SCHEMA_VERSION = 4;
export const I6_SAVE_SCHEMA_VERSION = 3;
export const I5_SAVE_SCHEMA_VERSION = 2;
export const LEGACY_SAVE_SCHEMA_VERSION = 1;
export const GENERATOR_VERSION = 11;
export const CONTENT_VERSION = 12;

export interface SaveEnvelope<TGame = unknown> {
  schemaVersion: number;
  generatorVersion: number;
  contentVersion: number;
  savedAt: string;
  game: TGame;
}

export type SaveEnvelopeValidation =
  { ok: true; save: SaveEnvelope } | { ok: false; error: string };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface SaveEnvelopeValidationOptions {
  /** The server needs to read I5 snapshots so the client can migrate them. */
  allowLegacy?: boolean;
}

export function validateSaveEnvelope(
  value: unknown,
  options: SaveEnvelopeValidationOptions = {},
): SaveEnvelopeValidation {
  if (!record(value)) {
    return { ok: false, error: "save envelope is not an object" };
  }

  const current =
    value.schemaVersion === SAVE_SCHEMA_VERSION &&
    value.generatorVersion === GENERATOR_VERSION &&
    value.contentVersion === CONTENT_VERSION;
  const legacy =
    options.allowLegacy === true &&
    ((value.schemaVersion === I5_SAVE_SCHEMA_VERSION &&
      value.generatorVersion === 4 &&
      value.contentVersion === 4) ||
      (value.schemaVersion === I6_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 5 &&
        value.contentVersion === 5) ||
      (value.schemaVersion === I7_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 6 &&
        value.contentVersion === 6) ||
      (value.schemaVersion === PREVIOUS_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 6 &&
        value.contentVersion === 7) ||
      (value.schemaVersion === I9_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 7 &&
        value.contentVersion === 8) ||
      (value.schemaVersion === I10_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 8 &&
        value.contentVersion === 9) ||
      (value.schemaVersion === I11_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 9 &&
        value.contentVersion === 10) ||
      (value.schemaVersion === I12_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 10 &&
        value.contentVersion === 11) ||
      (value.schemaVersion === I13_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 11 &&
        value.contentVersion === 12) ||
      (value.schemaVersion === I16_SAVE_SCHEMA_VERSION &&
        value.generatorVersion === 11 &&
        value.contentVersion === 12));

  if ((!current && !legacy) || typeof value.savedAt !== "string") {
    return { ok: false, error: "save envelope versions are unsupported" };
  }

  const game = value.game;

  if (!record(game) || !record(game.areas) || !record(game.cavePlan)) {
    return { ok: false, error: "save game data is invalid" };
  }

  const baseValid =
    Number.isInteger(game.seed) &&
    (game.seed as number) >= 0 &&
    typeof game.currentArea === "string" &&
    record(game.player) &&
    Number.isInteger(game.player.x) &&
    Number.isInteger(game.player.y) &&
    Array.isArray(game.visible) &&
    game.visible.every((seen) => typeof seen === "boolean") &&
    Number.isInteger(game.turns) &&
    (game.turns as number) >= 0 &&
    Array.isArray(game.visited) &&
    game.visited.every((areaId) => typeof areaId === "string") &&
    Array.isArray(game.inventory) &&
    record(game.equipment) &&
    record(game.groundItems);

  if (!baseValid) {
    return { ok: false, error: "save game state is invalid" };
  }

  if (legacy) {
    return { ok: true, save: value as unknown as SaveEnvelope };
  }

  const character = game.character;
  const clock = game.clock;
  const log = game.log;

  const currentValid =
    Number.isInteger(game.advancementVersion) &&
    (game.advancementVersion as number) >= 1 &&
    (game.ending === null || game.ending === "bind" || game.ending === "seal") &&
    record(character) &&
    Number.isInteger(character.level) &&
    (character.level as number) >= 1 &&
    Number.isInteger(character.xp) &&
    (character.xp as number) >= 0 &&
    Number.isInteger(character.hp) &&
    (character.hp as number) >= 0 &&
    Number.isInteger(character.maxHp) &&
    (character.maxHp as number) > 0 &&
    Number.isInteger(character.insight) &&
    (character.insight as number) >= 0 &&
    Number.isInteger(character.kills) &&
    (character.kills as number) >= 0 &&
    typeof character.name === "string" &&
    character.name.length > 0 &&
    typeof character.calling === "string" &&
    Number.isInteger(character.classRank) &&
    (character.classRank as number) >= 1 &&
    Number.isInteger(character.classStage) &&
    (character.classStage as number) >= 1 &&
    Number.isInteger(character.classXp) &&
    (character.classXp as number) >= 0 &&
    (character.specialization === null || typeof character.specialization === "string") &&
    record(character.skills) &&
    Object.values(character.skills).every(
      (skill) =>
        record(skill) &&
        Number.isInteger(skill.level) &&
        (skill.level as number) >= 1 &&
        Number.isInteger(skill.practice) &&
        (skill.practice as number) >= 0 &&
        record(skill.picks) &&
        record(skill.picks.regular) &&
        Array.isArray(skill.picks.insight),
    ) &&
    record(character.abilities) &&
    Object.values(character.abilities).every(
      (ability) =>
        record(ability) &&
        Number.isInteger(ability.value) &&
        (ability.value as number) >= 0 &&
        Number.isInteger(ability.practice) &&
        (ability.practice as number) >= 0,
    ) &&
    record(clock) &&
    Number.isInteger(clock.day) &&
    (clock.day as number) >= 1 &&
    typeof clock.timestamp === "number" &&
    Number.isFinite(clock.timestamp) &&
    record(game.monsters) &&
    Object.values(game.monsters).every(
      (monsters) =>
        Array.isArray(monsters) &&
        monsters.every(
          (monster) =>
            record(monster) &&
            typeof monster.id === "string" &&
            typeof monster.species === "string" &&
            Number.isInteger(monster.x) &&
            (monster.x as number) >= 0 &&
            Number.isInteger(monster.y) &&
            (monster.y as number) >= 0 &&
            Number.isInteger(monster.hp) &&
            Number.isInteger(monster.maxHp) &&
            typeof monster.mode === "string",
        ),
    ) &&
    typeof game.restLocked === "boolean" &&
    typeof game.sneaking === "boolean" &&
    typeof game.sprintRecovery === "boolean" &&
    typeof game.portalActive === "boolean" &&
    Number.isInteger(game.coins) &&
    (game.coins as number) >= 0 &&
    record(game.flags) &&
    Object.values(game.flags).every((flag) => typeof flag === "boolean") &&
    record(game.npcs) &&
    Object.values(game.npcs).every(
      (npcs) =>
        Array.isArray(npcs) &&
        npcs.every(
          (npc) =>
            record(npc) &&
            typeof npc.id === "string" &&
            typeof npc.name === "string" &&
            typeof npc.color === "string" &&
            Number.isInteger(npc.x) &&
            Number.isInteger(npc.y),
        ),
    ) &&
    record(game.quests) &&
    record(game.quests.accepted) &&
    Array.isArray(game.quests.completed) &&
    (game.quests.tracked === null || typeof game.quests.tracked === "string") &&
    (game.dialogue === null ||
      (record(game.dialogue) &&
        typeof game.dialogue.npcId === "string" &&
        typeof game.dialogue.nodeId === "string")) &&
    (game.vendorOpen === null || typeof game.vendorOpen === "string") &&
    (game.dialogue === null || game.vendorOpen === null) &&
    record(game.vendorSales) &&
    (game.deathCause === null || typeof game.deathCause === "string") &&
    Array.isArray(log) &&
    log.every(
      (entry) =>
        record(entry) &&
        Number.isInteger(entry.turn) &&
        (entry.turn as number) >= 0 &&
        typeof entry.message === "string" &&
        typeof entry.tone === "string",
    ) &&
    Array.isArray(game.playLog) &&
    game.playLog.every(
      (entry) =>
        record(entry) &&
        Number.isInteger(entry.turn) &&
        (entry.turn as number) >= 0 &&
        typeof entry.message === "string",
    );

  if (!currentValid) {
    return { ok: false, error: "save game state is invalid" };
  }

  return { ok: true, save: value as unknown as SaveEnvelope };
}
