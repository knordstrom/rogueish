import {
  dropInventoryItem,
  equipInventoryItem,
  moveGame,
  pickupItems,
  restGame,
  throwInventoryItem,
  throwNearestInventoryItem,
  unequipInventorySlot,
  activateInventoryItem,
} from "./game";
import type { GameState } from "./game";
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
  | { type: "rest" };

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
  }
}
