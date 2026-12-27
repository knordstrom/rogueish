import { FINAL_PART_IDS } from "../../src/content/endings";
import type { EndingId } from "../../src/content/endings";
import { getRecipeDefinition } from "../../src/content/recipes";
import type { CraftStation } from "../../src/content/recipes";
import type { CallingId } from "../../src/content/callings";
import { derivedStats } from "../../src/engine/abilities";
import { visibleDialogueChoices } from "../../src/engine/dialogue";
import { dispatch } from "../../src/engine/commands";
import { autoSpendRemaining, creationStartValues } from "../../src/engine/creation";
import { movementAllowanceFor } from "../../src/engine/encumbrance";
import { createGame, isPlayerAlive, moveGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { addStack } from "../../src/engine/items";
import { inventoryCount, progressFor, questStatus } from "../../src/engine/quests";
import { isWalkable } from "../../src/engine/tiles";
import type { AreaId, Position, Tile } from "../../src/engine/tiles";
import type { AreaMap } from "../../src/engine/world";

const CRAFTING_SKILLS = [
  "cooking",
  "weaponsmithing",
  "alchemy",
  "projectile_crafting",
  "electronics",
  "enchanting",
] as const;

const CRAFTING_ABILITIES = ["wisdom", "strength", "intelligence", "dexterity"] as const;

/**
 * Harness setup: progression and navigation supplies only. Quest state,
 * visited areas, position, quest pieces, and finale parts are never injected.
 * The tier-2 recipes are still learned through the real skill-tree command.
 */
const SETUP_INVENTORY: ReadonlyArray<readonly [itemId: string, count: number]> = [
  // Food for the long scripted walk and for warm_ration/hearth_feast inputs.
  ["field_ration", 400],
  ["wild_herbs", 40],
  ["cave_mushroom", 40],
  ["empty_bottle", 20],
  ["iron_ore", 20],
  ["scrap_metal", 40],
  ["sinew", 20],
  ["linen_bandage", 20],
  ["crystal_shard", 40],
  ["copper_wire", 40],
  ["rune_shard", 20],
  ["hardwood", 20],
  ["candle", 10],
];

const STATION_TILE: Record<CraftStation, Tile> = {
  kitchen: "kitchen",
  campfire: "campfire",
  garage: "garage",
  forge: "forge",
  alchemyBench: "alchemyBench",
  fletchingBench: "fletchingBench",
  caveLab: "caveLab",
  workbench: "workbench",
  poweredWorkbench: "poweredWorkbench",
  enchantingBench: "enchantingBench",
  leySite: "leySite",
};

const WARDEN_CHOICE: Record<EndingId, string> = {
  bind: "bind_current",
  seal: "seal_resonator",
};

const DIRECTION_STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const ADJACENT_STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

interface TravelEdge {
  fromArea: AreaId;
  toArea: AreaId;
  from: Position;
}

export interface CriticalPathPhases {
  /** After the notes and the ring: the first crossing is active. */
  ring: GameState;
  /** After speaking to the scout in cave-1. */
  firstCrossing: GameState;
  /** After walking into Emberfall. */
  emberfall: GameState;
  /** After the Emberfall kitchen and forge quests. */
  emberfallQuests: GameState;
  /** After the town neighbor and cave scout hear about the failing Current. */
  currentFalters: GameState;
  /** After the device and ward are crafted for Hold the Line. */
  holdTheLine: GameState;
  /** After all six tier-2 finale parts are crafted. */
  finaleParts: GameState;
  /** After the real cave descent reaches the Resonator. */
  resonator: GameState;
  /** After speaking with the Hollow Warden; dialogue is open for the ending. */
  warden: GameState;
}

export interface CriticalPathRun {
  seed: number;
  calling: CallingId;
  phases: CriticalPathPhases;
  /** The same state as phases.warden, ready for a Bind or Seal choice. */
  warden: GameState;
}

function fail(message: string): never {
  throw new Error(`Critical path: ${message}`);
}

function prepareForNavigation(state: GameState): GameState {
  return eatIfHungry(clearHostiles(state));
}

/**
 * Navigation setup: hostiles may be cleared so walking, talking, and
 * crafting exercise the critical path rather than combat. NPCs, map layout,
 * and transition tiles remain exactly as generated.
 */
function clearHostiles(state: GameState): GameState {
  const current = state.monsters[state.currentArea] ?? [];

  if (current.length === 0) {
    return state;
  }

  return {
    ...state,
    monsters: { ...state.monsters, [state.currentArea]: [] },
  };
}

function eatIfHungry(state: GameState): GameState {
  let next = state;

  for (let bite = 0; bite < 3 && next.satiety <= 20 && isPlayerAlive(next); bite += 1) {
    const index = next.inventory.findIndex((stack) => stack.id === "field_ration");

    if (index < 0) {
      break;
    }

    const eaten = dispatch(next, { type: "use", index });

    if (eaten === next) {
      break;
    }

    next = eaten;
  }

  return next;
}

function indexOfPosition(map: AreaMap, position: Position): number {
  return position.y * map.width + position.x;
}

function positionOfIndex(map: AreaMap, index: number): Position {
  return { x: index % map.width, y: Math.floor(index / map.width) };
}

function blockedIndices(state: GameState): Set<number> {
  const area = state.areas[state.currentArea]!;
  const blocked = new Set<number>();

  for (const npc of state.npcs[state.currentArea] ?? []) {
    blocked.add(indexOfPosition(area.map, { x: npc.x, y: npc.y }));
  }

  for (const monster of state.monsters[state.currentArea] ?? []) {
    if (monster.hp > 0) {
      blocked.add(indexOfPosition(area.map, { x: monster.x, y: monster.y }));
    }
  }

  return blocked;
}

function reconstructPath(
  parent: ReadonlyMap<number, number>,
  startIndex: number,
  goalIndex: number,
  map: AreaMap,
): Position[] {
  const path: Position[] = [];
  let current = goalIndex;

  while (current !== startIndex) {
    path.push(positionOfIndex(map, current));
    const previous = parent.get(current);

    if (previous === undefined) {
      fail("path reconstruction lost its parent");
    }

    current = previous;
  }

  return path.reverse();
}

/**
 * BFS over the current map. Transitions are obstacles except for the goal
 * transition, so walking never falls through an unintended door or stair.
 */
function findPath(
  state: GameState,
  goals: ReadonlySet<number>,
  allowGoalTransitionIndex: number | null,
): Position[] | null {
  const area = state.areas[state.currentArea]!;
  const map = area.map;
  const startIndex = indexOfPosition(map, state.player);

  if (allowGoalTransitionIndex === null && goals.has(startIndex)) {
    return [];
  }

  const blocked = blockedIndices(state);
  const parent = new Map<number, number>([[startIndex, -1]]);
  const queue = [startIndex];

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor]!;

    for (const [dx, dy] of DIRECTION_STEPS) {
      const x = (current % map.width) + dx;
      const y = Math.floor(current / map.width) + dy;

      if (x < 0 || y < 0 || x >= map.width || y >= map.height) {
        continue;
      }

      const next = indexOfPosition(map, { x, y });

      if (parent.has(next) || blocked.has(next) || !isWalkable(map.tiles[next]!)) {
        continue;
      }

      if (map.transitions[next] !== undefined && next !== allowGoalTransitionIndex) {
        continue;
      }

      parent.set(next, current);

      if (goals.has(next)) {
        return reconstructPath(parent, startIndex, next, map);
      }

      queue.push(next);
    }
  }

  return null;
}

