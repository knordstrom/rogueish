import raw from "../../config/advancement.json";
import { ABILITY_IDS } from "./abilities";
import type { AbilityId } from "./abilities";

export type XpTier = "vermin" | "beast" | "brute" | "horror";

export interface AbilityTrainingConfig {
  challengeWindow: number;
  practicePerPoint: number;
  maxPracticePerAction: number;
  baseCost: number;
  costPerPoint: number;
  luckGambleMargin: number;
}

export interface AbilityCheckConfig {
  modifierOrigin: number;
  modifierDivisor: number;
  dcBase: number;
  criticalSuccess: number;
  criticalFailure: number;
}

export interface AbilityDerivedConfig {
  softCap: number;
  postSoftCapFactor: number;
  hitPoints: { ability: AbilityId; coefficient: number; reference: number };
  carrying: {
    ability: AbilityId;
    base: number;
    coefficient: number;
    minimum: number;
    reference: number;
  };
  movement: {
    ability: AbilityId;
    base: number;
    stepsPerPoint: number;
    reference: number;
    sprintBonus: number;
    sneakAllowance: number;
  };
  accuracy: { ability: AbilityId };
  evasion: { ability: AbilityId };
  damage: { ability: AbilityId };
  social: { abilities: AbilityId[] };
  lore: { abilities: AbilityId[] };
  magic: { abilities: AbilityId[] };
  crit: { ability: AbilityId };
  loot: { ability: AbilityId };
}

export interface EncumbranceConfig {
  challengeOffset: number;
  movementPenalty: number;
  evasionPenalty: number;
}

export interface AbilityChallengeConfig {
  monster: { hpDivisor: number; attackBonusMultiplier: number };
  study: Record<"desk" | "books" | "notes", number>;
  reflect: number;
  lift: number;
  force: number;
  climb: Record<"fence" | "ledge" | "rubble", number>;
  sprint: { abilityOffset: number };
  eat: Record<string, number>;
  explore: { perDepth: number };
}

export interface AdvancementConfig {
  version: number;
  character: {
    startingLevel: number;
    maxLevel: number;
    startingInsight: number;
    insightPerLevel: number;
    baseHp: number;
    hpPerLevel: number;
    levelThresholds: number[];
  };
  xp: {
    kills: Record<XpTier, number>;
  };
  combat: {
    baseAttackBonus: number;
    baseDefense: number;
    unarmedDamage: number;
    fineDamageBonus: number;
    masterworkDamageBonus: number;
    fleeThreshold: number;
  };
  time: {
    turnsPerDay: number;
  };
  abilities: {
    baseline: Record<AbilityId, number>;
    creationCap: number;
    upgradeCap: null;
    training: AbilityTrainingConfig;
    check: AbilityCheckConfig;
    derived: AbilityDerivedConfig;
    encumbrance: EncumbranceConfig;
    challenges: AbilityChallengeConfig;
  };
}

export const ADVANCEMENT = raw as unknown as AdvancementConfig;
export const ADVANCEMENT_VERSION = ADVANCEMENT.version;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isAbilityId(value: unknown): value is AbilityId {
  return typeof value === "string" && (ABILITY_IDS as readonly string[]).includes(value);
}

function requireAbility(errors: string[], value: unknown, label: string): value is AbilityId {
  if (!isAbilityId(value)) {
    errors.push(`${label} must be an ability id`);
    return false;
  }

  return true;
}

function validateAbilityList(errors: string[], value: unknown, label: string): void {
  if (!Array.isArray(value) || value.length === 0 || !value.every((entry) => isAbilityId(entry))) {
    errors.push(`${label} must be a non-empty list of ability ids`);
  }
}

function validateChallengeMap(
  errors: string[],
  value: unknown,
  requiredKeys: readonly string[],
  label: string,
): void {
  if (!isRecord(value)) {
    errors.push(`${label} must be an object`);
    return;
  }

  for (const key of requiredKeys) {
    if (!isFiniteNumber(value[key])) {
      errors.push(`${label}.${key} must be a number`);
    }
  }
}

