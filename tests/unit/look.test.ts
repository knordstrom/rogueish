import { describe, expect, it } from "vitest";
import type { MonsterId } from "../../src/content/monsters";
import type { NpcId } from "../../src/content/npcs";
import type { Tile } from "../../src/engine/tiles";
import type { GameState } from "../../src/engine/game";
import { describeLookTarget } from "../../src/engine/look";
import { makeArena, makeMonster } from "./combatUtils";

const ALL_HIDDEN = Array.from({ length: 81 }, () => false);

function withNpcs(
  state: GameState,
  npcs: Array<{ id: NpcId; name: string; x: number; y: number }>,
): GameState {
  return {
    ...state,
    npcs: {
      ...state.npcs,
      arena: npcs.map((npc) => ({ ...npc, color: "#d19a66" })),
    },
  };
}

describe("look target description", () => {
  it("names visible terrain and the distance", () => {
    const state = makeArena({ tiles: [{ x: 5, y: 4, tile: "road" }] });

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: road.",
    );
    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 2 })).toBe(
      "East, 2 squares away: floor.",
    );
  });

  it("lists people, living creatures, and items in that order", () => {
    const base = makeArena({
      tiles: [{ x: 5, y: 4, tile: "road" }],
      monster: makeMonster("cave_rat", 5, 4),
    });
    const state = withNpcs(
      {
        ...base,
        groundItems: {
          arena: [
            {
              x: 5,
              y: 4,
              stack: { id: "field_ration", count: 2, quality: "plain" as const },
            },
          ],
        },
      },
      [{ id: "town_neighbor", name: "Mara", x: 5, y: 4 }],
    );

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: road; Mara — Neighbor; Cave rat; Field ration ×2.",
    );
  });

  it("sorts multiple people and creatures within their groups", () => {
    const base = makeArena({
      monsters: [makeMonster("cave_rat", 5, 4), makeMonster("cave_bat", 5, 4)],
    });
    const state = withNpcs(base, [
      { id: "cave_scout", name: "Sable", x: 5, y: 4 },
      { id: "town_neighbor", name: "Mara", x: 5, y: 4 },
    ]);

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: floor; Mara — Neighbor; Sable — Scout; Cave bat; Cave rat.",
    );
  });

  it("caps a large item pile and reports the remainder", () => {
    const ids = [
      "field_ration",
      "candle",
      "throwing_stone",
      "empty_bottle",
      "copper_wire",
      "scrap_metal",
    ];
    const state = makeArena();
    const withItems: GameState = {
      ...state,
      groundItems: {
        arena: ids.map((id) => ({
          x: 5,
          y: 4,
          stack: { id, count: 1, quality: "plain" as const },
        })),
      },
    };

    expect(describeLookTarget(withItems, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: floor; Candle; Copper wire; Empty bottle; Field ration; Scrap metal, and 1 more.",
    );
  });

  it("hides dead creatures and entities on other squares", () => {
    const dead = makeArena({ monster: makeMonster("cave_rat", 5, 4, { hp: 0 }) });
    expect(describeLookTarget(dead, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: floor.",
    );

    const elsewhere = withNpcs(
      {
        ...makeArena({ monster: makeMonster("cave_rat", 6, 4) }),
        groundItems: {
          arena: [{ x: 5, y: 5, stack: { id: "candle", count: 1, quality: "plain" } }],
        },
      },
      [{ id: "town_neighbor", name: "Mara", x: 5, y: 5 }],
    );
    expect(describeLookTarget(elsewhere, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: floor.",
    );
  });

  it("reports remembered terrain without revealing what is on it", () => {
    const base = makeArena({
      tiles: [{ x: 5, y: 4, tile: "road" }],
      monster: makeMonster("cave_rat", 5, 4),
      visible: ALL_HIDDEN,
    });
    const state = withNpcs(
      {
        ...base,
        groundItems: {
          arena: [{ x: 5, y: 4, stack: { id: "candle", count: 1, quality: "plain" } }],
        },
      },
      [{ id: "town_neighbor", name: "Mara", x: 5, y: 4 }],
    );

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: remembered road.",
    );
  });

  it("says a hidden square cannot be seen", () => {
    const targetIndex = 4 * 9 + 5;
    const base = makeArena({
      tiles: [{ x: 5, y: 4, tile: "road" }],
      monster: makeMonster("cave_rat", 5, 4),
      visible: ALL_HIDDEN,
    });
    const baseArea = base.areas.arena!;
    const state: GameState = {
      ...withNpcs(base, [{ id: "town_neighbor", name: "Mara", x: 5, y: 4 }]),
      areas: {
        ...base.areas,
        arena: {
          ...baseArea,
          remembered: baseArea.remembered.map((_, index) => index !== targetIndex),
        },
      },
    };

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: you cannot see that square.",
    );
  });

  it("names all eight compass directions", () => {
    const state = makeArena();

    const descriptions = (
      [
        [0, -1, "North"],
        [1, -1, "Northeast"],
        [1, 0, "East"],
        [1, 1, "Southeast"],
        [0, 1, "South"],
        [-1, 1, "Southwest"],
        [-1, 0, "West"],
        [-1, -1, "Northwest"],
      ] as const
    ).map(([dx, dy, direction]) => ({
      direction,
      message: describeLookTarget(state, { dx, dy, distance: 1 }),
    }));

    for (const { direction, message } of descriptions) {
      expect(message).toBe(`${direction}, 1 square away: floor.`);
    }
  });

  it("checks the square two diagonally away from the player", () => {
    const state = makeArena({ tiles: [{ x: 6, y: 6, tile: "road" }] });

    expect(describeLookTarget(state, { dx: 1, dy: 1, distance: 2 })).toBe(
      "Southeast, 2 squares away: road.",
    );
  });

  it("reports off-map squares from every edge without reading visibility arrays", () => {
    const cases = [
      [{ x: 0, y: 4 }, -1, 0, "West"],
      [{ x: 8, y: 4 }, 1, 0, "East"],
      [{ x: 4, y: 0 }, 0, -1, "North"],
      [{ x: 4, y: 8 }, 0, 1, "South"],
    ] as const;

    for (const [player, dx, dy, direction] of cases) {
      const base = makeArena({ player, visible: [] });
      const state: GameState = {
        ...base,
        areas: {
          arena: {
            ...base.areas.arena!,
            remembered: [],
          },
        },
      };

      expect(describeLookTarget(state, { dx, dy, distance: 1 })).toBe(
        `${direction}, 1 square away: that square is beyond the map.`,
      );
    }
  });

  it("uses the active and dormant portal labels", () => {
    const active = makeArena({ tiles: [{ x: 5, y: 4, tile: "portal" }] });
    expect(describeLookTarget(active, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: ring.",
    );
    expect(
      describeLookTarget({ ...active, portalActive: false }, { dx: 1, dy: 0, distance: 1 }),
    ).toBe("East, 1 square away: dormant ring.");
  });

  it("treats missing entity collections as empty", () => {
    const base = makeArena({ tiles: [{ x: 5, y: 4, tile: "road" }] });
    const state: GameState = {
      ...base,
      npcs: {},
      monsters: {},
      groundItems: {},
    };

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: road.",
    );
  });

  it("falls back safely when content definitions are missing", () => {
    const base = makeArena({
      monster: makeMonster("cave_rat", 5, 4, {
        species: "mystery_beast" as MonsterId,
      }),
      tiles: [{ x: 5, y: 4, tile: "mystery_tile" as Tile }],
    });
    const state = withNpcs(
      {
        ...base,
        groundItems: {
          arena: [
            {
              x: 5,
              y: 4,
              stack: { id: "mystery_item", count: 1, quality: "plain" as const },
            },
          ],
        },
      },
      [{ id: "mystery_npc" as NpcId, name: "Nova", x: 5, y: 4 }],
    );

    expect(describeLookTarget(state, { dx: 1, dy: 0, distance: 1 })).toBe(
      "East, 1 square away: unknown terrain; Nova — Person; mystery_beast; mystery_item.",
    );
  });
});
