export interface LootEntry {
  itemId: string;
  weight: number;
  minCount?: number;
  maxCount?: number;
}

export interface LootTable {
  dropsMin: number;
  dropsMax: number;
  entries: readonly LootEntry[];
}

export type LootTableKey =
  "town" | "home" | "house" | "cave" | "settlement" | "shrine" | "lake" | "nest" | "resonator";

export const LOOT_TABLES: Record<LootTableKey, LootTable> = {
  town: {
    dropsMin: 4,
    dropsMax: 6,
    entries: [
      { itemId: "scrap_metal", weight: 3, minCount: 1, maxCount: 2 },
      { itemId: "field_ration", weight: 2 },
      { itemId: "copper_wire", weight: 2, minCount: 1, maxCount: 2 },
      { itemId: "candle", weight: 2, minCount: 1, maxCount: 2 },
      { itemId: "empty_bottle", weight: 1 },
      { itemId: "pocket_knife", weight: 1 },
      { itemId: "throwing_stone", weight: 2, minCount: 2, maxCount: 4 },
      { itemId: "iron_maul", weight: 1 },
      { itemId: "wild_berry", weight: 2 },
    ],
  },
  home: {
    dropsMin: 2,
    dropsMax: 3,
    entries: [
      { itemId: "field_ration", weight: 3 },
      { itemId: "candle", weight: 2, minCount: 1, maxCount: 2 },
      { itemId: "scrap_metal", weight: 1 },
      { itemId: "pocket_knife", weight: 1 },
      { itemId: "throwing_stone", weight: 1, minCount: 1, maxCount: 3 },
      { itemId: "leather_armor", weight: 1 },
      { itemId: "wool_sweater", weight: 1 },
      { itemId: "wild_berry", weight: 2 },
    ],
  },
  house: {
    dropsMin: 1,
    dropsMax: 2,
    entries: [
      { itemId: "field_ration", weight: 2 },
      { itemId: "empty_bottle", weight: 2 },
      { itemId: "copper_wire", weight: 1 },
      { itemId: "candle", weight: 1 },
      { itemId: "linen_bandage", weight: 1, minCount: 1, maxCount: 2 },
      { itemId: "wild_berry", weight: 1 },
    ],
  },
  cave: {
    dropsMin: 2,
    dropsMax: 4,
    entries: [
      { itemId: "cave_mushroom", weight: 3, minCount: 1, maxCount: 2 },
      { itemId: "iron_ore", weight: 2 },
      { itemId: "sinew", weight: 2, minCount: 1, maxCount: 2 },
      { itemId: "feathers", weight: 1, minCount: 2, maxCount: 4 },
      { itemId: "crystal_shard", weight: 2, minCount: 1, maxCount: 2 },
      { itemId: "candle", weight: 2 },
      { itemId: "hand_torch", weight: 1 },
      { itemId: "throwing_stone", weight: 2, minCount: 2, maxCount: 4 },
      { itemId: "glowcap", weight: 3 },
      { itemId: "resin_lump", weight: 2 },
      { itemId: "bone_knife", weight: 1 },
      { itemId: "miners_hat", weight: 1 },
      { itemId: "hunting_spear", weight: 1 },
    ],
  },
  settlement: {
    dropsMin: 3,
    dropsMax: 4,
    entries: [
      { itemId: "field_ration", weight: 3 },
      { itemId: "empty_bottle", weight: 2 },
      { itemId: "copper_wire", weight: 2 },
      { itemId: "linen_bandage", weight: 2 },
      { itemId: "sinew", weight: 2, minCount: 1, maxCount: 2 },
      { itemId: "feathers", weight: 2, minCount: 2, maxCount: 4 },
      { itemId: "hardwood", weight: 1, minCount: 1, maxCount: 2 },
      { itemId: "oil_lantern", weight: 1 },
      { itemId: "leather_armor", weight: 1 },
      { itemId: "iron_maul", weight: 1 },
      { itemId: "spore_bread", weight: 2 },
      { itemId: "smoked_eel", weight: 2 },
      { itemId: "silk_wrap", weight: 2 },
      { itemId: "cave_salt", weight: 1 },
      { itemId: "iron_ringmail", weight: 1 },
    ],
  },
  shrine: {
    dropsMin: 2,
    dropsMax: 3,
    entries: [
      { itemId: "candle", weight: 3, minCount: 1, maxCount: 2 },
      { itemId: "lucky_coin", weight: 1 },
      { itemId: "oil_lantern", weight: 1 },
      { itemId: "throwing_stone", weight: 2, minCount: 2, maxCount: 4 },
      { itemId: "bitterroot_tonic", weight: 1 },
      { itemId: "glowcap", weight: 2 },
    ],
  },
  lake: {
    dropsMin: 2,
    dropsMax: 3,
    entries: [
      { itemId: "cave_mushroom", weight: 3, minCount: 1, maxCount: 2 },
      { itemId: "empty_bottle", weight: 2 },
      { itemId: "copper_wire", weight: 1 },
      { itemId: "smoked_eel", weight: 3 },
      { itemId: "cave_pearl", weight: 1 },
      { itemId: "glowcap", weight: 2 },
      { itemId: "cave_salt", weight: 2 },
    ],
  },
  resonator: {
    dropsMin: 2,
    dropsMax: 4,
    entries: [
      { itemId: "crystal_shard", weight: 3, minCount: 1, maxCount: 2 },
      { itemId: "empty_bottle", weight: 1 },
      { itemId: "linen_bandage", weight: 1 },
      { itemId: "candle", weight: 2 },
    ],
  },
  nest: {
    dropsMin: 2,
    dropsMax: 3,
    entries: [
      { itemId: "iron_ore", weight: 2 },
      { itemId: "cave_mushroom", weight: 2 },
      { itemId: "linen_bandage", weight: 1 },
      { itemId: "bone_spear", weight: 1 },
      { itemId: "leather_armor", weight: 1 },
      { itemId: "chitin_jerkin", weight: 1 },
      { itemId: "silk_wrap", weight: 2 },
      { itemId: "hunting_spear", weight: 1 },
    ],
  },
};
