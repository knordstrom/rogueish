import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import { craftRecipeGame } from "../../src/engine/game";
import { recipeStatus } from "../../src/engine/crafting";
import { getRecipeDefinition } from "../../src/content/recipes";
import { regularPickTiers } from "../../src/engine/skills";
import { makeArena } from "./combatUtils";

function stationCampfire() {
  return makeArena({
    tiles: [{ x: 5, y: 4, tile: "campfire" }],
    inventory: [{ id: "field_ration", count: 2, quality: "plain" }],
  });
}

describe("crafting", () => {
  it("requires a station and consumes inputs for a successful recipe", () => {
    const warm = getRecipeDefinition("warm_ration")!;
    const withoutStation = makeArena({
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });
    expect(recipeStatus(withoutStation, warm).reasons).toContain(
      "Kitchen or Campfire is needed nearby.",
    );

    const state = { ...stationCampfire(), seed: 1 };
    const status = recipeStatus(state, warm);
    expect(status.canCraft).toBe(true);
    const result = craftRecipeGame(state, "warm_ration");

    expect(result.inventory.some((stack) => stack.id === "field_ration")).toBe(true);
    expect(result.inventory.find((stack) => stack.id === "field_ration")?.count).toBe(1);
    expect(result.inventory.find((stack) => stack.id === "warm_ration")?.quality).toBe(
      "masterwork",
    );
    expect(result.turns).toBe(1);
    expect(result.character.skills.cooking.practice).toBeGreaterThan(0);
  });

  it("lets tier-1 recipes use a matching portable kit away from a station", () => {
    const state = makeArena({
      inventory: [
        { id: "field_ration", count: 1, quality: "plain" },
        { id: "cook_kit", count: 1, quality: "plain" },
      ],
    });
    const status = recipeStatus(state, getRecipeDefinition("warm_ration")!);
    expect(status.station).toBe(true);
    expect(status.portable).toBe(true);
  });

  it("supports tag inputs and reports exact check and station details", () => {
    const skillet = getRecipeDefinition("mushroom_skillet")!;
    const state = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      inventory: [
        { id: "cave_mushroom", count: 2, quality: "plain" },
        { id: "wild_herbs", count: 1, quality: "plain" },
      ],
    });
    const status = recipeStatus(state, skillet);
    expect(status.canCraft).toBe(true);
    expect(status.station).toBe(true);
    expect(status.inputs).toEqual([
      { label: "Mushrooms", need: 2, have: 2, met: true },
      { label: "Wild herbs", need: 1, have: 1, met: true },
    ]);
  });

  it("spends all inputs on a failure and mishap on a critical failure", () => {
    const failureState = {
      ...stationCampfire(),
      seed: 35,
      inventory: [{ id: "field_ration", count: 1, quality: "plain" as const }],
    };
    const failed = craftRecipeGame(failureState, "warm_ration");
    expect(failed.inventory.some((stack) => stack.id === "warm_ration")).toBe(false);
    expect(failed.inventory.some((stack) => stack.id === "field_ration")).toBe(false);
    expect(failed.character.hp).toBe(failureState.character.hp);
    expect(failed.turns).toBe(1);

    const mishapState = { ...stationCampfire(), seed: 38 };
    const mishap = craftRecipeGame(mishapState, "warm_ration");
    expect(mishap.character.hp).toBe(mishapState.character.hp - 2);
    expect(mishap.log.some((entry) => entry.message.includes("pan spits"))).toBe(true);
  });

  it("advances Cooking from practice and offers the opened tree pick", () => {
    const base = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      inventory: [{ id: "field_ration", count: 3, quality: "plain" }],
    });
    let state = {
      ...base,
      character: {
        ...base.character,
        abilities: { ...base.character.abilities, wisdom: { value: 20, practice: 0 } },
      },
    };

    for (let craft = 0; craft < 3; craft += 1) {
      state = craftRecipeGame(state, "warm_ration");
    }

    expect(state.character.skills.cooking.level).toBe(2);
    expect(regularPickTiers(state.character.skills.cooking)).toContain(1);
    expect(state.log.some((entry) => entry.message.includes("Cooking skill reaches level 2"))).toBe(
      true,
    );
  });

  it("requires recipe knowledge and a tree that is open for the recipe tier", () => {
    const state = stationCampfire();
    const unknown = recipeStatus(state, getRecipeDefinition("hearth_feast")!);
    expect(unknown.known).toBe(false);
    expect(unknown.tierOpen).toBe(false);
    expect(unknown.canCraft).toBe(false);
  });

  it("learns the next recipe tier when a skill-tree node is chosen", () => {
    let state = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
    });
    state = {
      ...state,
      character: {
        ...state.character,
        skills: {
          ...state.character.skills,
          cooking: { ...state.character.skills.cooking, level: 4 },
        },
      },
    };
    state = dispatch(state, {
      type: "chooseSkillNode",
      skillId: "cooking",
      nodeId: "cooking-t1a",
      mode: "regular",
    });
    state = dispatch(state, {
      type: "chooseSkillNode",
      skillId: "cooking",
      nodeId: "cooking-t2a",
      mode: "regular",
    });

    expect(state.knownRecipes).toContain("hearth_feast");
    expect(state.knownRecipes).toContain("herbal_tea");
    expect(recipeStatus(state, getRecipeDefinition("hearth_feast")!).tierOpen).toBe(true);
  });
});
