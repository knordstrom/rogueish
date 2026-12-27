import { describe, expect, it } from "vitest";
import { getItemDefinition } from "../../src/content/items";
import { LOOT_TABLES } from "../../src/content/loot";
import type { LootTableKey } from "../../src/content/loot";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import {
  createGame,
  dropInventoryItem,
  equipInventoryItem,
  moveGame,
  pickupItems,
  unequipInventorySlot,
  activateInventoryItem,
} from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import {
  addStack,
  createGroundItems,
  createStarterKit,
  lightRadiusOf,
  removeOne,
  totalWeight,
} from "../../src/engine/items";
import type { GroundItem, ItemStack } from "../../src/engine/items";
import { isWalkable } from "../../src/engine/tiles";
import { generateWorld } from "../../src/engine/town";
import type { AreaMap } from "../../src/engine/world";

function withGround(state: GameState, stack: ItemStack): GameState {
  return {
    ...state,
    groundItems: {
      ...state.groundItems,
      [state.currentArea]: [
        ...(state.groundItems[state.currentArea] ?? []),
        { x: state.player.x, y: state.player.y, stack },
      ],
    },
  };
}

function validateGroundItems(map: AreaMap, items: GroundItem[], tableKey: LootTableKey): void {
  const table = LOOT_TABLES[tableKey];
  const positions = new Set<string>();

  expect(items.length).toBeGreaterThanOrEqual(table.dropsMin);
  expect(items.length).toBeLessThanOrEqual(table.dropsMax);

  for (const item of items) {
    expect(getItemDefinition(item.stack.id)).toBeDefined();
    expect(item.stack.count).toBeGreaterThan(0);
    expect(["plain", "fine", "masterwork"]).toContain(item.stack.quality);
    expect(isWalkable(map.tiles[item.y * map.width + item.x]!)).toBe(true);
    expect({ x: item.x, y: item.y }).not.toEqual(map.arrival);
    expect(map.transitions[item.y * map.width + item.x]).toBeUndefined();
    const key = `${item.x},${item.y}`;
    expect(positions.has(key)).toBe(false);
    positions.add(key);
  }
}

describe("inventory helpers", () => {
  it("builds the inherited starter kit", () => {
    const kit = createStarterKit();

    expect(kit.equipment.light).toEqual({ id: "storm_lantern", count: 1, quality: "plain" });
    expect(kit.equipment.weapon).toBeNull();
    expect(kit.inventory.map((item) => item.id)).toContain("walking_staff");
    expect(totalWeight(kit.inventory)).toBeGreaterThan(0);
    expect(lightRadiusOf(kit.equipment.light)).toBe(8);
    expect(lightRadiusOf(null)).toBe(0);
  });

  it("merges stackable items and drops empty stacks", () => {
    const kit = createStarterKit();
    const merged = addStack(kit.inventory, { id: "field_ration", count: 3, quality: "plain" });
    const ration = merged.find((item) => item.id === "field_ration")!;

    expect(ration.count).toBe(5);
    expect(merged.filter((item) => item.id === "field_ration")).toHaveLength(1);

    const doubled = addStack(kit.inventory, { id: "walking_staff", count: 1, quality: "plain" });
    expect(doubled.filter((item) => item.id === "walking_staff")).toHaveLength(2);

    expect(removeOne(kit.inventory, 0).some((item) => item.id === "walking_staff")).toBe(false);
    expect(removeOne(kit.inventory, 999)).toBe(kit.inventory);
  });
});