function walkPath(input: GameState, path: readonly Position[]): GameState {
  let state = input;
  const startingArea = state.currentArea;

  for (const step of path) {
    if (!isPlayerAlive(state)) {
      fail(`the player died before reaching ${startingArea} path step ${step.x},${step.y}`);
    }

    if (state.currentArea !== startingArea) {
      break;
    }

    state = eatIfHungry(state);

    if (movementAllowanceFor(state, "walk") !== 1) {
      fail(
        `walking from ${state.currentArea} must be single-step, got movement allowance ${movementAllowanceFor(state, "walk")}`,
      );
    }

    const dx = Math.sign(step.x - state.player.x);
    const dy = Math.sign(step.y - state.player.y);
    const moved = moveGame(state, dx, dy);

    if (moved === state) {
      fail(
        `move to ${step.x},${step.y} was blocked from ${state.player.x},${state.player.y} in ${state.currentArea}`,
      );
    }

    if (moved.currentArea === startingArea) {
      if (moved.player.x !== step.x || moved.player.y !== step.y) {
        fail(
          `move to ${step.x},${step.y} landed at ${moved.player.x},${moved.player.y} in ${startingArea}`,
        );
      }
    }

    state = moved;
  }

  return state;
}

function adjacentGoals(state: GameState, target: Position, includeDiagonal: boolean): Set<number> {
  const area = state.areas[state.currentArea]!;
  const map = area.map;
  const blocked = blockedIndices(state);
  const steps = includeDiagonal ? ADJACENT_STEPS : DIRECTION_STEPS;
  const goals = new Set<number>();

  for (const [dx, dy] of steps) {
    const x = target.x + dx;
    const y = target.y + dy;

    if (x < 0 || y < 0 || x >= map.width || y >= map.height) {
      continue;
    }

    const index = indexOfPosition(map, { x, y });

    if (
      map.transitions[index] === undefined &&
      isWalkable(map.tiles[index]!) &&
      !blocked.has(index)
    ) {
      goals.add(index);
    }
  }

  return goals;
}

