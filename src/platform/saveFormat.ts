import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  LEGACY_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
} from "@rogueish/shared";
import type { SaveEnvelope as SharedSaveEnvelope } from "@rogueish/shared";
import { getItemDefinition, QUALITY_NAMES } from "../content/items";
import type { EquipSlot, ItemQuality } from "../content/items";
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
    !isRecord(value.groundItems)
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

    let game = value.game;

    if (value.schemaVersion === LEGACY_SAVE_SCHEMA_VERSION) {
      const migrated = migrateV1Game(game);

      if (!migrated) {
        return reject("legacy save cannot be migrated");
      }

      game = migrated;
    } else if (value.schemaVersion !== SAVE_SCHEMA_VERSION) {
      return reject("unsupported save schema version");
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