function validateAbilities(value: unknown, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push("abilities config is required");
    return;
  }

  const config = value as Partial<AdvancementConfig["abilities"]>;
  const creationCap = config.creationCap;

  if (
    !Number.isInteger(creationCap) ||
    creationCap === undefined ||
    creationCap < 1 ||
    creationCap > 20
  ) {
    errors.push("abilities.creationCap must be an integer between 1 and 20");
  }

  if (config.upgradeCap !== null) {
    errors.push("abilities.upgradeCap must be null: upgrades are uncapped");
  }

  if (!isRecord(config.baseline)) {
    errors.push("abilities.baseline is required");
  } else {
    for (const ability of ABILITY_IDS) {
      const baseline = config.baseline[ability];

      if (
        !Number.isInteger(baseline) ||
        baseline < 1 ||
        (creationCap !== undefined && baseline > creationCap)
      ) {
        errors.push(`abilities.baseline.${ability} must be within 1 and creationCap`);
      }
    }
  }

  if (!isRecord(config.training)) {
    errors.push("abilities.training is required");
  } else {
    const training = config.training;
    const nonNegative = ["challengeWindow", "costPerPoint", "luckGambleMargin"] as const;
    const positive = ["practicePerPoint", "maxPracticePerAction", "baseCost"] as const;

    for (const key of nonNegative) {
      if (!isFiniteNumber(training[key]) || training[key] < 0) {
        errors.push(`abilities.training.${key} must be a non-negative number`);
      }
    }

    for (const key of positive) {
      if (!isFiniteNumber(training[key]) || training[key] <= 0) {
        errors.push(`abilities.training.${key} must be positive`);
      }
    }
  }

  if (!isRecord(config.check)) {
    errors.push("abilities.check is required");
  } else {
    const check = config.check;

    if (!isFiniteNumber(check.modifierOrigin)) {
      errors.push("abilities.check.modifierOrigin must be a number");
    }

    if (!isFiniteNumber(check.modifierDivisor) || check.modifierDivisor <= 0) {
      errors.push("abilities.check.modifierDivisor must be positive");
    }

    if (!isFiniteNumber(check.dcBase) || check.dcBase <= 0) {
      errors.push("abilities.check.dcBase must be positive");
    }

    for (const key of ["criticalSuccess", "criticalFailure"] as const) {
      if (!Number.isInteger(check[key]) || check[key] < 1 || check[key] > 20) {
        errors.push(`abilities.check.${key} must be an integer die result`);
      }
    }
  }

  if (!isRecord(config.derived)) {
    errors.push("abilities.derived is required");
  } else {
    const derived = config.derived;

    if (!isFiniteNumber(derived.softCap) || derived.softCap < 1) {
      errors.push("abilities.derived.softCap must be positive");
    }

    if (
      !isFiniteNumber(derived.postSoftCapFactor) ||
      derived.postSoftCapFactor < 0 ||
      derived.postSoftCapFactor > 1
    ) {
      errors.push("abilities.derived.postSoftCapFactor must be between 0 and 1");
    }

    for (const key of ["hitPoints", "carrying", "movement"] as const) {
      if (!isRecord(derived[key])) {
        errors.push(`abilities.derived.${key} is required`);
      }
    }

    if (isRecord(derived.hitPoints)) {
      requireAbility(errors, derived.hitPoints.ability, "derived.hitPoints.ability");

      if (!isFiniteNumber(derived.hitPoints.coefficient) || derived.hitPoints.coefficient < 0) {
        errors.push("derived.hitPoints.coefficient must be non-negative");
      }

      if (!isFiniteNumber(derived.hitPoints.reference)) {
        errors.push("derived.hitPoints.reference must be a number");
      }
    }

    if (isRecord(derived.carrying)) {
      requireAbility(errors, derived.carrying.ability, "derived.carrying.ability");

      if (!isFiniteNumber(derived.carrying.base) || derived.carrying.base < 0) {
        errors.push("derived.carrying.base must be non-negative");
      }

      if (!isFiniteNumber(derived.carrying.coefficient) || derived.carrying.coefficient < 0) {
        errors.push("derived.carrying.coefficient must be non-negative");
      }

      if (!isFiniteNumber(derived.carrying.minimum) || derived.carrying.minimum < 0) {
        errors.push("derived.carrying.minimum must be non-negative");
      }

      if (!isFiniteNumber(derived.carrying.reference)) {
        errors.push("derived.carrying.reference must be a number");
      }
    }

    if (isRecord(derived.movement)) {
      requireAbility(errors, derived.movement.ability, "derived.movement.ability");

      if (!isFiniteNumber(derived.movement.base) || derived.movement.base < 1) {
        errors.push("derived.movement.base must be at least 1");
      }

      if (!isFiniteNumber(derived.movement.stepsPerPoint) || derived.movement.stepsPerPoint <= 0) {
        errors.push("derived.movement.stepsPerPoint must be positive");
      }

      if (!isFiniteNumber(derived.movement.reference)) {
        errors.push("derived.movement.reference must be a number");
      }

      if (!isFiniteNumber(derived.movement.sprintBonus) || derived.movement.sprintBonus < 0) {
        errors.push("derived.movement.sprintBonus must be non-negative");
      }

      if (!isFiniteNumber(derived.movement.sneakAllowance) || derived.movement.sneakAllowance < 1) {
        errors.push("derived.movement.sneakAllowance must be at least 1");
      }
    }

    for (const key of ["accuracy", "evasion", "damage", "crit", "loot"] as const) {
      if (!isRecord(derived[key])) {
        errors.push(`abilities.derived.${key} is required`);
      } else {
        requireAbility(errors, derived[key].ability, `derived.${key}.ability`);
      }
    }

    for (const key of ["social", "lore", "magic"] as const) {
      if (!isRecord(derived[key])) {
        errors.push(`abilities.derived.${key} is required`);
      } else {
        validateAbilityList(errors, derived[key].abilities, `derived.${key}.abilities`);
      }
    }
  }

  if (!isRecord(config.encumbrance)) {
    errors.push("abilities.encumbrance is required");
  } else {
    const encumbrance = config.encumbrance;

    if (!isFiniteNumber(encumbrance.challengeOffset) || encumbrance.challengeOffset < 0) {
      errors.push("abilities.encumbrance.challengeOffset must be non-negative");
    }

    if (!isFiniteNumber(encumbrance.movementPenalty) || encumbrance.movementPenalty < 0) {
      errors.push("abilities.encumbrance.movementPenalty must be non-negative");
    }

    if (!isFiniteNumber(encumbrance.evasionPenalty) || encumbrance.evasionPenalty < 0) {
      errors.push("abilities.encumbrance.evasionPenalty must be non-negative");
    }
  }

  if (!isRecord(config.challenges)) {
    errors.push("abilities.challenges is required");
  } else {
    const challenges = config.challenges;

    if (!isRecord(challenges.monster)) {
      errors.push("abilities.challenges.monster is required");
    } else {
      if (!isFiniteNumber(challenges.monster.hpDivisor) || challenges.monster.hpDivisor <= 0) {
        errors.push("abilities.challenges.monster.hpDivisor must be positive");
      }

      if (
        !isFiniteNumber(challenges.monster.attackBonusMultiplier) ||
        challenges.monster.attackBonusMultiplier < 0
      ) {
        errors.push("abilities.challenges.monster.attackBonusMultiplier must be non-negative");
      }
    }

    validateChallengeMap(errors, challenges.study, ["desk", "books", "notes"], "challenges.study");
    validateChallengeMap(
      errors,
      challenges.climb,
      ["fence", "ledge", "rubble"],
      "challenges.climb",
    );

    for (const key of ["reflect", "lift", "force"] as const) {
      if (!isFiniteNumber(challenges[key])) {
        errors.push(`abilities.challenges.${key} must be a number`);
      }
    }

    if (!isRecord(challenges.sprint)) {
      errors.push("abilities.challenges.sprint is required");
    } else if (!isFiniteNumber(challenges.sprint.abilityOffset)) {
      errors.push("abilities.challenges.sprint.abilityOffset must be a number");
    }

    validateChallengeMap(
      errors,
      challenges.eat,
      ["field_ration", "cave_mushroom"],
      "challenges.eat",
    );

    if (!isRecord(challenges.explore)) {
      errors.push("abilities.challenges.explore is required");
    } else if (!isFiniteNumber(challenges.explore.perDepth) || challenges.explore.perDepth < 0) {
      errors.push("abilities.challenges.explore.perDepth must be non-negative");
    }
  }
}

