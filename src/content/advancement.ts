import raw from "../../config/advancement.json";

export type XpTier = "vermin" | "beast" | "brute" | "horror";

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
}

export const ADVANCEMENT = raw as unknown as AdvancementConfig;
export const ADVANCEMENT_VERSION = ADVANCEMENT.version;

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
