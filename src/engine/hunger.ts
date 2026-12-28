import { ADVANCEMENT } from "../content/advancement";
import { appendLog } from "./character";
import type { GameState } from "./game";

export type HungerStage = "sated" | "normal" | "hungry" | "famished" | "starving";

export const HUNGER_STAGE_LABELS: Record<HungerStage, string> = {
  sated: "Sated",
  normal: "Normal",
  hungry: "Hungry",
  famished: "Famished",
  starving: "Starving",
};

export const HUNGER_STAGE_MESSAGES: Record<HungerStage, string> = {
  sated: "You are comfortably full.",
  normal: "You are neither hungry nor full.",
  hungry: "Your stomach reminds you that it has been a while.",
  famished: "You are famished. Every step costs more than it should.",
  starving: "You are starving. Your body is eating itself.",
};

const SECONDS_PER_HOUR = 3600;
const HUNGER_CONFIG = ADVANCEMENT.hunger;
const SECONDS_TO_HUNGRY = HUNGER_CONFIG.hoursToHungry * SECONDS_PER_HOUR;
const SECONDS_TO_STARVE = HUNGER_CONFIG.hoursToStarve * SECONDS_PER_HOUR;
const FAST_BURN_PER_SECOND =
  (HUNGER_CONFIG.maxSatiety - HUNGER_CONFIG.normalThreshold) / SECONDS_TO_HUNGRY;
const HUNGER_BURN_PER_SECOND = HUNGER_CONFIG.normalThreshold / SECONDS_TO_STARVE;
const HUNGRY_THRESHOLD =
  HUNGER_CONFIG.normalThreshold -
  HUNGER_BURN_PER_SECOND * (HUNGER_CONFIG.hoursToWeakened * SECONDS_PER_HOUR);

export function hungerStage(satiety: number): HungerStage {
  if (satiety <= 0) {
    return "starving";
  }

  if (satiety <= HUNGRY_THRESHOLD) {
    return "famished";
  }

  if (satiety <= HUNGER_CONFIG.normalThreshold) {
    return "hungry";
  }

  if (satiety < HUNGER_CONFIG.satedThreshold) {
    return "normal";
  }

  return "sated";
}

export function hungerStageFor(state: GameState): HungerStage {
  return hungerStage(state.satiety);
}

export function wellFedBonus(state: GameState): number {
  return state.wellFedTurns > 0 ? HUNGER_CONFIG.mealBuffBonus : 0;
}

export function hungerMovementPenalty(stage: HungerStage): number {
  if (stage === "starving") {
    return HUNGER_CONFIG.starvingMovementPenalty;
  }

  if (stage === "famished") {
    return HUNGER_CONFIG.famishedMovementPenalty;
  }

  return 0;
}

/**
 * Advance satiety by elapsed game time. A full character becomes Hungry after the configured
 * hours; from there the meter burns slowly so the weakened and starvation stages land at their
 * configured hours.
 */
export function satietyAfterSeconds(satiety: number, seconds: number): number {
  let remaining = Math.max(0, seconds);
  let value = Math.max(0, Math.min(HUNGER_CONFIG.maxSatiety, satiety));
  const secondsToHungry = Math.max(
    0,
    (value - HUNGER_CONFIG.normalThreshold) / FAST_BURN_PER_SECOND,
  );
  const fastSeconds = Math.min(remaining, secondsToHungry);

  value -= fastSeconds * FAST_BURN_PER_SECOND;
  remaining -= fastSeconds;

  return Math.max(0, value - HUNGER_BURN_PER_SECOND * remaining);
}

export function restHealsAfter(state: GameState, seconds: number): boolean {
  return hungerStage(satietyAfterSeconds(state.satiety, seconds)) !== "starving";
}

/**
 * Apply hunger for the elapsed game time after a turn. Called after movement, combat, and
 * item/action turns so hunger is part of the same clock.
 */
export function applyHunger(state: GameState, seconds: number): GameState {
  if (state.character.hp <= 0 || state.deathCause !== null) {
    return state;
  }

  const before = hungerStage(state.satiety);
  const satiety = satietyAfterSeconds(state.satiety, seconds);
  const after = hungerStage(satiety);
  const wellFedTurns = Math.max(0, state.wellFedTurns - 1);
  const resistanceTurns = Math.max(0, state.resistanceTurns - 1);
  let next: GameState = { ...state, satiety, wellFedTurns, resistanceTurns };
  let hp = state.character.hp;

  if (state.wellFedTurns > 0 && wellFedTurns === 0) {
    next = {
      ...next,
      log: appendLog(next.log, {
        turn: next.turns,
        message: "The well-fed feeling fades.",
        tone: "info",
      }),
    };
  }

  if (state.resistanceTurns > 0 && resistanceTurns === 0) {
    next = {
      ...next,
      log: appendLog(next.log, {
        turn: next.turns,
        message: "The ward fades.",
        tone: "info",
      }),
    };
  }

  if (after !== before && after !== "normal") {
    next = {
      ...next,
      log: appendLog(next.log, {
        turn: next.turns,
        message: HUNGER_STAGE_MESSAGES[after],
        tone: "info",
      }),
    };
  }

  if (
    (after === "sated" || after === "normal") &&
    next.turns % HUNGER_CONFIG.naturalHealEveryTurns === 0 &&
    hp < state.character.maxHp
  ) {
    hp = Math.min(state.character.maxHp, hp + 1);
  }

  if (after === "starving") {
    hp = 0;
    next = {
      ...next,
      deathCause: "Starved to death.",
      restLocked: false,
    };
  }

  if (hp !== state.character.hp) {
    next = { ...next, character: { ...next.character, hp } };
  }

  return next;
}
