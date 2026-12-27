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
import type { SaveEnvelope as SharedSaveEnvelope } from "@rogueish/shared";
import { ADVANCEMENT, ADVANCEMENT_VERSION } from "../content/advancement";
import { STARTING_RECIPE_IDS, getRecipeDefinition } from "../content/recipes";
import { ABILITY_IDS } from "../content/abilities";
import { getSkillInfo, getSkillNode, SKILL_IDS } from "../content/skills";
import { startAutoQuests } from "../engine/quests";
import { STARTING_COINS } from "../content/economy";
import { getDialogueTree } from "../content/dialogue";
import { getNpcTemplate } from "../content/npcs";
import { getVendorDefinition } from "../content/vendors";
import { createNpcsForWorld } from "../engine/npcs";
import { questCatalog } from "../engine/quests";
import type { NpcState } from "../engine/npcs";
import type { QuestLog } from "../engine/quests";
import { CALLINGS } from "../content/callings";
import { validateCharacterName } from "../engine/creation";
import { getItemDefinition, QUALITY_NAMES } from "../content/items";
import type { EquipSlot, ItemQuality } from "../content/items";
import { getMonsterDefinition, spawnMonsters } from "../content/monsters";
import type { SpawnedMonster } from "../content/monsters";
import { createAbilityScores, maxHpForAbilityScores } from "../engine/abilities";
import { isWalkable } from "../engine/tiles";
import { isCallingId } from "../engine/creation";
import { maxHpForCharacter } from "../engine/classes";
import { createSkillStates } from "../engine/skills";
import type { AbilityScores } from "../engine/abilities";
import { SECONDS_PER_DAY, createCharacter } from "../engine/character";
import type { CharacterState, ClockState, LogEntry, PlayLogEntry } from "../engine/character";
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
const SPECIAL_SITES = new Set<SpecialSite>(["settlement", "shrine", "lake", "nest", "resonator"]);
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

  const definition = getItemDefinition(value.id);

  if (
    definition === undefined ||
    !isInteger(value.count) ||
    value.count <= 0 ||
    typeof value.quality !== "string" ||
    !QUALITIES.has(value.quality as ItemQuality)
  ) {
    return false;
  }

  if (definition.charges === undefined) {
    return value.charges === undefined;
  }

  return isInteger(value.charges) && value.charges >= 0 && value.charges <= definition.charges;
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

  return isInteger(value.day) && value.day >= 1 && isNumber(value.timestamp);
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

function isPlayLogEntry(value: unknown): value is PlayLogEntry {
  if (!isRecord(value)) {
    return false;
  }

  return isInteger(value.turn) && value.turn >= 0 && typeof value.message === "string";
}

function isFlags(value: unknown): value is Record<string, boolean> {
  return isRecord(value) && Object.values(value).every((flag) => typeof flag === "boolean");
}

function isNpcState(value: unknown): value is NpcState {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    getNpcTemplate(value.id) !== undefined &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    typeof value.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(value.color) &&
    isInteger(value.x) &&
    isInteger(value.y)
  );
}

function isNpcs(value: unknown, areas: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }

  if (!isRecord(areas)) {
    return false;
  }

  const maps = new Map<string, AreaMap>();

  for (const areaId of Object.keys(value)) {
    const areaState = areas[areaId];
    if (!isRecord(areaState) || !isAreaMap((areaState as { map?: unknown }).map)) {
      return false;
    }
    maps.set(areaId, areaState.map as AreaMap);
  }

  for (const [areaId, npcs] of Object.entries(value)) {
    if (!Array.isArray(npcs)) {
      return false;
    }

    const map = maps.get(areaId);
    if (!map) {
      return false;
    }

    const used = new Set<string>();

    for (const npc of npcs) {
      if (
        !isNpcState(npc) ||
        npc.x < 0 ||
        npc.y < 0 ||
        npc.x >= map.width ||
        npc.y >= map.height ||
        !isWalkable(map.tiles[npc.y * map.width + npc.x]!) ||
        map.transitions[npc.y * map.width + npc.x] ||
        used.has(`${npc.x},${npc.y}`)
      ) {
        return false;
      }
      used.add(`${npc.x},${npc.y}`);
    }
  }

  return true;
}

