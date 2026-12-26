import {
  dropInventoryItem,
  equipInventoryItem,
  moveGame,
  pickupItems,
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
  chooseSkillNodeGame,
  chooseSpecializationGame,
} from "./game";
import type { GameState } from "./game";
import type { SkillId } from "../content/skills";
import type { Equipment } from "./items";

export type Command =
  | { type: "move"; dx: number; dy: number }
  | { type: "pickup" }
  | { type: "drop"; index: number }
  | { type: "equip"; index: number }
  | { type: "use"; index: number }
  | { type: "unequip"; slot: keyof Equipment }
  | { type: "throw"; index: number; targetId?: string }
  | { type: "throwNearest" }
  | { type: "rest" }
  | { type: "interact" }
  | { type: "study" }
  | { type: "reflect" }
  | { type: "lift" }
  | { type: "force" }
  | { type: "sprint"; dx: number; dy: number }
  | { type: "toggleSneak" }
  | {
      type: "chooseSkillNode";
      skillId: SkillId;
      nodeId: string;
      mode: "regular" | "insight";
    }
  | { type: "chooseSpecialization"; specializationId: string };

export function dispatch(state: GameState, command: Command): GameState {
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
    case "unequip":
      return unequipInventorySlot(state, command.slot);
    case "throw":
      return throwInventoryItem(state, command.index, command.targetId);
    case "throwNearest":
      return throwNearestInventoryItem(state);
    case "rest":
      return restGame(state);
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
    case "chooseSkillNode":
      return chooseSkillNodeGame(state, command.skillId, command.nodeId, command.mode);
    case "chooseSpecialization":
      return chooseSpecializationGame(state, command.specializationId);
  }
}