function walkAdjacentToTileTypes(state: GameState, tileTypes: readonly Tile[]): GameState {
  const current = prepareForNavigation(state);
  const area = current.areas[current.currentArea]!;
  const map = area.map;
  const goals = new Set<number>();
  let foundStation = false;

  for (let index = 0; index < map.tiles.length; index += 1) {
    const tile = map.tiles[index]!;

    if (!tileTypes.includes(tile)) {
      continue;
    }

    foundStation = true;

    for (const goal of adjacentGoals(current, positionOfIndex(map, index), true)) {
      goals.add(goal);
    }
  }

  if (!foundStation) {
    fail(`${current.currentArea} has no ${tileTypes.join("/")} station`);
  }

  if (goals.size === 0) {
    fail(`${current.currentArea} has no reachable tile adjacent to ${tileTypes.join("/")}`);
  }

  const path = findPath(current, goals, null);

  if (!path) {
    fail(`no path to a tile adjacent to ${tileTypes.join("/")} in ${current.currentArea}`);
  }

  return walkPath(current, path);
}

function findNpcPosition(state: GameState, npcId: string): Position {
  const npc = (state.npcs[state.currentArea] ?? []).find((candidate) => candidate.id === npcId);

  if (!npc) {
    fail(`${npcId} is not in ${state.currentArea}`);
  }

  return { x: npc.x, y: npc.y };
}

function walkAdjacentToNpc(state: GameState, npcId: string): GameState {
  const current = prepareForNavigation(state);
  const npc = findNpcPosition(current, npcId);
  const goals = adjacentGoals(current, npc, true);

  if (goals.size === 0) {
    fail(`${npcId} has no reachable adjacent tile in ${current.currentArea}`);
  }

  const path = findPath(current, goals, null);

  if (!path) {
    fail(`no path to ${npcId} in ${current.currentArea}`);
  }

  return walkPath(current, path);
}

