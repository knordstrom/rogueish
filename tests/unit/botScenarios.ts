import { ADVANCEMENT, thresholdForLevel } from "../../src/content/advancement";
import { CALLINGS, CALLING_IDS } from "../../src/content/callings";
import type { CallingId } from "../../src/content/callings";
import { spawnBandForDepth, spawnMonsters } from "../../src/content/monsters";
import type { SpawnedMonster } from "../../src/content/monsters";
import type { AbilityId } from "../../src/content/abilities";
import { nextPracticeCost } from "../../src/engine/abilities";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import type { CaveLevelSpec } from "../../src/engine/cave";
import { createCharacter, gainExperience, trainCharacterAbility } from "../../src/engine/character";
import type { CharacterState } from "../../src/engine/character";
import { chooseSpecialization, gainClassXp, stageCosts } from "../../src/engine/classes";
import { dispatch } from "../../src/engine/commands";
import type { CharacterCreationInput } from "../../src/engine/creation";
import { autoSpendRemaining, creationStartValues } from "../../src/engine/creation";
import { computeFov } from "../../src/engine/fov";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { addStack, createGroundItems, lightRadiusOf } from "../../src/engine/items";
import type { ItemStack } from "../../src/engine/items";
import { isSkillTierOpen, nextSkillLevelCost, trainSkill } from "../../src/engine/skills";
import type { SkillState } from "../../src/engine/skills";
import type { SkillId } from "../../src/content/skills";
import { isWalkable } from "../../src/engine/tiles";
import type { Position } from "../../src/engine/tiles";
import type { AreaMap } from "../../src/engine/world";

export interface BotActProfile {
  act: number;
  title: string;
  areaId: string;
  depth: number;
  band: string;
  level: number;
  classRank: number;
  classStage: number;
  meleeLevel: number;
  defenseLevel: number;
  combatAbilityIncrements: number;
  seeds: readonly number[];
  loadout: readonly ItemStack[];
}

export interface BotScenario {
  calling: CallingId;
  profile: BotActProfile;
  seed: number;
}

export type BotCohortId = "optimized" | "casual-gear" | "casual";

export interface BotCohort {
  id: BotCohortId;
  label: string;
  description: string;
  profiles: readonly BotActProfile[];
}

export interface BotEncounterContext {
  areaId: string;
  spec: CaveLevelSpec;
  map: AreaMap;
  player: { x: number; y: number };
  monsters: SpawnedMonster[];
}

/**
 * Act-appropriate test characters for the optimized cohort. Levels follow
 * Section 8.1's run-shape targets. Class ranks use upper-bound references:
 * Novice stage 3 in Act 1, Adept stage 1 in Act 2, Master stage 1 in Act 3,
 * and Grandmaster stage 1 in Act 4 as a long-tail upper bound. The revised
 * Section 8.1 Act 4 target is Master, so the Act 4 cohort is an upper-bound
 * reference rather than the required target band. Those ranks are granted
 * with real class XP; they are not evidence that a player reaches them (see
 * docs/BALANCE.md). Seeds are chosen so the real spawner covers every species
 * in the act's band.
 */
