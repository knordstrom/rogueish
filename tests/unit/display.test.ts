import { describe, expect, it } from "vitest";
import { buildDisplayGrid } from "../../src/engine/display";
import type { GameState } from "../../src/engine/game";
import type { AreaMap } from "../../src/engine/world";
import type { AreaKind, Tile } from "../../src/engine/tiles";
import { ADVANCEMENT_VERSION } from "../../src/content/advancement";
import { ITEM_COLOR, TILE_COLORS, VOID_COLOR, personColor } from "../../src/content/colors";
import { getMonsterDefinition } from "../../src/content/monsters";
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
    playLog: [],
    sneaking: false,
    sprintRecovery: false,
    portalActive: true,
    coins: 0,
    flags: {},
    act: 1,
    ending: null,
    npcs: { test: [] },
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

    expect(grid[0]![0]).toEqual({
      glyph: "@",
      tone: "visible",
      kind: "player",
      color: personColor(state.character.name),
    });
    expect(grid[0]![1]).toEqual({
      glyph: ".",
      tone: "visible",
      kind: "path",
      color: TILE_COLORS.path,
    });
    expect(grid[0]![2]).toEqual({
      glyph: "T",
      tone: "remembered",
      kind: "tree",
      color: TILE_COLORS.tree,
    });
    expect(grid[1]![0]).toEqual({
      glyph: " ",
      tone: "hidden",
      kind: "void",
      color: VOID_COLOR,
    });
    expect(grid[1]![1]).toEqual({
      glyph: ".",
      tone: "visible",
      kind: "floor",
      color: TILE_COLORS.floor,
    });
    expect(grid[1]![2]).toEqual({
      glyph: "#",
      tone: "remembered",
      kind: "wall",
      color: TILE_COLORS.wall,
    });
    expect(grid[2]![0]).toEqual({
      glyph: " ",
      tone: "hidden",
      kind: "void",
      color: VOID_COLOR,
    });
  });

  it("renders empty space outside the map", () => {
    const state = makeState(
      "town",
      Array.from({ length: 9 }, () => "floor"),
      Array.from({ length: 9 }, () => true),
      Array.from({ length: 9 }, () => true),
    );
    const grid = buildDisplayGrid(state, { x: -1, y: -1, cols: 2, rows: 2 });

    expect(grid[0]![0]).toEqual({
      glyph: " ",
      tone: "hidden",
      kind: "void",
      color: VOID_COLOR,
    });
    expect(grid[0]![1]).toEqual({
      glyph: " ",
      tone: "hidden",
      kind: "void",
      color: VOID_COLOR,
    });
    expect(grid[1]![0]).toEqual({
      glyph: " ",
      tone: "hidden",
      kind: "void",
      color: VOID_COLOR,
    });
    expect(grid[1]![1]).toEqual({
      glyph: "@",
      tone: "visible",
      kind: "player",
      color: personColor(state.character.name),
    });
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

    expect(cave[0]![2]).toEqual({
      glyph: "O",
      tone: "visible",
      kind: "portal",
      color: TILE_COLORS.portal,
    });
    expect(town[0]![2]).toEqual({
      glyph: "O",
      tone: "visible",
      kind: "portal",
      color: TILE_COLORS.portal,
    });
  });

  it("marks visible ground items and hides remembered ones", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const state = makeState("town", tiles, visible, remembered);
    state.groundItems.test = [{ x: 1, y: 0, stack: { id: "candle", count: 1, quality: "plain" } }];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });

    expect(grid[0]![1]).toEqual({
      glyph: "]",
      tone: "visible",
      kind: "item",
      color: ITEM_COLOR,
      itemId: "candle",
    });

    state.visible[1] = false;
    const hidden = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });
    expect(hidden[0]![1]).toEqual({
      glyph: ".",
      tone: "remembered",
      kind: "floor",
      color: TILE_COLORS.floor,
    });
  });

  it("draws ground items with their ADOM class glyph", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const state = makeState("town", tiles, visible, remembered);
    state.groundItems.test = [
      { x: 1, y: 0, stack: { id: "healing_tonic", count: 1, quality: "plain" } },
      { x: 2, y: 0, stack: { id: "field_ration", count: 1, quality: "plain" } },
      { x: 0, y: 1, stack: { id: "iron_sword", count: 1, quality: "plain" } },
      { x: 1, y: 1, stack: { id: "leather_armor", count: 1, quality: "plain" } },
      { x: 2, y: 1, stack: { id: "candle", count: 1, quality: "plain" } },
      { x: 0, y: 2, stack: { id: "hand_drum", count: 1, quality: "plain" } },
      { x: 1, y: 2, stack: { id: "short_bow", count: 1, quality: "plain" } },
      { x: 2, y: 2, stack: { id: "wooden_arrows", count: 1, quality: "plain" } },
    ];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 3 });

    expect(grid[0]![1]!.glyph).toBe("!");
    expect(grid[0]![2]!.glyph).toBe("%");
    expect(grid[1]![0]!.glyph).toBe("(");
    expect(grid[1]![1]!.glyph).toBe("[");
    expect(grid[1]![2]!.glyph).toBe("]");
    expect(grid[2]![0]!.glyph).toBe("{");
    expect(grid[2]![1]!.glyph).toBe("}");
    expect(grid[2]![2]!.glyph).toBe("/");
  });

  it("shows the last-added stack when items share a cell", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const state = makeState("town", tiles, visible, remembered);
    state.groundItems.test = [
      { x: 1, y: 0, stack: { id: "field_ration", count: 1, quality: "plain" } },
      { x: 1, y: 0, stack: { id: "healing_tonic", count: 1, quality: "plain" } },
    ];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 2, rows: 1 });

    expect(grid[0]![1]).toMatchObject({
      glyph: "!",
      kind: "item",
      itemId: "healing_tonic",
    });
  });

  it("shows a visible monster with its species glyph", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    const visible = Array.from({ length: 9 }, () => true);
    const remembered = Array.from({ length: 9 }, () => true);
    const state = makeState("cave", tiles, visible, remembered);
    state.monsters.test = [makeMonster("cave_rat", 1, 0)];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });

    expect(grid[0]![1]).toEqual({
      glyph: "r",
      tone: "visible",
      kind: "monster",
      color: getMonsterDefinition("cave_rat")!.color,
    });
  });

  it("gives the player the name-derived person color", () => {
    const state = makeState(
      "town",
      Array.from({ length: 9 }, () => "floor"),
      Array.from({ length: 9 }, () => true),
      Array.from({ length: 9 }, () => true),
    );
    state.character.name = "Kesh";
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 1, rows: 1 });

    expect(grid[0]![0]!.color).toBe(personColor("Kesh"));
  });

  it("keeps the same hue for visible and remembered tiles", () => {
    const tiles: Tile[] = Array.from({ length: 9 }, () => "floor");
    tiles[1] = "tree";
    tiles[2] = "tree";
    const state = makeState(
      "town",
      tiles,
      [true, true, false, true, true, true, true, true, true],
      Array.from({ length: 9 }, () => true),
    );
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 1 });

    expect(grid[0]![1]).toEqual({
      glyph: "T",
      tone: "visible",
      kind: "tree",
      color: TILE_COLORS.tree,
    });
    expect(grid[0]![2]).toEqual({
      glyph: "T",
      tone: "remembered",
      kind: "tree",
      color: TILE_COLORS.tree,
    });
    expect(grid[0]![1]!.color).toBe(grid[0]![2]!.color);
  });

  it("gives every cell for representative terrain and entities a valid hex color", () => {
    const tiles: Tile[] = [
      "floor",
      "path",
      "tree",
      "fence",
      "grass",
      "wall",
      "house",
      "road",
      "floor",
    ];
    const visible = [true, true, true, true, true, false, false, false, false];
    const remembered = [true, true, true, true, false, true, true, false, false];
    const state = makeState("town", tiles, visible, remembered);
    state.monsters.test = [makeMonster("cave_rat", 1, 0)];
    state.groundItems.test = [{ x: 2, y: 0, stack: { id: "candle", count: 1, quality: "plain" } }];
    const grid = buildDisplayGrid(state, { x: 0, y: 0, cols: 3, rows: 3 });
    const cells = grid.flat();

    expect(cells).toHaveLength(9);
    for (const cell of cells) {
      expect(cell.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(grid[0]![0]!.kind).toBe("player");
    expect(grid[0]![1]!.kind).toBe("monster");
    expect(grid[0]![2]!.kind).toBe("item");
    expect(grid[1]![2]!.tone).toBe("remembered");
    expect(grid[2]![1]!.tone).toBe("hidden");
  });
});
