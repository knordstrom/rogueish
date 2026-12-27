import raw from "../../config/advancement.json";
import { ABILITY_IDS } from "./abilities";
import { CALLING_IDS } from "./callings";
import type { AbilityId } from "./abilities";

export type XpTier = "vermin" | "beast" | "brute" | "horror";
export type QuestXpBand = "minor" | "standard" | "major";

export interface SocialConfig {
  perform: number;
  groom: number;
  persuade: number;
  trade: number;
}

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

export interface HungerConfig {
  maxSatiety: number;
  startingSatiety: number;
  satedThreshold: number;
  normalThreshold: number;
  hoursToHungry: number;
  hoursToWeakened: number;
  hoursToStarve: number;
  naturalHealEveryTurns: number;
  mealBuffTurns: number;
  mealBuffBonus: number;
  famishedMovementPenalty: number;
  starvingMovementPenalty: number;
}

export interface TimeConfig {
  baseActionSeconds: number;
  squareFeet: number;
  secondsToCrossSquare: number;
  referenceSpeed: number;
  diagonalMultiplier: number;
  dayStartHour: number;
  nightStartHour: number;
}

export interface CraftingConfig {
  fineMargin: number;
  masterworkMargin: number;
  mishapDamage: number;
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

export interface SkillTrainingConfig {
  challengeBase: number;
  challengePerLevel: number;
  challengeWindow: number;
  practicePerPoint: number;
  maxPracticePerAction: number;
}

export interface SkillsConfig {
  maxLevel: number;
  levelCosts: number[];
  tierLevels: number[];
  bonusPerLevel: number;
  nodeCheckBonuses: number[];
  training: SkillTrainingConfig;
}

export interface ClassBenefitConfig {
  maxHp: number;
}

export interface CallingProgressConfig {
  stageXpBase: number;
  creationPool: number;
  classXpMultiplier: number;
  baseline: Record<AbilityId, number>;
}

export interface ClassesConfig {
  stagesPerRank: number;
  ranks: string[];
  specializationRankIndex: number;
  stageXpMultiplier: number;
  stageBenefit: ClassBenefitConfig;
  rankBenefit: ClassBenefitConfig;
  specializationBenefit: ClassBenefitConfig;
  classXp: {
    favoredAbility: number;
    favoredSkill: number;
    signatureAction: number;
    rankMultipliers: number[];
    contentTierMultipliers: number[];
  };
  signatureSkillBonus: number;
  callings: Record<string, CallingProgressConfig>;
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
    quests: Record<QuestXpBand, number>;
  };
  social: SocialConfig;
  hunger: HungerConfig;
  crafting: CraftingConfig;
  combat: {
    baseAttackBonus: number;
    baseDefense: number;
    unarmedDamage: number;
    fineDamageBonus: number;
    masterworkDamageBonus: number;
    fleeThreshold: number;
  };
  time: TimeConfig;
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
  skills: SkillsConfig;
  classes: ClassesConfig;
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

function validateSkills(value: unknown, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push("skills config is required");
    return;
  }

  const skills = value as Partial<SkillsConfig>;

  if (!Number.isInteger(skills.maxLevel) || (skills.maxLevel ?? 0) < 1) {
    errors.push("skills.maxLevel must be a positive integer");
  }

  if (
    !Array.isArray(skills.levelCosts) ||
    skills.levelCosts.length !== (skills.maxLevel ?? 0) - 1
  ) {
    errors.push("skills.levelCosts must cover every level-up");
  } else {
    for (const cost of skills.levelCosts) {
      if (!isFiniteNumber(cost) || cost <= 0) {
        errors.push("skills.levelCosts must be positive");
        break;
      }
    }
  }

  if (
    !Array.isArray(skills.tierLevels) ||
    skills.tierLevels.length !== 5 ||
    !skills.tierLevels.every(
      (level) => Number.isInteger(level) && level >= 1 && level <= (skills.maxLevel ?? 0),
    ) ||
    skills.tierLevels.some(
      (level, index) => index > 0 && level <= (skills.tierLevels ?? [])[index - 1]!,
    )
  ) {
    errors.push("skills.tierLevels must list five increasing levels within maxLevel");
  }

  if (!isFiniteNumber(skills.bonusPerLevel) || skills.bonusPerLevel <= 0) {
    errors.push("skills.bonusPerLevel must be positive");
  }

  if (
    !Array.isArray(skills.nodeCheckBonuses) ||
    skills.nodeCheckBonuses.length !== 5 ||
    !skills.nodeCheckBonuses.every((bonus) => isFiniteNumber(bonus) && bonus >= 0)
  ) {
    errors.push("skills.nodeCheckBonuses must list five non-negative tier bonuses");
  }

