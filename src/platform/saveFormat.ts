import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  I5_SAVE_SCHEMA_VERSION,
  I6_SAVE_SCHEMA_VERSION,
  LEGACY_SAVE_SCHEMA_VERSION,
  PREVIOUS_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
} from "@rogueish/shared";
import type { SaveEnvelope as SharedSaveEnvelope } from "@rogueish/shared";
import { ADVANCEMENT, ADVANCEMENT_VERSION } from "../content/advancement";
import { ABILITY_IDS } from "../content/abilities";
import { getSkillInfo, getSkillNode, SKILL_IDS } from "../content/skills";
import { CALLINGS } from "../content/callings";
import { validateCharacterName } from "../engine/creation";
import { getItemDefinition, QUALITY_NAMES } from "../content/items";
import type { EquipSlot, ItemQuality } from "../content/items";
import { getMonsterDefinition, spawnMonsters } from "../content/monsters";
import type { SpawnedMonster } from "../content/monsters";
import { createAbilityScores, maxHpForAbilityScores } from "../engine/abilities";
import { isCallingId } from "../engine/creation";
import { maxHpForCharacter } from "../engine/classes";
import { createSkillStates } from "../engine/skills";
import type { AbilityScores } from "../engine/abilities";
import { createCharacter, createClock } from "../engine/character";
import type { CharacterState, ClockState, LogEntry } from "../engine/character";
import type { CaveEdge, CaveLevelSpec, CavePlan, SpecialSite } from "../engine/cave";
import type { GameState } from "../engine/game";
import { createGroundItems, createStarterKit } from "../engine/items";
import type { Equipment, GroundItem, ItemStack } from "../engine/items";
import { isTile } from "../engine/tiles";
import type { AreaKind, Position } from "../engine/tiles";
import type { AreaMap } from "../engine/world";

export type CurrentSave = SharedSaveEnvelope<GameState>;

export type SaveParseResult = { ok: true; save: CurrentSave } | { ok: false; reason: string };

const SLOTS: readonly EquipSlot[] = ["weapon", "body", "light", "charm"];
const QUALITIES = new Set<ItemQuality>(Object.keys(QUALITY_NAMES) as ItemQuality[]);
const AREA_KINDS = new Set<AreaKind>(["town", "interior", "cave"]);
const SPECIAL_SITES = new Set<SpecialSite>(["settlement", "shrine", "lake", "nest"]);
const EDGE_TILES = new Set<CaveEdge["tile"]>(["portal", "stairsUp", "stairsDown", "shaft"]);
const LEVEL_ROLES = new Set<CaveLevelSpec["role"]>(["main", "site"]);
const MONSTER_MODES = new Set<SpawnedMonster["mode"]>(["wander", "chase", "attack", "flee"]);
const LOG_TONES = new Set<LogEntry["tone"]>([
  "info",
  "combat",
  "reward",
  "danger",
  "rest",
  "training",
]);

function reject(reason: string): SaveParseResult {
  return { ok: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isInteger(value: unknown): value is number {
  return isNumber(value) && Number.isInteger(value);
}

function isPosition(value: unknown): value is Position {
  if (!isRecord(value)) {
    return false;
  }

  return isInteger(value.x) && isInteger(value.y) && value.x >= 0 && value.y >= 0;
}

function isSpecialSite(value: unknown): value is SpecialSite {
  return typeof value === "string" && SPECIAL_SITES.has(value as SpecialSite);
}

function isItemStack(value: unknown): value is ItemStack {
  if (!isRecord(value) || typeof value.id !== "string") {
    return false;
  }

  return (
    isInteger(value.count) &&
    value.count > 0 &&
    typeof value.quality === "string" &&
    QUALITIES.has(value.quality as ItemQuality) &&
    getItemDefinition(value.id) !== undefined
  );
}

function isEquipment(value: unknown): value is Equipment {
  if (!isRecord(value)) {
    return false;
  }

  return SLOTS.every((slot) => {
    const equipped = value[slot];
    return equipped === null || isItemStack(equipped);
  });
}

function isAreaMap(value: unknown): value is AreaMap {
  if (!isRecord(value)) {
    return false;
  }

  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.kind !== "string" ||
    !AREA_KINDS.has(value.kind as AreaKind) ||
    !isInteger(value.width) ||
    !isInteger(value.height) ||
    value.width <= 0 ||
    value.height <= 0 ||
    !Array.isArray(value.tiles) ||
    value.tiles.length !== value.width * value.height ||
    !value.tiles.every(isTile) ||
    !isPosition(value.arrival) ||
    !isNumber(value.fovRadius)
  ) {
    return false;
  }

  if (!isRecord(value.transitions)) {
    return false;
  }

  for (const [key, transition] of Object.entries(value.transitions)) {
    const index = Number(key);

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= value.width * value.height ||
      !isRecord(transition) ||
      typeof transition.to !== "string" ||
      !isPosition(transition.arrival)
    ) {
      return false;
    }
  }

  if (value.portal !== undefined && !isPosition(value.portal)) {
    return false;
  }

  return true;
}

