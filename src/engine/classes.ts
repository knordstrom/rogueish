import { ADVANCEMENT } from "../content/advancement";
import type { AbilityId } from "../content/abilities";
import { CALLINGS } from "../content/callings";
import type { CallingId } from "../content/callings";
import type { SkillId } from "../content/skills";
import { skillBonus } from "./skills";
import { maxHpForAbilityScores } from "./abilities";
import type { CharacterState } from "./character";

export type ClassXpSource = "favoredAbility" | "favoredSkill" | "signatureAction";

export interface ClassXpResult {
  character: CharacterState;
  messages: string[];
}

export interface SpecializationResult {
  character: CharacterState;
  messages: string[];
  error?: string;
}

export function currentStageIndex(character: CharacterState): number {
  return (character.classRank - 1) * ADVANCEMENT.classes.stagesPerRank + character.classStage;
}

export function isMaxClassStage(character: CharacterState): boolean {
  return (
    character.classRank >= ADVANCEMENT.classes.ranks.length &&
    character.classStage >= ADVANCEMENT.classes.stagesPerRank
  );
}

export function stageCosts(calling: CallingId): number[] {
  const costs: number[] = [];
  const stages = ADVANCEMENT.classes.ranks.length * ADVANCEMENT.classes.stagesPerRank - 1;
  let cost = ADVANCEMENT.classes.callings[calling]?.stageXpBase ?? 0;

  for (let index = 0; index < stages; index += 1) {
    costs.push(Math.ceil(cost));
    cost = Math.ceil(cost * ADVANCEMENT.classes.stageXpMultiplier);
  }

  return costs;
}

export function nextStageCost(character: CharacterState): number | null {
  if (isMaxClassStage(character)) {
    return null;
  }

  return stageCosts(character.calling)[currentStageIndex(character) - 1] ?? null;
}

export function classRankName(character: CharacterState): string {
  return ADVANCEMENT.classes.ranks[character.classRank - 1] ?? "Novice";
}

export function classHpBonus(character: CharacterState): number {
  const classes = ADVANCEMENT.classes;
  const stageBonus = Math.max(0, currentStageIndex(character) - 1) * classes.stageBenefit.maxHp;
  const rankBonus = Math.max(0, character.classRank - 1) * classes.rankBenefit.maxHp;
  const specializationBonus = character.specialization ? classes.specializationBenefit.maxHp : 0;

  return stageBonus + rankBonus + specializationBonus;
}

export function signatureSkillBonus(character: CharacterState, skillId: SkillId): number {
  const specialization = CALLINGS[character.calling]?.specializations.find(
    (entry) => entry.id === character.specialization,
  );
  const signature = specialization?.signature;

  if (signature?.effect.type === "skillCheck" && signature.effect.skill === skillId) {
    return ADVANCEMENT.classes.signatureSkillBonus;
  }

  return 0;
}

export function effectiveSkillCheckBonus(character: CharacterState, skillId: SkillId): number {
  return skillBonus(character.skills[skillId]) + signatureSkillBonus(character, skillId);
}

export function maxHpForCharacter(character: CharacterState): number {
  return maxHpForAbilityScores(character.level, character.abilities, classHpBonus(character));
}

export function classXpAward(
  character: CharacterState,
  source: ClassXpSource,
  contentTier = 0,
): number {
  const config = ADVANCEMENT.classes;
  const calling = config.callings[character.calling];

  if (!calling) {
    return 0;
  }

  const rankIndex = Math.min(character.classRank - 1, config.classXp.rankMultipliers.length - 1);
  const tierIndex = Math.min(contentTier, config.classXp.contentTierMultipliers.length - 1);
  const weight =
    source === "favoredAbility"
      ? config.classXp.favoredAbility
      : source === "favoredSkill"
        ? config.classXp.favoredSkill
        : config.classXp.signatureAction;

  return Math.max(
    1,
    Math.round(
      weight *
        config.classXp.rankMultipliers[rankIndex]! *
        config.classXp.contentTierMultipliers[tierIndex]! *
        calling.classXpMultiplier,
    ),
  );
}

export function gainClassXp(character: CharacterState, amount: number): ClassXpResult {
  let next = character;
  const remaining = Math.max(0, Math.floor(amount));
  const messages: string[] = [];

  if (remaining <= 0 || isMaxClassStage(next)) {
    return { character: next, messages };
  }

  next = { ...next, classXp: next.classXp + remaining };

  while (!isMaxClassStage(next)) {
    const cost = nextStageCost(next);

    if (cost === null || next.classXp < cost) {
      break;
    }

    next = {
      ...next,
      classXp: next.classXp - cost,
      classStage: next.classStage + 1,
    };

    if (next.classStage > ADVANCEMENT.classes.stagesPerRank) {
      next = {
        ...next,
        classRank: next.classRank + 1,
        classStage: 1,
      };
      messages.push(`You become ${classRankName(next)}.`);
    } else {
      messages.push(`You reach ${classRankName(next)} stage ${next.classStage}.`);
    }

    if (
      next.classRank === ADVANCEMENT.classes.specializationRankIndex + 1 &&
      next.classStage === 1 &&
      next.specialization === null
    ) {
      messages.push("Choose an Adept specialization.");
    }
  }

  if (isMaxClassStage(next)) {
    next = { ...next, classXp: 0 };
  }

  const maxHp = maxHpForCharacter(next);
  const gainedMaxHp = Math.max(0, maxHp - character.maxHp);

  return {
    character: {
      ...next,
      maxHp,
      hp: Math.min(maxHp, character.hp + gainedMaxHp),
    },
    messages,
  };
}

export function awardFavoredAbilityClassXp(
  character: CharacterState,
  ability: AbilityId,
): ClassXpResult {
  if (!CALLINGS[character.calling].favoredAbilities.includes(ability)) {
    return { character, messages: [] };
  }

  return gainClassXp(character, classXpAward(character, "favoredAbility"));
}

export function awardFavoredSkillClassXp(character: CharacterState, skill: SkillId): ClassXpResult {
  if (!CALLINGS[character.calling].favoredSkills.includes(skill)) {
    return { character, messages: [] };
  }

  return gainClassXp(character, classXpAward(character, "favoredSkill"));
}

export function awardSignatureClassXp(character: CharacterState, contentTier = 0): ClassXpResult {
  return gainClassXp(character, classXpAward(character, "signatureAction", contentTier));
}

export function chooseSpecialization(
  character: CharacterState,
  specializationId: string,
): SpecializationResult {
  const calling = CALLINGS[character.calling];

  if (!calling) {
    return { character, messages: [], error: "This calling has no specializations." };
  }

  if (character.specialization !== null) {
    return { character, messages: [], error: "A specialization has already been chosen." };
  }

  if (character.classRank < ADVANCEMENT.classes.specializationRankIndex + 1) {
    return { character, messages: [], error: "Specializations are chosen at Adept." };
  }

  const specialization = calling.specializations.find((entry) => entry.id === specializationId);

  if (!specialization) {
    return { character, messages: [], error: "That specialization is not available." };
  }

  const next = { ...character, specialization: specialization.id };
  const maxHp = maxHpForCharacter(next);
  const gainedMaxHp = Math.max(0, maxHp - character.maxHp);

  return {
    character: {
      ...next,
      maxHp,
      hp: Math.min(maxHp, character.hp + gainedMaxHp),
    },
    messages: [`You choose the ${specialization.name} specialization.`],
  };
}
