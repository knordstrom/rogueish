import { describe, expect, it } from "vitest";
import { INACTIVE_PORTAL_COLOR, PERSON_COLORS } from "../../src/content/colors";
import { getNpcTemplate } from "../../src/content/npcs";
import { spawnMonsters } from "../../src/content/monsters";
import { buildDisplayGrid } from "../../src/engine/display";
import { createGame, moveGame, interactGame } from "../../src/engine/game";
import { adjacentNpc, createNpcsForArea, npcAt, npcNameFor } from "../../src/engine/npcs";
import { createAreaMap } from "../../src/engine/world";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import { isWalkable } from "../../src/engine/tiles";
import type { NpcId } from "../../src/content/npcs";
import type { NpcState } from "../../src/engine/npcs";
import type { GameState } from "../../src/engine/game";
import type { AreaMap } from "../../src/engine/world";
import type { Position } from "../../src/engine/tiles";
import { makeArena } from "./combatUtils";
import { newHeroGame } from "./i9Helpers";

const TOWN_ARRIVAL: Position = { x: 24, y: 48 };
const CARDINAL_STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function enterCaveOne(seed: number): GameState {
  let state = createGame(seed);

  for (let step = 0; step < 4; step += 1) {
    state = moveGame(state, 0, 1);
  }

  return state;
}

function firstCaveForSeed(seed: number): {
  map: AreaMap;
  npcs: NpcState[];
  stairsDown: Position;
} {
  const plan = generateCavePlan(seed, TOWN_ARRIVAL);
  const spec = plan.levels["cave-1"]!;
  const map = generateCaveLevel(spec);
  const monsters = spawnMonsters(map, seed, "cave-1", spec.depth, spec.site);
  const occupied = new Set(
    monsters.filter((monster) => monster.hp > 0).map((monster) => `${monster.x},${monster.y}`),
  );
  occupied.add(`${map.arrival.x},${map.arrival.y}`);

  return {
    map,
    npcs: createNpcsForArea(seed, "cave-1", map, occupied),
    stairsDown: spec.edges.find((edge) => edge.to === "cave-2" && edge.tile === "stairsDown")!.from,
  };
}

function caveOneStairsDownToCaveTwo(state: GameState): Position {
  return state.cavePlan.levels["cave-1"]!.edges.find(
    (edge) => edge.to === "cave-2" && edge.tile === "stairsDown",
  )!.from;
}

function findPath(
  map: AreaMap,
  from: Position,
  to: Position,
  blocked: ReadonlySet<string>,
): Position[] | null {
  const start = from.y * map.width + from.x;
  const goal = to.y * map.width + to.x;
  const parent = new Map<number, number>([[start, -1]]);
  const queue = [start];

  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current === goal) {
      break;
    }

    const x = current % map.width;
    const y = Math.floor(current / map.width);

    for (const [offsetX, offsetY] of CARDINAL_STEPS) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;

      if (nextX < 0 || nextY < 0 || nextX >= map.width || nextY >= map.height) {
        continue;
      }

      const next = nextY * map.width + nextX;

      if (parent.has(next) || blocked.has(`${nextX},${nextY}`) || !isWalkable(map.tiles[next]!)) {
        continue;
      }

      if (map.transitions[next] !== undefined && next !== goal) {
        continue;
      }

      parent.set(next, current);
      queue.push(next);
    }
  }

  if (!parent.has(goal)) {
    return null;
  }

  const path: Position[] = [];
  let current = goal;

  while (current !== start) {
    path.push({ x: current % map.width, y: Math.floor(current / map.width) });
    current = parent.get(current)!;
  }

  return path.reverse();
}

function canWalkTo(
  map: AreaMap,
  from: Position,
  to: Position,
  blocked: ReadonlySet<string>,
): boolean {
  return findPath(map, from, to, blocked) !== null;
}

function reachableWalkableTiles(map: AreaMap, blocked?: Position): Set<number> {
  const start = map.arrival.y * map.width + map.arrival.x;

  if (!isWalkable(map.tiles[start]!)) {
    return new Set();
  }

  const blockedIndex = blocked === undefined ? -1 : blocked.y * map.width + blocked.x;
  const seen = new Set<number>([start]);
  const queue = [start];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const x = current % map.width;
    const y = Math.floor(current / map.width);

    for (const [offsetX, offsetY] of CARDINAL_STEPS) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;

      if (nextX < 0 || nextY < 0 || nextX >= map.width || nextY >= map.height) {
        continue;
      }

      const next = nextY * map.width + nextX;

      if (next === blockedIndex || seen.has(next) || !isWalkable(map.tiles[next]!)) {
        continue;
      }

      seen.add(next);
      queue.push(next);
    }
  }

  return seen;
}