function travelEdges(state: GameState): Map<AreaId, TravelEdge[]> {
  const edges = new Map<AreaId, TravelEdge[]>();
  const seen = new Set<string>();
  const add = (edge: TravelEdge) => {
    const key = `${edge.fromArea}:${edge.from.x},${edge.from.y}->${edge.toArea}`;

    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    const list = edges.get(edge.fromArea) ?? [];
    list.push(edge);
    edges.set(edge.fromArea, list);
  };

  for (const level of Object.values(state.cavePlan.levels)) {
    for (const edge of level.edges) {
      add({ fromArea: level.id, toArea: edge.to, from: edge.from });
    }
  }

  for (const [areaId, area] of Object.entries(state.areas)) {
    for (const [index, transition] of Object.entries(area.map.transitions)) {
      add({
        fromArea: areaId,
        toArea: transition.to,
        from: positionOfIndex(area.map, Number(index)),
      });
    }
  }

  return edges;
}

function areaSequence(
  state: GameState,
  targetArea: AreaId,
  edges: ReadonlyMap<AreaId, readonly TravelEdge[]>,
): AreaId[] | null {
  if (state.currentArea === targetArea) {
    return [targetArea];
  }

  const parent = new Map<AreaId, AreaId | null>([[state.currentArea, null]]);
  const queue = [state.currentArea];

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor]!;

    for (const edge of edges.get(current) ?? []) {
      if (parent.has(edge.toArea)) {
        continue;
      }

      parent.set(edge.toArea, current);
      queue.push(edge.toArea);

      if (edge.toArea === targetArea) {
        cursor = queue.length;
        break;
      }
    }
  }

  if (!parent.has(targetArea)) {
    return null;
  }

  const sequence: AreaId[] = [];
  let current: AreaId | null = targetArea;

  while (current !== null) {
    sequence.unshift(current);
    current = parent.get(current) ?? null;
  }

  return sequence;
}

function stepOffSpot(state: GameState, transition: Position): Position | null {
  const area = state.areas[state.currentArea]!;
  const map = area.map;
  const blocked = blockedIndices(state);

  for (const [dx, dy] of DIRECTION_STEPS) {
    const x = transition.x + dx;
    const y = transition.y + dy;

    if (x < 0 || y < 0 || x >= map.width || y >= map.height) {
      continue;
    }

    const index = indexOfPosition(map, { x, y });

    if (
      map.transitions[index] === undefined &&
      isWalkable(map.tiles[index]!) &&
      !blocked.has(index)
    ) {
      return { x, y };
    }
  }

  return null;
}

function pathToTransition(state: GameState, transition: Position): Position[] | null {
  const area = state.areas[state.currentArea]!;
  const index = indexOfPosition(area.map, transition);
  return findPath(state, new Set([index]), index);
}

function chooseEdgeToArea(
  state: GameState,
  edges: ReadonlyMap<AreaId, readonly TravelEdge[]>,
  toArea: AreaId,
): TravelEdge | null {
  let best: TravelEdge | null = null;
  let bestLength = Number.POSITIVE_INFINITY;

  for (const edge of edges.get(state.currentArea) ?? []) {
    if (edge.toArea !== toArea) {
      continue;
    }

    const onTransition = state.player.x === edge.from.x && state.player.y === edge.from.y;
    const path = onTransition ? null : pathToTransition(state, edge.from);
    const length = onTransition ? (stepOffSpot(state, edge.from) ? 2 : Infinity) : path?.length;

    if (length === undefined || length === Number.POSITIVE_INFINITY) {
      continue;
    }

    if (length < bestLength) {
      bestLength = length;
      best = edge;
    }
  }

  return best;
}

