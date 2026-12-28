import type { AbilityId } from "./abilities";
import type { ItemTag } from "./items";

export type CraftingSkillId =
  "cooking" | "weaponsmithing" | "alchemy" | "projectile_crafting" | "electronics" | "enchanting";

export type CraftStation =
  | "kitchen"
  | "campfire"
  | "garage"
  | "forge"
  | "alchemyBench"
  | "fletchingBench"
  | "caveLab"
  | "workbench"
  | "poweredWorkbench"
  | "enchantingBench"
  | "leySite";

export interface RecipeInput {
  itemId?: string;
  tag?: ItemTag;
  count: number;
  label: string;
}

export interface RecipeDefinition {
  id: string;
  name: string;
  skill: CraftingSkillId;
  recipeTier: number;
  stations: readonly CraftStation[];
  ability: AbilityId;
  difficulty: number;
  turns: number;
  inputs: readonly RecipeInput[];
  output: string;
  outputCount: number;
  finalePart?: boolean;
}

export const STATION_NAMES: Record<CraftStation, string> = {
  kitchen: "Kitchen",
  campfire: "Campfire",
  garage: "Garage forge",
  forge: "Forge",
  alchemyBench: "Alchemy bench",
  fletchingBench: "Fletching bench",
  caveLab: "Cave lab",
  workbench: "Workbench",
  poweredWorkbench: "Powered workbench",
  enchantingBench: "Enchanting bench",
  leySite: "Ley site",
};

export const CRAFTING_SKILLS: readonly CraftingSkillId[] = [
  "cooking",
  "weaponsmithing",
  "alchemy",
  "projectile_crafting",
  "electronics",
  "enchanting",
];

