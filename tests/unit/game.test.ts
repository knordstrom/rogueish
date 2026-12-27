import { describe, expect, it } from "vitest";
import { createGame, moveGame } from "../../src/engine/game";
import { isWalkable } from "../../src/engine/tiles";
import type { AreaKind, Position, Tile } from "../../src/engine/tiles";
import type { AreaMap, Transition } from "../../src/engine/world";
import type { GameState } from "../../src/engine/game";
import { ADVANCEMENT_VERSION } from "../../src/content/advancement";
import { createCharacter, createClock } from "../../src/engine/character";

const FLOOR_TILES: Tile[] = Array.from({ length: 9 }, () => "floor");

function findPath(state: GameState, target: Position): Position[] | null {
  const area = state.areas[state.currentArea]!;
  const start = state.player.y * area.map.width + state.player.x;
  const goal = target.y * area.map.width + target.x;
  const parent = new Map<number, number>([[start, -1]]);
  const queue = [start];

  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current === goal) {
      break;
    }

    const x = current % area.map.width;
    const y = Math.floor(current / area.map.width);

    for (const [offsetX, offsetY] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;

      if (nextX < 0 || nextY < 0 || nextX >= area.map.width || nextY >= area.map.height) {
        continue;
      }

      const next = nextY * area.map.width + nextX;

      if (parent.has(next) || !isWalkable(area.map.tiles[next]!)) {
        continue;
      }

      if (area.map.transitions[next] !== undefined && next !== goal) {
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
    path.push({ x: current % area.map.width, y: Math.floor(current / area.map.width) });
    current = parent.get(current)!;
  }

  return path.reverse();
}

function walkToTransition(state: GameState, target: Position): GameState {
  // This helper exercises navigation, not combat; clear the current area's
  // hostiles so a blocked step cannot desynchronise the precomputed path.
  let current: GameState = {
    ...state,
    satiety: 100,
    monsters: {
      ...state.monsters,
      [state.currentArea]: [],
    },
    npcs: {
      ...state.npcs,
      [state.currentArea]: [],
    },
  };

  if (current.player.x === target.x && current.player.y === target.y) {
    const area = current.areas[current.currentArea]!;
    const stepOff = (
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    )
      .map(([offsetX, offsetY]) => ({ x: target.x + offsetX, y: target.y + offsetY }))
      .find((position) => {
        const index = position.y * area.map.width + position.x;

        return (
          position.x >= 0 &&
          position.y >= 0 &&
          position.x < area.map.width &&
          position.y < area.map.height &&
          isWalkable(area.map.tiles[index]!) &&
          area.map.transitions[index] === undefined
        );
      });

    if (!stepOff) {
      throw new Error("No step-off tile beside a transition");
    }

    current = moveGame(current, stepOff.x - current.player.x, stepOff.y - current.player.y);
  }

  const path = findPath(current, target);

  if (!path) {
    throw new Error(`No path to ${target.x},${target.y}`);
  }

  for (const step of path) {
    current = moveGame(current, step.x - current.player.x, step.y - current.player.y);
    // This helper exercises navigation over long stair paths, not hunger.
    current = { ...current, satiety: 100 };
  }

  return current;
}

function mainEdge(state: GameState, from: string, to: string, tile: string): Position {
  const spec = state.cavePlan.levels[from]!;
  return spec.edges.find((edge) => edge.to === to && edge.tile === tile)!.from;
}

function makeMap(
  id: string,
  kind: AreaKind,
  tiles: Tile[],
  arrival: Position,
  transitions: Record<number, Transition> = {},
): AreaMap {
  return {
    id,
    name: id,
    kind,
    width: 3,
    height: 3,
    tiles,
    arrival,
    fovRadius: 2,
    transitions,
  };
}

function makeState(
  player: Position,
  tiles: Tile[] = FLOOR_TILES,
  transitions: Record<number, Transition> = {},
): GameState {
  return {
    seed: 1,
    areas: {
      a: {
        map: makeMap("a", "town", tiles, { x: 0, y: 0 }, transitions),
        remembered: Array.from({ length: 9 }, () => false),
      },
      b: {
        map: makeMap("b", "interior", FLOOR_TILES, { x: 0, y: 0 }),
        remembered: Array.from({ length: 9 }, () => false),
      },
    },
    currentArea: "a",
    player,
    visible: Array.from({ length: 9 }, () => false),
    turns: 0,
    visited: ["a"],
    cavePlan: { entry: "cave-1", mainCount: 5, levels: {} },
    inventory: [],
    equipment: { weapon: null, body: null, light: null, charm: null },
    groundItems: {},
    advancementVersion: ADVANCEMENT_VERSION,
    character: createCharacter(),
    clock: createClock(),
    monsters: { a: [], b: [] },
    restLocked: false,
    deathCause: null,
    log: [],
    playLog: [],
    sneaking: false,
    sprintRecovery: false,
    portalActive: true,
    coins: 0,
    flags: {},
    act: 1,
    ending: null,
    npcs: { a: [], b: [] },
    quests: { accepted: {}, completed: [], tracked: null },
    dialogue: null,
    vendorOpen: null,
    vendorSales: {},
    satiety: 100,
    wellFedTurns: 0,
    resistanceTurns: 0,
    knownRecipes: [
      "warm_ration",
      "mushroom_skillet",
      "ash_club",
      "iron_knife",
      "healing_tonic",
      "steadying_tonic",
      "short_bow",
      "wooden_arrows",
      "signal_lantern",
      "power_cell",
      "rune_shard",
      "ward_charm",
    ],
    nodeHarvests: {},
  };
}

