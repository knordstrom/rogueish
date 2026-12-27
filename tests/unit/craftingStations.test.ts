import { describe, expect, it } from "vitest";
import { generateCaveLevel } from "../../src/engine/cave";
import { generateWorld } from "../../src/engine/town";
import type { Tile } from "../../src/engine/tiles";

function tilesOf(area: { tiles: readonly Tile[] }): Tile[] {
  return [...area.tiles];
}

describe("crafting stations and resource nodes", () => {
  it("places both cooking and forging stations in town and at Emberfall", () => {
    const world = generateWorld(12345);
    const town = tilesOf(world.areas.town!);
    const home = tilesOf(world.areas.home!);
    const settlement = generateCaveLevel(world.cavePlan.levels["cave-settlement"]!);

    expect(town.filter((tile) => tile === "campfire").length).toBeGreaterThan(0);
    expect(town.filter((tile) => tile === "forge").length).toBeGreaterThan(0);
    expect(town.filter((tile) => tile === "herbPatch").length).toBeGreaterThan(0);
    expect(home).toContain("kitchen");
    expect(home).toContain("garage");

    expect(settlement.tiles).toContain("kitchen");
    expect(settlement.tiles).toContain("campfire");
    expect(settlement.tiles).toContain("forge");
    expect(settlement.tiles).toContain("herbPatch");
    expect(settlement.tiles).toContain("oreVein");
  });
});
