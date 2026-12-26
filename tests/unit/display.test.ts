import { describe, expect, it } from "vitest";
import { buildDisplayGrid } from "../../src/engine/display";
import type { GameState } from "../../src/engine/game";
import type { AreaMap } from "../../src/engine/world";
import type { AreaKind, Tile } from "../../src/engine/tiles";
import { ADVANCEMENT_VERSION } from "../../src/content/advancement";
import { createCharacter, createClock } from "../../src/engine/character";
import { makeMonster } from "./combatUtils";

function makeMap(kind: AreaKind, tiles: Tile[]): AreaMap {
  return {
    id: "test",
    name: "Fixture",
    kind,
    width: 3,
    height: 3,
    tiles,
    arrival: { x: 0, y: 0 },
    portal: { x: 2, y: 0 },
    fovRadius: 3,
    transitions: {},
  };
}

function makeState(
  areaKind: AreaKind,
  tiles: Tile[],
  visible: boolean[],
  remembered: boolean[],
): GameState {
  return {
    seed: 1,
    areas: {
      test: {
        map: makeMap(areaKind, tiles),
        remembered,
      },
    },
    currentArea: "test",
    player: { x: 0, y: 0 },
    visible,
    turns: 0,
    visited: ["test"],
    cavePlan: { entry: "cave-1", mainCount: 5, levels: {} },
    inventory: [],
    equipment: { weapon: null, body: null, light: null, charm: null },
    groundItems: {},
    advancementVersion: ADVANCEMENT_VERSION,
    character: createCharacter(),
    clock: createClock(),
    monsters: { test: [] },
    restLocked: false,
    deathCause: null,
    log: [],
    sneaking: false,
    sprintRecovery: false,
  };
}

describe("display grid", () => {
  it("renders player, visible, remembered, and hidden cells", () => {
    const tiles: Tile[] = [
      "floor",
      "path",
      "tree",
      "fence",
      "floor",
      "wall",
      "grass",
      "house",
      "floor",
    ];
    const visible = [true, true, false, false, true, false, false, false, false];
    const remembered = [true, true, true, false, false, true, false, false, false];
    const state = makeState("town", tiles, visible, remembered);
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 3 });

    expect(grid[0]![0]).toEqual({ glyph: "@", tone: "visible", kind: "player" });
    expect(grid[0]![1]).toEqual({ glyph: ".", tone: "visible", kind: "path" });
    expect(grid[0]![2]).toEqual({ glyph: "T", tone: "remembered", kind: "tree" });
    expect(grid[1]![0]).toEqual({ glyph: " ", tone: "hidden", kind: "void" });
    expect(grid[1]![1]).toEqual({ glyph: ".", tone: "visible", kind: "floor" });
    expect(grid[1]![2]).toEqual({ glyph: "#", tone: "remembered", kind: "wall" });
    expect(grid[2]![0]).toEqual({ glyph: " ", tone: "hidden", kind: "void" });
  });

  it("renders empty space outside the map", () => {
    const state = makeState(
      "town",
      Array.from({ length: 9 }, () => "floor"),
      Array.from({ length: 9 }, () => true),
      Array.from({ length: 9 }, () => true),
    );
    const grid = buildDisplayGrid(state, { x: -1, y: -1, cols: 2, rows: 2 });

    expect(grid[0]![0]).toEqual({ glyph: " ", tone: "hidden", kind: "void" });
    expect(grid[0]![1]).toEqual({ glyph: " ", tone: "hidden", kind: "void" });
    expect(grid[1]![0]).toEqual({ glyph: " ", tone: "hidden", kind: "void" });
    expect(grid[1]![1]).toEqual({ glyph: "@", tone: "visible", kind: "player" });
  });

  it("uses the area-specific portal glyph", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    tiles[2] = "portal";
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const cave = buildDisplayGrid(makeState("cave", tiles, visible, remembered), {
      x: 0,
      y: 0,
      cols: 3,
      rows: 1,
    });
    const town = buildDisplayGrid(makeState("town", tiles, visible, remembered), {
      x: 0,
      y: 0,
      cols: 3,
      rows: 1,
    });

    expect(cave[0]![2]).toEqual({ glyph: "O", tone: "visible", kind: "portal" });
    expect(town[0]![2]).toEqual({ glyph: "O", tone: "visible", kind: "portal" });
  });

  it("marks visible ground items and hides remembered ones", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const state = makeState("town", tiles, visible, remembered);
    state.groundItems.test = [{ x: 1, y: 0, stack: { id: "candle", count: 1, quality: "plain" } }];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });

    expect(grid[0]![1]).toEqual({ glyph: "!", tone: "visible", kind: "item" });

    state.visible[1] = false;
    const hidden = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });
    expect(hidden[0]![1]).toEqual({ glyph: ".", tone: "remembered", kind: "floor" });
  });

  it("shows a visible monster with its species glyph", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const state = makeState("cave", tiles, visible, remembered);
    state.monsters.test = [makeMonster("cave_rat", 1, 0)];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });

    expect(grid[0]![1]).toEqual({ glyph: "r", tone: "visible", kind: "monster" });
  });
});