function canTalkToScout(map: AreaMap, scout: Position, blocked: ReadonlySet<string>): boolean {
  if (Math.max(Math.abs(scout.x - map.arrival.x), Math.abs(scout.y - map.arrival.y)) === 1) {
    return true;
  }

  return CARDINAL_STEPS.some(([offsetX, offsetY]) => {
    const spot = { x: scout.x + offsetX, y: scout.y + offsetY };

    if (
      spot.x < 0 ||
      spot.y < 0 ||
      spot.x >= map.width ||
      spot.y >= map.height ||
      blocked.has(`${spot.x},${spot.y}`)
    ) {
      return false;
    }

    return (
      isWalkable(map.tiles[spot.y * map.width + spot.x]!) &&
      findPath(map, map.arrival, spot, blocked) !== null
    );
  });
}

function blockedNpcTiles(state: GameState): Set<string> {
  return new Set((state.npcs[state.currentArea] ?? []).map((npc) => `${npc.x},${npc.y}`));
}

describe("I9 NPCs and map markers", () => {
  it("spawns named, colored townspeople deterministically and blocks movement", () => {
    const first = newHeroGame();
    const second = newHeroGame();
    const town = first.npcs.town ?? [];

    expect(town.map((npc) => npc.name)).toEqual(second.npcs.town?.map((npc) => npc.name));
    expect(town.map((npc) => npc.id).sort()).toEqual(["town_neighbor", "town_vendor"]);
    expect(new Set(town.map((npc) => npc.color)).size).toBeGreaterThan(1);
    expect(
      town.every((npc) => PERSON_COLORS.includes(npc.color as (typeof PERSON_COLORS)[number])),
    ).toBe(true);
    expect(town.every((npc) => getNpcTemplate(npc.id))).toBe(true);
    expect(npcAt(first, town[0]!)).toEqual(town[0]);

    let state = newHeroGame();
    state = moveGame(state, 0, -1);
    state = moveGame(state, 1, 0);
    const blocked = moveGame(state, 1, -1);
    expect(blocked).toBe(state);
    expect(interactGame(state).dialogue?.npcId).toBe("town_neighbor");
  });

  it("shows an NPC with its color and an available-quest marker", () => {
    const state = newHeroGame();
    const view = buildDisplayGrid(state, { x: 24, y: 46, cols: 6, rows: 3 });
    const neighbor = state.npcs.town!.find((npc) => npc.id === "town_neighbor")!;
    const cell = view[neighbor.y - 46]![neighbor.x - 24]!;

    expect(cell.kind).toBe("npc");
    expect(cell.glyph).toBe(getNpcTemplate("town_neighbor")!.glyph);
    expect(cell.color).toBe(neighbor.color);
    expect(cell.marker).toBe("available");
  });

  it("finds nearby safe free tiles when the scout's preferred spot is blocked or out of bounds", () => {
    const blocked = createAreaMap("cave-1", "Shallows", "cave", 11, 11, "floor", 6, { x: 5, y: 5 });
    blocked.tiles[6 * blocked.width + 5] = "wall";
    const scout = createNpcsForArea(12345, "cave-1", blocked);
    expect(scout).toHaveLength(1);
    expect(scout[0]).not.toMatchObject({ x: 5, y: 6 });
    expect(scout[0]!.x).toBeGreaterThanOrEqual(0);
    expect(scout[0]!.y).toBeGreaterThanOrEqual(0);
    expect(scout[0]!.x).toBeLessThan(blocked.width);
    expect(scout[0]!.y).toBeLessThan(blocked.height);

    const edge = createAreaMap("cave-1", "Edge", "cave", 3, 3, "floor", 6, {
      x: 2,
      y: 2,
    });
    const edgeScout = createNpcsForArea(12345, "cave-1", edge);
    expect(edgeScout).toHaveLength(1);
    expect(edgeScout[0]!.x).toBeLessThan(3);
    expect(edgeScout[0]!.y).toBeLessThan(3);

    const far = createAreaMap("cave-1", "Far", "cave", 11, 11, "wall", 6, {
      x: 0,
      y: 0,
    });
    // A one-tile L corridor leaves only its far leaf safe to occupy.
    for (let x = 0; x < far.width; x += 1) {
      far.tiles[x] = "floor";
    }
    for (let y = 0; y < far.height; y += 1) {
      far.tiles[y * far.width + 10] = "floor";
    }
    const farScout = createNpcsForArea(12345, "cave-1", far);
    expect(farScout[0]).toMatchObject({ x: 10, y: 10 });

    const open = createAreaMap("cave-1", "Open", "cave", 11, 11, "floor", 6, {
      x: 5,
      y: 5,
    });
    const avoiding = createNpcsForArea(12345, "cave-1", open, ["5,6"]);
    expect(avoiding[0]).not.toMatchObject({ x: 5, y: 6 });
  });

  it("keeps the first cave path to the cave-2 stairs down open with the scout in place", () => {
    const state = enterCaveOne(12345);
    expect(state.currentArea).toBe("cave-1");

    const map = state.areas["cave-1"]!.map;
    const target = caveOneStairsDownToCaveTwo(state);
    const scout = state.npcs["cave-1"]!.find((npc) => npc.id === "cave_scout")!;

    expect(scout).toBeDefined();
    expect({ x: scout.x, y: scout.y }).not.toEqual(state.player);
    expect(adjacentNpc(state)?.id).toBe("cave_scout");
    expect(canWalkTo(map, state.player, target, blockedNpcTiles(state))).toBe(true);
  });

  it("keeps the first cave safely navigable with real scout placement across many seeds", () => {
    const seeds = Array.from({ length: 1000 }, (_, seed) => seed);
    seeds.push(12345);

    for (const seed of seeds) {
      const { map, npcs, stairsDown } = firstCaveForSeed(seed);
      const scout = npcs.find((npc) => npc.id === "cave_scout");
      expect(scout).toBeDefined();

      const scoutPosition = { x: scout!.x, y: scout!.y };
      const blocked = new Set(npcs.map((npc) => `${npc.x},${npc.y}`));
      const walkableTiles = map.tiles.filter((tile) => isWalkable(tile)).length;
      const baseline = reachableWalkableTiles(map);
      const withScoutBlocked = reachableWalkableTiles(map, scoutPosition);

      expect(scoutPosition).not.toEqual(map.arrival);
      expect(map.transitions[scoutPosition.y * map.width + scoutPosition.x]).toBeUndefined();
      expect(canTalkToScout(map, scoutPosition, blocked)).toBe(true);
      expect(canWalkTo(map, map.arrival, stairsDown, blocked)).toBe(true);
      expect(baseline.size).toBe(walkableTiles);
      expect(withScoutBlocked.size).toBe(walkableTiles - 1);
    }
  });

  it("steps from the first cave onto the cave-2 stairs with the real scout in place", () => {
    for (const seed of [12345, 24]) {
      const entered = enterCaveOne(seed);
      expect(entered.currentArea).toBe("cave-1");

      const map = entered.areas["cave-1"]!.map;
      const target = caveOneStairsDownToCaveTwo(entered);
      const path = findPath(map, entered.player, target, blockedNpcTiles(entered));

      expect(path).not.toBeNull();
      expect(path!.at(-1)).toEqual(target);

      // Combat is not part of this navigation check; NPCs stay in place.
      let state: GameState = {
        ...entered,
        satiety: 100,
        monsters: { ...entered.monsters, "cave-1": [] },
      };

      for (const step of path!) {
        state = moveGame(state, step.x - state.player.x, step.y - state.player.y);
        state = { ...state, satiety: 100 };
      }

      expect(state.currentArea).toBe("cave-2");
      expect(state.player).toEqual(state.cavePlan.levels["cave-2"]!.arrival);
    }
  });

  it("places the Hollow Warden at the Resonator", () => {
    const plan = newHeroGame().cavePlan;
    const spec = Object.values(plan.levels).find((level) => level.site === "resonator")!;
    const map = generateCaveLevel(spec);
    const npcs = createNpcsForArea(12345, spec.id, map, ["40,36"]);

    expect(npcs).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "hollow_warden" })]),
    );
  });

  it("handles missing NPC maps and unknown template names", () => {
    const state = { ...makeArena(), npcs: {} };
    expect(npcAt(state, { x: 4, y: 4 })).toBeUndefined();
    expect(adjacentNpc(state)).toBeUndefined();
    expect(npcNameFor("nope" as NpcId)).toBe("nope");
    expect(npcNameFor("town_neighbor")).toBe(getNpcTemplate("town_neighbor")!.names[0]);
  });

  it("draws a dormant portal differently until Act 1 wakes it", () => {
    const gated = newHeroGame();
    const dormant = buildDisplayGrid(gated, { x: 23, y: 48, cols: 3, rows: 5 })[4]![1]!;
    expect(dormant.glyph).toBe("o");
    expect(dormant.color).toBe(INACTIVE_PORTAL_COLOR);

    const active = newHeroGame();
    const woken = buildDisplayGrid(
      { ...active, portalActive: true },
      { x: 23, y: 48, cols: 3, rows: 5 },
    )[4]![1]!;
    expect(woken.glyph).not.toBe("o");
    expect(woken.color).not.toBe(INACTIVE_PORTAL_COLOR);
  });
});