function traverseEdge(state: GameState, edge: TravelEdge): GameState {
  if (state.currentArea !== edge.fromArea) {
    fail(`expected to travel from ${edge.fromArea}, not ${state.currentArea}`);
  }

  let current = prepareForNavigation(state);
  const onTransition = current.player.x === edge.from.x && current.player.y === edge.from.y;

  if (onTransition) {
    const off = stepOffSpot(current, edge.from);

    if (!off) {
      fail(`no step-off tile beside the transition at ${edge.from.x},${edge.from.y}`);
    }

    current = walkPath(current, [off]);
  }

  const path = pathToTransition(current, edge.from);

  if (!path) {
    fail(
      `no path to ${edge.fromArea} transition ${edge.from.x},${edge.from.y} from ${current.player.x},${current.player.y}`,
    );
  }

  current = walkPath(current, path);

  if (current.currentArea !== edge.toArea) {
    fail(
      `transition at ${edge.from.x},${edge.from.y} in ${edge.fromArea} did not reach ${edge.toArea} (at ${current.currentArea})`,
    );
  }

  return clearHostiles(current);
}

function travelToArea(input: GameState, targetArea: AreaId): GameState {
  let state = prepareForNavigation(input);
  let guard = 0;

  while (state.currentArea !== targetArea) {
    guard += 1;

    if (guard > 32) {
      fail(`could not route from ${state.currentArea} to ${targetArea}`);
    }

    const edges = travelEdges(state);
    const sequence = areaSequence(state, targetArea, edges);

    if (!sequence) {
      fail(`no area route from ${state.currentArea} to ${targetArea}`);
    }

    const nextArea = sequence[1];

    if (!nextArea) {
      fail(`area route for ${targetArea} has no next step`);
    }

    const edge = chooseEdgeToArea(state, edges, nextArea);

    if (!edge) {
      fail(`no usable edge from ${state.currentArea} to ${nextArea}`);
    }

    state = traverseEdge(state, edge);
  }

  return prepareForNavigation(state);
}

function walkToTile(state: GameState, target: Position): GameState {
  const current = prepareForNavigation(state);
  const area = current.areas[current.currentArea]!;
  const index = indexOfPosition(area.map, target);

  if (
    area.map.transitions[index] !== undefined ||
    !isWalkable(area.map.tiles[index]!) ||
    blockedIndices(current).has(index)
  ) {
    fail(`target tile ${target.x},${target.y} in ${current.currentArea} is not walkable`);
  }

  const path = findPath(current, new Set([index]), null);

  if (!path) {
    fail(`no path to ${target.x},${target.y} in ${current.currentArea}`);
  }

  return walkPath(current, path);
}

function pickUpItemInCurrentArea(state: GameState, itemId: string): GameState {
  const ground = state.groundItems[state.currentArea] ?? [];
  const item = ground.find((entry) => entry.stack.id === itemId);

  if (!item) {
    fail(`${itemId} is not on the ground in ${state.currentArea}`);
  }

  let current = walkToTile(state, { x: item.x, y: item.y });
  current = dispatch(current, { type: "pickup" });

  if (inventoryCount(current.inventory, itemId) === 0) {
    fail(`pickup did not add ${itemId}`);
  }

  return current;
}

function talkToNpc(state: GameState, npcId: string): GameState {
  let current = walkAdjacentToNpc(state, npcId);
  current = dispatch(current, { type: "interact" });

  if (current.dialogue?.npcId !== npcId) {
    fail(`interacting beside ${npcId} did not open their dialogue`);
  }

  return current;
}

function closeDialogue(state: GameState): GameState {
  const closed = dispatch(state, { type: "closeDialogue" });

  if (closed.dialogue !== null) {
    fail("closeDialogue left a dialogue open");
  }

  return closed;
}

function craftRecipeAtStation(state: GameState, recipeId: string): GameState {
  const recipe = getRecipeDefinition(recipeId);

  if (!recipe) {
    fail(`recipe ${recipeId} is not defined`);
  }

  const stationTiles = recipe.stations.map((station) => STATION_TILE[station]);
  let current = walkAdjacentToTileTypes(state, stationTiles);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!isPlayerAlive(current)) {
      fail(`the player died before crafting ${recipeId}`);
    }

    const beforeCount = inventoryCount(current.inventory, recipe.output);
    const crafted = dispatch(current, { type: "craft", recipeId });

    if (crafted === current) {
      fail(`craft command for ${recipeId} was rejected at ${current.currentArea}`);
    }

    if (inventoryCount(crafted.inventory, recipe.output) > beforeCount) {
      return crafted;
    }

    current = crafted;
  }

  fail(`crafting ${recipeId} did not produce ${recipe.output} after three attempts`);
}

