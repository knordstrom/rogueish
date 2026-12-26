import { getItemDefinition } from "../content/items";
import { computeFov } from "./fov";
import { isWalkable } from "./tiles";
import { generateWorld } from "./town";
import { generateCaveLevel } from "./cave";
import type { CavePlan } from "./cave";
import type { AreaId, Position, Tile } from "./tiles";
import type { AreaMap } from "./world";
import { addStack, createGroundItems, createStarterKit, lightRadiusOf, removeOne } from "./items";
import type { Equipment, GroundItem, ItemStack } from "./items";

export interface AreaState {
  map: AreaMap;
  remembered: boolean[];
}

export interface GameState {
  seed: number;
  areas: Record<AreaId, AreaState>;
  currentArea: AreaId;
  player: Position;
  visible: boolean[];
  turns: number;
  visited: AreaId[];
  cavePlan: CavePlan;
  inventory: ItemStack[];
  equipment: Equipment;
  groundItems: Record<AreaId, GroundItem[]>;
}

const DARKNESS_SIGHT = 1;

function visionRadius(state: GameState, map: AreaMap): number {
  if (map.kind === "cave") {
    const lightRadius = lightRadiusOf(state.equipment.light);
    return lightRadius > 0 ? lightRadius : DARKNESS_SIGHT;
  }

  return map.fovRadius;
}

function withVision(state: GameState, areaId: AreaId, player: Position): GameState {
  const area = state.areas[areaId]!;
  const visible = computeFov(area.map, player, visionRadius(state, area.map));
  const remembered = area.remembered.slice();

  for (let index = 0; index < visible.length; index += 1) {
    if (visible[index]) {
      remembered[index] = true;
    }
  }

  return {
    ...state,
    currentArea: areaId,
    player,
    visible,
    areas: {
      ...state.areas,
      [areaId]: {
        ...area,
        remembered,
      },
    },
  };
}

export function createGame(seed: number): GameState {
  const normalizedSeed = seed >>> 0;
  const world = generateWorld(normalizedSeed);
  const areas: Record<AreaId, AreaState> = {};
  const groundItems: Record<AreaId, GroundItem[]> = {};
  const starterKit = createStarterKit();

  for (const [id, map] of Object.entries(world.areas)) {
    areas[id] = {
      map,
      remembered: Array.from({ length: map.width * map.height }, () => false),
    };
    groundItems[id] = createGroundItems(
      map,
      normalizedSeed,
      id,
      world.cavePlan.levels[id]?.site ?? null,
    );
  }

  const state: GameState = {
    seed: normalizedSeed,
    areas,
    currentArea: world.startArea,
    player: world.startPlayer,
    visible: [],
    turns: 0,
    visited: [world.startArea],
    cavePlan: world.cavePlan,
    inventory: starterKit.inventory,
    equipment: starterKit.equipment,
    groundItems,
  };

  return withVision(state, world.startArea, world.startPlayer);
}

function tileAt(area: AreaState, x: number, y: number): Tile {
  return area.map.tiles[y * area.map.width + x]!;
}

export function moveGame(state: GameState, deltaX: number, deltaY: number): GameState {
  const area = state.areas[state.currentArea]!;
  const x = state.player.x + deltaX;
  const y = state.player.y + deltaY;

  if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
    return state;
  }

  const tile = tileAt(area, x, y);

  if (!isWalkable(tile)) {
    return state;
  }

  const turns = state.turns + 1;
  const transition = area.map.transitions[y * area.map.width + x];

  if (transition) {
    const visited = state.visited.includes(transition.to)
      ? state.visited
      : [...state.visited, transition.to];
    let areas = state.areas;
    let groundItems = state.groundItems;

    if (!areas[transition.to]) {
      const spec = state.cavePlan.levels[transition.to]!;
      const map = generateCaveLevel(spec);
      areas = {
        ...areas,
        [transition.to]: {
          map,
          remembered: Array.from({ length: map.width * map.height }, () => false),
        },
      };
      groundItems = {
        ...groundItems,
        [transition.to]: createGroundItems(map, state.seed, transition.to, spec.site),
      };
    }

    return withVision(
      { ...state, areas, groundItems, turns, visited },
      transition.to,
      transition.arrival,
    );
  }

  return withVision({ ...state, turns }, state.currentArea, { x, y });
}

function finishItemAction(state: GameState): GameState {
  return withVision({ ...state, turns: state.turns + 1 }, state.currentArea, state.player);
}

export function pickupItems(state: GameState): GameState {
  const area = state.groundItems[state.currentArea] ?? [];
  const here = area.filter((item) => item.x === state.player.x && item.y === state.player.y);

  if (here.length === 0) {
    return state;
  }

  let inventory = state.inventory;

  for (const item of here) {
    inventory = addStack(inventory, item.stack);
  }

  return finishItemAction({
    ...state,
    inventory,
    groundItems: {
      ...state.groundItems,
      [state.currentArea]: area.filter(
        (item) => !(item.x === state.player.x && item.y === state.player.y),
      ),
    },
  });
}

function addGroundStack(ground: GroundItem[], position: Position, stack: ItemStack): GroundItem[] {
  const definition = getItemDefinition(stack.id);

  if (definition?.stackable) {
    const index = ground.findIndex(
      (item) =>
        item.x === position.x &&
        item.y === position.y &&
        item.stack.id === stack.id &&
        item.stack.quality === stack.quality,
    );

    if (index >= 0) {
      const next = ground.slice();
      const existing = next[index]!;
      next[index] = {
        ...existing,
        stack: { ...existing.stack, count: existing.stack.count + stack.count },
      };
      return next;
    }
  }

  return [...ground, { x: position.x, y: position.y, stack }];
}

export function dropInventoryItem(state: GameState, index: number): GameState {
  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const ground = state.groundItems[state.currentArea] ?? [];
  const dropped = { ...stack, count: 1 };

  return finishItemAction({
    ...state,
    inventory: removeOne(state.inventory, index),
    groundItems: {
      ...state.groundItems,
      [state.currentArea]: addGroundStack(ground, state.player, dropped),
    },
  });
}

export function equipInventoryItem(state: GameState, index: number): GameState {
  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const definition = getItemDefinition(stack.id);

  if (!definition?.slot) {
    return state;
  }

  const previous = state.equipment[definition.slot];
  let inventory = removeOne(state.inventory, index);

  if (previous) {
    inventory = addStack(inventory, previous);
  }

  return finishItemAction({
    ...state,
    inventory,
    equipment: {
      ...state.equipment,
      [definition.slot]: { ...stack, count: 1 },
    },
  });
}

export function activateInventoryItem(state: GameState, index: number): GameState {
  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const definition = getItemDefinition(stack.id);

  if (definition?.use !== "equip") {
    return state;
  }

  return equipInventoryItem(state, index);
}

export function unequipInventorySlot(state: GameState, slot: keyof Equipment): GameState {
  const equipped = state.equipment[slot];

  if (!equipped) {
    return state;
  }

  return finishItemAction({
    ...state,
    inventory: addStack(state.inventory, equipped),
    equipment: { ...state.equipment, [slot]: null },
  });
}