describe("game state and movement", () => {
  it("creates a deterministic town run from the seed", () => {
    const first = createGame(12345);
    const second = createGame(12345);

    expect(first).toEqual(second);
    expect(first.currentArea).toBe("town");
    expect(first.player).toEqual({ x: 24, y: 48 });
    expect(first.turns).toBe(0);
    expect(first.visited).toEqual(["town"]);
    expect(Object.keys(first.areas)).toHaveLength(16);
    expect(Object.keys(first.cavePlan.levels)).toHaveLength(first.cavePlan.mainCount + 5);
    expect(first.areas["cave-1"]).toBeUndefined();
  });

  it("moves, blocks, and counts turns", () => {
    const openState = makeState({ x: 1, y: 1 });
    const moved = moveGame(openState, 1, 0);

    expect(moved.player).toEqual({ x: 2, y: 1 });
    expect(moved.turns).toBe(1);

    const wallTiles = FLOOR_TILES.slice();
    wallTiles[1 * 3 + 2] = "wall";
    const blockedState = makeState({ x: 1, y: 1 }, wallTiles);

    expect(moveGame(blockedState, 1, 0)).toBe(blockedState);

    const edgeState = makeState({ x: 0, y: 1 });
    expect(moveGame(edgeState, -1, 0)).toBe(edgeState);
  });

  it("supports diagonal movement", () => {
    const moved = moveGame(makeState({ x: 1, y: 1 }), 1, 1);

    expect(moved.player).toEqual({ x: 2, y: 2 });
    expect(moved.turns).toBe(1);
  });

  it("uses a transition tile, marks the site visited, and does not duplicate it", () => {
    const tiles = FLOOR_TILES.slice();
    tiles[1 * 3 + 2] = "portal";
    const transitions: Record<number, Transition> = {
      [1 * 3 + 2]: { to: "b", arrival: { x: 0, y: 0 } },
    };
    const moved = moveGame(makeState({ x: 1, y: 1 }, tiles, transitions), 1, 0);

    expect(moved.currentArea).toBe("b");
    expect(moved.player).toEqual({ x: 0, y: 0 });
    expect(moved.visited).toEqual(["a", "b"]);
    expect(moved.turns).toBe(1);
  });

  it("enters the home through its back door and exits to the yard", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, -1);
    }

    expect(state.currentArea).toBe("home");
    expect(state.player).toEqual({
      x: state.areas.home!.map.width - 5,
      y: state.areas.home!.map.height - 2,
    });
    expect(state.visited).toEqual(["town", "home"]);
    expect(state.turns).toBe(4);

    state = moveGame(state, 0, 1);

    expect(state.currentArea).toBe("town");
    expect(state.player).toEqual({ x: 24, y: 45 });
    expect(state.visited).toEqual(["town", "home"]);
    expect(state.turns).toBe(5);
  });

  it("generates the first cave level on entry and returns through the portal", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    expect(state.currentArea).toBe("cave-1");
    expect(state.player).toEqual({ x: 7, y: 6 });
    expect(state.visited).toEqual(["town", "cave-1"]);
    expect(state.turns).toBe(4);
    expect(state.areas["cave-1"]).toBeDefined();

    state = moveGame(state, -1, 0);

    expect(state.currentArea).toBe("town");
    expect(state.player).toEqual({ x: 24, y: 48 });
    expect(state.visited).toEqual(["town", "cave-1"]);
    expect(state.turns).toBe(5);
  });

  it("keeps a generated cave level in state when revisiting it", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    const firstMap = state.areas["cave-1"]!.map;
    state = moveGame(state, -1, 0);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    expect(state.currentArea).toBe("cave-1");
    expect(state.areas["cave-1"]!.map).toBe(firstMap);
    expect(state.visited).toEqual(["town", "cave-1"]);
  });

  it("descends five main levels through stairs and returns along the explored path", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    expect(state.currentArea).toBe("cave-1");

    for (let depth = 1; depth <= 5; depth += 1) {
      const target = mainEdge(state, `cave-${depth}`, `cave-${depth + 1}`, "stairsDown");
      state = walkToTransition(state, target);

      expect(state.currentArea).toBe(`cave-${depth + 1}`);
    }

    expect(state.currentArea).toBe("cave-6");
    expect(state.visited).toContain("cave-6");

    for (let depth = 6; depth >= 2; depth -= 1) {
      const target = mainEdge(state, `cave-${depth}`, `cave-${depth - 1}`, "stairsUp");
      state = walkToTransition(state, target);

      expect(state.currentArea).toBe(`cave-${depth - 1}`);
    }

    const portal = mainEdge(state, "cave-1", "town", "portal");
    state = walkToTransition(state, portal);

    expect(state.currentArea).toBe("town");
    expect(state.player).toEqual({ x: 24, y: 48 });
  });

  it("remembers explored town tiles outside the current view", () => {
    const start = createGame(12345);
    const startIndex = 48 * 192 + 24;

    expect(start.areas.town!.remembered[startIndex]).toBe(true);
    expect(start.visible[startIndex]).toBe(true);

    let moved = start;

    for (let step = 0; step < 16; step += 1) {
      moved = moveGame(moved, 1, 0);
    }

    for (let step = 0; step < 9; step += 1) {
      moved = moveGame(moved, 0, 1);
    }

    expect(moved.player).toEqual({ x: 40, y: 57 });
    expect(moved.areas.town!.remembered[startIndex]).toBe(true);
    expect(moved.visible[startIndex]).toBe(false);
  });
});
