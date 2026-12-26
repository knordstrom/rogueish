import { describe, expect, it } from "vitest";
import { buildDisplayGrid } from "../../src/engine/display";
import type { GameState } from "../../src/engine/game";
import type { AreaMap } from "../../src/engine/world";
import type { AreaId, Tile } from "../../src/engine/tiles";

function makeMap(id: AreaId, tiles: Tile[]): AreaMap {
  return {
    id,
    name: id === "yard" ? "Backyard" : "The Under",
    width: 3,
    height: 3,
    tiles,
    arrival: { x: 0, y: 0 },
    portal: { x: 2, y: 0 },
    fovRadius: 3,
  };
}

function makeState(
  currentArea: AreaId,
  tiles: Tile[],
  visible: boolean[],
  remembered: boolean[],
): GameState {
  const areas = {
    yard: { map: makeMap("yard", tiles), remembered },
    cave: { map: makeMap("cave", tiles), remembered },
  } satisfies GameState["areas"];

  return {
    seed: 1,
    areas,
    currentArea,
    player: { x: 0, y: 0 },
    visible,
    turns: 0,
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
    const state = makeState("yard", tiles, visible, remembered);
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
      "yard",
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
    const yard = buildDisplayGrid(makeState("yard", tiles, visible, remembered), {
      x: 0,
      y: 0,
      cols: 3,
      rows: 1,
    });

    expect(cave[0]![2]).toEqual({ glyph: "<", tone: "visible", kind: "portal" });
    expect(yard[0]![2]).toEqual({ glyph: ">", tone: "visible", kind: "portal" });
  });
});
