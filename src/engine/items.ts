import { QUALITY_NAMES, getItemDefinition } from "../content/items";
import type { EquipSlot, ItemQuality } from "../content/items";
import { LOOT_TABLES } from "../content/loot";
import type { LootEntry, LootTable } from "../content/loot";
import { Rng, deriveSeed } from "./rng";
import { isWalkable } from "./tiles";
import type { AreaId } from "./tiles";
import type { AreaMap } from "./world";
import type { SpecialSite } from "./cave";

export interface ItemStack {
  id: string;
  count: number;
  quality: ItemQuality;
  charges?: number;
}

export type Equipment = Record<EquipSlot, ItemStack | null>;

export interface GroundItem {
  x: number;
  y: number;
  stack: ItemStack;
}

export function itemStackLabel(stack: ItemStack): string {
  const definition = getItemDefinition(stack.id);
  const name = definition?.name ?? stack.id;
  const quality = stack.quality === "plain" ? "" : `${QUALITY_NAMES[stack.quality]} `;
  const count = stack.count > 1 ? ` ×${stack.count}` : "";
  return `${quality}${name}${count}`;
}

export function createStarterKit(): { inventory: ItemStack[]; equipment: Equipment } {
  return {
    inventory: [
      { id: "walking_staff", count: 1, quality: "plain" },
      { id: "canvas_coat", count: 1, quality: "plain" },
      { id: "brass_bell", count: 1, quality: "plain" },
      { id: "field_ration", count: 2, quality: "plain" },
      { id: "candle", count: 2, quality: "plain" },
      { id: "throwing_stone", count: 4, quality: "plain" },
      { id: "hand_drum", count: 1, quality: "plain" },
    ],
    equipment: {
      weapon: null,
      body: null,
      light: { id: "storm_lantern", count: 1, quality: "plain" },
      charm: null,
    },
  };
}

export function addStack(inventory: ItemStack[], stack: ItemStack): ItemStack[] {
  const definition = getItemDefinition(stack.id);

  if (definition?.stackable && stack.count > 0) {
    const index = inventory.findIndex(
      (existing) => existing.id === stack.id && existing.quality === stack.quality,
    );

    if (index >= 0) {
      const next = inventory.slice();
      const existing = next[index]!;
      next[index] = { ...existing, count: existing.count + stack.count };
      return next;
    }
  }

  return [...inventory, { ...stack }];
}

export function removeItemCount(
  inventory: ItemStack[],
  itemId: string,
  count: number,
): ItemStack[] {
  let next = inventory;
  let remaining = Math.max(0, count);

  while (remaining > 0) {
    const index = next.findIndex((stack) => stack.id === itemId);

    if (index < 0) {
      return inventory;
    }

    const stack = next[index]!;

    if (stack.count <= remaining) {
      next = next.filter((_, stackIndex) => stackIndex !== index);
      remaining -= stack.count;
    } else {
      next = next.slice();
      next[index] = { ...stack, count: stack.count - remaining };
      remaining = 0;
    }
  }

  return next;
}

export function removeOne(inventory: ItemStack[], index: number): ItemStack[] {
  const stack = inventory[index];

  if (!stack) {
    return inventory;
  }

  const next = inventory.slice();

  if (stack.count <= 1) {
    next.splice(index, 1);
  } else {
    next[index] = { ...stack, count: stack.count - 1 };
  }

  return next;
}

export function totalWeight(inventory: ItemStack[]): number {
  return inventory.reduce((sum, stack) => {
    const definition = getItemDefinition(stack.id);
    return sum + (definition?.weight ?? 0) * stack.count;
  }, 0);
}

export function lightRadiusOf(stack: ItemStack | null): number {
  if (!stack) {
    return 0;
  }

  return getItemDefinition(stack.id)?.lightRadius ?? 0;
}

function rollQuality(rng: Rng): ItemQuality {
  const roll = rng.nextInt(100);

  if (roll < 80) {
    return "plain";
  }

  if (roll < 95) {
    return "fine";
  }

  return "masterwork";
}

function chooseEntry(entries: readonly LootEntry[], rng: Rng): LootEntry {
  const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng.nextInt(totalWeight);

  for (const entry of entries) {
    if (roll < entry.weight) {
      return entry;
    }

    roll -= entry.weight;
  }

  return entries[entries.length - 1]!;
}

function lootTableFor(map: AreaMap, areaId: AreaId, site: SpecialSite | null): LootTable {
  if (map.kind === "cave") {
    return site ? LOOT_TABLES[site] : LOOT_TABLES.cave;
  }

  if (map.kind === "town") {
    return LOOT_TABLES.town;
  }

  return areaId === "home" ? LOOT_TABLES.home : LOOT_TABLES.house;
}

export function createGroundItems(
  map: AreaMap,
  runSeed: number,
  areaId: AreaId,
  site: SpecialSite | null,
): GroundItem[] {
  const rng = new Rng(deriveSeed(runSeed, `loot:${areaId}`));
  const table = lootTableFor(map, areaId, site);
  const excluded = new Set<number>(Object.keys(map.transitions).map(Number));
  excluded.add(map.arrival.y * map.width + map.arrival.x);
  const candidates: number[] = [];

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const index = y * map.width + x;

      if (!excluded.has(index) && isWalkable(map.tiles[index]!)) {
        candidates.push(index);
      }
    }
  }

  const cache =
    site === "settlement"
      ? [
          { id: "sinew", count: 2 },
          { id: "feathers", count: 2 },
          { id: "hardwood", count: 2 },
          { id: "crystal_shard", count: 2 },
        ]
      : [];
  const cacheSize = Math.min(cache.length, candidates.length);
  candidates.sort((left, right) => {
    const leftX = left % map.width;
    const leftY = Math.floor(left / map.width);
    const rightX = right % map.width;
    const rightY = Math.floor(right / map.width);
    const leftDistance = Math.abs(leftX - map.arrival.x) + Math.abs(leftY - map.arrival.y);
    const rightDistance = Math.abs(rightX - map.arrival.x) + Math.abs(rightY - map.arrival.y);
    return leftDistance - rightDistance || left - right;
  });
  const cachePositions = candidates.splice(0, cacheSize);
  const drops = Math.max(
    0,
    table.dropsMin + rng.nextInt(table.dropsMax - table.dropsMin + 1) - cacheSize,
  );
  const groundItems: GroundItem[] = [];

  for (let drop = 0; drop < drops && candidates.length > 0; drop += 1) {
    const entry = chooseEntry(table.entries, rng);
    const minCount = entry.minCount ?? 1;
    const maxCount = entry.maxCount ?? minCount;
    const count = minCount + rng.nextInt(maxCount - minCount + 1);
    const position = candidates.splice(rng.nextInt(candidates.length), 1)[0]!;

    groundItems.push({
      x: position % map.width,
      y: Math.floor(position / map.width),
      stack: {
        id: entry.itemId,
        count,
        quality: rollQuality(rng),
      },
    });
  }

  for (let index = 0; index < cache.length && index < cachePositions.length; index += 1) {
    const position = cachePositions[index]!;
    const entry = cache[index]!;

    groundItems.push({
      x: position % map.width,
      y: Math.floor(position / map.width),
      stack: { id: entry.id, count: entry.count, quality: "plain" },
    });
  }

  return groundItems;
}
