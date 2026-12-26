import { describe, expect, it } from "vitest";
import { createGame, moveGame } from "../../src/engine/game";
import type { AreaKind, Position, Tile } from "../../src/engine/tiles";
import type { AreaMap, Transition } from "../../src/engine/world";
import type { GameState } from "../../src/engine/game";

const FLOOR_TILES: Tile[] = Array.from({ length: 9 }, () => "floor");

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
    expect(Object.keys(first.areas)).toHaveLength(17);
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

  it("enters the cave and returns to the home yard", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    expect(state.currentArea).toBe("cave");
    expect(state.player).toEqual({ x: 39, y: 40 });
    expect(state.visited).toEqual(["town", "cave"]);
    expect(state.turns).toBe(4);

    state = moveGame(state, 1, 0);

    expect(state.currentArea).toBe("town");
    expect(state.player).toEqual({ x: 24, y: 48 });
    expect(state.visited).toEqual(["town", "cave"]);
    expect(state.turns).toBe(5);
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
