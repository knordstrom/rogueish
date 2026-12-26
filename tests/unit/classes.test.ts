import { describe, expect, it } from "vitest";
import { ADVANCEMENT, killXp } from "../../src/content/advancement";
import { CALLING_IDS, CALLINGS } from "../../src/content/callings";
import { gainExperience } from "../../src/engine/character";
import type { CharacterState } from "../../src/engine/character";
import {
  awardFavoredAbilityClassXp,
  awardFavoredSkillClassXp,
  awardSignatureClassXp,
  chooseSpecialization,
  classHpBonus,
  classRankName,
  classXpAward,
  currentStageIndex,
  gainClassXp,
  maxHpForCharacter,
  nextStageCost,
  stageCosts,
} from "../../src/engine/classes";
import { createCharacter } from "../../src/engine/character";
import { createGame } from "../../src/engine/game";
import {
  awardAbilityPractice,
  awardSignatureClassXp as awardSignatureClassXpGame,
  awardSkillPractice,
} from "../../src/engine/training";

function characterFor(calling: (typeof CALLING_IDS)[number]): CharacterState {
  return createCharacter({
    name: "Tester",
    calling,
    abilities: ADVANCEMENT.classes.callings[calling]!.baseline,
  });
}

function classProgress(character: CharacterState): string {
  return `${character.classRank}/${character.classStage}/${character.classXp}`;
}

