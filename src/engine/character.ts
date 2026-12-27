import { ADVANCEMENT, levelForXp } from "../content/advancement";
import { ABILITY_INFO } from "../content/abilities";
import type { AbilityId } from "../content/abilities";
import type { CallingId } from "../content/callings";
import {
  createAbilityScores,
  createAbilityScoresFromValues,
  maxHpForAbilityScores,
  trainAbilityScores,
} from "./abilities";
import type { AbilityScores } from "./abilities";
import { classHpBonus } from "./classes";
import { createSkillStates } from "./skills";
import type { SkillStates } from "./skills";

export interface CharacterCreation {
  name: string;
  calling: CallingId;
  abilities: Record<AbilityId, number>;
}

export interface CharacterState {
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  insight: number;
  kills: number;
  abilities: AbilityScores;
  name: string;
  calling: CallingId;
  classRank: number;
  classStage: number;
  classXp: number;
  specialization: string | null;
  skills: SkillStates;
}

export interface ClockState {
  day: number;
  turnInDay: number;
}

export type LogTone = "info" | "combat" | "reward" | "danger" | "rest" | "training";

export interface LogEntry {
  turn: number;
  message: string;
  tone: LogTone;
}

export interface PlayLogEntry {
  turn: number;
  message: string;
}

export interface ExperienceResult {
  character: CharacterState;
  messages: string[];
}

const MAX_LOG_ENTRIES = 200;
const MAX_PLAY_LOG_ENTRIES = 500;

export function createCharacter(creation?: CharacterCreation): CharacterState {
  const level = ADVANCEMENT.character.startingLevel;
  const abilities = creation
    ? createAbilityScoresFromValues(creation.abilities)
    : createAbilityScores();
  const maxHp = maxHpForAbilityScores(level, abilities);

  return {
    level,
    xp: 0,
    hp: maxHp,
    maxHp,
    insight: ADVANCEMENT.character.startingInsight,
    kills: 0,
    abilities,
    name: creation?.name ?? "Wanderer",
    calling: creation?.calling ?? "scholar",
    classRank: 1,
    classStage: 1,
    classXp: 0,
    specialization: null,
    skills: createSkillStates(),
  };
}

export interface AbilityTrainingOnCharacter {
  character: CharacterState;
  messages: string[];
}

export function trainCharacterAbility(
  character: CharacterState,
  ability: AbilityId,
  amount: number,
): AbilityTrainingOnCharacter {
  const result = trainAbilityScores(character.abilities, ability, amount);

  if (result.scores === character.abilities) {
    return { character, messages: [] };
  }

  const maxHp = maxHpForAbilityScores(character.level, result.scores, classHpBonus(character));
  const gainedMaxHp = Math.max(0, maxHp - character.maxHp);
  const messages: string[] = [];
  const oldValue = character.abilities[ability].value;
  const newValue = result.scores[ability].value;

  for (let value = oldValue + 1; value <= newValue; value += 1) {
    messages.push(`Your ${ABILITY_INFO[ability].name} rises to ${value}.`);
  }

  return {
    character: {
      ...character,
      abilities: result.scores,
      maxHp,
      hp: Math.min(maxHp, character.hp + gainedMaxHp),
    },
    messages,
  };
}

export function createClock(): ClockState {
  return { day: 1, turnInDay: 0 };
}

export function advanceClock(clock: ClockState): ClockState {
  const turnInDay = clock.turnInDay + 1;

  if (turnInDay >= ADVANCEMENT.time.turnsPerDay) {
    return { day: clock.day + 1, turnInDay: 0 };
  }

  return { day: clock.day, turnInDay };
}

export function nextDayClock(clock: ClockState): ClockState {
  return { day: clock.day + 1, turnInDay: 0 };
}

export function appendLog(log: LogEntry[], entry: LogEntry): LogEntry[] {
  const next = [...log, entry];

  if (next.length > MAX_LOG_ENTRIES) {
    return next.slice(next.length - MAX_LOG_ENTRIES);
  }

  return next;
}

export function appendPlayLog(log: PlayLogEntry[], entry: PlayLogEntry): PlayLogEntry[] {
  const next = [...log, entry];

  if (next.length > MAX_PLAY_LOG_ENTRIES) {
    return next.slice(next.length - MAX_PLAY_LOG_ENTRIES);
  }

  return next;
}

export function gainExperience(character: CharacterState, amount: number): ExperienceResult {
  const xp = character.xp + Math.max(0, amount);
  const level = Math.max(character.level, levelForXp(xp));
  const messages: string[] = [];

  if (level === character.level) {
    return { character: { ...character, xp }, messages };
  }

  const maxHp = maxHpForAbilityScores(level, character.abilities, classHpBonus(character));
  const gainedMaxHp = Math.max(0, maxHp - character.maxHp);
  const insight =
    character.insight + (level - character.level) * ADVANCEMENT.character.insightPerLevel;

  for (let nextLevel = character.level + 1; nextLevel <= level; nextLevel += 1) {
    messages.push(
      `You reach level ${nextLevel}. +${ADVANCEMENT.character.hpPerLevel} max HP, +${ADVANCEMENT.character.insightPerLevel} insight.`,
    );
  }

  return {
    character: {
      ...character,
      level,
      xp,
      maxHp,
      hp: Math.min(maxHp, character.hp + gainedMaxHp),
      insight,
    },
    messages,
  };
}