export function validateAdvancementConfig(value: unknown): string[] {
  const errors: string[] = [];

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return ["advancement config must be an object"];
  }

  const config = value as Partial<AdvancementConfig>;
  const character = config.character;
  const xp = config.xp;
  const combat = config.combat;
  const time = config.time;

  if (
    typeof config.version !== "number" ||
    !Number.isInteger(config.version) ||
    config.version < 1
  ) {
    errors.push("version must be a positive integer");
  }

  if (!character) {
    errors.push("character config is required");
  } else {
    if (!Number.isInteger(character.startingLevel) || character.startingLevel < 1) {
      errors.push("startingLevel must be at least 1");
    }

    if (!Number.isInteger(character.maxLevel) || character.maxLevel < character.startingLevel) {
      errors.push("maxLevel must be at least startingLevel");
    }

    if (!Number.isInteger(character.startingInsight) || character.startingInsight < 0) {
      errors.push("startingInsight must be a non-negative integer");
    }

    if (!Number.isInteger(character.insightPerLevel) || character.insightPerLevel < 0) {
      errors.push("insightPerLevel must be a non-negative integer");
    }

    if (!Number.isFinite(character.baseHp) || character.baseHp <= 0) {
      errors.push("baseHp must be positive");
    }

    if (!Number.isFinite(character.hpPerLevel) || character.hpPerLevel < 0) {
      errors.push("hpPerLevel must be non-negative");
    }

    if (!Array.isArray(character.levelThresholds)) {
      errors.push("levelThresholds must be an array");
    } else {
      if (character.levelThresholds.length !== character.maxLevel - character.startingLevel + 1) {
        errors.push("levelThresholds must cover every level");
      }

      let previous = -1;

      for (const threshold of character.levelThresholds) {
        if (!Number.isFinite(threshold) || threshold < 0 || threshold <= previous) {
          errors.push("levelThresholds must be strictly increasing and non-negative");
          break;
        }

        previous = threshold;
      }
    }
  }

  if (!xp || typeof xp !== "object" || !xp.kills) {
    errors.push("xp.kills is required");
  } else {
    for (const tier of ["vermin", "beast", "brute", "horror"] as const) {
      if (!Number.isFinite(xp.kills[tier]) || xp.kills[tier] <= 0) {
        errors.push(`xp.kills.${tier} must be positive`);
      }
    }
  }

  if (!combat) {
    errors.push("combat config is required");
  } else {
    if (!Number.isFinite(combat.baseAttackBonus)) {
      errors.push("combat.baseAttackBonus must be a number");
    }

    if (!Number.isFinite(combat.baseDefense) || combat.baseDefense <= 0) {
      errors.push("combat.baseDefense must be positive");
    }

    if (!Number.isFinite(combat.unarmedDamage) || combat.unarmedDamage <= 0) {
      errors.push("combat.unarmedDamage must be positive");
    }

    if (!Number.isFinite(combat.fineDamageBonus) || combat.fineDamageBonus < 0) {
      errors.push("combat.fineDamageBonus must be non-negative");
    }

    if (!Number.isFinite(combat.masterworkDamageBonus) || combat.masterworkDamageBonus < 0) {
      errors.push("combat.masterworkDamageBonus must be non-negative");
    }

    if (
      !Number.isFinite(combat.fleeThreshold) ||
      combat.fleeThreshold < 0 ||
      combat.fleeThreshold > 1
    ) {
      errors.push("combat.fleeThreshold must be between 0 and 1");
    }
  }

  if (!time || !Number.isFinite(time.turnsPerDay) || time.turnsPerDay < 1) {
    errors.push("time.turnsPerDay must be at least 1");
  }

  validateAbilities(config.abilities, errors);

  return errors;
}