describe("loot placement", () => {
  it("places deterministic, valid loot across area kinds", () => {
    const world = generateWorld(12345);
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const caveSpec = plan.levels["cave-1"]!;
    const siteSpec = Object.values(plan.levels).find((level) => level.site === "settlement")!;
    const resonatorSpec = Object.values(plan.levels).find((level) => level.site === "resonator")!;
    const caveMap = generateCaveLevel(caveSpec);
    const siteMap = generateCaveLevel(siteSpec);
    const resonatorMap = generateCaveLevel(resonatorSpec);

    const town = world.areas.town!;
    const home = world.areas.home!;
    const house = world.areas["house-1"]!;

    const cases = [
      { map: town, id: "town", site: null, table: "town" },
      { map: home, id: "home", site: null, table: "home" },
      { map: house, id: "house-1", site: null, table: "house" },
      { map: caveMap, id: "cave-1", site: null, table: "cave" },
      { map: siteMap, id: "cave-settlement", site: "settlement", table: "settlement" },
      { map: resonatorMap, id: "cave-resonator", site: "resonator", table: "resonator" },
    ] as const;

    for (const entry of cases) {
      const first = createGroundItems(entry.map, 12345, entry.id, entry.site);
      const second = createGroundItems(entry.map, 12345, entry.id, entry.site);

      expect(first).toEqual(second);
      validateGroundItems(entry.map, first, entry.table);
    }

    expect(createGroundItems(town, 12345, "town", null)).not.toEqual(
      createGroundItems(town, 54321, "town", null),
    );
  });

  it("produces each quality over enough independent placements", () => {
    const world = generateWorld(12345);
    const town = world.areas.town!;
    const qualities = new Set<string>();

    for (let seed = 0; seed < 40; seed += 1) {
      for (const item of createGroundItems(town, seed, "town", null)) {
        qualities.add(item.stack.quality);
      }
    }

    expect(qualities).toEqual(new Set(["plain", "fine", "masterwork"]));
  });
});

describe("item actions", () => {
  it("picks up ground items at the player's tile and merges stacks", () => {
    const base = createGame(12345);
    expect(pickupItems(base)).toBe(base);

    const state = withGround(base, { id: "candle", count: 1, quality: "fine" });
    const picked = pickupItems(state);
    const fineCandle = picked.inventory.find(
      (item) => item.id === "candle" && item.quality === "fine",
    );

    expect(fineCandle?.count).toBe(1);
    expect(picked.groundItems.town).toHaveLength((state.groundItems.town ?? []).length - 1);
    expect(picked.turns).toBe(1);
  });

  it("drops one item and returns it to the ground at the player's tile", () => {
    const state = createGame(12345);
    const rationIndex = state.inventory.findIndex((item) => item.id === "field_ration");
    const dropped = dropInventoryItem(state, rationIndex);
    const ration = dropped.inventory.find((item) => item.id === "field_ration")!;

    expect(ration.count).toBe(1);
    expect(
      dropped.groundItems.town?.some(
        (item) =>
          item.x === state.player.x &&
          item.y === state.player.y &&
          item.stack.id === "field_ration",
      ),
    ).toBe(true);
    expect(dropped.turns).toBe(1);
    expect(dropInventoryItem(state, 999)).toBe(state);
  });

  it("equips, swaps, uses, and unequips items", () => {
    const state = createGame(12345);
    const staffIndex = state.inventory.findIndex((item) => item.id === "walking_staff");
    const equipped = equipInventoryItem(state, staffIndex);

    expect(equipped.equipment.weapon?.id).toBe("walking_staff");
    expect(equipped.inventory.some((item) => item.id === "walking_staff")).toBe(false);
    expect(equipped.turns).toBe(1);
    expect(equipInventoryItem(state, 999)).toBe(state);

    const candleIndex = state.inventory.findIndex((item) => item.id === "candle");
    const candle = activateInventoryItem(state, candleIndex);

    expect(candle.equipment.light?.id).toBe("candle");
    expect(candle.inventory.some((item) => item.id === "storm_lantern")).toBe(true);
    expect(activateInventoryItem(state, staffIndex)).toBe(state);

    const unequipped = unequipInventorySlot(candle, "light");
    expect(unequipped.equipment.light).toBeNull();
    expect(unequipped.inventory.some((item) => item.id === "candle")).toBe(true);
    expect(unequipInventorySlot(state, "charm")).toBe(state);
  });

  it("changes cave visibility with the equipped light", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    const litCount = state.visible.filter(Boolean).length;
    const dark = unequipInventorySlot(state, "light");
    const darkCount = dark.visible.filter(Boolean).length;

    expect(dark.equipment.light).toBeNull();
    expect(darkCount).toBeLessThan(litCount);

    const stormIndex = dark.inventory.findIndex((item) => item.id === "storm_lantern");
    const relit = activateInventoryItem(dark, stormIndex);
    expect(relit.visible.filter(Boolean).length).toBe(litCount);

    const candleIndex = relit.inventory.findIndex((item) => item.id === "candle");
    const candle = activateInventoryItem(relit, candleIndex);
    const candleCount = candle.visible.filter(Boolean).length;

    expect(candle.equipment.light?.id).toBe("candle");
    expect(candleCount).toBeGreaterThan(darkCount);
    expect(candleCount).toBeLessThan(litCount);
  });
});
