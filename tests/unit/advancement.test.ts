import { describe, expect, it } from "vitest";
import { ABILITY_IDS } from "../../src/content/abilities";
import { CALLING_IDS } from "../../src/content/callings";
import {
  ADVANCEMENT,
  ADVANCEMENT_VERSION,
  killXp,
  levelForXp,
  maxHpForLevel,
  nextLevelThreshold,
  thresholdForLevel,
  validateAdvancementConfig,
} from "../../src/content/advancement";
import {
  advanceClock,
  appendLog,
  createCharacter,
  createClock,
  gainExperience,
  nextDayClock,
} from "../../src/engine/character";

describe("advancement configuration", () => {
  it("is valid, covers every level, and exposes the level curve", () => {
    expect(validateAdvancementConfig(ADVANCEMENT)).toEqual([]);
    expect(ADVANCEMENT_VERSION).toBe(6);

    const { startingLevel, maxLevel, levelThresholds } = ADVANCEMENT.character;
    expect(levelThresholds).toHaveLength(maxLevel - startingLevel + 1);
    expect(levelThresholds[0]).toBe(0);

    for (let index = 1; index < levelThresholds.length; index += 1) {
      expect(levelThresholds[index]!).toBeGreaterThan(levelThresholds[index - 1]!);
    }

    for (let index = 0; index < levelThresholds.length; index += 1) {
      const level = startingLevel + index;
      expect(levelForXp(levelThresholds[index]!)).toBe(level);
      expect(thresholdForLevel(level)).toBe(levelThresholds[index]);
    }

    expect(levelForXp(-1)).toBe(1);
    expect(levelForXp(1_000_000)).toBe(maxLevel);
    expect(nextLevelThreshold(1)).toBe(levelThresholds[1]);
    expect(nextLevelThreshold(maxLevel)).toBeNull();
    expect(maxHpForLevel(1)).toBe(20);
    expect(maxHpForLevel(2)).toBe(25);
    expect(maxHpForLevel(20)).toBe(115);
    expect(thresholdForLevel(50)).toBe(levelThresholds[levelThresholds.length - 1]);
    expect(killXp("vermin")).toBe(ADVANCEMENT.xp.kills.vermin);
    expect(killXp("horror")).toBe(ADVANCEMENT.xp.kills.horror);
  });

  it("declares the I7 ability, check, challenge, and soft-cap invariants", () => {
    const abilities = ADVANCEMENT.abilities;
    expect(Object.keys(abilities.baseline).sort()).toEqual([...ABILITY_IDS].sort());
    expect(abilities.creationCap).toBe(20);
    expect(abilities.upgradeCap).toBeNull();
    expect(abilities.training.practicePerPoint).toBeGreaterThan(0);
    expect(abilities.training.maxPracticePerAction).toBeGreaterThan(0);
    expect(abilities.check.modifierDivisor).toBeGreaterThan(0);
    expect(abilities.check.dcBase).toBeGreaterThan(0);
    expect(abilities.derived.softCap).toBeGreaterThan(0);
    expect(abilities.derived.postSoftCapFactor).toBeGreaterThanOrEqual(0);
    expect(abilities.derived.postSoftCapFactor).toBeLessThanOrEqual(1);
    expect(abilities.derived.movement.stepsPerPoint).toBeGreaterThan(0);
    expect(abilities.encumbrance.challengeOffset).toBeGreaterThanOrEqual(0);
    expect(abilities.challenges.monster.hpDivisor).toBeGreaterThan(0);
    expect(abilities.challenges.explore.perDepth).toBeGreaterThanOrEqual(0);

    for (const ability of ABILITY_IDS) {
      expect(abilities.baseline[ability]).toBeGreaterThanOrEqual(1);
      expect(abilities.baseline[ability]).toBeLessThanOrEqual(abilities.creationCap);
    }
  });

  it("declares the I8 skill and class invariants", () => {
    const skills = ADVANCEMENT.skills;
    expect(skills.maxLevel).toBe(10);
    expect(skills.levelCosts).toHaveLength(skills.maxLevel - 1);
    expect(skills.tierLevels).toEqual([2, 4, 6, 8, 10]);
    expect(skills.bonusPerLevel).toBeGreaterThan(0);
    expect(skills.nodeCheckBonuses).toHaveLength(5);
    expect(skills.training.maxPracticePerAction).toBeGreaterThan(0);

    const classes = ADVANCEMENT.classes;
    expect(classes.stagesPerRank).toBe(5);
    expect(classes.ranks).toEqual(["Novice", "Initiate", "Adept", "Master", "Grandmaster"]);
    expect(classes.specializationRankIndex).toBe(2);
    expect(classes.stageXpMultiplier).toBe(1.5);
    expect(classes.stageBenefit.maxHp).toBeGreaterThanOrEqual(0);
    expect(classes.rankBenefit.maxHp).toBeGreaterThanOrEqual(0);
    expect(classes.specializationBenefit.maxHp).toBeGreaterThanOrEqual(0);
    expect(classes.classXp.rankMultipliers).toHaveLength(5);
    expect(classes.classXp.contentTierMultipliers.length).toBeGreaterThan(0);
    expect(classes.signatureSkillBonus).toBeGreaterThan(0);
    expect(ADVANCEMENT.xp.quests.minor).toBeGreaterThan(0);
    expect(ADVANCEMENT.xp.quests.standard).toBeGreaterThan(0);
    expect(ADVANCEMENT.xp.quests.major).toBeGreaterThan(0);
    expect(ADVANCEMENT.social.perform).toBeGreaterThanOrEqual(0);
    expect(ADVANCEMENT.social.groom).toBeGreaterThanOrEqual(0);
    expect(ADVANCEMENT.social.persuade).toBeGreaterThanOrEqual(0);
    expect(ADVANCEMENT.social.trade).toBeGreaterThanOrEqual(0);
    expect(ADVANCEMENT.time.baseActionSeconds).toBe(10);
    expect(ADVANCEMENT.time.squareFeet).toBe(10);
    expect(ADVANCEMENT.time.secondsToCrossSquare).toBe(10);
    expect(ADVANCEMENT.time.referenceSpeed).toBe(10);
    expect(ADVANCEMENT.time.diagonalMultiplier).toBe(1.4);
    expect(ADVANCEMENT.time.dayStartHour).toBe(6);
    expect(ADVANCEMENT.time.nightStartHour).toBe(18);
    expect(ADVANCEMENT.hunger.maxSatiety).toBeGreaterThan(0);
    expect(ADVANCEMENT.hunger.hoursToHungry).toBe(3);
    expect(ADVANCEMENT.hunger.hoursToWeakened).toBe(24);
    expect(ADVANCEMENT.hunger.hoursToStarve).toBe(72);
    expect(ADVANCEMENT.hunger.mealBuffTurns).toBeGreaterThan(0);
    expect(ADVANCEMENT.hunger.mealBuffBonus).toBeGreaterThanOrEqual(0);
    expect(ADVANCEMENT.crafting.masterworkMargin).toBeGreaterThanOrEqual(
      ADVANCEMENT.crafting.fineMargin,
    );
    expect(ADVANCEMENT.crafting.mishapDamage).toBeGreaterThanOrEqual(0);

    expect(Object.keys(classes.callings).sort()).toEqual([...CALLING_IDS].sort());

    for (const calling of CALLING_IDS) {
      const config = classes.callings[calling]!;
      let headroom = 0;

      for (const ability of ABILITY_IDS) {
        const baseline = config.baseline[ability];
        expect(baseline).toBeGreaterThanOrEqual(1);
        expect(baseline).toBeLessThanOrEqual(ADVANCEMENT.abilities.creationCap);
        headroom += ADVANCEMENT.abilities.creationCap - baseline;
      }

      expect(config.creationPool).toBeGreaterThanOrEqual(0);
      expect(config.creationPool).toBeLessThanOrEqual(headroom);
      expect(config.stageXpBase).toBeGreaterThan(0);
      expect(config.classXpMultiplier).toBeGreaterThan(0);
    }
  });

  it("rejects malformed configuration fields", () => {
    expect(validateAdvancementConfig(null)).toEqual(["advancement config must be an object"]);
    expect(validateAdvancementConfig([])).toEqual(["advancement config must be an object"]);

    const base = JSON.parse(JSON.stringify(ADVANCEMENT)) as typeof ADVANCEMENT;
    const invalid: unknown[] = [
      { ...base, version: 0 },
      { ...base, character: undefined },
      { ...base, character: { ...base.character, startingLevel: 0 } },
      { ...base, character: { ...base.character, maxLevel: 0 } },
      { ...base, character: { ...base.character, startingInsight: -1 } },
      { ...base, character: { ...base.character, insightPerLevel: -1 } },
      { ...base, character: { ...base.character, baseHp: 0 } },
      { ...base, character: { ...base.character, hpPerLevel: -1 } },
      { ...base, character: { ...base.character, levelThresholds: "nope" } },
      { ...base, character: { ...base.character, levelThresholds: [0, 100] } },
      {
        ...base,
        character: {
          ...base.character,
          levelThresholds: [0, 0, ...base.character.levelThresholds.slice(2)],
        },
      },
      { ...base, xp: undefined },
      { ...base, xp: { kills: { ...base.xp.kills, vermin: 0 } } },
      { ...base, combat: undefined },
      { ...base, combat: { ...base.combat, baseAttackBonus: Number.NaN } },
      { ...base, combat: { ...base.combat, baseDefense: 0 } },
      { ...base, combat: { ...base.combat, unarmedDamage: 0 } },
      { ...base, combat: { ...base.combat, fineDamageBonus: -1 } },
      { ...base, combat: { ...base.combat, masterworkDamageBonus: -1 } },
      { ...base, combat: { ...base.combat, fleeThreshold: 2 } },
      { ...base, time: undefined },
      { ...base, time: { ...base.time, baseActionSeconds: 0 } },
      { ...base, time: { ...base.time, secondsToCrossSquare: 0 } },
      { ...base, time: { ...base.time, referenceSpeed: 0 } },
      { ...base, time: { ...base.time, diagonalMultiplier: 0 } },
      { ...base, time: { ...base.time, dayStartHour: 18, nightStartHour: 18 } },
      { ...base, time: { ...base.time, nightStartHour: 24 } },
      { ...base, abilities: undefined },
      {
        ...base,
        abilities: { ...base.abilities, baseline: { ...base.abilities.baseline, strength: 0 } },
      },
      {
        ...base,
        abilities: { ...base.abilities, baseline: { ...base.abilities.baseline, strength: 21 } },
      },
      { ...base, abilities: { ...base.abilities, creationCap: 0 } },
      { ...base, abilities: { ...base.abilities, creationCap: 21 } },
      { ...base, abilities: { ...base.abilities, upgradeCap: 20 } },
      {
        ...base,
        abilities: {
          ...base.abilities,
          training: { ...base.abilities.training, practicePerPoint: 0 },
        },
      },
      {
        ...base,
        abilities: { ...base.abilities, check: { ...base.abilities.check, modifierDivisor: 0 } },
      },
      {
        ...base,
        abilities: { ...base.abilities, check: { ...base.abilities.check, criticalSuccess: 21 } },
      },
      {
        ...base,
        abilities: { ...base.abilities, derived: { ...base.abilities.derived, softCap: 0 } },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          derived: { ...base.abilities.derived, postSoftCapFactor: 2 },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          derived: {
            ...base.abilities.derived,
            movement: { ...base.abilities.derived.movement, stepsPerPoint: 0 },
          },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          derived: {
            ...base.abilities.derived,
            social: { abilities: [] },
          },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          encumbrance: { ...base.abilities.encumbrance, challengeOffset: -1 },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          challenges: {
            ...base.abilities.challenges,
            monster: { hpDivisor: 0, attackBonusMultiplier: 1 },
          },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          challenges: { ...base.abilities.challenges, study: { desk: 0, books: 1 } },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          challenges: { ...base.abilities.challenges, climb: { fence: 1, ledge: 2 } },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          challenges: { ...base.abilities.challenges, sprint: {} },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          challenges: { ...base.abilities.challenges, eat: { field_ration: 1 } },
        },
      },
      {
        ...base,
        abilities: {
          ...base.abilities,
          challenges: { ...base.abilities.challenges, explore: { perDepth: -1 } },
        },
      },
      { ...base, skills: undefined },
      { ...base, skills: { ...base.skills, maxLevel: 0 } },
      { ...base, skills: { ...base.skills, levelCosts: [20] } },
      { ...base, skills: { ...base.skills, tierLevels: [2, 4, 6, 8] } },
      { ...base, skills: { ...base.skills, tierLevels: [2, 4, 6, 8, 6] } },
      { ...base, skills: { ...base.skills, bonusPerLevel: -1 } },
      { ...base, skills: { ...base.skills, bonusPerLevel: 0 } },
      { ...base, skills: { ...base.skills, nodeCheckBonuses: [1, 1, 1, 1] } },
      {
        ...base,
        skills: {
          ...base.skills,
          training: { ...base.skills.training, practicePerPoint: 0 },
        },
      },
      { ...base, classes: undefined },
      { ...base, classes: { ...base.classes, stagesPerRank: 4 } },
      { ...base, classes: { ...base.classes, ranks: ["Novice"] } },
      { ...base, classes: { ...base.classes, specializationRankIndex: 5 } },
      { ...base, classes: { ...base.classes, stageXpMultiplier: 1 } },
      {
        ...base,
        classes: {
          ...base.classes,
          stageBenefit: { maxHp: -1 },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          classXp: { ...base.classes.classXp, favoredSkill: 0 },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          classXp: { ...base.classes.classXp, rankMultipliers: [1, 1, 1, 1] },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          classXp: { ...base.classes.classXp, contentTierMultipliers: [] },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          callings: {
            ...base.classes.callings,
            unknown: base.classes.callings.tinkerer!,
          },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          callings: {
            ...base.classes.callings,
            tinkerer: { ...base.classes.callings.tinkerer!, stageXpBase: 0 },
          },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          callings: {
            ...base.classes.callings,
            tinkerer: { ...base.classes.callings.tinkerer!, creationPool: -1 },
          },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          callings: {
            ...base.classes.callings,
            tinkerer: { ...base.classes.callings.tinkerer!, creationPool: 1000 },
          },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          callings: {
            ...base.classes.callings,
            tinkerer: {
              ...base.classes.callings.tinkerer!,
              baseline: { ...base.classes.callings.tinkerer!.baseline, strength: 0 },
            },
          },
        },
      },
      {
        ...base,
        classes: {
          ...base.classes,
          callings: {
            ...base.classes.callings,
            tinkerer: { ...base.classes.callings.tinkerer!, classXpMultiplier: 0 },
          },
        },
      },
      {
        ...base,
        classes: { ...base.classes, signatureSkillBonus: -1 },
      },
      { ...base, social: undefined },
      { ...base, social: { ...base.social, perform: -1 } },
      { ...base, xp: { ...base.xp, quests: undefined } },
      {
        ...base,
        xp: { ...base.xp, quests: { ...base.xp.quests, minor: 0 } },
      },
    ];

    invalid.push(
      { ...base, hunger: undefined },
      { ...base, hunger: { ...base.hunger, maxSatiety: 0 } },
      { ...base, hunger: { ...base.hunger, satedThreshold: 200 } },
      { ...base, hunger: { ...base.hunger, startingSatiety: 200 } },
      { ...base, hunger: { ...base.hunger, hoursToHungry: 0 } },
      { ...base, hunger: { ...base.hunger, hoursToWeakened: 72, hoursToStarve: 72 } },
      { ...base, hunger: { ...base.hunger, famishedMovementPenalty: -1 } },
      { ...base, hunger: { ...base.hunger, mealBuffTurns: 0 } },
      { ...base, hunger: { ...base.hunger, mealBuffBonus: -1 } },
      { ...base, crafting: undefined },
      { ...base, crafting: { ...base.crafting, fineMargin: -1 } },
      { ...base, crafting: { ...base.crafting, masterworkMargin: 0 } },
      { ...base, crafting: { ...base.crafting, mishapDamage: -1 } },
    );

    for (const config of invalid) {
      expect(validateAdvancementConfig(config).length).toBeGreaterThan(0);
    }
  });
});

