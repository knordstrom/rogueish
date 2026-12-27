import {
  availableActions,
  dropInventoryItem,
  equipInventoryItem,
  moveGame,
  pickupItems,
  quickEatGame,
  restGame,
  forceGame,
  interactGame,
  liftGame,
  reflectGame,
  sprintGame,
  studyGame,
  throwInventoryItem,
  throwNearestInventoryItem,
  toggleSneakGame,
  unequipInventorySlot,
  activateInventoryItem,
  waitGame,
  chooseSkillNodeGame,
  chooseSpecializationGame,
  chooseDialogueGame,
  closeDialogueGame,
  buyVendorItemGame,
  sellVendorItemGame,
  buyVendorServiceGame,
  closeVendorGame,
  craftRecipeGame,
  fireRangedWeaponGame,
} from "./game";
import type { GameState } from "./game";
import type { SkillId } from "../content/skills";
import type { Equipment } from "./items";
import { trackQuest } from "./quests";
import { appendPlayLog } from "./character";
import { getItemDefinition } from "../content/items";
import { getRecipeDefinition } from "../content/recipes";
import { getMonsterDefinition } from "../content/monsters";
import { CALLINGS } from "../content/callings";
import { getSkillNode } from "../content/skills";
import { getVendorDefinition } from "../content/vendors";
import { visibleDialogueChoices } from "./dialogue";
import { monsterAt, nearestVisibleMonster } from "./combat";

export type Command =
  | { type: "move"; dx: number; dy: number }
  | { type: "pickup" }
  | { type: "drop"; index: number }
  | { type: "equip"; index: number }
  | { type: "use"; index: number }
  | { type: "quickEat" }
  | { type: "unequip"; slot: keyof Equipment }
  | { type: "throw"; index: number; targetId?: string }
  | { type: "throwNearest" }
  | { type: "fire"; targetId?: string }
  | { type: "rest" }
  | { type: "wait" }
  | { type: "interact" }
  | { type: "study" }
  | { type: "reflect" }
  | { type: "lift" }
  | { type: "force" }
  | { type: "sprint"; dx: number; dy: number }
  | { type: "toggleSneak" }
  | { type: "look" }
  | { type: "craft"; recipeId: string }
  | {
      type: "chooseSkillNode";
      skillId: SkillId;
      nodeId: string;
      mode: "regular" | "insight";
    }
  | { type: "chooseSpecialization"; specializationId: string }
  | { type: "dialogueChoice"; choiceId: string }
  | { type: "closeDialogue" }
  | { type: "buyVendorItem"; vendorId: string; itemId: string }
  | { type: "sellVendorItem"; vendorId: string; index: number }
  | { type: "buyVendorService"; vendorId: string; serviceId: string }
  | { type: "closeVendor" }
  | { type: "trackQuest"; questId: string };

function itemAction(command: Command): boolean {
  return (
    command.type === "buyVendorItem" ||
    command.type === "sellVendorItem" ||
    command.type === "buyVendorService" ||
    command.type === "closeVendor"
  );
}

const PLAY_LOG_EXCLUDED = new Set<Command["type"]>([
  "look",
  "closeDialogue",
  "closeVendor",
  "trackQuest",
]);

const DIRECTIONS: Record<string, string> = {
  "-1,-1": "northwest",
  "0,-1": "north",
  "1,-1": "northeast",
  "-1,0": "west",
  "1,0": "east",
  "-1,1": "southwest",
  "0,1": "south",
  "1,1": "southeast",
};

function compassDirection(dx: number, dy: number): string | undefined {
  return DIRECTIONS[`${Math.sign(dx)},${Math.sign(dy)}`];
}

function itemName(itemId: string): string {
  return getItemDefinition(itemId)?.name ?? itemId;
}

function monsterName(species: string): string {
  return getMonsterDefinition(species)?.name ?? species;
}

function vendorName(vendorId: string): string {
  return getVendorDefinition(vendorId)?.name ?? vendorId;
}

function targetMonster(state: GameState, targetId?: string) {
  if (!targetId) {
    return nearestVisibleMonster(state);
  }

  return (
    (state.monsters[state.currentArea] ?? []).find(
      (monster) => monster.id === targetId && monster.hp > 0,
    ) ?? null
  );
}

