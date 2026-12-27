import { ADVANCEMENT } from "../content/advancement";
import { getItemDefinition } from "../content/items";
import type { ItemQuality } from "../content/items";
import {
  STATION_NAMES,
  recipeAbilityLabel,
  recipeSkillLabel,
  recipeTierLabel,
} from "../content/recipes";
import type { CraftStation, RecipeDefinition, RecipeInput } from "../content/recipes";
import type { CraftingSkillId } from "../content/recipes";
import type { AbilityCheckResult } from "./abilities";
import type { GameState } from "./game";
import type { ItemStack } from "./items";
import { isSkillTierOpen } from "./skills";
import type { Tile } from "./tiles";

const PORTABLE_KITS: Record<CraftingSkillId, string> = {
  cooking: "cook_kit",
  weaponsmithing: "forge_kit",
  alchemy: "alembic_kit",
  projectile_crafting: "fletching_kit",
  electronics: "electronics_kit",
  enchanting: "enchanting_kit",
};

const STATION_TILES: Record<CraftStation, readonly Tile[]> = {
  kitchen: ["kitchen"],
  campfire: ["campfire"],
  garage: ["garage"],
  forge: ["forge"],
  alchemyBench: ["alchemyBench"],
  fletchingBench: ["fletchingBench"],
  caveLab: ["caveLab"],
  workbench: ["workbench"],
  poweredWorkbench: ["poweredWorkbench"],
  enchantingBench: ["enchantingBench"],
  leySite: ["leySite"],
};

export interface RecipeInputStatus {
  label: string;
  need: number;
  have: number;
  met: boolean;
}

export interface RecipeStatus {
  known: boolean;
  tierOpen: boolean;
  station: boolean;
  nearby: boolean;
  portable: boolean;
  inputs: RecipeInputStatus[];
  ingredientsMet: boolean;
  canCraft: boolean;
  reasons: string[];
}

function inventoryCountForInput(inventory: readonly ItemStack[], input: RecipeInput): number {
  return inventory.reduce((sum, stack) => {
    const definition = getItemDefinition(stack.id);

    if (!definition) {
      return sum;
    }

    const matches = input.itemId
      ? stack.id === input.itemId
      : input.tag !== undefined && definition.tags.includes(input.tag);

    return matches ? sum + stack.count : sum;
  }, 0);
}

export function nearbyStations(state: GameState): Set<CraftStation> {
  const area = state.areas[state.currentArea]!;
  const found = new Set<CraftStation>();

  for (let y = state.player.y - 1; y <= state.player.y + 1; y += 1) {
    for (let x = state.player.x - 1; x <= state.player.x + 1; x += 1) {
      if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
        continue;
      }

      const tile = area.map.tiles[y * area.map.width + x]!;

      for (const station of Object.keys(STATION_TILES) as CraftStation[]) {
        if (STATION_TILES[station].includes(tile)) {
          found.add(station);
        }
      }
    }
  }

  return found;
}

export function canUseRecipeStation(
  state: GameState,
  recipe: RecipeDefinition,
  stations = nearbyStations(state),
): boolean {
  return recipe.stations.some((station) => stations.has(station));
}

export function consumeRecipeInputs(
  inventory: readonly ItemStack[],
  recipe: RecipeDefinition,
): ItemStack[] {
  const next = inventory.map((stack) => ({ ...stack }));

  for (const input of recipe.inputs) {
    let remaining = input.count;

    while (remaining > 0) {
      const index = next.findIndex((stack) => {
        const definition = getItemDefinition(stack.id);

        if (!definition) {
          return false;
        }

        return input.itemId
          ? stack.id === input.itemId
          : input.tag !== undefined && definition.tags.includes(input.tag);
      });

      if (index < 0) {
        break;
      }

      const stack = next[index]!;
      const taken = Math.min(stack.count, remaining);
      remaining -= taken;

      if (taken >= stack.count) {
        next.splice(index, 1);
      } else {
        next[index] = { ...stack, count: stack.count - taken };
      }
    }
  }

  return next;
}

export function recipeStatus(state: GameState, recipe: RecipeDefinition): RecipeStatus {
  const known = state.knownRecipes.includes(recipe.id);
  const portable =
    recipe.recipeTier === 1 &&
    state.inventory.some((stack) => stack.id === PORTABLE_KITS[recipe.skill]);
  const skill = state.character.skills[recipe.skill];
  const tierOpen =
    recipe.recipeTier === 1 || (skill ? isSkillTierOpen(skill, recipe.recipeTier) : false);
  const stations = nearbyStations(state);
  const nearby = canUseRecipeStation(state, recipe, stations);
  const station = nearby || portable;
  const inputs = recipe.inputs.map((input) => {
    const have = inventoryCountForInput(state.inventory, input);
    return {
      label: input.label,
      need: input.count,
      have,
      met: have >= input.count,
    };
  });
  const ingredientsMet = inputs.every((input) => input.met);
  const reasons: string[] = [];

  if (!known) {
    reasons.push(
      `Not learned. Reach ${recipeSkillLabel(recipe.skill)} tree tier ${recipe.recipeTier} to learn it.`,
    );
  }

  if (!tierOpen) {
    reasons.push(`${recipeSkillLabel(recipe.skill)} tree tier ${recipe.recipeTier} is not open.`);
  }

  if (!station) {
    reasons.push(`${stationNames(recipe)} is needed nearby.`);
  }

  if (!ingredientsMet) {
    reasons.push("Missing ingredients.");
  }

  return {
    known,
    tierOpen,
    station,
    nearby,
    portable,
    inputs,
    ingredientsMet,
    canCraft: known && tierOpen && station && ingredientsMet,
    reasons,
  };
}

export function stationNames(recipe: RecipeDefinition): string {
  return recipe.stations.map((station) => STATION_NAMES[station]).join(" or ");
}

export function recipeCheckLabel(recipe: RecipeDefinition): string {
  return `${recipeAbilityLabel(recipe.ability)} + ${recipeSkillLabel(recipe.skill)} · ${recipeTierLabel(recipe.recipeTier)}`;
}

export function craftQuality(check: AbilityCheckResult): ItemQuality {
  const { fineMargin, masterworkMargin } = ADVANCEMENT.crafting;

  if (check.criticalSuccess || check.margin >= masterworkMargin) {
    return "masterwork";
  }

  if (check.margin >= fineMargin) {
    return "fine";
  }

  return "plain";
}