export const CRAFTING_RECIPES: Record<string, RecipeDefinition> = {
  warm_ration: {
    id: "warm_ration",
    name: "Warm ration",
    skill: "cooking",
    recipeTier: 1,
    stations: ["kitchen", "campfire"],
    ability: "wisdom",
    difficulty: 0,
    turns: 1,
    inputs: [{ itemId: "field_ration", count: 1, label: "Field ration" }],
    output: "warm_ration",
    outputCount: 1,
  },
  mushroom_skillet: {
    id: "mushroom_skillet",
    name: "Mushroom skillet",
    skill: "cooking",
    recipeTier: 1,
    stations: ["campfire", "kitchen"],
    ability: "wisdom",
    difficulty: 0,
    turns: 2,
    inputs: [
      { tag: "mushroom", count: 2, label: "Mushrooms" },
      { itemId: "wild_herbs", count: 1, label: "Wild herbs" },
    ],
    output: "mushroom_skillet",
    outputCount: 1,
  },
  hearth_feast: {
    id: "hearth_feast",
    name: "Hearth feast",
    skill: "cooking",
    recipeTier: 2,
    stations: ["kitchen"],
    ability: "wisdom",
    difficulty: 6,
    turns: 2,
    inputs: [
      { tag: "mushroom", count: 2, label: "Mushrooms" },
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
      { itemId: "field_ration", count: 1, label: "Field ration" },
    ],
    output: "hearth_feast",
    outputCount: 1,
    finalePart: true,
  },
  herbal_tea: {
    id: "herbal_tea",
    name: "Herbal tea",
    skill: "cooking",
    recipeTier: 2,
    stations: ["campfire", "kitchen"],
    ability: "wisdom",
    difficulty: 6,
    turns: 1,
    inputs: [
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "herbal_tea",
    outputCount: 1,
  },
  cave_stew: {
    id: "cave_stew",
    name: "Cave stew",
    skill: "cooking",
    recipeTier: 3,
    stations: ["campfire"],
    ability: "wisdom",
    difficulty: 10,
    turns: 2,
    inputs: [
      { tag: "mushroom", count: 2, label: "Mushrooms" },
      { itemId: "field_ration", count: 1, label: "Field ration" },
      { itemId: "wild_herbs", count: 1, label: "Wild herbs" },
    ],
    output: "cave_stew",
    outputCount: 1,
  },
  smoked_ration: {
    id: "smoked_ration",
    name: "Smoked ration",
    skill: "cooking",
    recipeTier: 3,
    stations: ["kitchen"],
    ability: "wisdom",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "field_ration", count: 1, label: "Field ration" },
      { itemId: "wild_herbs", count: 1, label: "Wild herbs" },
    ],
    output: "smoked_ration",
    outputCount: 1,
  },
  preserved_feast: {
    id: "preserved_feast",
    name: "Preserved feast",
    skill: "cooking",
    recipeTier: 4,
    stations: ["kitchen"],
    ability: "wisdom",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "hearth_feast", count: 1, label: "Hearth feast" },
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
    ],
    output: "preserved_feast",
    outputCount: 1,
  },
  grandmothers_pie: {
    id: "grandmothers_pie",
    name: "Grandmother's pie",
    skill: "cooking",
    recipeTier: 5,
    stations: ["kitchen"],
    ability: "wisdom",
    difficulty: 18,
    turns: 3,
    inputs: [
      { itemId: "preserved_feast", count: 1, label: "Preserved feast" },
      { itemId: "field_ration", count: 1, label: "Field ration" },
      { itemId: "wild_herbs", count: 1, label: "Wild herbs" },
    ],
    output: "grandmothers_pie",
    outputCount: 1,
  },
  ash_club: {
    id: "ash_club",
    name: "Ash club",
    skill: "weaponsmithing",
    recipeTier: 1,
    stations: ["garage", "forge"],
    ability: "strength",
    difficulty: 0,
    turns: 1,
    inputs: [{ itemId: "hardwood", count: 2, label: "Hardwood" }],
    output: "ash_club",
    outputCount: 1,
  },
  iron_knife: {
    id: "iron_knife",
    name: "Iron knife",
    skill: "weaponsmithing",
    recipeTier: 1,
    stations: ["garage", "forge"],
    ability: "strength",
    difficulty: 0,
    turns: 1,
    inputs: [{ itemId: "scrap_metal", count: 2, label: "Scrap metal" }],
    output: "iron_knife",
    outputCount: 1,
  },
  tempered_ingot: {
    id: "tempered_ingot",
    name: "Tempered ingot",
    skill: "weaponsmithing",
    recipeTier: 2,
    stations: ["forge"],
    ability: "strength",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "iron_ore", count: 2, label: "Iron ore" },
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
    ],
    output: "tempered_ingot",
    outputCount: 1,
    finalePart: true,
  },
  iron_sword: {
    id: "iron_sword",
    name: "Iron sword",
    skill: "weaponsmithing",
    recipeTier: 2,
    stations: ["forge"],
    ability: "strength",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "tempered_ingot", count: 1, label: "Tempered ingot" },
      { itemId: "scrap_metal", count: 1, label: "Scrap metal" },
    ],
    output: "iron_sword",
    outputCount: 1,
  },
  banded_club: {
    id: "banded_club",
    name: "Banded club",
    skill: "weaponsmithing",
    recipeTier: 3,
    stations: ["forge"],
    ability: "strength",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "hardwood", count: 2, label: "Hardwood" },
      { itemId: "iron_ore", count: 1, label: "Iron ore" },
    ],
    output: "banded_club",
    outputCount: 1,
  },
  copper_maul: {
    id: "copper_maul",
    name: "Copper maul",
    skill: "weaponsmithing",
    recipeTier: 3,
    stations: ["forge"],
    ability: "strength",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "tempered_ingot", count: 1, label: "Tempered ingot" },
      { itemId: "hardwood", count: 1, label: "Hardwood" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "copper_maul",
    outputCount: 1,
  },
  rune_blade: {
    id: "rune_blade",
    name: "Rune blade",
    skill: "weaponsmithing",
    recipeTier: 4,
    stations: ["forge"],
    ability: "strength",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "tempered_ingot", count: 2, label: "Tempered ingot" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "rune_blade",
    outputCount: 1,
  },
  master_maul: {
    id: "master_maul",
    name: "Master's maul",
    skill: "weaponsmithing",
    recipeTier: 5,
    stations: ["forge"],
    ability: "strength",
    difficulty: 18,
    turns: 3,
    inputs: [
      { itemId: "tempered_ingot", count: 2, label: "Tempered ingot" },
      { itemId: "iron_ore", count: 2, label: "Iron ore" },
      { itemId: "hardwood", count: 1, label: "Hardwood" },
    ],
    output: "master_maul",
    outputCount: 1,
  },
  healing_tonic: {
    id: "healing_tonic",
    name: "Healing tonic",
    skill: "alchemy",
    recipeTier: 1,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 0,
    turns: 1,
    inputs: [
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "healing_tonic",
    outputCount: 1,
  },
  steadying_tonic: {
    id: "steadying_tonic",
    name: "Steadying tonic",
    skill: "alchemy",
    recipeTier: 1,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 0,
    turns: 1,
    inputs: [
      { itemId: "cave_mushroom", count: 1, label: "Cave mushroom" },
      { itemId: "wild_herbs", count: 1, label: "Wild herbs" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "steadying_tonic",
    outputCount: 1,
  },
  stabilized_essence: {
    id: "stabilized_essence",
    name: "Stabilized essence",
    skill: "alchemy",
    recipeTier: 2,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "cave_mushroom", count: 2, label: "Cave mushroom" },
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "stabilized_essence",
    outputCount: 1,
    finalePart: true,
  },
  warding_tonic: {
    id: "warding_tonic",
    name: "Warding tonic",
    skill: "alchemy",
    recipeTier: 2,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "cave_mushroom", count: 2, label: "Cave mushroom" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "warding_tonic",
    outputCount: 1,
  },
  clearwater_tonic: {
    id: "clearwater_tonic",
    name: "Clearwater tonic",
    skill: "alchemy",
    recipeTier: 3,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "clearwater_tonic",
    outputCount: 1,
  },
  greater_healing_tonic: {
    id: "greater_healing_tonic",
    name: "Greater healing tonic",
    skill: "alchemy",
    recipeTier: 4,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "healing_tonic", count: 1, label: "Healing tonic" },
      { itemId: "wild_herbs", count: 2, label: "Wild herbs" },
    ],
    output: "greater_healing_tonic",
    outputCount: 1,
  },
  greater_warding_tonic: {
    id: "greater_warding_tonic",
    name: "Greater warding tonic",
    skill: "alchemy",
    recipeTier: 4,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "warding_tonic", count: 1, label: "Warding tonic" },
      { itemId: "cave_mushroom", count: 2, label: "Cave mushroom" },
    ],
    output: "greater_warding_tonic",
    outputCount: 1,
  },
  current_elixir: {
    id: "current_elixir",
    name: "Current elixir",
    skill: "alchemy",
    recipeTier: 5,
    stations: ["alchemyBench", "caveLab"],
    ability: "intelligence",
    difficulty: 18,
    turns: 3,
    inputs: [
      { itemId: "stabilized_essence", count: 1, label: "Stabilized essence" },
      { itemId: "greater_healing_tonic", count: 1, label: "Greater healing tonic" },
      { itemId: "greater_warding_tonic", count: 1, label: "Greater warding tonic" },
    ],
    output: "current_elixir",
    outputCount: 1,
  },
  short_bow: {
    id: "short_bow",
    name: "Short bow",
    skill: "projectile_crafting",
    recipeTier: 1,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 0,
    turns: 2,
    inputs: [
      { itemId: "hardwood", count: 2, label: "Hardwood" },
      { itemId: "sinew", count: 1, label: "Sinew cord" },
    ],
    output: "short_bow",
    outputCount: 1,
  },
  wooden_arrows: {
    id: "wooden_arrows",
    name: "Wooden arrows",
    skill: "projectile_crafting",
    recipeTier: 1,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 0,
    turns: 1,
    inputs: [
      { itemId: "hardwood", count: 1, label: "Hardwood" },
      { itemId: "feathers", count: 2, label: "Feathers" },
    ],
    output: "wooden_arrows",
    outputCount: 4,
  },
  sling: {
    id: "sling",
    name: "Sling",
    skill: "projectile_crafting",
    recipeTier: 2,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 6,
    turns: 1,
    inputs: [
      { itemId: "linen_bandage", count: 2, label: "Linen bandage" },
      { itemId: "hardwood", count: 1, label: "Hardwood" },
    ],
    output: "sling",
    outputCount: 1,
  },
  wooden_bolts: {
    id: "wooden_bolts",
    name: "Wooden bolts",
    skill: "projectile_crafting",
    recipeTier: 2,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 6,
    turns: 1,
    inputs: [
      { itemId: "hardwood", count: 1, label: "Hardwood" },
      { itemId: "feathers", count: 1, label: "Feathers" },
      { itemId: "scrap_metal", count: 1, label: "Scrap metal" },
    ],
    output: "wooden_bolts",
    outputCount: 4,
  },
  taut_bowstring: {
    id: "taut_bowstring",
    name: "Taut bowstring",
    skill: "projectile_crafting",
    recipeTier: 2,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 6,
    turns: 1,
    inputs: [
      { itemId: "sinew", count: 2, label: "Sinew cord" },
      { itemId: "linen_bandage", count: 1, label: "Linen bandage" },
    ],
    output: "taut_bowstring",
    outputCount: 1,
    finalePart: true,
  },
  crossbow: {
    id: "crossbow",
    name: "Crossbow",
    skill: "projectile_crafting",
    recipeTier: 3,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "hardwood", count: 2, label: "Hardwood" },
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
      { itemId: "sinew", count: 1, label: "Sinew cord" },
    ],
    output: "crossbow",
    outputCount: 1,
  },
  broadhead_arrows: {
    id: "broadhead_arrows",
    name: "Broadhead arrows",
    skill: "projectile_crafting",
    recipeTier: 3,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "hardwood", count: 2, label: "Hardwood" },
      { itemId: "feathers", count: 2, label: "Feathers" },
      { itemId: "scrap_metal", count: 1, label: "Scrap metal" },
    ],
    output: "broadhead_arrows",
    outputCount: 2,
  },
  recurve_bow: {
    id: "recurve_bow",
    name: "Recurve bow",
    skill: "projectile_crafting",
    recipeTier: 4,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "hardwood", count: 2, label: "Hardwood" },
      { itemId: "sinew", count: 2, label: "Sinew cord" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "recurve_bow",
    outputCount: 1,
  },
  master_arbalest: {
    id: "master_arbalest",
    name: "Master arbalest",
    skill: "projectile_crafting",
    recipeTier: 5,
    stations: ["fletchingBench", "workbench"],
    ability: "dexterity",
    difficulty: 18,
    turns: 3,
    inputs: [
      { itemId: "hardwood", count: 2, label: "Hardwood" },
      { itemId: "sinew", count: 2, label: "Sinew cord" },
      { itemId: "tempered_ingot", count: 1, label: "Tempered ingot" },
    ],
    output: "master_arbalest",
    outputCount: 1,
  },
  signal_lantern: {
    id: "signal_lantern",
    name: "Signal lantern",
    skill: "electronics",
    recipeTier: 1,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 0,
    turns: 2,
    inputs: [
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
      { itemId: "copper_wire", count: 2, label: "Copper wire" },
      { itemId: "candle", count: 1, label: "Candle" },
    ],
    output: "signal_lantern",
    outputCount: 1,
  },
  power_cell: {
    id: "power_cell",
    name: "Power cell",
    skill: "electronics",
    recipeTier: 1,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 0,
    turns: 1,
    inputs: [
      { itemId: "scrap_metal", count: 1, label: "Scrap metal" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "power_cell",
    outputCount: 1,
  },
  spark_core: {
    id: "spark_core",
    name: "Spark core",
    skill: "electronics",
    recipeTier: 2,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "crystal_shard", count: 2, label: "Crystal shard" },
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
      { itemId: "copper_wire", count: 2, label: "Copper wire" },
    ],
    output: "spark_core",
    outputCount: 1,
    finalePart: true,
  },
  shock_baton: {
    id: "shock_baton",
    name: "Shock baton",
    skill: "electronics",
    recipeTier: 2,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
      { itemId: "crystal_shard", count: 1, label: "Crystal shard" },
      { itemId: "copper_wire", count: 2, label: "Copper wire" },
    ],
    output: "shock_baton",
    outputCount: 1,
  },
  motion_sensor: {
    id: "motion_sensor",
    name: "Motion sensor",
    skill: "electronics",
    recipeTier: 3,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "crystal_shard", count: 1, label: "Crystal shard" },
      { itemId: "copper_wire", count: 2, label: "Copper wire" },
      { itemId: "power_cell", count: 1, label: "Power cell" },
    ],
    output: "motion_sensor",
    outputCount: 1,
  },
  powered_crank: {
    id: "powered_crank",
    name: "Powered crank",
    skill: "electronics",
    recipeTier: 3,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
      { itemId: "power_cell", count: 1, label: "Power cell" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "powered_crank",
    outputCount: 1,
  },
  field_repair_kit: {
    id: "field_repair_kit",
    name: "Field repair kit",
    skill: "electronics",
    recipeTier: 3,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "scrap_metal", count: 2, label: "Scrap metal" },
      { itemId: "power_cell", count: 1, label: "Power cell" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "field_repair_kit",
    outputCount: 1,
  },
  arc_maul: {
    id: "arc_maul",
    name: "Arc maul",
    skill: "electronics",
    recipeTier: 4,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "tempered_ingot", count: 1, label: "Tempered ingot" },
      { itemId: "crystal_shard", count: 2, label: "Crystal shard" },
      { itemId: "copper_wire", count: 2, label: "Copper wire" },
    ],
    output: "arc_maul",
    outputCount: 1,
  },
  resonant_core: {
    id: "resonant_core",
    name: "Resonant core",
    skill: "electronics",
    recipeTier: 5,
    stations: ["poweredWorkbench"],
    ability: "intelligence",
    difficulty: 18,
    turns: 3,
    inputs: [
      { itemId: "spark_core", count: 1, label: "Spark core" },
      { itemId: "power_cell", count: 2, label: "Power cell" },
      { itemId: "crystal_shard", count: 2, label: "Crystal shard" },
    ],
    output: "resonant_core",
    outputCount: 1,
  },
  rune_shard: {
    id: "rune_shard",
    name: "Rune shard",
    skill: "enchanting",
    recipeTier: 1,
    stations: ["enchantingBench", "leySite"],
    ability: "wisdom",
    difficulty: 0,
    turns: 1,
    inputs: [
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
      { itemId: "crystal_shard", count: 1, label: "Crystal shard" },
    ],
    output: "rune_shard",
    outputCount: 2,
  },
  ward_charm: {
    id: "ward_charm",
    name: "Ward charm",
    skill: "enchanting",
    recipeTier: 1,
    stations: ["enchantingBench", "leySite"],
    ability: "wisdom",
    difficulty: 0,
    turns: 1,
    inputs: [
      { itemId: "rune_shard", count: 1, label: "Rune shard" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "ward_charm",
    outputCount: 1,
  },
  rune_ward: {
    id: "rune_ward",
    name: "Rune ward",
    skill: "enchanting",
    recipeTier: 2,
    stations: ["leySite"],
    ability: "wisdom",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "crystal_shard", count: 2, label: "Crystal shard" },
      { itemId: "rune_shard", count: 2, label: "Rune shard" },
      { itemId: "copper_wire", count: 2, label: "Copper wire" },
    ],
    output: "rune_ward",
    outputCount: 1,
    finalePart: true,
  },
  healing_wand: {
    id: "healing_wand",
    name: "Healing wand",
    skill: "enchanting",
    recipeTier: 2,
    stations: ["enchantingBench", "leySite"],
    ability: "wisdom",
    difficulty: 6,
    turns: 2,
    inputs: [
      { itemId: "rune_shard", count: 1, label: "Rune shard" },
      { itemId: "crystal_shard", count: 1, label: "Crystal shard" },
      { itemId: "empty_bottle", count: 1, label: "Empty bottle" },
    ],
    output: "healing_wand",
    outputCount: 1,
  },
  trail_bag: {
    id: "trail_bag",
    name: "Trail bag",
    skill: "enchanting",
    recipeTier: 3,
    stations: ["enchantingBench", "leySite"],
    ability: "wisdom",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "linen_bandage", count: 2, label: "Linen bandage" },
      { itemId: "rune_shard", count: 1, label: "Rune shard" },
      { itemId: "copper_wire", count: 1, label: "Copper wire" },
    ],
    output: "trail_bag",
    outputCount: 1,
  },
  greater_ward: {
    id: "greater_ward",
    name: "Greater ward",
    skill: "enchanting",
    recipeTier: 3,
    stations: ["leySite"],
    ability: "wisdom",
    difficulty: 10,
    turns: 2,
    inputs: [
      { itemId: "ward_charm", count: 1, label: "Ward charm" },
      { itemId: "crystal_shard", count: 2, label: "Crystal shard" },
      { itemId: "rune_shard", count: 1, label: "Rune shard" },
    ],
    output: "greater_ward",
    outputCount: 1,
  },
  rune_wand: {
    id: "rune_wand",
    name: "Rune wand",
    skill: "enchanting",
    recipeTier: 4,
    stations: ["leySite"],
    ability: "wisdom",
    difficulty: 14,
    turns: 3,
    inputs: [
      { itemId: "healing_wand", count: 1, label: "Healing wand" },
      { itemId: "rune_shard", count: 2, label: "Rune shard" },
      { itemId: "crystal_shard", count: 1, label: "Crystal shard" },
    ],
    output: "rune_wand",
    outputCount: 1,
  },
  resonant_sigil: {
    id: "resonant_sigil",
    name: "Resonant sigil",
    skill: "enchanting",
    recipeTier: 5,
    stations: ["leySite"],
    ability: "wisdom",
    difficulty: 18,
    turns: 3,
    inputs: [
      { itemId: "rune_ward", count: 1, label: "Rune ward" },
      { itemId: "greater_ward", count: 1, label: "Greater ward" },
      { itemId: "rune_wand", count: 1, label: "Rune wand" },
    ],
    output: "resonant_sigil",
    outputCount: 1,
  },
};

