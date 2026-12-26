import { describe, expect, it } from "vitest";
import { ADVANCEMENT } from "../../src/content/advancement";
import { SKILLS, SKILL_IDS, validateSkillTrees } from "../../src/content/skills";
import type { SkillNode } from "../../src/content/skills";
import type { SkillState } from "../../src/engine/skills";
import {
  canChooseSkillNode,
  createSkillStates,
  insightPickNodes,
  nextSkillLevelCost,
  pickedSkillNodes,
  practiceForSkillChallenge,
  regularPickTiers,
  selectSkillNode,
  skillBonus,
  skillChallengeForLevel,
  trainSkill,
} from "../../src/engine/skills";

function atLevel(
  level: number,
  regular: Record<string, string> = {},
  insight: string[] = [],
): SkillState {
  return { level, practice: 0, picks: { regular, insight } };
}

function meleeNode(tier: number, branch: "a" | "b"): SkillNode {
  return SKILLS.melee.tree.find((node) => node.id === `melee-t${tier}${branch}`)!;
}

describe("skill progression", () => {
  it("levels from practice, reports tier openings, and caps at level ten", () => {
    const firstCost = ADVANCEMENT.skills.levelCosts[0]!;
    const partial = trainSkill(atLevel(1), "melee", firstCost - 1);

    expect(partial.skill.level).toBe(1);
    expect(partial.skill.practice).toBe(firstCost - 1);
    expect(partial.messages).toEqual([]);

    const leveled = trainSkill(atLevel(1), "melee", firstCost);

    expect(leveled.skill).toMatchObject({ level: 2, practice: 0 });
    expect(leveled.messages).toContain("Your Melee skill reaches level 2.");
    expect(leveled.messages).toContain("Tier 1 is open.");

    const maxed = trainSkill(atLevel(1), "melee", Number.MAX_SAFE_INTEGER);

    expect(maxed.skill.level).toBe(ADVANCEMENT.skills.maxLevel);
    expect(nextSkillLevelCost(maxed.skill)).toBeNull();
    expect(
      maxed.messages.filter((message) => message.includes("skill reaches level")),
    ).toHaveLength(ADVANCEMENT.skills.maxLevel - 1);
  });

  it("uses the configured challenge curve and practice clamp", () => {
    expect(skillChallengeForLevel(1)).toBe(ADVANCEMENT.skills.training.challengeBase);
    expect(skillChallengeForLevel(4)).toBe(
      ADVANCEMENT.skills.training.challengeBase + 3 * ADVANCEMENT.skills.training.challengePerLevel,
    );
    expect(practiceForSkillChallenge(1, 12)).toBe(12);
    expect(practiceForSkillChallenge(1, 5)).toBe(0);
    expect(practiceForSkillChallenge(1, ADVANCEMENT.skills.training.challengeBase + 100)).toBe(
      ADVANCEMENT.skills.training.maxPracticePerAction,
    );
    expect(practiceForSkillChallenge(10, 10)).toBe(0);
  });

  it("gives every skill level a larger numeric check bonus", () => {
    const levelOne = skillBonus(atLevel(1));
    const levelTwo = skillBonus(atLevel(2));

    expect(levelOne).toBe(0);
    expect(levelTwo).toBe(ADVANCEMENT.skills.bonusPerLevel);
    expect(skillBonus(atLevel(ADVANCEMENT.skills.maxLevel))).toBe(
      (ADVANCEMENT.skills.maxLevel - 1) * ADVANCEMENT.skills.bonusPerLevel,
    );
  });
});

