import { describeLookTarget } from "../engine/look";
import type { LookSelection } from "../engine/look";
import type { GameState } from "../engine/game";

export type LookMode = "choosing" | LookSelection | null;

export type ActiveLookMode = Exclude<LookMode, null>;

export const LOOK_KICKER = "Look";
export const LOOK_PROMPT =
  "Choose a direction to look. Press the same direction again to look one square farther; X or Escape exits.";

export function toggleLookMode(mode: LookMode): LookMode {
  return mode === null ? "choosing" : null;
}

export function lookToward(mode: ActiveLookMode, dx: number, dy: number): LookSelection {
  if (mode !== "choosing" && mode.dx === dx && mode.dy === dy) {
    return mode.distance === 2 ? mode : { dx, dy, distance: 2 };
  }

  return { dx, dy, distance: 1 };
}

export function lookMessage(game: GameState, mode: ActiveLookMode): string {
  return mode === "choosing" ? LOOK_PROMPT : describeLookTarget(game, mode);
}
