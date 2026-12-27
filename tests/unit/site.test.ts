import { describe, expect, it } from "vitest";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import { createGame, pickupItems } from "../../src/engine/game";
import { describeStandingSite } from "../../src/engine/site";
import { makeArena } from "./combatUtils";
import { moveMany, newHeroGame } from "./i9Helpers";

describe("standing-site message", () => {
  it("names the surface and town the player starts on", () => {
    expect(describeStandingSite(newHeroGame())).toBe("You stand on the path in Millbrook.");
  });

  it("reports the notes underfoot at the home's back door", () => {
    let state = newHeroGame();
    state = moveMany(state, 0, -1, 4);

    expect(describeStandingSite(state)).toBe(
      "You stand on the floor in Your home. Underfoot: Grandmother's notes.",
    );

    state = pickupItems(state);
    expect(describeStandingSite(state)).toBe("You stand on the floor in Your home.");
  });

  it("names a special site", () => {
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const spec = Object.values(plan.levels).find((level) => level.site === "settlement")!;
    const map = generateCaveLevel(spec);
    const base = createGame(12345);
    const state = {
      ...base,
      areas: {
        ...base.areas,
        [spec.id]: {
          map,
          remembered: Array.from({ length: map.width * map.height }, () => false),
        },
      },
      currentArea: spec.id,
      player: map.arrival,
      groundItems: { ...base.groundItems, [spec.id]: [] },
    };

    expect(describeStandingSite(state)).toBe(
      "You stand on the stairs up in Emberfall, a settlement site.",
    );
  });

  it("lists stacks, counts, and quality underfoot", () => {
    const base = makeArena({ tiles: [{ x: 4, y: 4, tile: "road" }] });
    const state = {
      ...base,
      groundItems: {
        arena: [
          {
            x: 4,
            y: 4,
            stack: { id: "field_ration", count: 2, quality: "plain" as const },
          },
          { x: 4, y: 4, stack: { id: "candle", count: 1, quality: "fine" as const } },
        ],
      },
    };

    expect(describeStandingSite(state)).toBe(
      "You stand on the road in Arena. Underfoot: Field ration ×2, Fine Candle.",
    );
  });

  it("summarizes a large pile underfoot instead of growing without bound", () => {
    const base = makeArena({ tiles: [{ x: 4, y: 4, tile: "road" }] });
    const items = [
      "field_ration",
      "candle",
      "throwing_stone",
      "empty_bottle",
      "copper_wire",
      "scrap_metal",
    ];
    const state = {
      ...base,
      groundItems: {
        arena: items.map((id) => ({
          x: 4,
          y: 4,
          stack: { id, count: 1, quality: "plain" as const },
        })),
      },
    };

    expect(describeStandingSite(state)).toContain("and 1 more.");
  });

  it("distinguishes the dormant and active ring", () => {
    const base = makeArena({ tiles: [{ x: 4, y: 4, tile: "portal" }] });
    expect(describeStandingSite(base)).toBe("You stand on the ring in Arena.");
    expect(describeStandingSite({ ...base, portalActive: false })).toBe(
      "You stand on the dormant ring in Arena.",
    );
  });
});
