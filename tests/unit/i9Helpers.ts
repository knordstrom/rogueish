import type { CallingId } from "../../src/content/callings";
import { autoSpendRemaining, creationStartValues } from "../../src/engine/creation";
import { createGame, moveGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";

export function newHeroGame(seed = 12345, calling: CallingId = "hearth_cook"): GameState {
  return createGame(seed, {
    name: "Mira",
    calling,
    abilities: autoSpendRemaining(calling, creationStartValues(calling)),
  });
}

export function moveMany(state: GameState, dx: number, dy: number, count: number): GameState {
  let next = state;

  for (let step = 0; step < count; step += 1) {
    next = moveGame(next, dx, dy);
  }

  return next;
}
