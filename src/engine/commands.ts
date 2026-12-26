import {
  dropInventoryItem,
  equipInventoryItem,
  moveGame,
  pickupItems,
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
  | { type: "unequip"; slot: keyof Equipment };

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
  }
}
