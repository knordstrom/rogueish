import { describe, expect, it } from "vitest";
import { ABILITY_IDS, ABILITY_INFO } from "../../src/content/abilities";
import { ADVANCEMENT } from "../../src/content/advancement";
import { CALLINGS, CALLING_IDS, validateCallings } from "../../src/content/callings";
import { TILE_COLORS } from "../../src/content/colors";
import { DIALOGUE_TREES } from "../../src/content/dialogue";
import { ENDING_IDS, ENDING_TITLES, endingEpilogue } from "../../src/content/endings";
import { getItemDefinition, ITEMS } from "../../src/content/items";
import type { ItemDefinition } from "../../src/content/items";
import { LOOT_TABLES } from "../../src/content/loot";
import { getMonsterDefinition, MONSTERS, SPAWN_BANDS } from "../../src/content/monsters";
import { MAIN_QUESTS, SIDE_QUEST_TEMPLATES } from "../../src/content/quests";
import {
  CRAFTING_RECIPES,
  CRAFTING_SKILLS,
  recipesForSkill,
  recipesForTier,
  validateRecipes,
} from "../../src/content/recipes";
import { SKILLS, SKILL_IDS, validateSkillTrees } from "../../src/content/skills";
import { VENDORS } from "../../src/content/vendors";
import { createGame } from "../../src/engine/game";
import { createStarterKit } from "../../src/engine/items";
import { questCatalog } from "../../src/engine/quests";
import { generateWorld, TOWN_HEIGHT, TOWN_WIDTH } from "../../src/engine/town";

const HARVEST_NODE_ITEMS = ["iron_ore", "wild_herbs"];
const ENGINE_GRANTS = ["alchemy_sludge", "grandmothers_notes"];

function itemSources(): Set<string> {
  const sources = new Set<string>();
  const kit = createStarterKit();

  for (const stack of kit.inventory) {
    sources.add(stack.id);
  }

  for (const equipped of Object.values(kit.equipment)) {
    if (equipped) {
      sources.add(equipped.id);
    }
  }

  for (const calling of Object.values(CALLINGS)) {
    for (const item of calling.startingItems) {
      sources.add(item.itemId);
    }
  }

  for (const table of Object.values(LOOT_TABLES)) {
    for (const entry of table.entries) {
      sources.add(entry.itemId);
    }
  }

  for (const vendor of Object.values(VENDORS)) {
    for (const entry of vendor.stock) {
      sources.add(entry.itemId);
    }
  }

  for (const recipe of Object.values(CRAFTING_RECIPES)) {
    sources.add(recipe.output);
  }

  for (const quest of Object.values(MAIN_QUESTS)) {
    sources.add(quest.reward.itemId);
  }

  for (const template of Object.values(SIDE_QUEST_TEMPLATES)) {
    sources.add(template.rewardItemId);
  }

  for (const itemId of [...HARVEST_NODE_ITEMS, ...ENGINE_GRANTS]) {
    sources.add(itemId);
  }

  return sources;
}

function renewableSources(): Set<string> {
  const renewable = new Set<string>(HARVEST_NODE_ITEMS);

  for (const vendor of Object.values(VENDORS)) {
    for (const entry of vendor.stock) {
      renewable.add(entry.itemId);
    }
  }

  let changed = true;

  while (changed) {
    changed = false;

    for (const recipe of Object.values(CRAFTING_RECIPES)) {
      if (renewable.has(recipe.output)) {
        continue;
      }

      const inputsRenewable = recipe.inputs.every((input) => {
        if (input.itemId) {
          return renewable.has(input.itemId);
        }

        return (
          input.tag !== undefined &&
          Object.values(ITEMS).some(
            (item) =>
              (item.tags as readonly string[]).includes(input.tag!) && renewable.has(item.id),
          )
        );
      });

      if (inputsRenewable) {
        renewable.add(recipe.output);
        changed = true;
      }
    }
  }

  return renewable;
}

