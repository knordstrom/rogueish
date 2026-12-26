import { ADVANCEMENT, maxHpForLevel } from "../content/advancement";
import { ABILITY_IDS } from "../content/abilities";
import type { AbilityId } from "../content/abilities";
import type { MonsterDefinition } from "../content/monsters";
import { Rng, deriveSeed } from "./rng";

export interface AbilityProgress {
  value: number;
  practice: number;
}

export type AbilityScores = Record<AbilityId, AbilityProgress>;

export interface AbilityCheckResult {
  roll: number;
  modifier: number;
  total: number;
  dc: number;
  success: boolean;
  criticalSuccess: boolean;
  criticalFailure: boolean;
  margin: number;
}

export interface DerivedStats {
  carryingCapacity: number;
  movementAllowance: number;
  sprintAllowance: number;
  sneakAllowance: number;
  accuracy: number;
  evasion: number;
  damage: number;
  social: number;
  lore: number;
  magic: number;
  crit: number;
  loot: number;
}

export function createAbilityScoresFromValues(values: Record<AbilityId, number>): AbilityScores {
  return Object.fromEntries(
    ABILITY_IDS.map((ability) => [ability, { value: values[ability], practice: 0 }]),
  ) as AbilityScores;
}

export function createAbilityScores(): AbilityScores {
  return createAbilityScoresFromValues(ADVANCEMENT.abilities.baseline);
}

export function abilityValue(scores: AbilityScores, ability: AbilityId): number {
  return scores[ability].value;
}

export function abilityModifierForValue(value: number): number {
  const { modifierOrigin, modifierDivisor } = ADVANCEMENT.abilities.check;
  return Math.floor((value - modifierOrigin) / modifierDivisor);
}

export function effectiveAbility(value: number): number {
  const { softCap, postSoftCapFactor } = ADVANCEMENT.abilities.derived;

  if (value <= softCap) {
    return value;
  }

  return softCap + (value - softCap) * postSoftCapFactor;
}

export function effectiveAbilityModifier(scores: AbilityScores, ability: AbilityId): number {
  return abilityModifierForValue(effectiveAbility(abilityValue(scores, ability)));
}

export function maxHpForAbilityScores(
  level: number,
  scores: AbilityScores,
  classBonus = 0,
): number {
  const config = ADVANCEMENT.abilities.derived.hitPoints;
  const healthiness = effectiveAbility(abilityValue(scores, config.ability));
  const bonus = Math.floor(Math.max(0, healthiness - config.reference) * config.coefficient);

  return maxHpForLevel(level) + bonus + Math.max(0, classBonus);
}

export function derivedStats(scores: AbilityScores): DerivedStats {
  const config = ADVANCEMENT.abilities.derived;
  const carrying = config.carrying;
  const strength = effectiveAbility(abilityValue(scores, carrying.ability));
  const speedConfig = config.movement;
  const speed = effectiveAbility(abilityValue(scores, speedConfig.ability));
  const movementAllowance =
    speedConfig.base +
    Math.floor(Math.max(0, speed - speedConfig.reference) / speedConfig.stepsPerPoint);

  return {
    carryingCapacity: Math.max(
      carrying.minimum,
      carrying.base + Math.max(0, strength - carrying.reference) * carrying.coefficient,
    ),
    movementAllowance,
    sprintAllowance: movementAllowance + speedConfig.sprintBonus,
    sneakAllowance: speedConfig.sneakAllowance,
    accuracy:
      ADVANCEMENT.combat.baseAttackBonus +
      effectiveAbilityModifier(scores, config.accuracy.ability),
    evasion:
      ADVANCEMENT.combat.baseDefense + effectiveAbilityModifier(scores, config.evasion.ability),
    damage: effectiveAbilityModifier(scores, config.damage.ability),
    social: config.social.abilities.reduce(
      (sum, ability) => sum + effectiveAbilityModifier(scores, ability),
      0,
    ),
    lore: config.lore.abilities.reduce(
      (sum, ability) => sum + effectiveAbilityModifier(scores, ability),
      0,
    ),
    magic: config.magic.abilities.reduce(
      (sum, ability) => sum + effectiveAbilityModifier(scores, ability),
      0,
    ),
    crit: effectiveAbilityModifier(scores, config.crit.ability),
    loot: effectiveAbilityModifier(scores, config.loot.ability),
  };
}

export function rollCheck(
  seed: number,
  label: string,
  modifier: number,
  dc: number,
): AbilityCheckResult {
  const rng = new Rng(deriveSeed(seed >>> 0, label));
  const roll = rng.nextInt(20) + 1;
  const total = roll + modifier;
  const success = total >= dc;
  const check = ADVANCEMENT.abilities.check;

  return {
    roll,
    modifier,
    total,
    dc,
    success,
    criticalSuccess: success && roll >= check.criticalSuccess,
    criticalFailure: !success && roll <= check.criticalFailure,
    margin: total - dc,
  };
}

export function abilityCheck(
  seed: number,
  label: string,
  abilityValueForCheck: number,
  dc: number,
  bonus = 0,
): AbilityCheckResult {
  return rollCheck(seed, label, abilityModifierForValue(abilityValueForCheck) + bonus, dc);
}

export function practiceForChallenge(abilityValueForAction: number, challenge: number): number {
  const { challengeWindow, practicePerPoint, maxPracticePerAction } =
    ADVANCEMENT.abilities.training;
  const margin = challenge - abilityValueForAction + challengeWindow;

  if (margin <= 0) {
    return 0;
  }

  return Math.min(maxPracticePerAction, Math.round(margin * practicePerPoint));
}

export function nextPracticeCost(ability: AbilityId, value: number): number {
  const { baseline } = ADVANCEMENT.abilities;
  const { baseCost, costPerPoint } = ADVANCEMENT.abilities.training;

  return Math.max(1, Math.round(baseCost + Math.max(0, value - baseline[ability]) * costPerPoint));
}

export interface AbilityTrainingResult {
  scores: AbilityScores;
  increases: number;
}

export function trainAbilityScores(
  scores: AbilityScores,
  ability: AbilityId,
  amount: number,
): AbilityTrainingResult {
  const current = scores[ability];
  let value = current.value;
  let practice = current.practice;
  let remaining = Math.max(0, amount);
  let increases = 0;

  while (remaining > 0) {
    const cost = nextPracticeCost(ability, value);
    const needed = cost - practice;

    if (remaining < needed) {
      practice += remaining;
      break;
    }

    remaining -= needed;
    value += 1;
    practice = 0;
    increases += 1;
  }

  if (increases === 0 && practice === current.practice) {
    return { scores, increases: 0 };
  }

  return {
    scores: {
      ...scores,
      [ability]: { value, practice },
    },
    increases,
  };
}

export function monsterChallenge(monster: MonsterDefinition): number {
  const { monster: config } = ADVANCEMENT.abilities.challenges;
  const { dcBase } = ADVANCEMENT.abilities.check;

  return Math.ceil(
    dcBase + monster.maxHp / config.hpDivisor + monster.attackBonus * config.attackBonusMultiplier,
  );
}

export function baseChallenge(offset: number): number {
  return ADVANCEMENT.abilities.check.dcBase + offset;
}
