import { ADVANCEMENT } from "../content/advancement";
import type { AbilityId } from "../content/abilities";
import { appendLog } from "./character";
import type { GameState } from "./game";
import { practiceForChallenge } from "./abilities";
import { trainCharacterAbility } from "./character";
import type { AbilityCheckResult } from "./abilities";

interface PracticeOptions {
  turn?: number;
}

export function awardAbilityPractice(
  state: GameState,
  ability: AbilityId,
  challenge: number,
  options: PracticeOptions = {},
): GameState {
  const value = state.character.abilities[ability].value;
  const practice = practiceForChallenge(value, challenge);

  if (practice <= 0 || state.character.hp <= 0) {
    return state;
  }

  const result = trainCharacterAbility(state.character, ability, practice);
  let next = { ...state, character: result.character };
  const turn = options.turn ?? state.turns;

  for (const message of result.messages) {
    next = {
      ...next,
      log: appendLog(next.log, { turn, message, tone: "training" }),
    };
  }

  return next;
}

export function awardCheckLuck(
  state: GameState,
  check: AbilityCheckResult,
  checkedValue: number,
  options: PracticeOptions = {},
): GameState {
  if (!check.success) {
    return state;
  }

  const bold = check.dc - checkedValue >= ADVANCEMENT.abilities.training.luckGambleMargin;

  if (!check.criticalSuccess && !bold) {
    return state;
  }

  return awardAbilityPractice(state, "luck", check.dc, options);
}