function isAreaState(value: unknown): boolean {
  if (!isRecord(value) || !isAreaMap(value.map) || !Array.isArray(value.remembered)) {
    return false;
  }

  const map = value.map;

  return (
    value.remembered.length === map.width * map.height &&
    value.remembered.every((seen) => typeof seen === "boolean")
  );
}

function isCaveEdge(value: unknown): value is CaveEdge {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isPosition(value.from) &&
    isPosition(value.arrival) &&
    typeof value.to === "string" &&
    typeof value.tile === "string" &&
    EDGE_TILES.has(value.tile as CaveEdge["tile"])
  );
}

function isCaveLevel(value: unknown): value is CaveLevelSpec {
  if (!isRecord(value) || !Array.isArray(value.edges)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isInteger(value.depth) &&
    value.depth > 0 &&
    typeof value.band === "string" &&
    (value.site === null || isSpecialSite(value.site)) &&
    typeof value.role === "string" &&
    LEVEL_ROLES.has(value.role as CaveLevelSpec["role"]) &&
    isInteger(value.seed) &&
    isPosition(value.arrival) &&
    value.edges.every(isCaveEdge)
  );
}

function isCavePlan(value: unknown): value is CavePlan {
  if (!isRecord(value) || !isRecord(value.levels)) {
    return false;
  }

  return (
    typeof value.entry === "string" &&
    isInteger(value.mainCount) &&
    value.mainCount > 0 &&
    Object.values(value.levels).every(isCaveLevel) &&
    isRecord(value.levels[value.entry])
  );
}

function isAbilityScores(value: unknown): value is AbilityScores {
  if (!isRecord(value)) {
    return false;
  }

  return ABILITY_IDS.every((ability) => {
    const entry = value[ability];

    return (
      isRecord(entry) &&
      isInteger(entry.value) &&
      entry.value >= 1 &&
      isInteger(entry.practice) &&
      entry.practice >= 0
    );
  });
}

function isSkillState(skillId: (typeof SKILL_IDS)[number], value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.picks)) {
    return false;
  }

  const info = getSkillInfo(skillId);

  if (
    !info ||
    !isInteger(value.level) ||
    value.level < 1 ||
    value.level > ADVANCEMENT.skills.maxLevel ||
    !isInteger(value.practice) ||
    value.practice < 0 ||
    !isRecord(value.picks.regular) ||
    !Array.isArray(value.picks.insight) ||
    !value.picks.insight.every((entry) => typeof entry === "string")
  ) {
    return false;
  }

  if (
    value.level < ADVANCEMENT.skills.maxLevel &&
    value.practice >= (ADVANCEMENT.skills.levelCosts[value.level - 1] ?? Number.POSITIVE_INFINITY)
  ) {
    return false;
  }

  const regular = value.picks.regular;
  const regularIds = Object.values(regular).filter(
    (entry): entry is string => typeof entry === "string",
  );
  const insightIds = value.picks.insight as string[];
  const allPicked = [...regularIds, ...insightIds];

  if (new Set(allPicked).size !== allPicked.length) {
    return false;
  }

  for (const [tierKey, nodeId] of Object.entries(regular)) {
    if (typeof nodeId !== "string") {
      return false;
    }

    const node = getSkillNode(nodeId);

    if (
      !node ||
      node.skill !== skillId ||
      node.tier !== Number(tierKey) ||
      value.level < ADVANCEMENT.skills.tierLevels[node.tier - 1]!
    ) {
      return false;
    }
  }

  for (const nodeId of insightIds) {
    const node = getSkillNode(nodeId);

    if (
      !node ||
      node.skill !== skillId ||
      value.level < ADVANCEMENT.skills.tierLevels[node.tier - 1]! ||
      info.exclusiveTiers.includes(node.tier)
    ) {
      return false;
    }

    if (regular[String(node.tier)] === undefined) {
      const insightInTier = insightIds.filter((id) => getSkillNode(id)?.tier === node.tier);

      if (insightInTier.length >= 2) {
        return false;
      }
    }
  }

  return allPicked.every((nodeId) => {
    const node = getSkillNode(nodeId);
    return node?.prerequisites.every((prerequisite) => allPicked.includes(prerequisite));
  });
}