function isQuestLog(value: unknown, seed: number): value is QuestLog {
  if (
    !isRecord(value) ||
    !isRecord(value.accepted) ||
    !Array.isArray(value.completed) ||
    !(value.tracked === null || typeof value.tracked === "string")
  ) {
    return false;
  }

  const catalog = questCatalog(seed);
  const completed = value.completed as unknown[];

  if (
    completed.some((id) => typeof id !== "string" || !Object.hasOwn(catalog, id)) ||
    new Set(completed).size !== completed.length
  ) {
    return false;
  }

  for (const [questId, active] of Object.entries(value.accepted)) {
    const definition = Object.hasOwn(catalog, questId) ? catalog[questId] : undefined;

    if (
      !definition ||
      completed.includes(questId) ||
      !isRecord(active) ||
      !isRecord(active.progress)
    ) {
      return false;
    }

    for (const objective of definition.objectives) {
      const progress = active.progress[objective.id];

      if (
        progress !== undefined &&
        (!isInteger(progress) || progress < 0 || progress > objective.count)
      ) {
        return false;
      }
    }
  }

  if (value.tracked !== null && !Object.hasOwn(catalog, value.tracked)) {
    return false;
  }

  return true;
}

function isDialogueState(value: unknown): boolean {
  if (value === null) {
    return true;
  }

  if (!isRecord(value) || typeof value.npcId !== "string" || typeof value.nodeId !== "string") {
    return false;
  }

  const template = getNpcTemplate(value.npcId);
  const tree = template ? getDialogueTree(template.dialogueId) : undefined;

  return Boolean(tree && Object.hasOwn(tree.nodes, value.nodeId));
}

function isVendorSales(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }

  for (const [vendorId, sales] of Object.entries(value)) {
    const vendor = getVendorDefinition(vendorId);

    if (
      !vendor ||
      !isRecord(sales) ||
      !isInteger(sales.day) ||
      sales.day < 1 ||
      !isRecord(sales.sold)
    ) {
      return false;
    }

    for (const [itemId, sold] of Object.entries(sales.sold)) {
      if (!vendor.stock.some((entry) => entry.itemId === itemId) || !isInteger(sold) || sold < 0) {
        return false;
      }
    }
  }

  return true;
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
    !isNumber(value.satiety) ||
    value.satiety < 0 ||
    value.satiety > ADVANCEMENT.hunger.maxSatiety ||
    !isInteger(value.wellFedTurns) ||
    value.wellFedTurns < 0 ||
    !isInteger(value.resistanceTurns) ||
    value.resistanceTurns < 0 ||
    !isInteger(value.act) ||
    value.act < 1 ||
    value.act > 4 ||
    (value.ending !== null && value.ending !== "bind" && value.ending !== "seal") ||
    !Array.isArray(value.knownRecipes) ||
    !value.knownRecipes.every(
      (recipeId) =>
        (typeof recipeId === "string" &&
          (STARTING_RECIPE_IDS as readonly string[]).includes(recipeId)) ||
        (typeof recipeId === "string" && getRecipeDefinition(recipeId) !== undefined),
    ) ||
    !isRecord(value.nodeHarvests) ||
    !Object.values(value.nodeHarvests).every((day) => isInteger(day) && day >= 0) ||
    typeof value.portalActive !== "boolean" ||
    !isInteger(value.coins) ||
    value.coins < 0 ||
    !isFlags(value.flags) ||
    !isInteger(value.seed) ||
    !isQuestLog(value.quests, value.seed >>> 0) ||
    !isDialogueState(value.dialogue) ||
    !(
      value.vendorOpen === null ||
      (typeof value.vendorOpen === "string" && getVendorDefinition(value.vendorOpen) !== undefined)
    ) ||
    !isVendorSales(value.vendorSales) ||
    !(value.deathCause === null || typeof value.deathCause === "string") ||
    !Array.isArray(value.log) ||
    !value.log.every(isLogEntry) ||
    !Array.isArray(value.playLog) ||
    !value.playLog.every(isPlayLogEntry)
  ) {
    return false;
  }

  const knownAreas = new Set<string>(Object.keys(value.areas));

  if (!isNpcs(value.npcs, value.areas)) {
    return false;
  }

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
    clock: { day: 1, turnInDay: 0 },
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

