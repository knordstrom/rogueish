import { describe, expect, it } from "vitest";
import { createGame, moveGame } from "../../src/engine/game";
import type { AreaId, Position, Tile } from "../../src/engine/tiles";
import type { AreaMap } from "../../src/engine/world";
import type { GameState } from "../../src/engine/game";

const FLOOR_TILES: Tile[] = Array.from({ length: 9 }, () => "floor");

function makeMap(id: AreaId, tiles: Tile[], arrival: Position, portal: Position): AreaMap {
  return {
    id,
    name: id === "yard" ? "Backyard" : "The Under",
    width: 3,
    height: 3,
    tiles,
    arrival,
    portal,
    fovRadius: 2,
  };
}

function makeState(player: Position, yardTiles: Tile[] = FLOOR_TILES): GameState {
  return {
    seed: 1,
    areas: {
      yard: {
        map: makeMap("yard", yardTiles, { x: 0, y: 0 }, { x: 2, y: 2 }),
        remembered: Array.from({ length: 9 }, () => false),
      },
      cave: {
        map: makeMap("cave", FLOOR_TILES, { x: 1, y: 2 }, { x: 2, y: 2 }),
        remembered: Array.from({ length: 9 }, () => false),
      },
    },
    currentArea: "yard",
    player,
    visible: Array.from({ length: 9 }, () => false),
    turns: 0,
  };
}

describe("game state and movement", () => {
  it("creates the same run from the same seed", () => {
    const first = createGame(12345);
    const second = createGame(12345);

    expect(first).toEqual(second);
    expect(first.currentArea).toBe("yard");
    expect(first.player).toEqual({ x: 2, y: 40 });
    expect(first.turns).toBe(0);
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

  it("enters the cave and returns to the yard", () => {
    let state = createGame(12345);

    for (let step = 0; step < 38; step += 1) {
      state = moveGame(state, 1, 0);
    }

    expect(state.currentArea).toBe("cave");
    expect(state.player).toEqual({ x: 39, y: 40 });
    expect(state.turns).toBe(38);

    state = moveGame(state, 1, 0);

    expect(state.currentArea).toBe("yard");
    expect(state.player).toEqual({ x: 2, y: 40 });
    expect(state.turns).toBe(39);
  });

  it("remembers explored tiles outside the current view", () => {
    const start = createGame(12345);
    const startIndex = 40 * 80 + 2;

    expect(start.areas.yard.remembered[startIndex]).toBe(true);
    expect(start.visible[startIndex]).toBe(true);

    let moved = start;

    for (let step = 0; step < 20; step += 1) {
      moved = moveGame(moved, 1, 0);
    }

    expect(moved.areas.yard.remembered[startIndex]).toBe(true);
    expect(moved.visible[startIndex]).toBe(false);
  });
});