export const BOT_ACT_PROFILES: readonly BotActProfile[] = [
  {
    act: 1,
    title: "The Ring in the Yard",
    areaId: "cave-1",
    depth: 1,
    band: "The Shallows",
    level: 3,
    classRank: 1,
    classStage: 3,
    meleeLevel: 2,
    defenseLevel: 2,
    combatAbilityIncrements: 0,
    seeds: [1, 11, 99],
    loadout: [
      { id: "mushroom_skillet", count: 2, quality: "plain" },
      { id: "warm_ration", count: 2, quality: "plain" },
    ],
  },
  {
    act: 2,
    title: "The Lanternless Deep",
    areaId: "cave-3",
    depth: 3,
    band: "The Lantern Deeps",
    level: 7,
    classRank: 3,
    classStage: 1,
    meleeLevel: 4,
    defenseLevel: 4,
    combatAbilityIncrements: 1,
    seeds: [2, 11, 8675309],
    loadout: [
      { id: "iron_sword", count: 1, quality: "plain" },
      { id: "iron_maul", count: 1, quality: "plain" },
      { id: "leather_armor", count: 1, quality: "plain" },
      { id: "healing_tonic", count: 2, quality: "plain" },
      { id: "mushroom_skillet", count: 2, quality: "plain" },
    ],
  },
  {
    act: 3,
    title: "Echoes",
    areaId: "cave-5",
    depth: 5,
    band: "The Drowned Galleries",
    level: 12,
    classRank: 4,
    classStage: 1,
    meleeLevel: 6,
    defenseLevel: 6,
    combatAbilityIncrements: 2,
    seeds: [2, 3, 7, 202],
    loadout: [
      { id: "iron_sword", count: 1, quality: "fine" },
      { id: "copper_maul", count: 1, quality: "plain" },
      { id: "iron_ringmail", count: 1, quality: "plain" },
      { id: "signal_lantern", count: 1, quality: "plain" },
      { id: "healing_tonic", count: 2, quality: "plain" },
      { id: "cave_stew", count: 2, quality: "plain" },
    ],
  },
  {
    act: 4,
    title: "The Unmaking",
    areaId: "cave-resonator",
    depth: 9,
    band: "The Root",
    level: 18,
    classRank: 5,
    classStage: 1,
    meleeLevel: 8,
    defenseLevel: 8,
    combatAbilityIncrements: 3,
    seeds: [1, 2, 7, 99],
    loadout: [
      { id: "rune_blade", count: 1, quality: "masterwork" },
      { id: "iron_sword", count: 1, quality: "fine" },
      { id: "iron_ringmail", count: 1, quality: "plain" },
      { id: "signal_lantern", count: 1, quality: "plain" },
      { id: "greater_healing_tonic", count: 2, quality: "plain" },
      { id: "preserved_feast", count: 2, quality: "plain" },
      { id: "current_elixir", count: 1, quality: "plain" },
    ],
  },
];

/**
 * Sensitivity cohorts for the late-act combat outlier. They keep the act's
 * level and granted class rank, and sample the first seed of each act to keep
 * the suite fast. Every cohort carries the starter kit plus the calling kit.
 * The first cohort isolates gear: same combat investment as the optimized
 * cohort, but no act loadout. The second is a plausible casual build: no act
 * loadout, half the melee/defense skill levels (1/2/3/4), and half the
 * combat-ability increments (+0/+0/+1/+1). Skill-tree nodes are still picked
 * for every tier those lower levels open.
 */
function withFirstSeed(profile: BotActProfile): BotActProfile {
  return { ...profile, seeds: profile.seeds.slice(0, 1) };
}

export const BOT_CASUAL_GEAR_ACT_PROFILES: readonly BotActProfile[] = BOT_ACT_PROFILES.map(
  (profile) => ({ ...withFirstSeed(profile), loadout: [] }),
);

export const BOT_CASUAL_ACT_PROFILES: readonly BotActProfile[] = BOT_ACT_PROFILES.map(
  (profile) => ({
    ...withFirstSeed(profile),
    loadout: [],
    meleeLevel: Math.ceil(profile.meleeLevel / 2),
    defenseLevel: Math.ceil(profile.defenseLevel / 2),
    combatAbilityIncrements: Math.floor(profile.combatAbilityIncrements / 2),
  }),
);

export const BOT_COHORTS: readonly BotCohort[] = [
  {
    id: "optimized",
    label: "Optimized",
    description:
      "Act loadout plus the starter kit and calling kit, melee/defense 2/4/6/8, combat-ability increments +0/+1/+2/+3, and one node per open tier; all act seeds.",
    profiles: BOT_ACT_PROFILES,
  },
  {
    id: "casual-gear",
    label: "Casual gear",
    description:
      "Starter kit plus calling kit (no act loadout), otherwise the optimized combat build; the first seed of each act.",
    profiles: BOT_CASUAL_GEAR_ACT_PROFILES,
  },
  {
    id: "casual",
    label: "Casual",
    description:
      "Starter kit plus calling kit (no act loadout), melee/defense 1/2/3/4, combat-ability increments +0/+0/+1/+1, one node per open tier, and the same level and granted class rank as the optimized cohort; the first seed of each act.",
    profiles: BOT_CASUAL_ACT_PROFILES,
  },
];

export function creationForCalling(calling: CallingId): CharacterCreationInput {
  return {
    name: "QA Bot",
    calling,
    abilities: autoSpendRemaining(calling, creationStartValues(calling)),
  };
}