function migrateToI9Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const seed = game.seed >>> 0;
  const maps: Record<string, AreaMap> = {};
  const occupied = new Map<string, Set<string>>();

  for (const [areaId, area] of Object.entries(game.areas)) {
    if (!isRecord(area) || !isAreaMap(area.map)) {
      return null;
    }

    maps[areaId] = area.map;
  }

  if (isRecord(game.monsters)) {
    for (const [areaId, monsters] of Object.entries(game.monsters)) {
      if (!Array.isArray(monsters)) {
        continue;
      }

      const occupiedInArea = occupied.get(areaId) ?? new Set<string>();

      for (const monster of monsters) {
        if (isRecord(monster) && isInteger(monster.x) && isInteger(monster.y)) {
          occupiedInArea.add(`${monster.x},${monster.y}`);
        }
      }
      occupied.set(areaId, occupiedInArea);
    }
  }

  if (typeof game.currentArea === "string" && isPosition(game.player)) {
    const occupiedInArea = occupied.get(game.currentArea) ?? new Set<string>();
    occupiedInArea.add(`${game.player.x},${game.player.y}`);
    occupied.set(game.currentArea, occupiedInArea);
  }

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    portalActive: true,
    coins: STARTING_COINS,
    flags: {},
    npcs: createNpcsForWorld(seed, maps, Object.fromEntries(occupied)),
    quests: {
      accepted: {},
      completed: ["ring_in_the_yard", "first_crossing"],
      tracked: null,
    },
    dialogue: null,
    vendorOpen: null,
    vendorSales: {},
  };
}

function migrateToI10Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const known = new Set<string>(STARTING_RECIPE_IDS);

  if (Array.isArray(game.knownRecipes)) {
    for (const recipeId of game.knownRecipes) {
      if (typeof recipeId === "string" && getRecipeDefinition(recipeId)) {
        known.add(recipeId);
      }
    }
  }

  if (isRecord(game.character) && isRecord(game.character.skills)) {
    for (const skill of Object.values(game.character.skills)) {
      if (!isRecord(skill) || !isRecord(skill.picks)) {
        continue;
      }

      const picked = [
        ...(isRecord(skill.picks.regular) ? Object.values(skill.picks.regular) : []),
        ...(Array.isArray(skill.picks.insight) ? skill.picks.insight : []),
      ];

      for (const nodeId of picked) {
        if (typeof nodeId !== "string") {
          continue;
        }

        for (const recipeId of getSkillNode(nodeId)?.recipes ?? []) {
          known.add(recipeId);
        }
      }
    }
  }

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    satiety: isInteger(game.satiety)
      ? Math.max(0, Math.min(ADVANCEMENT.hunger.maxSatiety, game.satiety))
      : ADVANCEMENT.hunger.startingSatiety,
    wellFedTurns: isInteger(game.wellFedTurns) ? Math.max(0, game.wellFedTurns) : 0,
    knownRecipes: [...known],
    nodeHarvests: isRecord(game.nodeHarvests) ? game.nodeHarvests : {},
  };
}

function migrateToI11Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const completed =
    isRecord(game.quests) && Array.isArray(game.quests.completed)
      ? game.quests.completed.filter((entry): entry is string => typeof entry === "string")
      : [];
  const derivedAct = completed.includes("current_falters")
    ? 3
    : completed.includes("emberfall")
      ? 2
      : 1;
  const known = new Set<string>(STARTING_RECIPE_IDS);

  if (Array.isArray(game.knownRecipes)) {
    for (const recipeId of game.knownRecipes) {
      if (typeof recipeId === "string" && getRecipeDefinition(recipeId)) {
        known.add(recipeId);
      }
    }
  }

  if (isRecord(game.character) && isRecord(game.character.skills)) {
    for (const skill of Object.values(game.character.skills)) {
      if (!isRecord(skill) || !isRecord(skill.picks)) {
        continue;
      }

      const picked = [
        ...(isRecord(skill.picks.regular) ? Object.values(skill.picks.regular) : []),
        ...(Array.isArray(skill.picks.insight) ? skill.picks.insight : []),
      ];

      for (const nodeId of picked) {
        if (typeof nodeId !== "string") {
          continue;
        }

        for (const recipeId of getSkillNode(nodeId)?.recipes ?? []) {
          known.add(recipeId);
        }
      }
    }
  }

  let act = isInteger(game.act) && game.act >= 1 && game.act <= 4 ? game.act : derivedAct;

  if (completed.includes("current_falters")) {
    act = Math.max(act, 3);
  } else if (completed.includes("emberfall")) {
    act = Math.max(act, 2);
  }

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    act,
    resistanceTurns: isInteger(game.resistanceTurns) ? Math.max(0, game.resistanceTurns) : 0,
    knownRecipes: [...known],
  };
}

