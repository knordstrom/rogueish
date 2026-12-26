import { ADVANCEMENT } from "../content/advancement";
import { getSkillInfo, getSkillNode, SKILL_IDS } from "../content/skills";
import type { SkillId, SkillInfo, SkillNode } from "../content/skills";

export interface SkillTreePicks {
  regular: Record<string, string>;
  insight: string[];
}

export interface SkillState {
  level: number;
  practice: number;
  picks: SkillTreePicks;
}

export type SkillStates = Record<SkillId, SkillState>;

export interface SkillTrainingResult {
  skill: SkillState;
  messages: string[];
}

export function createSkillState(): SkillState {
  return {
    level: 1,
    practice: 0,
    picks: { regular: {}, insight: [] },
  };
}

export function createSkillStates(): SkillStates {
  return Object.fromEntries(SKILL_IDS.map((skill) => [skill, createSkillState()])) as SkillStates;
}

export function skillChallengeForLevel(level: number): number {
  const training = ADVANCEMENT.skills.training;
  return training.challengeBase + Math.max(0, level - 1) * training.challengePerLevel;
}

export function nextSkillLevelCost(skill: SkillState): number | null {
  if (skill.level >= ADVANCEMENT.skills.maxLevel) {
    return null;
  }

  return ADVANCEMENT.skills.levelCosts[skill.level - 1] ?? null;
}

export function practiceForSkillChallenge(level: number, challenge: number): number {
  const training = ADVANCEMENT.skills.training;
  const margin = challenge - skillChallengeForLevel(level) + training.challengeWindow;

  if (margin <= 0) {
    return 0;
  }

  return Math.min(training.maxPracticePerAction, Math.round(margin * training.practicePerPoint));
}

export function trainSkill(
  skill: SkillState,
  skillId: SkillId,
  amount: number,
): SkillTrainingResult {
  const info = getSkillInfo(skillId);
  let level = skill.level;
  let practice = skill.practice;
  let remaining = Math.max(0, amount);
  const messages: string[] = [];
  const startingLevel = level;

  while (remaining > 0 && level < ADVANCEMENT.skills.maxLevel) {
    const cost = nextSkillLevelCost({ ...skill, level, practice });

    if (cost === null) {
      break;
    }

    const needed = cost - practice;

    if (remaining < needed) {
      practice += remaining;
      break;
    }

    remaining -= needed;
    level += 1;
    practice = 0;
    messages.push(`Your ${info?.name ?? skillId} skill reaches level ${level}.`);
  }

  if (level === skill.level && practice === skill.practice) {
    return { skill, messages };
  }

  const openedTiers = ADVANCEMENT.skills.tierLevels.filter(
    (tierLevel) => tierLevel > startingLevel && tierLevel <= level,
  );

  for (const tier of openedTiers) {
    messages.push(`Tier ${ADVANCEMENT.skills.tierLevels.indexOf(tier) + 1} is open.`);
  }

  return {
    skill: {
      ...skill,
      level,
      practice,
    },
    messages,
  };
}

export function isSkillTierOpen(skill: SkillState, tier: number): boolean {
  const threshold = ADVANCEMENT.skills.tierLevels[tier - 1];
  return threshold !== undefined && skill.level >= threshold;
}

export function pickedSkillNodes(skill: SkillState): string[] {
  return [...Object.values(skill.picks.regular), ...skill.picks.insight];
}

function nodeContribution(node: SkillNode): number {
  if (node.effect === "skillCheck") {
    return ADVANCEMENT.skills.nodeCheckBonuses[node.tier - 1] ?? 0;
  }

  return 0;
}

export function skillBonus(skill: SkillState): number {
  const levelBonus = Math.max(0, skill.level - 1) * ADVANCEMENT.skills.bonusPerLevel;
  const nodeBonus = pickedSkillNodes(skill).reduce((sum, nodeId) => {
    const node = getSkillNode(nodeId);
    return sum + (node && node.skill ? nodeContribution(node) : 0);
  }, 0);

  return levelBonus + nodeBonus;
}

function hasPrerequisites(skill: SkillState, node: SkillNode): boolean {
  const picked = new Set(pickedSkillNodes(skill));
  return node.prerequisites.every((prerequisite) => picked.has(prerequisite));
}

function tierExclusive(info: SkillInfo, tier: number): boolean {
  return info.exclusiveTiers.includes(tier);
}

export function canChooseSkillNode(
  skill: SkillState,
  skillId: SkillId,
  nodeId: string,
  mode: "regular" | "insight",
  insightTokens: number,
): boolean {
  const info = getSkillInfo(skillId);
  const node = getSkillNode(nodeId);

  if (!info || !node || node.skill !== skillId || node.tier > info.tree.length / 2) {
    return false;
  }

  if (!isSkillTierOpen(skill, node.tier)) {
    return false;
  }

  if (pickedSkillNodes(skill).includes(node.id)) {
    return false;
  }

  if (!hasPrerequisites(skill, node)) {
    return false;
  }

  const tierKey = String(node.tier);
  const regularPick = skill.picks.regular[tierKey];
  const tierPicks = pickedSkillNodes(skill).filter((pickedId) => {
    const pickedNode = getSkillNode(pickedId);
    return pickedNode?.tier === node.tier;
  });

  if (mode === "regular") {
    if (regularPick !== undefined) {
      return false;
    }

    if (tierExclusive(info, node.tier) && tierPicks.length > 0) {
      return false;
    }

    return true;
  }

  if (insightTokens < 1 || tierExclusive(info, node.tier)) {
    return false;
  }

  // Never let insight spend the last unpicked node before the tier's regular pick.
  if (regularPick === undefined && tierPicks.length >= 1) {
    return false;
  }

  return true;
}

export interface SkillNodeChoice {
  skill: SkillState;
  insightSpent: number;
  messages: string[];
}

export function selectSkillNode(
  skill: SkillState,
  skillId: SkillId,
  nodeId: string,
  mode: "regular" | "insight",
  insightTokens: number,
): SkillNodeChoice | null {
  if (!canChooseSkillNode(skill, skillId, nodeId, mode, insightTokens)) {
    return null;
  }

  const node = getSkillNode(nodeId)!;
  const tierKey = String(node.tier);
  const picks = {
    regular: { ...skill.picks.regular },
    insight: [...skill.picks.insight],
  };
  let insightSpent = 0;

  if (mode === "regular") {
    picks.regular[tierKey] = node.id;
  } else {
    picks.insight.push(node.id);
    insightSpent = 1;
  }

  return {
    skill: { ...skill, picks },
    insightSpent,
    messages: [`You choose ${node.name}.`],
  };
}

export function regularPickTiers(skill: SkillState): number[] {
  return ADVANCEMENT.skills.tierLevels
    .map((_, index) => index + 1)
    .filter(
      (tier) => isSkillTierOpen(skill, tier) && skill.picks.regular[String(tier)] === undefined,
    );
}

export function insightPickNodes(
  skill: SkillState,
  skillId: SkillId,
  insightTokens: number,
): SkillNode[] {
  const info = getSkillInfo(skillId);
  if (!info) {
    return [];
  }

  return info.tree.filter((node) =>
    canChooseSkillNode(skill, skillId, node.id, "insight", insightTokens),
  );
}