function assertQuestStatus(state: GameState, questId: string, expected: string): void {
  const actual = questStatus(state, questId);

  if (actual !== expected) {
    fail(`${questId} should be ${expected} in ${state.currentArea}, was ${actual}`);
  }
}

function assertCompleted(state: GameState, questIds: readonly string[]): void {
  for (const questId of questIds) {
    assertQuestStatus(state, questId, "completed");
  }
}

/**
 * Plays a real new game through every required story beat with real commands.
 * The only setup is `createCriticalPathGame` (progression/resources plus
 * cleared hostiles). Movement, pickups, dialogue, crafts, transitions, and
 * the ending choice all go through the engine.
 */
export function playCriticalPathToWarden(seed: number, calling: CallingId): CriticalPathRun {
  let state = createCriticalPathGame(seed, calling);

  state = travelToArea(state, "home");
  state = pickUpItemInCurrentArea(state, "grandmothers_notes");
  assertQuestStatus(state, "ring_in_the_yard", "active");

  state = travelToArea(state, "cave-1");
  assertCompleted(state, ["ring_in_the_yard"]);
  assertQuestStatus(state, "first_crossing", "active");

  const ring = state;

  state = talkToNpc(state, "cave_scout");
  state = closeDialogue(state);
  assertCompleted(state, ["first_crossing"]);
  assertQuestStatus(state, "emberfall", "active");

  const firstCrossing = state;

  state = travelToArea(state, "cave-settlement");
  assertCompleted(state, ["emberfall"]);
  assertQuestStatus(state, "emberfall_kitchen", "active");
  assertQuestStatus(state, "emberfall_forge", "active");

  const emberfall = state;

  state = craftRecipeAtStation(state, "warm_ration");
  state = craftRecipeAtStation(state, "ash_club");
  assertCompleted(state, ["emberfall_kitchen", "emberfall_forge"]);
  assertQuestStatus(state, "current_falters", "active");

  const emberfallQuests = state;

  state = travelToArea(state, "cave-1");
  state = talkToNpc(state, "cave_scout");
  state = closeDialogue(state);
  state = travelToArea(state, "town");
  state = talkToNpc(state, "town_neighbor");
  state = closeDialogue(state);
  assertCompleted(state, ["current_falters"]);
  assertQuestStatus(state, "hold_the_line", "active");

  const currentFalters = state;

  state = craftRecipeAtStation(state, "signal_lantern");
  state = craftRecipeAtStation(state, "ward_charm");
  assertCompleted(state, ["hold_the_line"]);
  assertQuestStatus(state, "the_unmaking", "active");

  const holdTheLine = state;

  for (const part of FINAL_PART_IDS) {
    if (inventoryCount(state.inventory, part) !== 0) {
      fail(`${part} was present before The Unmaking crafts it`);
    }

    if (progressFor(state.quests, "the_unmaking", part) !== 0) {
      fail(`The Unmaking already counted ${part} before it was crafted`);
    }
  }

  state = travelToArea(state, "cave-settlement");

  for (const part of FINAL_PART_IDS) {
    state = craftRecipeAtStation(state, part);

    if (progressFor(state.quests, "the_unmaking", part) !== 1) {
      fail(`The Unmaking did not record the ${part} craft`);
    }
  }

  for (const part of FINAL_PART_IDS) {
    if (inventoryCount(state.inventory, part) !== 1) {
      fail(`the crafted ${part} is not in the inventory`);
    }
  }

  assertQuestStatus(state, "the_unmaking", "active");
  const finaleParts = state;

  state = travelToArea(state, "cave-resonator");
  assertCompleted(state, ["the_unmaking"]);
  assertQuestStatus(state, "face_the_warden", "active");

  const resonator = state;

  state = talkToNpc(state, "hollow_warden");
  assertCompleted(state, ["face_the_warden"]);
  const choices = visibleDialogueChoices(state).map((choice) => choice.id);

  for (const ending of Object.keys(WARDEN_CHOICE) as EndingId[]) {
    if (!choices.includes(WARDEN_CHOICE[ending])) {
      fail(`the ${ending} choice is not offered at the Warden`);
    }
  }

  return {
    seed,
    calling,
    phases: {
      ring,
      firstCrossing,
      emberfall,
      emberfallQuests,
      currentFalters,
      holdTheLine,
      finaleParts,
      resonator,
      warden: state,
    },
    warden: state,
  };
}