describe("skill trees and insight picks", () => {
  it("opens one regular pick per tier and makes picks permanent", () => {
    const state = atLevel(2);

    expect(regularPickTiers(state)).toEqual([1]);
    const chosen = selectSkillNode(state, "melee", "melee-t1a", "regular", 0);

    expect(chosen).not.toBeNull();
    expect(chosen?.insightSpent).toBe(0);
    expect(chosen?.skill.picks.regular["1"]).toBe("melee-t1a");
    expect(regularPickTiers(chosen!.skill)).toEqual([]);
    expect(selectSkillNode(chosen!.skill, "melee", "melee-t1b", "regular", 0)).toBeNull();
    expect(canChooseSkillNode(chosen!.skill, "melee", "melee-t1a", "regular", 0)).toBe(false);
  });

  it("requires prerequisites and prevents picking a node twice", () => {
    const state = atLevel(4);

    expect(canChooseSkillNode(state, "melee", "melee-t2a", "regular", 0)).toBe(false);
    const tierOne = selectSkillNode(state, "melee", "melee-t1a", "regular", 0)!.skill;

    expect(canChooseSkillNode(tierOne, "melee", "melee-t2a", "regular", 0)).toBe(true);
    const tierTwo = selectSkillNode(tierOne, "melee", "melee-t2a", "regular", 0)!.skill;

    expect(pickedSkillNodes(tierTwo)).toEqual(["melee-t1a", "melee-t2a"]);
    expect(canChooseSkillNode(tierTwo, "melee", "melee-t2a", "regular", 0)).toBe(false);
  });

  it("buys an insight pick only in an open, non-exclusive tier without replacing the regular pick", () => {
    const noPick = atLevel(2);
    expect(canChooseSkillNode(noPick, "melee", "melee-t1a", "insight", 0)).toBe(false);
    expect(canChooseSkillNode(noPick, "melee", "melee-t2a", "insight", 1)).toBe(false);
    expect(canChooseSkillNode(noPick, "melee", "melee-t1a", "insight", 1)).toBe(true);

    const insightFirst = selectSkillNode(noPick, "melee", "melee-t1a", "insight", 1)!.skill;
    expect(insightFirst.picks.insight).toEqual(["melee-t1a"]);
    expect(regularPickTiers(insightFirst)).toEqual([1]);
    expect(canChooseSkillNode(insightFirst, "melee", "melee-t1b", "insight", 1)).toBe(false);
    expect(canChooseSkillNode(insightFirst, "melee", "melee-t1b", "regular", 0)).toBe(true);

    const tierOne = selectSkillNode(noPick, "melee", "melee-t1a", "regular", 0)!.skill;

    expect(canChooseSkillNode(tierOne, "melee", "melee-t1b", "insight", 0)).toBe(false);
    expect(canChooseSkillNode(tierOne, "melee", "melee-t1b", "insight", 1)).toBe(true);
    expect(insightPickNodes(tierOne, "melee", 1)).toEqual([meleeNode(1, "b")]);

    const extra = selectSkillNode(tierOne, "melee", "melee-t1b", "insight", 1);
    expect(extra?.insightSpent).toBe(1);
    expect(extra?.skill.picks.insight).toEqual(["melee-t1b"]);
    expect(skillBonus(extra!.skill)).toBe(
      ADVANCEMENT.skills.bonusPerLevel + ADVANCEMENT.skills.nodeCheckBonuses[0]! * 2,
    );
  });

  it("cannot use insight to reopen an exclusive tier", () => {
    const state = atLevel(6, { "1": "melee-t1a", "2": "melee-t2a" });
    const chosen = selectSkillNode(state, "melee", "melee-t3a", "regular", 0)!.skill;

    expect(canChooseSkillNode(chosen, "melee", "melee-t3b", "regular", 0)).toBe(false);
    expect(canChooseSkillNode(chosen, "melee", "melee-t3b", "insight", 1)).toBe(false);
    expect(selectSkillNode(chosen, "melee", "melee-t3b", "insight", 1)).toBeNull();
  });

  it("reports the tree bonus and has all fifteen data-driven trees", () => {
    expect(SKILL_IDS).toHaveLength(15);
    expect(SKILL_IDS.every((skillId) => SKILLS[skillId].tree.length === 10)).toBe(true);
    expect(SKILL_IDS.filter((skillId) => SKILLS[skillId].category === "crafting")).toHaveLength(6);
    expect(Object.keys(createSkillStates())).toHaveLength(15);
    expect(validateSkillTrees()).toEqual([]);
  });

  it("detects missing prerequisites and dead ends in a malformed tree", () => {
    const broken = {
      ...SKILLS,
      melee: {
        ...SKILLS.melee,
        tree: SKILLS.melee.tree.map((node) => ({
          ...node,
          prerequisites: [...node.prerequisites],
        })),
      },
    };
    const tierTwo = broken.melee.tree.find((node) => node.id === "melee-t2a")!;
    tierTwo.prerequisites = [];

    const errors = validateSkillTrees(broken);

    expect(errors.some((error) => error.includes("needs a prerequisite"))).toBe(true);
    expect(errors.some((error) => error.includes("dead end"))).toBe(true);

    const cyclic = {
      ...SKILLS,
      melee: {
        ...SKILLS.melee,
        tree: SKILLS.melee.tree.map((node) => ({
          ...node,
          prerequisites: [...node.prerequisites],
        })),
      },
    };
    const tierOne = cyclic.melee.tree.find((node) => node.id === "melee-t1a")!;
    tierOne.prerequisites = ["melee-t2a"];

    expect(validateSkillTrees(cyclic).some((error) => error.includes("cycle"))).toBe(true);
  });
});