export const CRAFTING_RECIPE_LIST = Object.values(CRAFTING_RECIPES);

export function getRecipeDefinition(id: string): RecipeDefinition | undefined {
  return Object.hasOwn(CRAFTING_RECIPES, id) ? CRAFTING_RECIPES[id] : undefined;
}

export function recipesForSkill(skill: CraftingSkillId): RecipeDefinition[] {
  return CRAFTING_RECIPE_LIST.filter((recipe) => recipe.skill === skill);
}

export function recipesForTier(skill: CraftingSkillId, recipeTier: number): RecipeDefinition[] {
  return recipesForSkill(skill).filter((recipe) => recipe.recipeTier === recipeTier);
}

/** The recipes every new cook and smith starts knowing. */
export const STARTING_RECIPE_IDS = [
  "warm_ration",
  "mushroom_skillet",
  "ash_club",
  "iron_knife",
  "healing_tonic",
  "steadying_tonic",
  "short_bow",
  "wooden_arrows",
  "signal_lantern",
  "power_cell",
  "rune_shard",
  "ward_charm",
] as const;

export function startingRecipes(skill?: CraftingSkillId): string[] {
  return STARTING_RECIPE_IDS.filter((id) => {
    const recipe = getRecipeDefinition(id);
    return recipe !== undefined && (skill === undefined || recipe.skill === skill);
  });
}