describe("character and clock progression", () => {
  it("starts at level one and grants HP and insight at configured thresholds", () => {
    const initial = createCharacter();
    expect(initial).toMatchObject({
      level: 1,
      xp: 0,
      hp: 20,
      maxHp: 20,
      insight: 1,
      kills: 0,
    });

    const unchanged = gainExperience(initial, 0);
    expect(unchanged.character).toEqual(initial);
    expect(unchanged.messages).toEqual([]);

    const levelTwo = gainExperience(initial, 100);
    expect(levelTwo.character).toMatchObject({
      level: 2,
      xp: 100,
      hp: 25,
      maxHp: 25,
      insight: 2,
    });
    expect(levelTwo.messages).toHaveLength(1);

    const levelThree = gainExperience(initial, 300);
    expect(levelThree.character).toMatchObject({
      level: 3,
      xp: 300,
      hp: 30,
      maxHp: 30,
      insight: 3,
    });
    expect(levelThree.messages).toHaveLength(2);
  });

  it("advances the clock by elapsed time, rolls days at midnight, and bounds the log", () => {
    const start = Date.UTC(2026, 0, 1, 8, 0, 0) / 1000;
    const clock = createClock(start);

    expect(clock).toEqual({ day: 1, timestamp: start });
    expect(advanceClock(clock, 60)).toEqual({ day: 1, timestamp: start + 60 });
    expect(advanceClock(clock, 16 * 3600)).toEqual({ day: 2, timestamp: start + 16 * 3600 });
    expect(nextDayClock({ day: 3, timestamp: start })).toEqual({
      day: 4,
      timestamp: start + 86400,
    });

    let log: ReturnType<typeof appendLog> = [];
    for (let turn = 0; turn < 250; turn += 1) {
      log = appendLog(log, { turn, message: `entry ${turn}`, tone: "info" });
    }

    expect(log).toHaveLength(200);
    expect(log[0]?.message).toBe("entry 50");
  });
});
