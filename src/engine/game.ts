import { ADVANCEMENT_VERSION } from "../content/advancement";
import { getItemDefinition } from "../content/items";
import { spawnMonsters } from "../content/monsters";
import type { SpawnedMonster } from "../content/monsters";
import { computeFov } from "./fov";
import { isWalkable } from "./tiles";
import { generateWorld } from "./town";
import { generateCaveLevel } from "./cave";
import type { CavePlan } from "./cave";
import type { AreaId, Position, Tile } from "./tiles";
import type { AreaMap } from "./world";
import { addStack, createGroundItems, createStarterKit, lightRadiusOf, removeOne } from "./items";
import type { Equipment, GroundItem, ItemStack } from "./items";
import { advanceClock, appendLog, createCharacter, createClock, nextDayClock } from "./character";
import type { CharacterState, ClockState, LogEntry, LogTone } from "./character";
import {
  attackMonster,
  hostileInSight,
  monsterAt,
  runMonsterTurn,
  throwInventoryItem as throwItem,
} from "./combat";
import type { RestBlocker } from "./combat";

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
  advancementVersion: number;
  character: CharacterState;
  clock: ClockState;
  monsters: Record<AreaId, SpawnedMonster[]>;
  restLocked: boolean;
  deathCause: string | null;
  log: LogEntry[];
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

function spawnForArea(
  map: AreaMap,
  seed: number,
  areaId: AreaId,
  depth: number,
  site: string | null,
): SpawnedMonster[] {
  return spawnMonsters(map, seed, areaId, depth, site);
}

export function createGame(seed: number): GameState {
  const normalizedSeed = seed >>> 0;
  const world = generateWorld(normalizedSeed);
  const areas: Record<AreaId, AreaState> = {};
  const groundItems: Record<AreaId, GroundItem[]> = {};
  const monsters: Record<AreaId, SpawnedMonster[]> = {};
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
    const level = world.cavePlan.levels[id];
    monsters[id] = level ? spawnForArea(map, normalizedSeed, id, level.depth, level.site) : [];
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
    advancementVersion: ADVANCEMENT_VERSION,
    character: createCharacter(),
    clock: createClock(),
    monsters,
    restLocked: false,
    deathCause: null,
    log: [
      {
        turn: 0,
        message: "You stand in the backyard. The portal to the Under hums quietly.",
        tone: "info",
      },
    ],
  };

  return withVision(state, world.startArea, world.startPlayer);
}

function tileAt(area: AreaState, x: number, y: number): Tile {
  return area.map.tiles[y * area.map.width + x]!;
}

export function isPlayerAlive(state: GameState): boolean {
  return state.character.hp > 0;
}

interface TurnOptions {
  rest?: boolean;
  skipMonsters?: boolean;
}

function endPlayerTurn(state: GameState, options: TurnOptions = {}): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const turns = state.turns + 1;
  const clock = options.rest ? nextDayClock(state.clock) : advanceClock(state.clock);
  const visible = withVision({ ...state, turns, clock }, state.currentArea, state.player);

  if (options.rest || options.skipMonsters) {
    return visible;
  }

  return runMonsterTurn(visible);
}

function addCombatLog(
  state: GameState,
  message: string,
  tone: LogTone,
  turn = state.turns,
): GameState {
  return {
    ...state,
    log: appendLog(state.log, { turn, message, tone }),
  };
}

export function moveGame(state: GameState, deltaX: number, deltaY: number): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const area = state.areas[state.currentArea]!;
  const x = state.player.x + deltaX;
  const y = state.player.y + deltaY;

  if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
    return state;
  }

  const target = monsterAt(state, { x, y });

  if (target) {
    return endPlayerTurn(attackMonster(state, target.id));
  }

  const tile = tileAt(area, x, y);

  if (!isWalkable(tile)) {
    return state;
  }

  const transition = area.map.transitions[y * area.map.width + x];

  if (transition) {
    const isNewArea = !state.visited.includes(transition.to);
    const visited = isNewArea ? [...state.visited, transition.to] : state.visited;
    let areas = state.areas;
    let groundItems = state.groundItems;
    let monsters = state.monsters;
    let enteredName: string;

    if (!areas[transition.to]) {
      const spec = state.cavePlan.levels[transition.to]!;
      const map = generateCaveLevel(spec);
      enteredName = map.name;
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
      monsters = {
        ...monsters,
        [transition.to]: spawnForArea(map, state.seed, transition.to, spec.depth, spec.site),
      };
    } else {
      enteredName = areas[transition.to]!.map.name;
    }

    let next: GameState = {
      ...state,
      areas,
      groundItems,
      monsters,
      visited,
      currentArea: transition.to,
      player: transition.arrival,
      restLocked: isNewArea ? false : state.restLocked,
    };

    if (isNewArea && enteredName) {
      next = addCombatLog(next, `You enter ${enteredName}.`, "info", state.turns + 1);
    }

    return endPlayerTurn(next);
  }

  return endPlayerTurn({ ...state, player: { x, y } });
}

function finishItemAction(state: GameState): GameState {
  return endPlayerTurn(state);
}

export function pickupItems(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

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
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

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
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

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
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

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
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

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

export function throwInventoryItem(state: GameState, index: number, targetId?: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const next = throwItem(state, index, targetId);

  if (next === state) {
    return state;
  }

  return endPlayerTurn(next);
}

export function throwNearestInventoryItem(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  let bestIndex = -1;
  let bestDamage = -1;

  for (let index = 0; index < state.inventory.length; index += 1) {
    const stack = state.inventory[index]!;
    const damage = getItemDefinition(stack.id)?.thrownDamage;

    if (damage !== undefined && damage > bestDamage) {
      bestIndex = index;
      bestDamage = damage;
    }
  }

  if (bestIndex < 0) {
    return state;
  }

  return throwInventoryItem(state, bestIndex);
}

export function restSpotNear(state: GameState): "bed" | "campfire" | null {
  const area = state.areas[state.currentArea]!;

  for (let y = state.player.y - 1; y <= state.player.y + 1; y += 1) {
    for (let x = state.player.x - 1; x <= state.player.x + 1; x += 1) {
      if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
        continue;
      }

      const tile = area.map.tiles[y * area.map.width + x]!;

      if (tile === "bed" || tile === "campfire") {
        return tile;
      }
    }
  }

  return null;
}

export function restBlockReason(state: GameState): RestBlocker | null {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return "dead";
  }

  if (!restSpotNear(state)) {
    return "not-resting";
  }

  if (hostileInSight(state)) {
    return "hostile";
  }

  if (state.restLocked) {
    return "rested";
  }

  return null;
}

export function restGame(state: GameState): GameState {
  if (restBlockReason(state) !== null) {
    return state;
  }

  const spot = restSpotNear(state) ?? "bed";
  const rested: GameState = {
    ...state,
    character: { ...state.character, hp: state.character.maxHp },
    restLocked: true,
    log: appendLog(state.log, {
      turn: state.turns + 1,
      message:
        spot === "bed"
          ? "You sleep in the bed until the next day."
          : "You rest by the campfire until the next day.",
      tone: "rest",
    }),
  };

  return endPlayerTurn(rested, { rest: true, skipMonsters: true });
}
