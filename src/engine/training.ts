import { ADVANCEMENT } from "../content/advancement";
import type { AbilityId } from "../content/abilities";
import type { SkillId } from "../content/skills";
import { appendLog, trainCharacterAbility } from "./character";
import type { CharacterState, LogTone } from "./character";
import { practiceForChallenge } from "./abilities";
import type { AbilityCheckResult } from "./abilities";
import {
  awardFavoredAbilityClassXp,
  awardFavoredSkillClassXp,
  awardSignatureClassXp as awardSignatureClassXpForCharacter,
} from "./classes";
import type { GameState } from "./game";
import { advanceQuests } from "./quests";
import { practiceForSkillChallenge, trainSkill } from "./skills";

interface PracticeOptions {
  turn?: number;
}

function appendMessages(
  state: GameState,
  messages: string[],
  turn: number,
  tone: LogTone = "training",
): GameState {
  let next = state;

  for (const message of messages) {
    next = {
      ...next,
      log: appendLog(next.log, { turn, message, tone }),
    };
  }

  return next;
}

function applyFavoredClassXp(
  state: GameState,
  result: { character: CharacterState; messages: string[] },
  turn: number,
): GameState {
  return appendMessages({ ...state, character: result.character }, result.messages, turn);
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
  const turn = options.turn ?? state.turns;
  let next = { ...state, character: result.character };
  next = appendMessages(next, result.messages, turn);

  if (state.character.hp > 0) {
    next = applyFavoredClassXp(next, awardFavoredAbilityClassXp(next.character, ability), turn);
  }

  return next;
}

export function awardSkillPractice(
  state: GameState,
  skill: SkillId,
  challenge: number,
  options: PracticeOptions = {},
): GameState {
  const current = state.character.skills[skill];

  if (!current || state.character.hp <= 0) {
    return state;
  }

  const practice = practiceForSkillChallenge(current.level, challenge);

  if (practice <= 0) {
    return state;
  }

  const result = trainSkill(current, skill, practice);
  const turn = options.turn ?? state.turns;
  let next: GameState = {
    ...state,
    character: {
      ...state.character,
      skills: {
        ...state.character.skills,
        [skill]: result.skill,
      },
    },
  };
  next = appendMessages(next, result.messages, turn);
  next = applyFavoredClassXp(next, awardFavoredSkillClassXp(next.character, skill), turn);

  return advanceQuests(next, { type: "skill", skillId: skill, count: 1 });
}

export function awardSignatureClassXp(
  state: GameState,
  contentTier = 0,
  options: PracticeOptions = {},
): GameState {
  if (state.character.hp <= 0) {
    return state;
  }

  return applyFavoredClassXp(
    state,
    awardSignatureClassXpForCharacter(state.character, contentTier),
    options.turn ?? state.turns,
  );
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