export function levelForXp(xp: number): number {
  const thresholds = ADVANCEMENT.character.levelThresholds;
  let level = ADVANCEMENT.character.startingLevel;

  for (let index = 0; index < thresholds.length; index += 1) {
    if (xp >= thresholds[index]!) {
      level = ADVANCEMENT.character.startingLevel + index;
    } else {
      break;
    }
  }

  return Math.min(level, ADVANCEMENT.character.maxLevel);
}

export function thresholdForLevel(level: number): number {
  const { startingLevel, levelThresholds } = ADVANCEMENT.character;
  const index = level - startingLevel;
  return levelThresholds[Math.max(0, Math.min(index, levelThresholds.length - 1))]!;
}

export function nextLevelThreshold(level: number): number | null {
  const { startingLevel, maxLevel, levelThresholds } = ADVANCEMENT.character;

  if (level >= maxLevel) {
    return null;
  }

  return levelThresholds[Math.max(0, level - startingLevel + 1)] ?? null;
}

export function maxHpForLevel(level: number): number {
  const { startingLevel, baseHp, hpPerLevel } = ADVANCEMENT.character;
  return baseHp + Math.max(0, level - startingLevel) * hpPerLevel;
}

export function killXp(tier: XpTier): number {
  return ADVANCEMENT.xp.kills[tier];
}
