import { describe, expect, it } from "vitest";
import { ABILITY_IDS } from "../../src/content/abilities";
import type { AbilityId } from "../../src/content/abilities";
import { getMonsterDefinition } from "../../src/content/monsters";
import {
  abilityCheck,
  abilityModifierForValue,
  baseChallenge,
  createAbilityScores,
  derivedStats,
  effectiveAbility,
  effectiveAbilityModifier,
  maxHpForAbilityScores,
  monsterChallenge,
  nextPracticeCost,
  practiceForChallenge,
  rollCheck,
  trainAbilityScores,
} from "../../src/engine/abilities";
import type { AbilityScores } from "../../src/engine/abilities";

function scores(values: Partial<Record<AbilityId, number>> = {}): AbilityScores {
  const result = createAbilityScores();

  for (const [ability, value] of Object.entries(values) as Array<[AbilityId, number]>) {
    result[ability] = { value, practice: 0 };
  }

  return result;
}

describe("ability scores", () => {
  it("starts every ability at its configured baseline with no cap", () => {
    const abilities = createAbilityScores();
    expect(Object.keys(abilities).sort()).toEqual([...ABILITY_IDS].sort());

    for (const ability of ABILITY_IDS) {
      expect(abilities[ability]).toEqual({ value: 10, practice: 0 });
    }

    const raised = trainAbilityScores(abilities, "strength", 100_000);
    expect(raised.scores.strength.value).toBeGreaterThan(20);
  });

  it("extends check modifiers above 20 while soft-capping derived stats", () => {
    expect(abilityModifierForValue(10)).toBe(0);
    expect(abilityModifierForValue(20)).toBe(5);
    expect(abilityModifierForValue(30)).toBe(10);
    expect(abilityModifierForValue(50)).toBe(20);

    expect(effectiveAbility(20)).toBe(20);
    expect(effectiveAbility(40)).toBe(30);
    expect(effectiveAbilityModifier(scores({ dexterity: 40 }), "dexterity")).toBe(10);

    const strong = derivedStats(scores({ strength: 20 }));
    expect(strong.carryingCapacity).toBe(40);
    expect(strong.damage).toBe(5);

    const capped = derivedStats(scores({ strength: 40 }));
    expect(capped.carryingCapacity).toBe(60);
    expect(capped.damage).toBe(10);
  });

  it("derives accuracy, evasion, movement, social, lore, magic, crit, and loot", () => {
    const baseline = derivedStats(createAbilityScores());
    expect(baseline).toEqual({
      carryingCapacity: 20,
      movementAllowance: 1,
      sprintAllowance: 2,
      sneakAllowance: 1,
      accuracy: 0,
      evasion: 10,
      damage: 0,
      social: 0,
      lore: 0,
      magic: 0,
      crit: 0,
      loot: 0,
    });

    const trained = derivedStats(
      scores({
        dexterity: 20,
        agility: 20,
        speed: 20,
        charisma: 20,
        looks: 20,
        intelligence: 20,
        wisdom: 20,
        luck: 20,
      }),
    );
    expect(trained).toMatchObject({
      movementAllowance: 2,
      sprintAllowance: 3,
      accuracy: 5,
      evasion: 15,
      social: 10,
      lore: 10,
      magic: 10,
      crit: 5,
      loot: 5,
    });
  });

  it("adds Healthiness to level HP without changing the level curve", () => {
    expect(maxHpForAbilityScores(1, createAbilityScores())).toBe(20);
    expect(maxHpForAbilityScores(2, createAbilityScores())).toBe(25);
    expect(maxHpForAbilityScores(1, scores({ healthiness: 20 }))).toBe(30);
    expect(maxHpForAbilityScores(2, scores({ healthiness: 20 }))).toBe(35);
    expect(maxHpForAbilityScores(1, scores({ healthiness: 30 }))).toBe(35);
  });
});

describe("ability checks and training", () => {
  it("rolls d20 plus the ability modifier against the DC", () => {
    const check = abilityCheck(12345, "unit-check", 30, 20);

    expect(check.roll).toBeGreaterThanOrEqual(1);
    expect(check.roll).toBeLessThanOrEqual(20);
    expect(check.modifier).toBe(10);
    expect(check.total).toBe(check.roll + 10);
    expect(check.success).toBe(check.total >= 20);
    expect(check.margin).toBe(check.total - 20);

    const rolled = rollCheck(12345, "unit-check", 7, 15);
    expect(rolled.total).toBe(rolled.roll + 7);
    expect(rolled.success).toBe(rolled.total >= 15);
  });

  it("scales practice with challenge and gives nothing for trivial actions", () => {
    expect(practiceForChallenge(10, 12)).toBe(12);
    expect(practiceForChallenge(10, 20)).toBe(12);
    expect(practiceForChallenge(10, 7)).toBe(2);
    expect(practiceForChallenge(10, 6)).toBe(0);
    expect(practiceForChallenge(20, 12)).toBe(0);
  });

  it("raises the next practice cost and carries practice across thresholds", () => {
    expect(nextPracticeCost("strength", 10)).toBe(30);
    expect(nextPracticeCost("strength", 11)).toBe(36);
    expect(nextPracticeCost("strength", 20)).toBe(90);

    const abilities = createAbilityScores();
    const partial = trainAbilityScores(abilities, "strength", 29);
    expect(partial.scores.strength).toEqual({ value: 10, practice: 29 });
    expect(partial.increases).toBe(0);

    const raised = trainAbilityScores(partial.scores, "strength", 7);
    expect(raised.scores.strength).toEqual({ value: 11, practice: 6 });
    expect(raised.increases).toBe(1);
  });

  it("derives monster and object challenge from configuration", () => {
    expect(monsterChallenge(getMonsterDefinition("cave_rat")!)).toBe(12);
    expect(monsterChallenge(getMonsterDefinition("deep_horror")!)).toBe(16);
    expect(baseChallenge(2)).toBe(12);
  });
});