  if (!isRecord(skills.training)) {
    errors.push("skills.training is required");
  } else {
    const training = skills.training;
    const nonNegative = ["challengeBase", "challengePerLevel", "challengeWindow"] as const;
    const positive = ["practicePerPoint", "maxPracticePerAction"] as const;

    for (const key of nonNegative) {
      if (!isFiniteNumber(training[key]) || training[key] < 0) {
        errors.push(`skills.training.${key} must be non-negative`);
      }
    }

    for (const key of positive) {
      if (!isFiniteNumber(training[key]) || training[key] <= 0) {
        errors.push(`skills.training.${key} must be positive`);
      }
    }
  }
}

function validateClassBenefits(value: unknown, label: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${label} is required`);
    return;
  }

  if (!Number.isInteger(value.maxHp) || (value.maxHp as number) < 0) {
    errors.push(`${label}.maxHp must be a non-negative integer`);
  }
}

function validateClasses(value: unknown, errors: string[], creationCap: number | undefined): void {
  if (!isRecord(value)) {
    errors.push("classes config is required");
    return;
  }

  const classes = value as Partial<ClassesConfig>;

  if (classes.stagesPerRank !== 5) {
    errors.push("classes.stagesPerRank must be 5");
  }

  if (
    !Array.isArray(classes.ranks) ||
    classes.ranks.length !== 5 ||
    !classes.ranks.every((rank) => typeof rank === "string" && rank.length > 0)
  ) {
    errors.push("classes.ranks must list five named ranks");
  }

  if (
    !Number.isInteger(classes.specializationRankIndex) ||
    (classes.specializationRankIndex ?? -1) < 0 ||
    (classes.specializationRankIndex ?? 99) >= (classes.ranks?.length ?? 0)
  ) {
    errors.push("classes.specializationRankIndex must identify a rank");
  }

  if (!isFiniteNumber(classes.stageXpMultiplier) || classes.stageXpMultiplier <= 1) {
    errors.push("classes.stageXpMultiplier must be greater than 1");
  }

  validateClassBenefits(classes.stageBenefit, "classes.stageBenefit", errors);
  validateClassBenefits(classes.rankBenefit, "classes.rankBenefit", errors);
  validateClassBenefits(classes.specializationBenefit, "classes.specializationBenefit", errors);

  if (!isRecord(classes.classXp)) {
    errors.push("classes.classXp is required");
  } else {
    const awards = classes.classXp;

    for (const key of ["favoredAbility", "favoredSkill", "signatureAction"] as const) {
      if (!isFiniteNumber(awards[key]) || awards[key] <= 0) {
        errors.push(`classes.classXp.${key} must be positive`);
      }
    }

    if (
      !Array.isArray(awards.rankMultipliers) ||
      awards.rankMultipliers.length !== (classes.ranks?.length ?? 0) ||
      !awards.rankMultipliers.every((multiplier) => isFiniteNumber(multiplier) && multiplier > 0)
    ) {
      errors.push("classes.classXp.rankMultipliers must cover every rank");
    }

    if (
      !Array.isArray(awards.contentTierMultipliers) ||
      awards.contentTierMultipliers.length === 0 ||
      !awards.contentTierMultipliers.every(
        (multiplier) => isFiniteNumber(multiplier) && multiplier > 0,
      )
    ) {
      errors.push("classes.classXp.contentTierMultipliers must be positive");
    }
  }

  if (!isFiniteNumber(classes.signatureSkillBonus) || classes.signatureSkillBonus < 0) {
    errors.push("classes.signatureSkillBonus must be non-negative");
  }

  if (!isRecord(classes.callings)) {
    errors.push("classes.callings is required");
  } else {
    const callings = classes.callings as Record<string, unknown>;

    for (const calling of Object.keys(callings)) {
      if (!(CALLING_IDS as readonly string[]).includes(calling)) {
        errors.push(`classes.callings.${calling} is not a known calling`);
      }
    }

    for (const calling of CALLING_IDS) {
      const entry = callings[calling];

      if (!isRecord(entry)) {
        errors.push(`classes.callings.${calling} is required`);
        continue;
      }

      if (!Number.isInteger(entry.stageXpBase) || (entry.stageXpBase as number) <= 0) {
        errors.push(`classes.callings.${calling}.stageXpBase must be positive`);
      }

      if (!Number.isInteger(entry.creationPool) || (entry.creationPool as number) < 0) {
        errors.push(`classes.callings.${calling}.creationPool must be non-negative`);
      }

      if (!isFiniteNumber(entry.classXpMultiplier) || (entry.classXpMultiplier as number) <= 0) {
        errors.push(`classes.callings.${calling}.classXpMultiplier must be positive`);
      }

      if (!isRecord(entry.baseline)) {
        errors.push(`classes.callings.${calling}.baseline is required`);
        continue;
      }

      let headroom = 0;
      let baselineValid = true;

      for (const ability of ABILITY_IDS) {
        const baseline = entry.baseline[ability];

        if (
          !Number.isInteger(baseline) ||
          (baseline as number) < 1 ||
          (creationCap !== undefined && (baseline as number) > creationCap)
        ) {
          errors.push(`classes.callings.${calling}.baseline.${ability} is invalid`);
          baselineValid = false;
        } else {
          headroom += (creationCap ?? 20) - (baseline as number);
        }
      }

      if (
        baselineValid &&
        Number.isInteger(entry.creationPool) &&
        (entry.creationPool as number) > headroom
      ) {
        errors.push(`classes.callings.${calling}.creationPool exceeds available headroom`);
      }
    }
  }
}

function validateHunger(config: HungerConfig | undefined, errors: string[]): void {
  if (!config) {
    errors.push("hunger config is required");
    return;
  }

  const positive = [
    ["maxSatiety", config.maxSatiety],
    ["hoursToHungry", config.hoursToHungry],
    ["hoursToWeakened", config.hoursToWeakened],
    ["hoursToStarve", config.hoursToStarve],
    ["naturalHealEveryTurns", config.naturalHealEveryTurns],
    ["mealBuffTurns", config.mealBuffTurns],
  ] as const;

  for (const [key, value] of positive) {
    if (!Number.isFinite(value) || value <= 0) {
      errors.push(`hunger.${key} must be positive`);
    }
  }

  if (
    Number.isFinite(config.hoursToWeakened) &&
    Number.isFinite(config.hoursToStarve) &&
    config.hoursToWeakened >= config.hoursToStarve
  ) {
    errors.push("hunger.hoursToWeakened must be less than hunger.hoursToStarve");
  }

  const thresholds = [
    ["satedThreshold", config.satedThreshold],
    ["normalThreshold", config.normalThreshold],
  ] as const;

  let previous = config.maxSatiety + 1;

  for (const [key, value] of thresholds) {
    if (!Number.isFinite(value) || value < 0 || value >= previous) {
      errors.push(`hunger.${key} must descend below the previous threshold and be non-negative`);
    }
    previous = value;
  }

  if (config.startingSatiety < 0 || config.startingSatiety > config.maxSatiety) {
    errors.push("hunger.startingSatiety must be within the satiety range");
  }

  if (!Number.isFinite(config.mealBuffBonus) || config.mealBuffBonus < 0) {
    errors.push("hunger.mealBuffBonus must be non-negative");
  }

  for (const [key, value] of [
    ["famishedMovementPenalty", config.famishedMovementPenalty],
    ["starvingMovementPenalty", config.starvingMovementPenalty],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      errors.push(`hunger.${key} must be non-negative`);
    }
  }
}

function validateCrafting(config: CraftingConfig | undefined, errors: string[]): void {
  if (!config) {
    errors.push("crafting config is required");
    return;
  }

  if (!Number.isFinite(config.fineMargin) || config.fineMargin < 0) {
    errors.push("crafting.fineMargin must be non-negative");
  }

  if (!Number.isFinite(config.masterworkMargin) || config.masterworkMargin < config.fineMargin) {
    errors.push("crafting.masterworkMargin must be at least fineMargin");
  }

  if (!Number.isFinite(config.mishapDamage) || config.mishapDamage < 0) {
    errors.push("crafting.mishapDamage must be non-negative");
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
  const creationCap = config.abilities?.creationCap;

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

  if (!xp || typeof xp !== "object" || !isRecord(xp.quests)) {
    errors.push("xp.quests is required");
  } else {
    for (const band of ["minor", "standard", "major"] as const) {
      if (!Number.isFinite(xp.quests[band]) || xp.quests[band] <= 0) {
        errors.push(`xp.quests.${band} must be positive`);
      }
    }
  }

  if (!isRecord(config.social)) {
    errors.push("social config is required");
  } else {
    for (const key of ["perform", "groom", "persuade", "trade"] as const) {
      if (!Number.isFinite(config.social[key]) || config.social[key] < 0) {
        errors.push(`social.${key} must be non-negative`);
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

  if (!time) {
    errors.push("time config is required");
  } else {
    for (const [key, value] of [
      ["baseActionSeconds", time.baseActionSeconds],
      ["squareFeet", time.squareFeet],
      ["secondsToCrossSquare", time.secondsToCrossSquare],
      ["referenceSpeed", time.referenceSpeed],
      ["diagonalMultiplier", time.diagonalMultiplier],
    ] as const) {
      if (!Number.isFinite(value) || value <= 0) {
        errors.push(`time.${key} must be positive`);
      }
    }

    for (const [key, value] of [
      ["dayStartHour", time.dayStartHour],
      ["nightStartHour", time.nightStartHour],
    ] as const) {
      if (!Number.isInteger(value) || value < 0 || value > 23) {
        errors.push(`time.${key} must be an integer from 0 to 23`);
      }
    }

    if (
      Number.isInteger(time.dayStartHour) &&
      Number.isInteger(time.nightStartHour) &&
      time.dayStartHour >= time.nightStartHour
    ) {
      errors.push("time.dayStartHour must be before time.nightStartHour");
    }
  }

  validateAbilities(config.abilities, errors);
  validateSkills(config.skills, errors);
  validateClasses(config.classes, errors, creationCap);
  validateHunger(config.hunger, errors);
  validateCrafting(config.crafting, errors);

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

export function questXp(band: QuestXpBand): number {
  return ADVANCEMENT.xp.quests[band];
}