function isSkillStates(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }

  return SKILL_IDS.every((skillId) => isSkillState(skillId, value[skillId]));
}

function isCharacterState(value: unknown): value is CharacterState {
  if (
    !isRecord(value) ||
    !isAbilityScores(value.abilities) ||
    !isSkillStates(value.skills) ||
    typeof value.name !== "string" ||
    !validateCharacterName(value.name).ok ||
    !isCallingId(value.calling) ||
    !isInteger(value.classRank) ||
    value.classRank < 1 ||
    value.classRank > ADVANCEMENT.classes.ranks.length ||
    !isInteger(value.classStage) ||
    value.classStage < 1 ||
    value.classStage > ADVANCEMENT.classes.stagesPerRank ||
    !isInteger(value.classXp) ||
    value.classXp < 0 ||
    !(value.specialization === null || typeof value.specialization === "string")
  ) {
    return false;
  }

  if (value.specialization !== null) {
    const specialization = CALLINGS[value.calling].specializations.find(
      (entry) => entry.id === value.specialization,
    );

    if (!specialization || value.classRank < ADVANCEMENT.classes.specializationRankIndex + 1) {
      return false;
    }
  }

  const maxHp = maxHpForCharacter(value as unknown as CharacterState);

  return (
    isInteger(value.level) &&
    value.level >= ADVANCEMENT.character.startingLevel &&
    value.level <= ADVANCEMENT.character.maxLevel &&
    isInteger(value.xp) &&
    value.xp >= 0 &&
    isInteger(value.hp) &&
    value.hp >= 0 &&
    isInteger(value.maxHp) &&
    value.maxHp === maxHp &&
    value.hp <= value.maxHp &&
    isInteger(value.insight) &&
    value.insight >= 0 &&
    isInteger(value.kills) &&
    value.kills >= 0
  );
}

function isClockState(value: unknown): value is ClockState {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isInteger(value.day) &&
    value.day >= 1 &&
    isInteger(value.turnInDay) &&
    value.turnInDay >= 0 &&
    value.turnInDay < ADVANCEMENT.time.turnsPerDay
  );
}

function isMonsterState(value: unknown): value is SpawnedMonster {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    typeof value.species === "string" &&
    getMonsterDefinition(value.species) !== undefined &&
    isInteger(value.x) &&
    value.x >= 0 &&
    isInteger(value.y) &&
    value.y >= 0 &&
    isInteger(value.hp) &&
    value.hp > 0 &&
    isInteger(value.maxHp) &&
    value.maxHp > 0 &&
    value.hp <= value.maxHp &&
    typeof value.mode === "string" &&
    MONSTER_MODES.has(value.mode as SpawnedMonster["mode"])
  );
}

function isLogEntry(value: unknown): value is LogEntry {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isInteger(value.turn) &&
    value.turn >= 0 &&
    typeof value.message === "string" &&
    typeof value.tone === "string" &&
    LOG_TONES.has(value.tone as LogEntry["tone"])
  );
}

