import { describe, expect, it } from "vitest";
import { buildScreenLegend } from "../../src/engine/legend";
import { getQuestDefinition } from "../../src/engine/quests";
import { makeArena, makeMonster } from "./combatUtils";

const FULL_VIEW = { x: 0, y: 0, cols: 9, rows: 9 };

function legendState() {
  const base = makeArena({
    tiles: [{ x: 5, y: 4, tile: "road" }],
    monster: makeMonster("cave_rat", 7, 4),
  });

  return {
    ...base,
    npcs: {
      arena: [
        {
          id: "town_neighbor" as const,
          name: "Mara",
          color: "#d19a66",
          x: 6,
          y: 4,
        },
      ],
    },
    groundItems: {
      arena: [
        {
          x: 8,
          y: 4,
          stack: { id: "field_ration", count: 2, quality: "plain" as const },
        },
        {
          x: 8,
          y: 5,
          stack: { id: "healing_tonic", count: 1, quality: "plain" as const },
        },
      ],
    },
  };
}

describe("on-screen map legend", () => {
  it("lists the player, visible people, creatures, items, markers, and terrain", () => {
    const entries = buildScreenLegend(legendState(), FULL_VIEW);

    expect(entries[0]).toMatchObject({
      category: "player",
      glyph: "@",
      label: "You (Wanderer)",
    });
    expect(entries.find((entry) => entry.category === "npc")).toMatchObject({
      glyph: "@",
      label: "Mara — Neighbor",
      color: "#d19a66",
    });
    expect(entries.find((entry) => entry.category === "monster")).toMatchObject({
      label: "Cave rat",
    });
    expect(entries.filter((entry) => entry.category === "item")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ glyph: "%", label: "Field ration" }),
        expect.objectContaining({ glyph: "!", label: "Healing tonic" }),
      ]),
    );
    expect(entries.find((entry) => entry.category === "marker")).toMatchObject({
      glyph: "!",
      label: "Quest available",
    });
    expect(entries.find((entry) => entry.label === "Road")).toMatchObject({
      category: "tile",
      count: 1,
    });
    expect(entries.find((entry) => entry.label === "Floor")?.count).toBeGreaterThan(1);
  });

  it("includes remembered terrain on screen but not unseen entities", () => {
    const state = legendState();
    const hidden = {
      ...state,
      visible: state.visible.map((_, index) => index === 4 * 9 + 4),
    };
    const entries = buildScreenLegend(hidden, FULL_VIEW);

    expect(entries.find((entry) => entry.label === "Road")).toBeDefined();
    expect(entries.find((entry) => entry.label === "Floor")).toBeDefined();
    expect(entries.find((entry) => entry.category === "monster")).toBeUndefined();
    expect(entries.find((entry) => entry.category === "npc")).toBeUndefined();
    expect(entries.find((entry) => entry.category === "item")).toBeUndefined();
    expect(entries.find((entry) => entry.category === "marker")).toBeUndefined();
  });

  it("omits characters outside the actual map viewport", () => {
    const entries = buildScreenLegend(legendState(), { x: 4, y: 3, cols: 3, rows: 3 });

    expect(entries.find((entry) => entry.category === "monster")).toBeUndefined();
    expect(entries.find((entry) => entry.category === "item")).toBeUndefined();
    expect(entries.find((entry) => entry.label === "Mara — Neighbor")).toBeDefined();
  });

  it("shows a turn-in marker once a deliverable quest is active", () => {
    const base = legendState();
    const side = getQuestDefinition(base.seed, "side_fetch")!;
    const target = side.objectives[0]!.itemId!;
    const state = {
      ...base,
      inventory: [{ id: target, count: 2, quality: "plain" as const }],
      quests: {
        accepted: { side_fetch: { progress: { deliver: 0 } } },
        completed: [],
        tracked: "side_fetch",
      },
    };

    expect(
      buildScreenLegend(state, FULL_VIEW).find((entry) => entry.category === "marker"),
    ).toMatchObject({
      glyph: "?",
      label: "Quest turn-in",
    });
  });

  it("labels a dormant portal distinctly from an active one", () => {
    const base = makeArena({ tiles: [{ x: 5, y: 4, tile: "portal" }] });
    const dormant = buildScreenLegend({ ...base, portalActive: false }, FULL_VIEW);
    const active = buildScreenLegend({ ...base, portalActive: true }, FULL_VIEW);

    expect(dormant.find((entry) => entry.glyph === "o")?.label).toBe("Dormant ring");
    expect(active.find((entry) => entry.glyph === "O")?.label).toBe("Ring");
  });
});