/**
 * Takes the ending at the Warden through the real dialogue choice. The same
 * real critical-path state can be used for both endings because the choice is
 * the only difference between them.
 */
export function finishCriticalPath(run: CriticalPathRun, ending: EndingId): GameState {
  const choiceId = WARDEN_CHOICE[ending];
  const choice = visibleDialogueChoices(run.warden).find((entry) => entry.id === choiceId);

  if (!choice) {
    fail(`the ${ending} choice is not available at the Warden`);
  }

  const finished = dispatch(run.warden, { type: "dialogueChoice", choiceId });

  if (finished.ending !== ending) {
    fail(`the ${ending} dialogue choice did not end the run with ${ending}`);
  }

  return finished;
}

export function createCriticalPathGame(seed: number, calling: CallingId): GameState {
  const created = createGame(seed, {
    name: "Critical Path",
    calling,
    abilities: autoSpendRemaining(calling, creationStartValues(calling)),
  });
  const abilities = { ...created.character.abilities };

  for (const ability of CRAFTING_ABILITIES) {
    abilities[ability] = { ...abilities[ability], value: 20 };
  }

  const skills = { ...created.character.skills };

  for (const skill of CRAFTING_SKILLS) {
    skills[skill] = { ...skills[skill], level: 10, practice: 0 };
  }

  let inventory = created.inventory;

  for (const [itemId, count] of SETUP_INVENTORY) {
    inventory = addStack(inventory, { id: itemId, count, quality: "plain" });
  }

  let state: GameState = {
    ...created,
    inventory,
    character: { ...created.character, abilities, skills },
  };

  for (const skill of CRAFTING_SKILLS) {
    state = dispatch(state, {
      type: "chooseSkillNode",
      skillId: skill,
      nodeId: `${skill}-t1a`,
      mode: "regular",
    });
    state = dispatch(state, {
      type: "chooseSkillNode",
      skillId: skill,
      nodeId: `${skill}-t2a`,
      mode: "regular",
    });
  }

  for (const part of FINAL_PART_IDS) {
    if (!state.knownRecipes.includes(part)) {
      fail(`the ${calling} setup did not learn the ${part} recipe through the skill tree`);
    }

    if (inventoryCount(state.inventory, part) !== 0) {
      fail(`the ${calling} setup injected the ${part} finale part`);
    }
  }

  if (
    state.currentArea !== "town" ||
    state.player.x !== created.player.x ||
    state.player.y !== created.player.y ||
    state.visited.length !== 1 ||
    state.visited[0] !== "town" ||
    state.quests.completed.length !== 0 ||
    state.portalActive
  ) {
    fail(`the ${calling} setup changed the new-game story or position state`);
  }

  const baseAllowance = derivedStats(state.character.abilities).movementAllowance;
  const walkAllowance = movementAllowanceFor(state, "walk");

  if (baseAllowance !== 1 || walkAllowance !== 1) {
    fail(
      `the ${calling} setup must walk one tile per move (base ${baseAllowance}, walk ${walkAllowance})`,
    );
  }

  return state;
}