function isGameState(value: unknown): value is GameState {
  if (!isRecord(value) || !isRecord(value.areas) || !isCavePlan(value.cavePlan)) {
    return false;
  }

  if (
    !isInteger(value.seed) ||
    !isNumber(value.turns) ||
    !Number.isInteger(value.turns) ||
    value.turns < 0 ||
    typeof value.currentArea !== "string" ||
    !isRecord(value.areas[value.currentArea]) ||
    !isPosition(value.player) ||
    !Array.isArray(value.visible) ||
    !value.visible.every((seen) => typeof seen === "boolean") ||
    !Array.isArray(value.visited) ||
    !value.visited.every((areaId) => typeof areaId === "string") ||
    !Array.isArray(value.inventory) ||
    !value.inventory.every(isItemStack) ||
    !isEquipment(value.equipment) ||
    !isRecord(value.groundItems) ||
    !isInteger(value.advancementVersion) ||
    value.advancementVersion !== ADVANCEMENT_VERSION ||
    !isCharacterState(value.character) ||
    !isClockState(value.clock) ||
    !isRecord(value.monsters) ||
    typeof value.restLocked !== "boolean" ||
    typeof value.sneaking !== "boolean" ||
    typeof value.sprintRecovery !== "boolean" ||
    !(value.deathCause === null || typeof value.deathCause === "string") ||
    !Array.isArray(value.log) ||
    !value.log.every(isLogEntry)
  ) {
    return false;
  }

  const knownAreas = new Set<string>(Object.keys(value.areas));

  for (const areaId of value.visited as string[]) {
    if (!knownAreas.has(areaId)) {
      return false;
    }
  }

  for (const [areaId, areaState] of Object.entries(value.areas)) {
    if (!isAreaState(areaState)) {
      return false;
    }

    const map = (areaState as { map: AreaMap }).map;

    if (map.id !== areaId) {
      return false;
    }

    for (const transition of Object.values(map.transitions)) {
      if (!knownAreas.has(transition.to) && !(transition.to in value.cavePlan.levels)) {
        return false;
      }
    }
  }

  for (const level of Object.values(value.cavePlan.levels)) {
    for (const edge of level.edges) {
      if (!knownAreas.has(edge.to) && !(edge.to in value.cavePlan.levels)) {
        return false;
      }
    }
  }

  const current = (value.areas[value.currentArea] as { map: AreaMap }).map;

  if (
    value.player.x >= current.width ||
    value.player.y >= current.height ||
    value.visible.length !== current.width * current.height
  ) {
    return false;
  }

  for (const [areaId, monsters] of Object.entries(value.monsters)) {
    if (!Array.isArray(monsters) || !knownAreas.has(areaId)) {
      return false;
    }

    const map = (value.areas[areaId] as { map: AreaMap }).map;

    for (const monster of monsters) {
      if (!isMonsterState(monster) || monster.x >= map.width || monster.y >= map.height) {
        return false;
      }
    }
  }

  for (const [areaId, items] of Object.entries(value.groundItems)) {
    if (!Array.isArray(items) || !knownAreas.has(areaId)) {
      return false;
    }

    const map = (value.areas[areaId] as { map: AreaMap }).map;

    for (const item of items) {
      if (
        !isRecord(item) ||
        !isInteger(item.x) ||
        !isInteger(item.y) ||
        item.x < 0 ||
        item.y < 0 ||
        item.x >= map.width ||
        item.y >= map.height ||
        !isItemStack(item.stack)
      ) {
        return false;
      }
    }
  }

  return true;
}

function injectGroundItems(game: Record<string, unknown>): Record<string, GroundItem[]> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const caveLevels =
    isRecord(game.cavePlan) && isRecord(game.cavePlan.levels) ? game.cavePlan.levels : {};
  const groundItems: Record<string, GroundItem[]> = {};

  for (const [areaId, areaState] of Object.entries(game.areas)) {
    if (!isRecord(areaState) || !isAreaMap(areaState.map)) {
      return null;
    }

    const level = caveLevels[areaId];
    const site = isRecord(level) && isSpecialSite(level.site) ? level.site : null;
    groundItems[areaId] = createGroundItems(areaState.map, game.seed >>> 0, areaId, site);
  }

  return groundItems;
}