function migrateToI12Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const completed =
    isRecord(game.quests) && Array.isArray(game.quests.completed)
      ? game.quests.completed.filter((entry): entry is string => typeof entry === "string")
      : [];
  const act = completed.includes("hold_the_line")
    ? 4
    : isInteger(game.act) && game.act >= 1 && game.act <= 4
      ? game.act
      : 1;
  const known = new Set<string>(STARTING_RECIPE_IDS);

  if (Array.isArray(game.knownRecipes)) {
    for (const recipeId of game.knownRecipes) {
      if (typeof recipeId === "string" && getRecipeDefinition(recipeId)) {
        known.add(recipeId);
      }
    }
  }

  if (isRecord(game.character) && isRecord(game.character.skills)) {
    for (const skill of Object.values(game.character.skills)) {
      if (!isRecord(skill) || !isRecord(skill.picks)) {
        continue;
      }

      const picked = [
        ...(isRecord(skill.picks.regular) ? Object.values(skill.picks.regular) : []),
        ...(Array.isArray(skill.picks.insight) ? skill.picks.insight : []),
      ];

      for (const nodeId of picked) {
        if (typeof nodeId !== "string") {
          continue;
        }

        for (const recipeId of getSkillNode(nodeId)?.recipes ?? []) {
          known.add(recipeId);
        }
      }
    }
  }

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    act,
    knownRecipes: [...known],
  };
}

function migrateToI13Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const completed =
    isRecord(game.quests) && Array.isArray(game.quests.completed)
      ? game.quests.completed.filter((entry): entry is string => typeof entry === "string")
      : [];
  const act = completed.includes("hold_the_line")
    ? 4
    : isInteger(game.act) && game.act >= 1 && game.act <= 4
      ? game.act
      : 1;

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    act,
    ending: game.ending === "bind" || game.ending === "seal" ? game.ending : null,
  };
}

function migrateToI16Game(game: Record<string, unknown>): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed)) {
    return null;
  }

  const playLog =
    Array.isArray(game.playLog) && game.playLog.every(isPlayLogEntry) ? game.playLog : [];

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    playLog,
  };
}

const LEGACY_TURNS_PER_DAY = 200;

function savedAtYear(savedAt: string): number | null {
  const parsed = Date.parse(savedAt);

  return Number.isFinite(parsed) ? new Date(parsed).getUTCFullYear() : null;
}

function migrateToCalendarGame(
  game: Record<string, unknown>,
  savedAt: string,
): Record<string, unknown> | null {
  if (!isRecord(game.areas) || !isInteger(game.seed) || !isRecord(game.clock)) {
    return null;
  }

  const clock = game.clock;

  if (isInteger(clock.day) && clock.day >= 1 && isNumber(clock.timestamp)) {
    return { ...game, advancementVersion: ADVANCEMENT_VERSION };
  }

  const day = isInteger(clock.day) && clock.day >= 1 ? clock.day : 1;
  const turnInDay = isInteger(clock.turnInDay) && clock.turnInDay >= 0 ? clock.turnInDay : 0;
  const year = savedAtYear(savedAt) ?? new Date().getFullYear();
  const timestamp =
    Date.UTC(year, 0, 1) / 1000 +
    (day - 1) * SECONDS_PER_DAY +
    (turnInDay / LEGACY_TURNS_PER_DAY) * SECONDS_PER_DAY;

  return {
    ...game,
    advancementVersion: ADVANCEMENT_VERSION,
    clock: { day, timestamp },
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
      value.schemaVersion !== I7_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== PREVIOUS_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I9_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I10_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I11_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I12_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I13_SAVE_SCHEMA_VERSION &&
      value.schemaVersion !== I16_SAVE_SCHEMA_VERSION &&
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

    if (value.schemaVersion <= I7_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI8Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= PREVIOUS_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI9Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I9_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI10Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I10_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI11Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I11_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI12Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I12_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI13Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I13_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToI16Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    }

    if (value.schemaVersion <= I16_SAVE_SCHEMA_VERSION) {
      if (!isRecord(game)) {
        return reject("legacy save cannot be migrated");
      }

      const migrated = migrateToCalendarGame(game, value.savedAt);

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

    const reconciledGame = startAutoQuests(migratedEnvelope.game);
    const reconciledEnvelope = { ...migratedEnvelope, game: reconciledGame };

    if (!isGameState(reconciledEnvelope.game)) {
      return reject("save game data failed validation");
    }

    return { ok: true, save: reconciledEnvelope as CurrentSave };
  } catch (error) {
    return reject(error instanceof Error ? error.message : "save could not be parsed");
  }
}
