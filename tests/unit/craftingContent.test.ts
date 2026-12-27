import { describe, expect, it } from "vitest";
import { baseChallenge } from "../../src/engine/abilities";
import { practiceForSkillChallenge } from "../../src/engine/skills";
import { getItemDefinition } from "../../src/content/items";
import { getSkillNode } from "../../src/content/skills";
import {
  CRAFTING_RECIPES,
  STARTING_RECIPE_IDS,
  getRecipeDefinition,
  recipesForSkill,
  recipesForTier,
  validateRecipes,
} from "../../src/content/recipes";
import { VENDORS } from "../../src/content/vendors";

const SOURCE_ITEMS = new Set([
  "field_ration",
  "wild_herbs",
  "empty_bottle",
  "hardwood",
  "scrap_metal",
  "iron_ore",
  "copper_wire",
  "cave_mushroom",
  "feathers",
  "sinew",
  "linen_bandage",
  "crystal_shard",
]);

describe("crafting recipe content", () => {
  it("has valid recipes, five tiers, and a recipe-tier-2 finale part per line", () => {
    expect(validateRecipes()).toEqual([]);

    for (const skill of [
      "cooking",
      "weaponsmithing",
      "alchemy",
      "projectile_crafting",
      "electronics",
      "enchanting",
    ] as const) {
      expect(recipesForSkill(skill).length).toBeGreaterThanOrEqual(8);
      for (let tier = 1; tier <= 5; tier += 1) {
        expect(recipesForTier(skill, tier).length).toBeGreaterThan(0);
      }
      expect(recipesForSkill(skill).filter((recipe) => recipe.finalePart)).toContainEqual(
        expect.objectContaining({ recipeTier: 2 }),
      );
    }
  });

  it("has real outputs, inputs, and sources for every recipe", () => {
    const vendorItems = new Set(
      Object.values(VENDORS).flatMap((vendor) => vendor.stock.map((entry) => entry.itemId)),
    );
    const craftedItems = new Set(Object.values(CRAFTING_RECIPES).map((recipe) => recipe.output));

    for (const recipe of Object.values(CRAFTING_RECIPES)) {
      expect(getItemDefinition(recipe.output)).toBeDefined();
      expect(recipe.stations.length).toBeGreaterThan(0);

      for (const input of recipe.inputs) {
        if (input.itemId) {
          expect(getItemDefinition(input.itemId)).toBeDefined();
          expect(
            SOURCE_ITEMS.has(input.itemId) ||
              vendorItems.has(input.itemId) ||
              craftedItems.has(input.itemId),
          ).toBe(true);
        } else {
          expect(input.tag).toBe("mushroom");
        }
      }
    }
  });

  it("gives every recipe tier enough challenge to train throughout its level band", () => {
    const tierLevels = [2, 4, 6, 8, 10];

    for (const recipe of Object.values(CRAFTING_RECIPES)) {
      const tierIndex = recipe.recipeTier - 1;
      const startLevel = tierIndex === 0 ? 1 : tierLevels[tierIndex]!;
      const endLevel = tierIndex === 4 ? 10 : tierLevels[tierIndex + 1]! - 1;

      for (let level = startLevel; level <= endLevel; level += 1) {
        expect(practiceForSkillChallenge(level, baseChallenge(recipe.difficulty))).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it("keys every recipe to starting knowledge or a tree tier that unlocks both branches", () => {
    const reachable = new Set<string>([...STARTING_RECIPE_IDS]);

    for (const skill of [
      "cooking",
      "weaponsmithing",
      "alchemy",
      "projectile_crafting",
      "electronics",
      "enchanting",
    ] as const) {
      for (let tier = 2; tier <= 5; tier += 1) {
        for (const suffix of ["a", "b"] as const) {
          const node = getSkillNode(`${skill}-t${tier}${suffix}`)!;
          for (const recipeId of node.recipes ?? []) {
            expect(getRecipeDefinition(recipeId)).toBeDefined();
            reachable.add(recipeId);
          }
        }
      }
    }

    for (const recipeId of Object.keys(CRAFTING_RECIPES)) {
      expect(reachable.has(recipeId)).toBe(true);
    }
  });
});
