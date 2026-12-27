import { describe, expect, it } from "vitest";
import { spawnBandForDepth, spawnMonsters } from "../../src/content/monsters";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import { computeFov } from "../../src/engine/fov";
import { isWalkable } from "../../src/engine/tiles";
import { generateWorld } from "../../src/engine/town";

const SPECIES_BY_DEPTH: Record<number, readonly string[]> = {
  1: ["cave_rat", "cave_bat", "dust_mite", "tunnel_slug", "pale_spore"],
  2: ["cave_rat", "cave_bat", "dust_mite", "tunnel_slug", "pale_spore"],
  3: ["cave_bat", "cave_lizard", "goblin_scavenger", "blind_eel", "fungi_crawler", "lantern_moth"],
  4: ["cave_bat", "cave_lizard", "goblin_scavenger", "blind_eel", "fungi_crawler", "lantern_moth"],
  5: [
    "cave_lizard",
    "goblin_scavenger",
    "bone_walker",
    "stone_brute",
    "iron_shell_crab",
    "gallery_ogre",
    "sporeback_boar",
    "root_hound",
  ],
  6: [
    "cave_lizard",
    "goblin_scavenger",
    "bone_walker",
    "stone_brute",
    "iron_shell_crab",
    "gallery_ogre",
    "sporeback_boar",
    "root_hound",
  ],
  7: [
    "bone_walker",
    "stone_brute",
    "deep_horror",
    "resonator_shade",
    "echo_leech",
    "null_moth",
    "cave_wraith",
  ],
  8: [
    "bone_walker",
    "stone_brute",
    "deep_horror",
    "resonator_shade",
    "echo_leech",
    "null_moth",
    "cave_wraith",
  ],
  9: [
    "deep_horror",
    "resonator_shade",
    "unmaking_servitor",
    "deep_watcher",
    "resonator_herald",
    "chord_horror",
  ],
};

describe("monster spawns", () => {
  it("seeds each cave level with depth-appropriate, valid, deterministic monsters", () => {
    const plan = generateCavePlan(12345, { x: 24, y: 48 });

    for (const spec of Object.values(plan.levels)) {
      const map = generateCaveLevel(spec);
      const first = spawnMonsters(map, 12345, spec.id, spec.depth, spec.site);
      const second = spawnMonsters(map, 12345, spec.id, spec.depth, spec.site);

      expect(second).toEqual(first);

      if (spec.site === "settlement") {
        expect(first).toEqual([]);
        continue;
      }

      expect(first.length).toBeGreaterThan(0);
      expect(first.length).toBeLessThanOrEqual(spawnBandForDepth(spec.depth).count);

      const positions = new Set<string>();

      for (const monster of first) {
        expect(SPECIES_BY_DEPTH[spec.depth]).toContain(monster.species);
        expect(monster.hp).toBeGreaterThan(0);
        expect(monster.hp).toBe(monster.maxHp);
        expect(monster.mode).toBe("wander");
        expect(isWalkable(map.tiles[monster.y * map.width + monster.x]!)).toBe(true);
        expect({ x: monster.x, y: monster.y }).not.toEqual(map.arrival);
        expect(map.transitions[monster.y * map.width + monster.x]).toBeUndefined();
        const key = `${monster.x},${monster.y}`;
        expect(positions.has(key)).toBe(false);
        positions.add(key);
      }
    }
  });

  it("reveals at least one depth-one encounter from the cave arrival", () => {
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const spec = plan.levels[plan.entry]!;
    const map = generateCaveLevel(spec);
    const monsters = spawnMonsters(map, 12345, spec.id, 1, null);
    const visible = computeFov(map, map.arrival, 8);

    expect(monsters.some((monster) => visible[monster.y * map.width + monster.x] === true)).toBe(
      true,
    );
  });

  it("leaves the town and the safe settlement without hostiles", () => {
    const world = generateWorld(12345);
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const town = world.areas.town!;
    const settlementSpec = Object.values(plan.levels).find((level) => level.site === "settlement")!;
    const settlement = generateCaveLevel(settlementSpec);

    expect(spawnMonsters(town, 12345, "town", 1, null)).toEqual([]);
    expect(
      spawnMonsters(settlement, 12345, settlementSpec.id, settlementSpec.depth, "settlement"),
    ).toEqual([]);
    expect(town.tiles).toContain("campfire");
    expect(settlement.tiles).toContain("campfire");
    expect(settlement.tiles).toContain("bed");
  });

  it("places guaranteed Study, Reflect, lift, force, and climb objects in both worlds", () => {
    const world = generateWorld(12345);
    const home = world.areas.home!;
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const settlementSpec = Object.values(plan.levels).find((level) => level.site === "settlement")!;
    const settlement = generateCaveLevel(settlementSpec);
    const interiors = Object.values(world.areas).filter((area) => area.kind === "interior");

    expect(world.areas.town!.tiles).toContain("fence");
    expect(world.areas.town!.tiles).toContain("ledge");
    expect(home.tiles).toContain("desk");
    expect(home.tiles).toContain("books");
    expect(home.tiles).toContain("notes");
    expect(home.tiles).toContain("reflect");
    expect(home.tiles).toContain("furniture");
    expect(home.tiles).toContain("forceDoor");
    expect(settlement.tiles).toContain("rubble");
    expect(settlement.tiles).toContain("desk");
    expect(settlement.tiles).toContain("reflect");
    expect(settlement.tiles).toContain("furniture");

    for (const interior of interiors) {
      expect(interior.tiles).toContain("forceDoor");
    }
  });
});