export function recipeTierLabel(recipeTier: number): string {
  return `Tier ${recipeTier}`;
}

export function recipeSkillLabel(skill: CraftingSkillId): string {
  switch (skill) {
    case "cooking":
      return "Cooking";
    case "weaponsmithing":
      return "Weaponsmithing";
    case "alchemy":
      return "Alchemy";
    case "projectile_crafting":
      return "Projectile Crafting";
    case "electronics":
      return "Electronics";
    case "enchanting":
      return "Enchanting";
  }
}

export function recipeAbilityLabel(ability: AbilityId): string {
  return ability[0]!.toUpperCase() + ability.slice(1);
}

export function validateRecipes(): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const recipe of CRAFTING_RECIPE_LIST) {
    if (seen.has(recipe.id)) {
      errors.push(`duplicate recipe ${recipe.id}`);
    }
    seen.add(recipe.id);

    if (!CRAFTING_SKILLS.includes(recipe.skill)) {
      errors.push(`recipe ${recipe.id} has an unsupported skill`);
    }

    if (!Number.isInteger(recipe.recipeTier) || recipe.recipeTier < 1 || recipe.recipeTier > 5) {
      errors.push(`recipe ${recipe.id} must have a tree tier from 1 to 5`);
    }

    if (recipe.stations.length === 0) {
      errors.push(`recipe ${recipe.id} needs at least one station`);
    }

    if (!Number.isInteger(recipe.turns) || recipe.turns < 1) {
      errors.push(`recipe ${recipe.id} needs at least one turn`);
    }

    for (const input of recipe.inputs) {
      if (Number(input.itemId !== undefined) + Number(input.tag !== undefined) !== 1) {
        errors.push(`recipe ${recipe.id} input must use either an item or a tag`);
      }

      if (!Number.isInteger(input.count) || input.count < 1) {
        errors.push(`recipe ${recipe.id} input count must be positive`);
      }

      if (!input.label) {
        errors.push(`recipe ${recipe.id} input needs a label`);
      }
    }
  }

  for (const skill of CRAFTING_SKILLS) {
    const recipes = recipesForSkill(skill);

    if (recipes.length < 8) {
      errors.push(`${skill} must have at least eight recipes`);
    }

    for (let tier = 1; tier <= 5; tier += 1) {
      if (!recipes.some((recipe) => recipe.recipeTier === tier)) {
        errors.push(`${skill} has no recipes at tier ${tier}`);
      }
    }

    const finales = recipes.filter((recipe) => recipe.finalePart);

    if (!finales.some((recipe) => recipe.recipeTier === 2)) {
      errors.push(`${skill} needs a recipe-tier-2 finale part`);
    }
  }

  return errors;
}