describe("class progression", () => {
  it("charges 50% more for every stage, including rank boundaries", () => {
    for (const calling of CALLING_IDS) {
      const costs = stageCosts(calling);

      expect(costs).toHaveLength(24);
      expect(costs[0]).toBe(ADVANCEMENT.classes.callings[calling]!.stageXpBase);

      for (let index = 1; index < costs.length; index += 1) {
        expect(costs[index]).toBe(
          Math.ceil(costs[index - 1]! * ADVANCEMENT.classes.stageXpMultiplier),
        );
      }
    }

    const costs = stageCosts("scholar");
    const character = characterFor("scholar");
    expect(nextStageCost(character)).toBe(costs[0]);

    const initiate = gainClassXp(
      character,
      costs.slice(0, 5).reduce((sum, cost) => sum + cost, 0),
    );
    expect(initiate.character.classRank).toBe(2);
    expect(initiate.character.classStage).toBe(1);
    expect(initiate.messages).toContain("You become Initiate.");
  });

  it("stops at Grandmaster stage 5", () => {
    const character = {
      ...characterFor("scholar"),
      classRank: ADVANCEMENT.classes.ranks.length,
      classStage: ADVANCEMENT.classes.stagesPerRank,
    };
    const result = gainClassXp(character, 100000);

    expect(nextStageCost(character)).toBeNull();
    expect(currentStageIndex(character)).toBe(25);
    expect(result.character.classRank).toBe(5);
    expect(result.character.classStage).toBe(5);
    expect(result.character.classXp).toBe(0);
    expect(result.messages).toEqual([]);
  });

  it("adds configured stage and rank HP benefits", () => {
    const character = characterFor("scholar");
    const firstCost = nextStageCost(character)!;
    const staged = gainClassXp(character, firstCost).character;

    expect(staged.maxHp).toBe(character.maxHp + ADVANCEMENT.classes.stageBenefit.maxHp);
    expect(staged.hp).toBe(character.hp + ADVANCEMENT.classes.stageBenefit.maxHp);
    expect(classHpBonus(staged)).toBe(ADVANCEMENT.classes.stageBenefit.maxHp);

    const rankCosts = stageCosts("scholar");
    const initiate = gainClassXp(
      character,
      rankCosts.slice(0, 5).reduce((sum, cost) => sum + cost, 0),
    ).character;

    expect(initiate.maxHp).toBe(maxHpForCharacter(initiate));
    expect(initiate.classRank).toBe(2);
  });

  it("awards XP from favored abilities, favored skills, signature actions, and not general XP", () => {
    const tinkerer = characterFor("tinkerer");

    expect(classProgress(awardFavoredAbilityClassXp(tinkerer, "intelligence").character)).not.toBe(
      classProgress(tinkerer),
    );
    expect(classProgress(awardFavoredAbilityClassXp(tinkerer, "strength").character)).toBe(
      classProgress(tinkerer),
    );
    expect(classProgress(awardFavoredSkillClassXp(tinkerer, "electronics").character)).not.toBe(
      classProgress(tinkerer),
    );
    expect(classProgress(awardFavoredSkillClassXp(tinkerer, "melee").character)).toBe(
      classProgress(tinkerer),
    );
    expect(classProgress(awardSignatureClassXp(tinkerer).character)).not.toBe(
      classProgress(tinkerer),
    );

    const afterGeneralXp = gainExperience(tinkerer, killXp("horror") * 1000);
    expect(afterGeneralXp.character.classRank).toBe(tinkerer.classRank);
    expect(afterGeneralXp.character.classStage).toBe(tinkerer.classStage);
    expect(afterGeneralXp.character.classXp).toBe(tinkerer.classXp);
  });

  it("scales class XP awards by rank and content tier", () => {
    const novices = characterFor("scholar");
    const veteran = { ...novices, classRank: 3 };
    const abilityAward = classXpAward(novices, "favoredAbility");
    const skillAward = classXpAward(novices, "favoredSkill");

    expect(skillAward).toBeGreaterThan(abilityAward);
    expect(classXpAward(veteran, "favoredAbility")).toBeGreaterThan(abilityAward);
    expect(classXpAward(novices, "favoredAbility", 2)).toBeGreaterThan(abilityAward);
  });

  it("lets every calling reach Adept and choose either specialization", () => {
    for (const calling of CALLING_IDS) {
      const character = characterFor(calling);
      const adeptCost = stageCosts(calling)
        .slice(0, 10)
        .reduce((sum, cost) => sum + cost, 0);
      const adept = gainClassXp(character, adeptCost).character;

      expect(adept.classRank).toBe(ADVANCEMENT.classes.specializationRankIndex + 1);
      expect(adept.classStage).toBe(1);
      expect(adept.specialization).toBeNull();

      for (const specialization of CALLINGS[calling].specializations) {
        const result = chooseSpecialization(adept, specialization.id);

        expect(result.error).toBeUndefined();
        expect(result.character.specialization).toBe(specialization.id);
        expect(result.character.maxHp).toBe(
          adept.maxHp + ADVANCEMENT.classes.specializationBenefit.maxHp,
        );
        expect(chooseSpecialization(result.character, specialization.id).error).toBeDefined();
      }
    }
  });

  it("only allows a specialization at Adept", () => {
    const character = characterFor("scholar");
    const early = chooseSpecialization(character, "scholar_naturalist");
    const unknown = chooseSpecialization({ ...character, classRank: 3 }, "not-a-specialization");

    expect(early.error).toContain("Adept");
    expect(early.character.specialization).toBeNull();
    expect(unknown.error).toBeDefined();
    expect(classRankName({ ...character, classRank: 5 })).toBe("Grandmaster");
  });

  it("awards class XP from a signature-action hook", () => {
    const game = createGame(12345);
    const awarded = awardSignatureClassXpGame(game);

    expect(classProgress(awarded.character)).not.toBe(classProgress(game.character));
    expect(awarded.log.some((entry) => entry.tone === "training")).toBe(true);
  });

  it("awards class XP when a favored ability or skill is practiced", () => {
    const game = createGame(12345);
    const trainedAbility = awardAbilityPractice(game, "intelligence", 30);
    const trainedSkill = awardSkillPractice(game, "lore", 20);

    expect(classProgress(trainedAbility.character)).not.toBe(classProgress(game.character));
    expect(classProgress(trainedSkill.character)).not.toBe(classProgress(game.character));

    const nonFavoredAbility = awardAbilityPractice(game, "strength", 30);
    const nonFavoredSkill = awardSkillPractice(game, "melee", 20);
    expect(nonFavoredAbility.character.classXp).toBe(game.character.classXp);
    expect(nonFavoredSkill.character.classXp).toBe(game.character.classXp);
  });
});