export function specializationFor(calling: CallingId): string {
  return CALLINGS[calling].specializations[0]!.id;
}

function practiceToRaiseAbility(
  character: CharacterState,
  ability: AbilityId,
  increments: number,
): number {
  let value = character.abilities[ability].value;
  let practice = character.abilities[ability].practice;
  let amount = 0;

  for (let step = 0; step < increments; step += 1) {
    const cost = nextPracticeCost(ability, value);
    amount += Math.max(0, cost - practice);
    practice = 0;
    value += 1;
  }

  return amount;
}

function trainAbilityBy(
  character: CharacterState,
  ability: AbilityId,
  increments: number,
): CharacterState {
  if (increments <= 0) {
    return character;
  }

  return trainCharacterAbility(
    character,
    ability,
    practiceToRaiseAbility(character, ability, increments),
  ).character;
}

function practiceToLevel(skill: SkillState, targetLevel: number): number {
  let level = skill.level;
  let practice = skill.practice;
  let amount = 0;

  while (level < targetLevel) {
    const cost = nextSkillLevelCost({ ...skill, level, practice });

    if (cost === null) {
      break;
    }

    amount += Math.max(0, cost - practice);
    practice = 0;
    level += 1;
  }

  return amount;
}

function trainSkillTo(
  character: CharacterState,
  skillId: SkillId,
  targetLevel: number,
): CharacterState {
  const skill = character.skills[skillId];
  const amount = practiceToLevel(skill, targetLevel);

  if (amount <= 0) {
    return character;
  }

  return {
    ...character,
    skills: {
      ...character.skills,
      [skillId]: trainSkill(skill, skillId, amount).skill,
    },
  };
}

/**
 * Builds a character with real progression APIs: experience thresholds,
 * class-XP stage costs, the Adept specialization, combat-ability training,
 * and combat-skill training. The bot still has to equip gear and win fights
 * through real commands.
 */
export function buildBotCharacter(calling: CallingId, profile: BotActProfile): CharacterState {
  const creation = creationForCalling(calling);
  let character = createCharacter(creation);
  character = gainExperience(character, thresholdForLevel(profile.level)).character;

  const targetStageIndex =
    (profile.classRank - 1) * ADVANCEMENT.classes.stagesPerRank + profile.classStage;
  const costs = stageCosts(calling);
  const classXp = costs
    .slice(0, Math.max(0, targetStageIndex - 1))
    .reduce((sum, cost) => sum + cost, 0);
  character = gainClassXp(character, classXp).character;

  if (character.classRank >= ADVANCEMENT.classes.specializationRankIndex + 1) {
    character = chooseSpecialization(character, specializationFor(calling)).character;
  }

  for (const ability of ["strength", "dexterity", "agility", "healthiness"] as const) {
    character = trainAbilityBy(character, ability, profile.combatAbilityIncrements);
  }

  character = trainSkillTo(character, "melee", profile.meleeLevel);
  character = trainSkillTo(character, "defense", profile.defenseLevel);

  return { ...character, hp: character.maxHp };
}

export function encounterContext(profile: BotActProfile, seed: number): BotEncounterContext {
  const plan = generateCavePlan(seed, { x: 24, y: 48 });
  const spec = plan.levels[profile.areaId]!;
  const map = generateCaveLevel(spec);
  const monsters = spawnMonsters(map, seed, spec.id, spec.depth, spec.site);

  return {
    areaId: spec.id,
    spec,
    map,
    player: { ...map.arrival },
    monsters,
  };
}

export function spawnBandSpecies(profile: BotActProfile): string[] {
  return spawnBandForDepth(profile.depth).entries.map((entry) => entry.species);
}

export function encounterSpecies(profile: BotActProfile, seed: number): string[] {
  return encounterContext(profile, seed).monsters.map((monster) => monster.species);
}

function chooseCombatNodes(state: GameState): GameState {
  let next = state;

  for (const skillId of ["melee", "defense"] as const) {
    for (let tier = 1; tier <= ADVANCEMENT.skills.tierLevels.length; tier += 1) {
      const skill = next.character.skills[skillId];

      if (!isSkillTierOpen(skill, tier)) {
        break;
      }

      const nodeId = `${skillId}-t${tier}a`;
      const after = dispatch(next, {
        type: "chooseSkillNode",
        skillId,
        nodeId,
        mode: "regular",
      });

      if (after === next) {
        break;
      }

      next = after;
    }
  }

  return next;
}