function migrateV1Game(game: unknown): Record<string, unknown> | null {
  if (!isRecord(game)) {
    return null;
  }

  const groundItems = injectGroundItems(game);

  if (!groundItems) {
    return null;
  }

  const starter = createStarterKit();

  return {
    ...game,
    inventory: starter.inventory,
    equipment: starter.equipment,
    groundItems,
  };
}

function migrateToI6Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const caveLevels =
    isRecord(game.cavePlan) && isRecord(game.cavePlan.levels) ? game.cavePlan.levels : {};
  const monsters: Record<string, SpawnedMonster[]> = {};

  for (const [areaId, areaState] of Object.entries(game.areas)) {
    if (!isAreaState(areaState)) {
      return null;
    }

    const map = (areaState as { map: AreaMap }).map;
    const level = caveLevels[areaId];
    const depth = isRecord(level) && isInteger(level.depth) ? level.depth : 1;
    const site = isRecord(level) && isSpecialSite(level.site) ? level.site : null;

    monsters[areaId] = spawnMonsters(map, game.seed >>> 0, areaId, depth, site);
  }

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    character: createCharacter(),
    clock: createClock(),
    monsters,
    restLocked: false,
    deathCause: null,
    log: [],
  };
}

function migrateToI7Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.character)) {
    return null;
  }

  const source = game.character;
  const abilities = createAbilityScores();
  const level = isInteger(source.level) ? source.level : 1;
  const maxHp = maxHpForAbilityScores(level, abilities);
  const hp = isInteger(source.hp) ? Math.min(maxHp, source.hp) : maxHp;

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    character: {
      ...source,
      hp,
      maxHp,
      abilities,
    },
    sneaking: false,
    sprintRecovery: false,
  };
}

function migrateToI8Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.character)) {
    return null;
  }

  const source = game.character;
  const nameValidation = validateCharacterName(source.name);
  const name = nameValidation.ok ? nameValidation.value : "Wanderer";
  const calling = isCallingId(source.calling) ? source.calling : "scholar";
  const skills = isSkillStates(source.skills) ? source.skills : createSkillStates();

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    character: {
      ...source,
      name,
      calling,
      classRank: isInteger(source.classRank) ? source.classRank : 1,
      classStage: isInteger(source.classStage) ? source.classStage : 1,
      classXp: isInteger(source.classXp) ? source.classXp : 0,
      specialization: typeof source.specialization === "string" ? source.specialization : null,
      skills,
    },
  };
}

export function createSave(game: GameState, savedAt = new Date().toISOString()): CurrentSave {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    generatorVersion: GENERATOR_VERSION,
    contentVersion: CONTENT_VERSION,
    savedAt,
    game,
  };
}

export function parseSave(value: unknown): SaveParseResult {
  try {
    if (!isRecord(value)) {
      return reject("save is not an object");
    }

    if (
      !isInteger(value.schemaVersion) ||
      typeof value.savedAt !== "string" ||
      !isNumber(value.generatorVersion) ||
      !isNumber(value.contentVersion)
    ) {
      return reject("save envelope is missing version or timestamp data");
    }

    if (value.schemaVersion > SAVE_SCHEMA_VERSION) {
      return reject("save was made by a newer version");
    }

    if (
      value.schemaVersion !== LEGACY_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I5_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I6_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== PREVIOUS_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== SAVE_SCHEMA_VERSION
    ) {
      return reject("unsupported save schema version");
    }

    let game = value.game;

    if (value.schemaVersion === LEGACY_SAVE_SCHEMA_VERSION) {
      const migrated = migrateV1Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I5_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI6Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I6_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI7Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= PREVIOUS_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI8Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    const migratedEnvelope = {
      ...value,
      schemaVersion: SAVE_SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      contentVersion: CONTENT_VERSION,
      game,
    };

    if (!isGameState(migratedEnvelope.game)) {
      return reject("save game data failed validation");
    }

    return { ok: true, save: migratedEnvelope as CurrentSave };
  } catch (error) {
    return reject(error instanceof Error ? error.message : "save could not be parsed");
  }
}
