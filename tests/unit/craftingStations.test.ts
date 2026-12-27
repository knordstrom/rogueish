import { describe, expect, it } from "vitest";
import { LOOT_TABLES } from "../../src/content/loot";
import { generateCaveLevel } from "../../src/engine/cave";
import { createGroundItems } from "../../src/engine/items";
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
    expect(town).toContain("alchemyBench");
    expect(town).toContain("fletchingBench");
    expect(town).toContain("poweredWorkbench");
    expect(town).toContain("enchantingBench");
    expect(home).toContain("kitchen");
    expect(home).toContain("garage");
    expect(home).toContain("alchemyBench");
    expect(home).toContain("fletchingBench");
    expect(home).toContain("poweredWorkbench");
    expect(home).toContain("enchantingBench");

    expect(settlement.tiles).toContain("kitchen");
    expect(settlement.tiles).toContain("campfire");
    expect(settlement.tiles).toContain("forge");
    expect(settlement.tiles).toContain("herbPatch");
    expect(settlement.tiles).toContain("oreVein");
    expect(settlement.tiles).toContain("caveLab");
    expect(settlement.tiles).toContain("workbench");
    expect(settlement.tiles).toContain("leySite");
    expect(settlement.tiles).toContain("poweredWorkbench");

    const cache = createGroundItems(settlement, 12345, "cave-settlement", "settlement");
    expect(cache.map((item) => item.stack.id)).toEqual(
      expect.arrayContaining(["sinew", "feathers", "hardwood", "crystal_shard"]),
    );
    expect(LOOT_TABLES.cave.entries.map((entry) => entry.itemId)).toEqual(
      expect.arrayContaining(["sinew", "feathers"]),
    );
  });
});