/**
 * The real spawner picks the seed's species and count. For a combat encounter
 * the hostiles are staged into the bot's opening field of view on the same
 * generated cave map, so the test measures a fight rather than a cross-map
 * search. Tiles at Chebyshev distance 2-5 are preferred so the bot must still
 * approach before attacking.
 */
function stageMonsters(
  context: BotEncounterContext,
  player: Position,
  visible: boolean[],
): SpawnedMonster[] {
  const map = context.map;
  const candidates: Array<{ position: Position; distance: number }> = [];

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const index = y * map.width + x;

      if (
        !visible[index] ||
        !isWalkable(map.tiles[index]!) ||
        map.transitions[index] !== undefined ||
        (x === player.x && y === player.y)
      ) {
        continue;
      }

      const distance = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));

      if (distance >= 2 && distance <= 5) {
        candidates.push({ position: { x, y }, distance });
      }
    }
  }

  candidates.sort(
    (left, right) =>
      left.distance - right.distance ||
      left.position.y - right.position.y ||
      left.position.x - right.position.x,
  );

  if (candidates.length < context.monsters.length) {
    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        const index = y * map.width + x;

        if (
          !visible[index] ||
          !isWalkable(map.tiles[index]!) ||
          map.transitions[index] !== undefined ||
          (x === player.x && y === player.y)
        ) {
          continue;
        }

        candidates.push({
          position: { x, y },
          distance: Math.max(Math.abs(x - player.x), Math.abs(y - player.y)),
        });
      }
    }
  }

  return context.monsters.map((monster, index) => {
    const position = candidates[index]?.position ?? { x: monster.x, y: monster.y };

    return { ...monster, x: position.x, y: position.y };
  });
}

/**
 * Builds a real encounter: the act's cave level from the checked-in generator,
 * the act's real spawn-band monsters staged into opening view, loot at that
 * level, the act-appropriate character and loadout in inventory, and the
 * character's combat skill-tree picks. Nothing about the fight's outcome is
 * injected.
 */
export function buildBotEncounter(
  calling: CallingId,
  profile: BotActProfile,
  seed: number,
  options: { stage?: boolean } = {},
): GameState {
  const base = createGame(seed, creationForCalling(calling));
  let inventory = base.inventory;

  for (const item of profile.loadout) {
    inventory = addStack(inventory, { ...item });
  }

  const context = encounterContext(profile, seed);
  const groundItems = createGroundItems(context.map, seed, context.areaId, context.spec.site);
  const lightRadius = lightRadiusOf(base.equipment.light);
  const visible = computeFov(context.map, context.player, lightRadius > 0 ? lightRadius : 1);
  const monsters =
    options.stage === false ? context.monsters : stageMonsters(context, context.player, visible);

  let state: GameState = {
    ...base,
    character: buildBotCharacter(calling, profile),
    inventory,
    areas: {
      ...base.areas,
      [context.areaId]: { map: context.map, remembered: visible.slice() },
    },
    currentArea: context.areaId,
    player: context.player,
    visible,
    visited: [...new Set([...base.visited, context.areaId])],
    monsters: { ...base.monsters, [context.areaId]: monsters },
    // Ambient NPCs are omitted so each run measures a focused combat
    // encounter. The cave-1 scout dead end was fixed in PR #24; the bot still
    // leaves ambient NPCs out by design, not to hide a blocker.
    npcs: { ...base.npcs, [context.areaId]: [] },
    groundItems: { ...base.groundItems, [context.areaId]: groundItems },
    act: profile.act,
  };

  state = chooseCombatNodes(state);

  return state;
}

export function scenariosForProfiles(profiles: readonly BotActProfile[]): BotScenario[] {
  const scenarios: BotScenario[] = [];

  for (const profile of profiles) {
    for (const calling of CALLING_IDS) {
      for (const seed of profile.seeds) {
        scenarios.push({ calling, profile, seed });
      }
    }
  }

  return scenarios;
}

export function botScenarios(): BotScenario[] {
  return scenariosForProfiles(BOT_ACT_PROFILES);
}

export function botScenariosForCohort(cohort: BotCohort): BotScenario[] {
  return scenariosForProfiles(cohort.profiles);
}
