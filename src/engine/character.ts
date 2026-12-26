import { ADVANCEMENT, levelForXp, maxHpForLevel } from "../content/advancement";

export interface CharacterState {
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  insight: number;
  kills: number;
}

export interface ClockState {
  day: number;
  turnInDay: number;
}

export type LogTone = "info" | "combat" | "reward" | "danger" | "rest";

export interface LogEntry {
  turn: number;
  message: string;
  tone: LogTone;
}

export interface ExperienceResult {
  character: CharacterState;
  messages: string[];
}

const MAX_LOG_ENTRIES = 200;

export function createCharacter(): CharacterState {
  const level = ADVANCEMENT.character.startingLevel;
  const maxHp = maxHpForLevel(level);

  return {
    level,
    xp: 0,
    hp: maxHp,
    maxHp,
    insight: ADVANCEMENT.character.startingInsight,
    kills: 0,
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

export function gainExperience(character: CharacterState, amount: number): ExperienceResult {
  const xp = character.xp + Math.max(0, amount);
  const level = Math.max(character.level, levelForXp(xp));
  const messages: string[] = [];

  if (level === character.level) {
    return { character: { ...character, xp }, messages };
  }

  const maxHp = maxHpForLevel(level);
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
