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
  | "mushroom"
  | "projectile"
  | "stone"
  | "bone"
  | "leather"
  | "instrument";

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  tags: readonly ItemTag[];
  weight: number;
  value: number;
  stackable: boolean;
  slot?: EquipSlot;
  lightRadius?: number;
  use?: "equip" | "eat" | "perform";
  damage?: number;
  thrownDamage?: number;
  defense?: number;
}

export const ITEMS = {
  storm_lantern: {
    id: "storm_lantern",
    name: "Storm lantern",
    description: "A brass-and-glass lantern that throws a steady circle of light.",
    tags: ["light", "tool", "metal"],
    weight: 1,
    value: 30,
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
    value: 18,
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
    value: 5,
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
    value: 2,
    stackable: true,
    slot: "light",
    lightRadius: 4,
    use: "equip",
    thrownDamage: 1,
  },
  walking_staff: {
    id: "walking_staff",
    name: "Walking staff",
    description: "A plain ash staff, worn smooth at the grip.",
    tags: ["weapon", "tool", "wood"],
    weight: 2,
    value: 8,
    stackable: false,
    slot: "weapon",
    damage: 4,
  },
  pocket_knife: {
    id: "pocket_knife",
    name: "Pocket knife",
    description: "A folding knife with a chipped steel blade.",
    tags: ["weapon", "tool", "metal"],
    weight: 0.3,
    value: 6,
    stackable: false,
    slot: "weapon",
    damage: 2,
    thrownDamage: 3,
  },
  canvas_coat: {
    id: "canvas_coat",
    name: "Canvas coat",
    description: "A heavy coat for weather that does not care about you.",
    tags: ["body", "cloth"],
    weight: 2,
    value: 12,
    stackable: false,
    slot: "body",
    defense: 1,
  },
  wool_sweater: {
    id: "wool_sweater",
    name: "Wool sweater",
    description: "The kind of sweater that survives a decade of winters.",
    tags: ["body", "cloth"],
    weight: 1,
    value: 10,
    stackable: false,
    slot: "body",
    defense: 1,
  },
  brass_bell: {
    id: "brass_bell",
    name: "Brass bell",
    description: "A small bell engraved with a ring of stars.",
    tags: ["charm", "metal"],
    weight: 0.5,
    value: 10,
    stackable: false,
    slot: "charm",
    thrownDamage: 2,
  },
  lucky_coin: {
    id: "lucky_coin",
    name: "Lucky coin",
    description: "One side is worn flat. You have never decided whether that is lucky.",
    tags: ["charm", "metal"],
    weight: 0.1,
    value: 4,
    stackable: false,
    slot: "charm",
    thrownDamage: 1,
  },
  field_ration: {
    id: "field_ration",
    name: "Field ration",
    description: "Pressed grain, dried fruit, and a stubborn amount of salt.",
    tags: ["food", "supply"],
    weight: 0.5,
    value: 3,
    stackable: true,
    use: "eat",
  },
  linen_bandage: {
    id: "linen_bandage",
    name: "Linen bandage",
    description: "Clean strips of linen. Useful, once someone knows how to use them.",
    tags: ["supply", "cloth"],
    weight: 0.1,
    value: 4,
    stackable: true,
  },
  scrap_metal: {
    id: "scrap_metal",
    name: "Scrap metal",
    description: "Bent sheet and offcuts, still good for a project.",
    tags: ["material", "metal"],
    weight: 0.5,
    value: 2,
    stackable: true,
    thrownDamage: 2,
  },
  copper_wire: {
    id: "copper_wire",
    name: "Copper wire",
    description: "A coil of bright wire, wound around a wooden spool.",
    tags: ["material", "metal"],
    weight: 0.1,
    value: 3,
    stackable: true,
    thrownDamage: 1,
  },
  empty_bottle: {
    id: "empty_bottle",
    name: "Empty bottle",
    description: "Glass, stopper missing, label long gone.",
    tags: ["material", "glass"],
    weight: 0.4,
    value: 1,
    stackable: true,
    thrownDamage: 1,
  },
  cave_mushroom: {
    id: "cave_mushroom",
    name: "Cave mushroom",
    description: "A pale cap that glows faintly along its gills.",
    tags: ["food", "reagent", "mushroom"],
    weight: 0.2,
    value: 3,
    stackable: true,
    thrownDamage: 1,
    use: "eat",
  },
  iron_ore: {
    id: "iron_ore",
    name: "Iron ore",
    description: "A heavy lump of ore with rust already showing.",
    tags: ["material", "metal", "ore"],
    weight: 1,
    value: 4,
    stackable: true,
    thrownDamage: 3,
  },
  throwing_stone: {
    id: "throwing_stone",
    name: "Throwing stone",
    description: "A smooth, palm-sized river stone. Good for one hard lesson.",
    tags: ["weapon", "projectile", "stone"],
    weight: 0.1,
    value: 1,
    stackable: true,
    thrownDamage: 3,
  },
  iron_maul: {
    id: "iron_maul",
    name: "Iron maul",
    description: "A heavy-headed maul with a wrapped grip. It ends arguments.",
    tags: ["weapon", "tool", "metal"],
    weight: 5,
    value: 25,
    stackable: false,
    slot: "weapon",
    damage: 6,
  },
  bone_spear: {
    id: "bone_spear",
    name: "Bone spear",
    description: "A long haft tipped with a sharpened cave-beast bone.",
    tags: ["weapon", "tool", "bone"],
    weight: 2,
    value: 22,
    stackable: false,
    slot: "weapon",
    damage: 5,
  },
  leather_armor: {
    id: "leather_armor",
    name: "Leather armor",
    description: "Scuffed, stitched hides that have already survived a few mistakes.",
    tags: ["body", "leather"],
    weight: 3,
    value: 20,
    stackable: false,
    slot: "body",
    defense: 2,
  },
  hand_drum: {
    id: "hand_drum",
    name: "Hand drum",
    description: "A small skin drum with a warm, carrying beat.",
    tags: ["tool", "wood", "instrument"],
    weight: 0.5,
    value: 8,
    stackable: false,
    use: "perform",
  },
  grandmothers_notes: {
    id: "grandmothers_notes",
    name: "Grandmother's notes",
    description:
      "A folded sheaf in a familiar hand. The first page talks about a ring in the yard.",
    tags: ["supply"],
    weight: 0.1,
    value: 0,
    stackable: false,
  },
} as const satisfies Record<string, ItemDefinition>;

export type ItemId = keyof typeof ITEMS;

export function getItemDefinition(id: string): ItemDefinition | undefined {
  return Object.hasOwn(ITEMS, id) ? (ITEMS as Record<string, ItemDefinition>)[id] : undefined;
}

export const QUALITY_NAMES: Record<ItemQuality, string> = {
  plain: "Plain",
  fine: "Fine",
  masterwork: "Masterwork",
};
