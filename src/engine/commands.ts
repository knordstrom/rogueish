import {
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

export function dispatch(state: GameState, command: Command): GameState {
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
