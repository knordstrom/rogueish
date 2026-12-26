import { moveGame } from "./game";
import type { GameState } from "./game";

export type Command = {
  type: "move";
  dx: number;
  dy: number;
};

export function dispatch(state: GameState, command: Command): GameState {
  return moveGame(state, command.dx, command.dy);
}
