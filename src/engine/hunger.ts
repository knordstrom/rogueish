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

export function hungerStage(satiety: number): HungerStage {
  const config = ADVANCEMENT.hunger;

  if (satiety >= config.satedThreshold) {
    return "sated";
  }

  if (satiety >= config.normalThreshold) {
    return "normal";
  }

  if (satiety >= config.hungryThreshold) {
    return "hungry";
  }

  if (satiety >= config.famishedThreshold) {
    return "famished";
  }

  return "starving";
}

export function hungerStageFor(state: GameState): HungerStage {
  return hungerStage(state.satiety);
}

export function wellFedBonus(state: GameState): number {
  return state.wellFedTurns > 0 ? ADVANCEMENT.hunger.mealBuffBonus : 0;
}

export function hungerMovementPenalty(stage: HungerStage): number {
  if (stage === "starving") {
    return ADVANCEMENT.hunger.starvingMovementPenalty;
  }

  if (stage === "famished") {
    return ADVANCEMENT.hunger.famishedMovementPenalty;
  }

  return 0;
}

export function satietyAfterRest(state: GameState): number {
  return Math.max(0, state.satiety - ADVANCEMENT.hunger.restBurn);
}

export function restHealsAtSatiety(state: GameState): boolean {
  return hungerStage(satietyAfterRest(state)) !== "starving";
}

export interface HungerTurnOptions {
  rest?: boolean;
}

/**
 * Spend satiety for one turn and apply the stage's consequences. Called after
 * movement, combat, and item/action turns so hunger is part of the same clock.
 */
export function applyHunger(state: GameState, options: HungerTurnOptions = {}): GameState {
  if (state.character.hp <= 0 || state.deathCause !== null) {
    return state;
  }

  const before = hungerStage(state.satiety);
  const spent = options.rest ? ADVANCEMENT.hunger.restBurn : ADVANCEMENT.hunger.turnBurn;
  const satiety = Math.max(0, state.satiety - spent);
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
    !options.rest &&
    (after === "sated" || after === "normal") &&
    next.turns % ADVANCEMENT.hunger.naturalHealEveryTurns === 0 &&
    hp < state.character.maxHp
  ) {
    hp = Math.min(state.character.maxHp, hp + 1);
  }

  if (after === "starving" && next.turns % ADVANCEMENT.hunger.starvingDamageEveryTurns === 0) {
    hp = Math.max(0, hp - 1);
    next = {
      ...next,
      log: appendLog(next.log, {
        turn: next.turns,
        message: "Hunger takes its payment. You lose 1 health.",
        tone: "danger",
      }),
    };
  }

  if (hp !== state.character.hp) {
    next = { ...next, character: { ...next.character, hp } };
  }

  if (hp <= 0) {
    next = {
      ...next,
      deathCause: "Starved to death.",
      restLocked: false,
    };
  }

  return next;
}