function dialogueQuestReferences(): { accepted: Set<string>; delivered: Set<string> } {
  const accepted = new Set<string>();
  const delivered = new Set<string>();

  for (const tree of Object.values(DIALOGUE_TREES)) {
    for (const node of Object.values(tree.nodes)) {
      for (const choice of node.choices) {
        for (const effect of choice.effects ?? []) {
          if (effect.kind === "acceptQuest") {
            accepted.add(effect.questId);
          }

          if (effect.kind === "deliverQuest") {
            delivered.add(effect.questId);
          }
        }
      }
    }
  }

  return { accepted, delivered };
}

describe("v1 content floor", () => {
  it("meets the monster, item, main-quest, and side-quest minimums", () => {
    expect(Object.keys(MONSTERS).length).toBeGreaterThanOrEqual(25);
    expect(Object.keys(ITEMS).length).toBeGreaterThanOrEqual(100);
    expect(Object.keys(MAIN_QUESTS).length).toBeGreaterThanOrEqual(12);
    expect(Object.keys(SIDE_QUEST_TEMPLATES).length).toBeGreaterThanOrEqual(12);
  });

  it("gives every monster valid stats, its own species color and glyph, and a spawn band", () => {
    const colors = new Set<string>();
    const glyphs = new Set<string>();
    const spawnable = new Set<string>();
    const tileColors = new Set(Object.values(TILE_COLORS));

    for (const [id, monster] of Object.entries(MONSTERS)) {
      expect(monster.id).toBe(id);
      expect(monster.name.length).toBeGreaterThan(0);
      expect(monster.glyph).toHaveLength(1);
      expect(monster.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(monster.maxHp).toBeGreaterThan(0);
      expect(monster.attackBonus).toBeGreaterThanOrEqual(0);
      expect(monster.defense).toBeGreaterThan(0);
      expect(monster.damageMin).toBeGreaterThan(0);
      expect(monster.damageMax).toBeGreaterThanOrEqual(monster.damageMin);
      expect(["vermin", "beast", "brute", "horror"]).toContain(monster.xpTier);
      expect(tileColors.has(monster.color)).toBe(false);
      colors.add(monster.color);
      glyphs.add(monster.glyph);
    }

    expect(colors.size).toBe(Object.keys(MONSTERS).length);
    expect(glyphs.size).toBe(Object.keys(MONSTERS).length);

    for (const band of SPAWN_BANDS) {
      expect(band.minDepth).toBeGreaterThanOrEqual(0);
      expect(band.maxDepth).toBeGreaterThanOrEqual(band.minDepth);
      expect(band.count).toBeGreaterThan(0);

      for (const entry of band.entries) {
        expect(getMonsterDefinition(entry.species)).toBeDefined();
        expect(entry.weight).toBeGreaterThan(0);
        spawnable.add(entry.species);
      }
    }

    for (const id of Object.keys(MONSTERS)) {
      expect(spawnable.has(id)).toBe(true);
    }
  });

  it("keeps depth 5-6 brutes and depth-9 horrors inside their tier caps", () => {
    const bruteBands = SPAWN_BANDS.filter((band) => band.minDepth >= 5 && band.maxDepth <= 6);
    const deeperHorrorBands = SPAWN_BANDS.filter((band) => band.minDepth === 9);

    for (const species of bruteBands.flatMap((band) =>
      band.entries.map((entry) => entry.species),
    )) {
      const monster = MONSTERS[species];

      if (monster.xpTier === "brute") {
        expect(monster.maxHp).toBeLessThanOrEqual(14);
      }
    }

    for (const species of deeperHorrorBands.flatMap((band) =>
      band.entries.map((entry) => entry.species),
    )) {
      const monster = MONSTERS[species];
      expect(monster.xpTier).toBe("horror");
      expect(monster.maxHp).toBeLessThanOrEqual(18);
      expect(monster.attackBonus).toBeLessThanOrEqual(2);
      expect(monster.defense).toBeLessThanOrEqual(12);
      expect(monster.damageMax).toBeLessThanOrEqual(5);
    }
  });

  it("gives every item at least one source so there are no orphan items", () => {
    const sources = itemSources();
    const orphans = Object.keys(ITEMS).filter((id) => !sources.has(id));

    expect(orphans).toEqual([]);
  });

  it("gives every meal and ration full satiety and every snack half satiety", () => {
    const items: readonly ItemDefinition[] = Object.values(ITEMS);
    const tagsOf = (item: ItemDefinition): readonly string[] => item.tags;
    const rationFoods = items.filter((item) => tagsOf(item).includes("ration"));
    const snackFoods = items.filter((item) => tagsOf(item).includes("snack"));
    const mealFoods = items.filter((item) => tagsOf(item).includes("meal"));

    expect(rationFoods.map((item) => item.id).sort()).toEqual([
      "field_ration",
      "smoked_ration",
      "warm_ration",
    ]);
    expect(snackFoods.map((item) => item.id).sort()).toEqual([
      "cave_mushroom",
      "glowcap",
      "herbal_tea",
      "smoked_eel",
      "wild_berry",
      "wild_herbs",
    ]);
    expect(mealFoods.map((item) => item.id).sort()).toEqual([
      "cave_stew",
      "grandmothers_pie",
      "hearth_feast",
      "mushroom_skillet",
      "preserved_feast",
      "spore_bread",
      "warm_ration",
    ]);
    expect(rationFoods.length).toBeGreaterThan(0);
    expect(snackFoods.length).toBeGreaterThan(0);
    expect(mealFoods.length).toBeGreaterThan(0);
    expect(
      items.some((item) => tagsOf(item).includes("ration") && tagsOf(item).includes("snack")),
    ).toBe(false);
    expect(
      items.some((item) => tagsOf(item).includes("meal") && tagsOf(item).includes("snack")),
    ).toBe(false);

    for (const item of rationFoods) {
      expect(tagsOf(item)).toContain("food");
      expect(item.use).toBe("eat");
      expect(item.satiety).toBe(100);
    }

    for (const item of snackFoods) {
      expect(tagsOf(item)).toContain("food");
      expect(tagsOf(item)).not.toContain("meal");
      expect(tagsOf(item)).not.toContain("ration");
      expect(item.use).toBe("eat");
      expect(item.satiety).toBe(50);
    }

    for (const item of mealFoods) {
      expect(tagsOf(item)).toContain("food");
      expect(item.use).toBe("eat");
      expect(item.satiety).toBe(100);
    }

    for (const item of items.filter((candidate) => tagsOf(candidate).includes("food"))) {
      expect(item.use).toBe("eat");
      expect(["meal", "ration", "snack"].some((tag) => tagsOf(item).includes(tag))).toBe(true);
    }

    for (const item of items.filter((candidate) => candidate.use === "eat")) {
      expect(tagsOf(item)).toContain("food");
      expect(["meal", "ration", "snack"].some((tag) => tagsOf(item).includes(tag))).toBe(true);
    }

    expect(getItemDefinition("field_ration")?.satiety).toBe(100);
  });

  it("keeps every cooking recipe's output satiety at least its ration inputs", () => {
    const cookingRecipes = Object.values(CRAFTING_RECIPES).filter(
      (recipe) => recipe.skill === "cooking",
    );

    expect(cookingRecipes.length).toBeGreaterThan(0);

    for (const recipe of cookingRecipes) {
      const output = getItemDefinition(recipe.output);
      expect(output).toBeDefined();

      let rationCount = 0;
      let rationSatiety = 0;

      for (const input of recipe.inputs) {
        if (input.itemId) {
          const definition = getItemDefinition(input.itemId);
          expect(definition).toBeDefined();

          if (definition?.tags.includes("ration")) {
            rationCount += input.count;
            rationSatiety += (definition.satiety ?? 0) * input.count;
          }
        } else if (input.tag === "ration") {
          rationCount += input.count;
          rationSatiety += 100 * input.count;
        }
      }

      expect(rationCount).toBeLessThanOrEqual(1);
      expect((output?.satiety ?? 0) * recipe.outputCount).toBeGreaterThanOrEqual(rationSatiety);
    }
  });

  it("keeps the new weapons and smoked eel meaningfully differentiated", () => {
    const boneKnife = getItemDefinition("bone_knife")!;
    const pocketKnife = getItemDefinition("pocket_knife")!;
    const huntingSpear = getItemDefinition("hunting_spear")!;
    const boneSpear = getItemDefinition("bone_spear")!;
    const smokedEel = getItemDefinition("smoked_eel")!;
    const smokedRation = getItemDefinition("smoked_ration")!;

    expect(boneKnife.damage!).toBeGreaterThan(pocketKnife.damage!);
    expect(boneKnife.thrownDamage!).toBeLessThan(pocketKnife.thrownDamage!);
    expect(huntingSpear.damage!).toBeLessThan(boneSpear.damage!);
    expect(huntingSpear.weight).toBeLessThan(boneSpear.weight);
    expect(huntingSpear.thrownDamage!).toBeGreaterThan(boneSpear.thrownDamage ?? 0);
    expect(smokedEel.satiety!).toBeLessThan(smokedRation.satiety!);
    expect(smokedEel.heal!).toBeGreaterThan(smokedRation.heal ?? 0);
  });

  it("gives every recipe ingredient an acquisition source", () => {
    const sources = itemSources();

    for (const recipe of Object.values(CRAFTING_RECIPES)) {
      expect(getItemDefinition(recipe.output)).toBeDefined();

      for (const input of recipe.inputs) {
        if (input.itemId) {
          expect(getItemDefinition(input.itemId)).toBeDefined();
          expect(sources.has(input.itemId)).toBe(true);
        } else {
          expect(input.tag).toBeDefined();
          expect(
            Object.values(ITEMS).some(
              (item) =>
                (item.tags as readonly string[]).includes(input.tag!) && sources.has(item.id),
            ),
          ).toBe(true);
        }
      }
    }
  });

  it("gives every recipe ingredient a renewable source", () => {
    const renewable = renewableSources();

    for (const recipe of Object.values(CRAFTING_RECIPES)) {
      expect(renewable.has(recipe.output)).toBe(true);

      for (const input of recipe.inputs) {
        if (input.itemId) {
          expect(renewable.has(input.itemId)).toBe(true);
        } else {
          expect(input.tag).toBeDefined();
          expect(
            Object.values(ITEMS).some(
              (item) =>
                (item.tags as readonly string[]).includes(input.tag!) && renewable.has(item.id),
            ),
          ).toBe(true);
        }
      }
    }
  });

  it("keeps side quests offered by existing NPCs and uses supported objectives", () => {
    const { accepted, delivered } = dialogueQuestReferences();
    const catalog = questCatalog(12345);

    for (const template of Object.values(SIDE_QUEST_TEMPLATES)) {
      expect(template.giverNpcId in DIALOGUE_TREES).toBe(true);
      expect(accepted.has(template.id)).toBe(true);
      expect(["deliver", "kill", "visit"]).toContain(template.objectiveType);
      expect(getItemDefinition(template.rewardItemId)).toBeDefined();
      expect(template.rewardItemCount).toBeGreaterThan(0);
      expect(template.coins).toBeGreaterThanOrEqual(0);

      if (template.objectiveType === "deliver") {
        expect(template.itemPool?.length).toBeGreaterThan(0);
        expect(template.deliverNpcId).toBeDefined();
        expect(delivered.has(template.id)).toBe(true);

        for (const itemId of template.itemPool ?? []) {
          expect(getItemDefinition(itemId)).toBeDefined();
        }
      }

      for (const prerequisite of template.prerequisites) {
        expect(catalog[prerequisite]).toBeDefined();
      }
    }
  });

  it("keeps optional exploration quests out of the finale prerequisite closure", () => {
    const discovered = ["the_still_shrine", "the_sunken_mirror", "the_hollow_nest"];
    const catalog = questCatalog(12345);
    const closure = new Set<string>();
    const pending = ["the_unmaking", "face_the_warden"];

    while (pending.length > 0) {
      const id = pending.pop()!;

      if (closure.has(id)) {
        continue;
      }

      closure.add(id);

      for (const prerequisite of catalog[id]?.prerequisites ?? []) {
        pending.push(prerequisite);
      }
    }

    expect(MAIN_QUESTS.the_unmaking!.prerequisites).toEqual(["hold_the_line"]);
    expect(MAIN_QUESTS.face_the_warden!.prerequisites).toEqual(["the_unmaking"]);

    for (const id of discovered) {
      expect(MAIN_QUESTS[id]).toBeDefined();
      expect(closure.has(id)).toBe(false);
    }
  });

  it("gives every main quest a reachable start, valid prerequisites, and a valid reward", () => {
    const catalog = questCatalog(12345);
    const { accepted } = dialogueQuestReferences();

    for (const quest of Object.values(MAIN_QUESTS)) {
      expect(quest.objectives.length).toBeGreaterThan(0);
      expect(getItemDefinition(quest.reward.itemId)).toBeDefined();
      expect(quest.reward.itemCount).toBeGreaterThan(0);
      expect(quest.reward.coins).toBeGreaterThanOrEqual(0);
      expect(quest.autoStart || accepted.has(quest.id)).toBe(true);

      for (const prerequisite of quest.prerequisites) {
        expect(catalog[prerequisite]).toBeDefined();
      }

      for (const objective of quest.objectives) {
        if (objective.type === "collect") {
          expect(getItemDefinition(objective.itemId ?? "")).toBeDefined();
        }

        if (objective.type === "talk" || objective.type === "deliver") {
          expect(objective.npcId).toBeDefined();
        }

        if (objective.type === "craft" || objective.type === "skill") {
          expect(objective.skillId).toBeDefined();
        }

        if (objective.type === "visit") {
          expect(objective.areaId ?? objective.site ?? objective.tile).toBeDefined();
        }
      }
    }
  });

  it("meets the character-completion matrix", () => {
    expect(SKILL_IDS).toHaveLength(15);
    expect(Object.keys(SKILLS)).toHaveLength(15);
    expect(validateSkillTrees()).toEqual([]);

    for (const skill of Object.values(SKILLS)) {
      expect(skill.tree).toHaveLength(10);

      for (let tier = 1; tier <= 5; tier += 1) {
        const nodes = skill.tree.filter((node) => node.tier === tier);
        expect(nodes).toHaveLength(2);
        expect(nodes.every((node) => node.skill === skill.id)).toBe(true);
      }
    }

    expect(CALLING_IDS).toHaveLength(10);
    expect(Object.keys(CALLINGS)).toHaveLength(10);
    expect(validateCallings()).toEqual([]);

    const specializations = Object.values(CALLINGS).flatMap((calling) => calling.specializations);
    expect(specializations).toHaveLength(20);
    expect(new Set(specializations.map((specialization) => specialization.id)).size).toBe(20);
    expect(
      specializations.every(
        (specialization) => specialization.signature?.effect.type === "skillCheck",
      ),
    ).toBe(true);
    expect(
      new Set(specializations.map((specialization) => specialization.signature?.id)).size,
    ).toBe(20);

    expect(ABILITY_IDS).toHaveLength(11);
    expect(Object.keys(ABILITY_INFO).sort()).toEqual([...ABILITY_IDS].sort());
    expect(ADVANCEMENT.classes.ranks).toHaveLength(5);
    expect(ADVANCEMENT.classes.stagesPerRank).toBe(5);
    expect(ADVANCEMENT.classes.classXp.rankMultipliers).toHaveLength(5);
    expect(Object.keys(ADVANCEMENT.classes.callings).sort()).toEqual([...CALLING_IDS].sort());
  });

  it("meets the crafting-completion matrix", () => {
    expect(validateRecipes()).toEqual([]);
    expect(CRAFTING_SKILLS).toHaveLength(6);

    for (const skill of CRAFTING_SKILLS) {
      const recipes = recipesForSkill(skill);
      expect(recipes.length).toBeGreaterThanOrEqual(8);
      expect(recipes.some((recipe) => recipe.finalePart && recipe.recipeTier === 2)).toBe(true);

      for (let tier = 1; tier <= 5; tier += 1) {
        const tierRecipes = recipesForTier(skill, tier);
        expect(tierRecipes.length).toBeGreaterThan(0);

        for (const recipe of tierRecipes) {
          expect(recipe.recipeTier).toBe(tier);
          expect(recipe.skill).toBe(skill);
          expect(recipe.stations.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("meets the world-completion matrix", () => {
    const world = generateWorld(12345);
    const town = world.areas.town!;
    const houses = Object.keys(world.areas).filter((id) => id.startsWith("house-"));
    const plan = world.cavePlan;
    const mainLevels = Object.values(plan.levels).filter((level) => level.role === "main");
    const sites = new Set(
      Object.values(plan.levels)
        .map((level) => level.site)
        .filter((site): site is NonNullable<typeof site> => site !== null),
    );

    expect(TOWN_WIDTH).toBeGreaterThanOrEqual(168);
    expect(TOWN_HEIGHT).toBeGreaterThanOrEqual(72);
    expect(town.width).toBe(TOWN_WIDTH);
    expect(town.height).toBe(TOWN_HEIGHT);
    expect(houses.length).toBeGreaterThanOrEqual(12);
    expect(houses.length).toBeLessThanOrEqual(20);
    expect(world.areas.home).toBeDefined();

    expect(plan.mainCount).toBe(6);
    expect(mainLevels).toHaveLength(6);
    expect(new Set(mainLevels.map((level) => level.id))).toEqual(
      new Set(["cave-1", "cave-2", "cave-3", "cave-4", "cave-5", "cave-6"]),
    );
    expect(new Set(Object.values(plan.levels).map((level) => level.band)).size).toBe(4);
    expect(sites).toEqual(new Set(["settlement", "shrine", "lake", "nest", "resonator"]));
    expect(sites.size).toBe(5);
    expect(Object.values(plan.levels).some((level) => level.site === "settlement")).toBe(true);
  });

  it("meets the ending matrix and gives every side quest an epilogue", () => {
    expect(ENDING_IDS).toHaveLength(2);
    expect(Object.keys(ENDING_TITLES).sort()).toEqual([...ENDING_IDS].sort());

    const character = createGame(12345).character;
    const emptyQuests = { accepted: {}, completed: [], tracked: null };
    const bind = endingEpilogue({ character, quests: emptyQuests }, "bind");
    const seal = endingEpilogue({ character, quests: emptyQuests }, "seal");
    const otherCalling = endingEpilogue(
      { character: { ...character, calling: "tinkerer" }, quests: emptyQuests },
      "bind",
    );

    expect(bind).not.toBe(seal);
    expect(otherCalling).not.toBe(bind);

    for (const template of Object.values(SIDE_QUEST_TEMPLATES)) {
      const withSide = endingEpilogue(
        {
          character,
          quests: { accepted: {}, completed: [template.id], tracked: null },
        },
        "bind",
      );

      expect(withSide).not.toBe(bind);
    }
  });
});