function bestThrownIndex(state: GameState): number {
  let bestIndex = -1;
  let bestDamage = -1;

  for (let index = 0; index < state.inventory.length; index += 1) {
    const stack = state.inventory[index]!;
    const damage = getItemDefinition(stack.id)?.thrownDamage;

    if (damage !== undefined && damage > bestDamage) {
      bestIndex = index;
      bestDamage = damage;
    }
  }

  return bestIndex;
}

function describePlayerAction(before: GameState, command: Command): string | null {
  switch (command.type) {
    case "move":
    case "sprint": {
      if (before.sprintRecovery) {
        return "Catch breath";
      }

      const dx = Math.sign(command.dx);
      const dy = Math.sign(command.dy);
      const direction = compassDirection(dx, dy);
      const target = monsterAt(before, { x: before.player.x + dx, y: before.player.y + dy });

      if (target) {
        return `Attack ${monsterName(target.species)}${direction ? ` (${direction})` : ""}`;
      }

      const verb = command.type === "sprint" ? "Sprint" : "Move";
      return direction ? `${verb} ${direction}` : verb;
    }
    case "wait":
      return before.sprintRecovery ? "Catch breath" : "Wait";
    case "pickup": {
      const here = (before.groundItems[before.currentArea] ?? []).filter(
        (item) => item.x === before.player.x && item.y === before.player.y,
      );
      const labels = here.map((item) => {
        const name = itemName(item.stack.id);
        return item.stack.count > 1 ? `${item.stack.count}× ${name}` : name;
      });

      return `Pick up ${labels.join(", ")}`;
    }
    case "drop": {
      const stack = before.inventory[command.index];
      return stack ? `Drop ${itemName(stack.id)}` : "Drop";
    }
    case "equip": {
      const stack = before.inventory[command.index];
      return stack ? `Equip ${itemName(stack.id)}` : "Equip";
    }
    case "use": {
      const stack = before.inventory[command.index];
      return stack ? `Use ${itemName(stack.id)}` : "Use";
    }
    case "quickEat": {
      const stack = before.inventory.find((entry) => getItemDefinition(entry.id)?.use === "eat");
      return stack ? `Quick-eat ${itemName(stack.id)}` : "Quick-eat";
    }
    case "unequip": {
      const equipped = before.equipment[command.slot];
      return equipped ? `Unequip ${itemName(equipped.id)}` : "Unequip";
    }
    case "throw": {
      const stack = before.inventory[command.index];
      const target = targetMonster(before, command.targetId);
      const targetSuffix = target ? ` at ${monsterName(target.species)}` : "";
      return stack ? `Throw ${itemName(stack.id)}${targetSuffix}` : "Throw";
    }
    case "throwNearest": {
      const stack = before.inventory[bestThrownIndex(before)];
      const target = targetMonster(before);
      const targetSuffix = target ? ` at ${monsterName(target.species)}` : "";
      return stack ? `Throw ${itemName(stack.id)}${targetSuffix}` : "Throw";
    }
    case "fire": {
      const weapon = before.equipment.weapon;
      const target = targetMonster(before, command.targetId);
      const targetSuffix = target ? ` at ${monsterName(target.species)}` : "";
      return weapon ? `Fire ${itemName(weapon.id)}${targetSuffix}` : "Fire";
    }
    case "rest":
      return "Rest";
    case "interact": {
      // Use the same contextual label the Actions panel offers so UI-driven
      // interactions log "Study the desk" rather than a generic "Interact".
      const contextual = availableActions(before).find(
        (action) => action.command.type === "interact",
      );
      return contextual?.label ?? "Interact";
    }
    case "study":
      return "Study";
    case "reflect":
      return "Reflect";
    case "lift":
      return "Lift furniture";
    case "force":
      return "Force the door";
    case "toggleSneak":
      return before.sneaking ? "Stop sneaking" : "Begin sneaking";
    case "craft": {
      const recipe = getRecipeDefinition(command.recipeId);
      return `Craft ${recipe?.name ?? command.recipeId}`;
    }
    case "chooseSkillNode": {
      const node = getSkillNode(command.nodeId);
      return `Choose skill node ${node?.name ?? command.nodeId}`;
    }
    case "chooseSpecialization": {
      const specialization = CALLINGS[before.character.calling]?.specializations.find(
        (entry) => entry.id === command.specializationId,
      );
      return `Choose specialization ${specialization?.name ?? command.specializationId}`;
    }
    case "dialogueChoice": {
      const choice = visibleDialogueChoices(before).find((entry) => entry.id === command.choiceId);
      return `Dialogue: ${choice?.text ?? command.choiceId}`;
    }
    case "buyVendorItem":
      return `Buy ${itemName(command.itemId)} from ${vendorName(command.vendorId)}`;
    case "sellVendorItem": {
      const stack = before.inventory[command.index];
      return stack
        ? `Sell ${itemName(stack.id)} to ${vendorName(command.vendorId)}`
        : `Sell item to ${vendorName(command.vendorId)}`;
    }
    case "buyVendorService": {
      const vendor = getVendorDefinition(command.vendorId);
      const service = vendor?.services.find((entry) => entry.id === command.serviceId);
      return `Buy ${service?.name ?? command.serviceId} from ${vendorName(command.vendorId)}`;
    }
    case "look":
    case "closeDialogue":
    case "closeVendor":
    case "trackQuest":
      return null;
  }
}

