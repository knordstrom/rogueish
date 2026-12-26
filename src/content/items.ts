export type ItemQuality = "plain" | "fine" | "masterwork";

export type EquipSlot = "weapon" | "body" | "light" | "charm";

export type ItemTag =
  | "light"
  | "weapon"
  | "body"
  | "charm"
  | "tool"
  | "food"
  | "supply"
  | "material"
  | "metal"
  | "cloth"
  | "wood"
  | "wax"
  | "glass"
  | "reagent"
  | "ore"
  | "mushroom";

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  tags: readonly ItemTag[];
  weight: number;
  stackable: boolean;
  slot?: EquipSlot;
  lightRadius?: number;
  use?: "equip";
}

export const ITEMS = {
  storm_lantern: {
    id: "storm_lantern",
    name: "Storm lantern",
    description: "A brass-and-glass lantern that throws a steady circle of light.",
    tags: ["light", "tool", "metal"],
    weight: 1,
    stackable: false,
    slot: "light",
    lightRadius: 8,
    use: "equip",
  },
  oil_lantern: {
    id: "oil_lantern",
    name: "Oil lantern",
    description: "A small tin lantern, good for a few rooms.",
    tags: ["light", "tool", "metal"],
    weight: 0.8,
    stackable: false,
    slot: "light",
    lightRadius: 7,
    use: "equip",
  },
  hand_torch: {
    id: "hand_torch",
    name: "Hand torch",
    description: "A pitch-soaked torch wrapped in wire.",
    tags: ["light", "tool", "wood"],
    weight: 0.5,
    stackable: false,
    slot: "light",
    lightRadius: 5,
    use: "equip",
  },
  candle: {
    id: "candle",
    name: "Candle",
    description: "A short tallow candle. It lights only the nearest corners.",
    tags: ["light", "wax"],
    weight: 0.1,
    stackable: true,
    slot: "light",
    lightRadius: 4,
    use: "equip",
  },
  walking_staff: {
    id: "walking_staff",
    name: "Walking staff",
    description: "A plain ash staff, worn smooth at the grip.",
    tags: ["weapon", "tool", "wood"],
    weight: 2,
    stackable: false,
    slot: "weapon",
  },
  pocket_knife: {
    id: "pocket_knife",
    name: "Pocket knife",
    description: "A folding knife with a chipped steel blade.",
    tags: ["weapon", "tool", "metal"],
    weight: 0.3,
    stackable: false,
    slot: "weapon",
  },
  canvas_coat: {
    id: "canvas_coat",
    name: "Canvas coat",
    description: "A heavy coat for weather that does not care about you.",
    tags: ["body", "cloth"],
    weight: 2,
    stackable: false,
    slot: "body",
  },
  wool_sweater: {
    id: "wool_sweater",
    name: "Wool sweater",
    description: "The kind of sweater that survives a decade of winters.",
    tags: ["body", "cloth"],
    weight: 1,
    stackable: false,
    slot: "body",
  },
  brass_bell: {
    id: "brass_bell",
    name: "Brass bell",
    description: "A small bell engraved with a ring of stars.",
    tags: ["charm", "metal"],
    weight: 0.5,
    stackable: false,
    slot: "charm",
  },
  lucky_coin: {
    id: "lucky_coin",
    name: "Lucky coin",
    description: "One side is worn flat. You have never decided whether that is lucky.",
    tags: ["charm", "metal"],
    weight: 0.1,
    stackable: false,
    slot: "charm",
  },
  field_ration: {
    id: "field_ration",
    name: "Field ration",
    description: "Pressed grain, dried fruit, and a stubborn amount of salt.",
    tags: ["food", "supply"],
    weight: 0.5,
    stackable: true,
  },
  linen_bandage: {
    id: "linen_bandage",
    name: "Linen bandage",
    description: "Clean strips of linen. Useful, once someone knows how to use them.",
    tags: ["supply", "cloth"],
    weight: 0.1,
    stackable: true,
  },
  scrap_metal: {
    id: "scrap_metal",
    name: "Scrap metal",
    description: "Bent sheet and offcuts, still good for a project.",
    tags: ["material", "metal"],
    weight: 0.5,
    stackable: true,
  },
  copper_wire: {
    id: "copper_wire",
    name: "Copper wire",
    description: "A coil of bright wire, wound around a wooden spool.",
    tags: ["material", "metal"],
    weight: 0.1,
    stackable: true,
  },
  empty_bottle: {
    id: "empty_bottle",
    name: "Empty bottle",
    description: "Glass, stopper missing, label long gone.",
    tags: ["material", "glass"],
    weight: 0.4,
    stackable: true,
  },
  cave_mushroom: {
    id: "cave_mushroom",
    name: "Cave mushroom",
    description: "A pale cap that glows faintly along its gills.",
    tags: ["food", "reagent", "mushroom"],
    weight: 0.2,
    stackable: true,
  },
  iron_ore: {
    id: "iron_ore",
    name: "Iron ore",
    description: "A heavy lump of ore with rust already showing.",
    tags: ["material", "metal", "ore"],
    weight: 1,
    stackable: true,
  },
} as const satisfies Record<string, ItemDefinition>;

export type ItemId = keyof typeof ITEMS;

export function getItemDefinition(id: string): ItemDefinition | undefined {
  return (ITEMS as Record<string, ItemDefinition>)[id];
}

export const QUALITY_NAMES: Record<ItemQuality, string> = {
  plain: "Plain",
  fine: "Fine",
  masterwork: "Masterwork",
};
