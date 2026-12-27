import { ADVANCEMENT } from "../content/advancement";
import { getDialogueTree } from "../content/dialogue";
import type {
  DialogueChoice,
  DialogueCondition,
  DialogueEffect,
  DialogueTree,
} from "../content/dialogue";
import { getNpcTemplate } from "../content/npcs";
import { getVendorDefinition } from "../content/vendors";
import { FINAL_PART_IDS, ENDING_TITLES, endingEpilogue } from "../content/endings";
import { abilityCheck, baseChallenge } from "./abilities";
import { appendLog } from "./character";
import { effectiveSkillCheckBonus } from "./classes";
import type { GameState } from "./game";
import {
  inventoryCount,
  acceptQuest,
  advanceQuests,
  deliverQuestItems,
  questStatus,
} from "./quests";
import { removeItemCount } from "./items";
import { awardAbilityPractice, awardCheckLuck, awardSkillPractice } from "./training";
import { wellFedBonus } from "./hunger";

const dialogueLabel = (state: GameState): string =>
  `dialogue:${state.currentArea}:${state.turns}:${state.dialogue?.npcId ?? "none"}:`;

function conditionHolds(state: GameState, condition: DialogueCondition): boolean {
  switch (condition.kind) {
    case "quest":
      return questStatus(state, condition.questId) === condition.status;
    case "portalActive":
      return state.portalActive;
    case "hasItem":
      return inventoryCount(state.inventory, condition.itemId) >= condition.count;
    case "flag":
      return state.flags[condition.flag] === true;
  }
}

function choiceVisible(state: GameState, choice: DialogueChoice): boolean {
  return (choice.conditions ?? []).every((condition) => conditionHolds(state, condition));
}

function treeFor(state: GameState): DialogueTree | undefined {
  const npcId = state.dialogue?.npcId;

  if (!npcId) {
    return undefined;
  }

  const template = getNpcTemplate(npcId);
  return getDialogueTree(template?.dialogueId ?? npcId);
}

export function visibleDialogueChoices(state: GameState): DialogueChoice[] {
  const tree = treeFor(state);
  const node = tree && state.dialogue ? tree.nodes[state.dialogue.nodeId] : undefined;

  if (!node) {
    return [];
  }

  return node.choices.filter((choice) => choiceVisible(state, choice));
}

export function dialogueNode(state: GameState) {
  const tree = treeFor(state);
  const node = tree && state.dialogue ? tree.nodes[state.dialogue.nodeId] : undefined;

  if (!node) {
    return null;
  }

  return {
    nodeId: node.id,
    text: node.text,
    choices: node.choices.filter((choice) => choiceVisible(state, choice)),
  };
}

export function openDialogue(state: GameState, npcId: string): GameState {
  const template = getNpcTemplate(npcId);
  const tree = getDialogueTree(template?.dialogueId ?? npcId);

  if (
    !template ||
    !tree ||
    !(state.npcs[state.currentArea] ?? []).some((npc) => npc.id === npcId)
  ) {
    return state;
  }

  let next: GameState = {
    ...state,
    dialogue: { npcId, nodeId: tree.start },
  };
  next = advanceTalk(next, npcId);
  return next;
}

function advanceTalk(state: GameState, npcId: string): GameState {
  return advanceQuests(state, { type: "talk", npcId });
}

export function closeDialogue(state: GameState): GameState {
  return state.dialogue ? { ...state, dialogue: null } : state;
}

function applyEffect(state: GameState, effect: DialogueEffect): GameState {
  switch (effect.kind) {
    case "acceptQuest":
      return acceptQuest(state, effect.questId);
    case "deliverQuest":
      return state.dialogue
        ? deliverQuestItems(state, effect.questId, state.dialogue.npcId)
        : state;
    case "openVendor":
      if (!getVendorDefinition(effect.vendorId)) {
        return state;
      }

      return {
        ...state,
        dialogue: null,
        vendorOpen: effect.vendorId,
      };
    case "setFlag":
      return {
        ...state,
        flags: { ...state.flags, [effect.flag]: true },
      };
    case "ending": {
      let inventory = state.inventory;

      for (const itemId of FINAL_PART_IDS) {
        inventory = removeItemCount(inventory, itemId, 1);
      }

      return {
        ...state,
        inventory,
        ending: effect.ending,
        flags: {
          ...state.flags,
          [`ending_${effect.ending}`]: true,
        },
        dialogue: null,
        log: appendLog(state.log, {
          turn: state.turns,
          message: `${ENDING_TITLES[effect.ending]}. ${endingEpilogue(state, effect.ending)}`,
          tone: "reward",
        }),
      };
    }
  }
}

function resolveCheck(state: GameState, choice: DialogueChoice): GameState {
  const check = choice.check;

  if (!check) {
    return state;
  }

  const challenge = baseChallenge(ADVANCEMENT.social[check.challenge]);
  const value = state.character.abilities[check.ability].value;
  const bonus =
    (check.skill ? effectiveSkillCheckBonus(state.character, check.skill) : 0) +
    wellFedBonus(state);
  const result = abilityCheck(
    state.seed,
    `${dialogueLabel(state)}${choice.id}`,
    value,
    challenge,
    bonus,
  );
  let next = awardAbilityPractice(state, check.ability, challenge);
  next = check.skill ? awardSkillPractice(next, check.skill, challenge) : next;
  next = awardCheckLuck(next, result, value);

  return {
    ...next,
    dialogue: state.dialogue
      ? {
          ...state.dialogue,
          nodeId: result.success ? check.successNext : check.failureNext,
        }
      : null,
    log: appendLog(next.log, {
      turn: next.turns,
      message: result.success
        ? "They listen a little more closely."
        : "The words do not land the way you hoped.",
      tone: "info",
    }),
  };
}

export function chooseDialogue(state: GameState, choiceId: string): GameState {
  const tree = treeFor(state);
  const node = tree && state.dialogue ? tree.nodes[state.dialogue.nodeId] : undefined;
  const choice = node?.choices.find((entry) => entry.id === choiceId);

  if (!tree || !choice || !choiceVisible(state, choice)) {
    return state;
  }

  let next = state;

  for (const effect of choice.effects ?? []) {
    next = applyEffect(next, effect);

    if (!next.dialogue) {
      return next;
    }
  }

  if (choice.check) {
    return resolveCheck(next, choice);
  }

  const target = choice.next ?? null;

  if (target === null || !tree.nodes[target]) {
    return { ...next, dialogue: null };
  }

  return {
    ...next,
    dialogue: { ...next.dialogue!, nodeId: target },
  };
}