function hasGameplayChange(before: GameState, after: GameState): boolean {
  if (before === after) {
    return false;
  }

  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    if (key === "log" || key === "playLog") {
      continue;
    }

    if (
      (before as unknown as Record<string, unknown>)[key] !==
      (after as unknown as Record<string, unknown>)[key]
    ) {
      return true;
    }
  }

  return false;
}

function applyCommand(state: GameState, command: Command): GameState {
  if (state.dialogue) {
    if (command.type !== "dialogueChoice" && command.type !== "closeDialogue") {
      return state;
    }
  } else if (state.vendorOpen && !itemAction(command)) {
    return state;
  }

  switch (command.type) {
    case "move":
      return moveGame(state, command.dx, command.dy);
    case "pickup":
      return pickupItems(state);
    case "drop":
      return dropInventoryItem(state, command.index);
    case "equip":
      return equipInventoryItem(state, command.index);
    case "use":
      return activateInventoryItem(state, command.index);
    case "quickEat":
      return quickEatGame(state);
    case "unequip":
      return unequipInventorySlot(state, command.slot);
    case "throw":
      return throwInventoryItem(state, command.index, command.targetId);
    case "throwNearest":
      return throwNearestInventoryItem(state);
    case "fire":
      return fireRangedWeaponGame(state, command.targetId);
    case "rest":
      return restGame(state);
    case "wait":
      return waitGame(state);
    case "interact":
      return interactGame(state);
    case "study":
      return studyGame(state);
    case "reflect":
      return reflectGame(state);
    case "lift":
      return liftGame(state);
    case "force":
      return forceGame(state);
    case "sprint":
      return sprintGame(state, command.dx, command.dy);
    case "toggleSneak":
      return toggleSneakGame(state);
    // Look is a presentation-mode signal owned by the UI; it must not mutate game state.
    case "look":
      return state;
    case "craft":
      return craftRecipeGame(state, command.recipeId);
    case "chooseSkillNode":
      return chooseSkillNodeGame(state, command.skillId, command.nodeId, command.mode);
    case "chooseSpecialization":
      return chooseSpecializationGame(state, command.specializationId);
    case "dialogueChoice":
      return chooseDialogueGame(state, command.choiceId);
    case "closeDialogue":
      return closeDialogueGame(state);
    case "buyVendorItem":
      return buyVendorItemGame(state, command.vendorId, command.itemId);
    case "sellVendorItem":
      return sellVendorItemGame(state, command.vendorId, command.index);
    case "buyVendorService":
      return buyVendorServiceGame(state, command.vendorId, command.serviceId);
    case "closeVendor":
      return closeVendorGame(state);
    case "trackQuest":
      return trackQuest(state, command.questId);
  }
}

export function dispatch(state: GameState, command: Command): GameState {
  const next = applyCommand(state, command);

  if (next === state || PLAY_LOG_EXCLUDED.has(command.type) || !hasGameplayChange(state, next)) {
    return next;
  }

  // Failed skill checks still consume a turn (and often practice or resources),
  // so they are actions too. Only commands that change nothing but the event
  // log are excluded as no-ops.
  const message = describePlayerAction(state, command);

  if (message === null) {
    return next;
  }

  return {
    ...next,
    playLog: appendPlayLog(next.playLog ?? [], { turn: next.turns, message }),
  };
}
