import type { AbilityId } from "./abilities";
import type { ItemTag } from "./items";

export type CraftingSkillId = "cooking" | "weaponsmithing";

export type CraftStation = "kitchen" | "campfire" | "garage" | "forge";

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
};

export const CRAFTING_SKILLS: readonly CraftingSkillId[] = ["cooking", "weaponsmithing"];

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
      { itemId: "field_ration", count: 2, label: "Field ration" },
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
      { itemId: "field_ration", count: 2, label: "Field ration" },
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
  return skill === "cooking" ? "Cooking" : "Weaponsmithing";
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

    if (recipe.skill !== "cooking" && recipe.skill !== "weaponsmithing") {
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
