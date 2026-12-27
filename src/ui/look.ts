import { describeLookTarget } from "../engine/look";
import type { LookSelection } from "../engine/look";
import type { GameState } from "../engine/game";
import { bindingLabelForAction, DEFAULT_KEYMAP, type Keymap } from "./keymap";

export type LookMode = "choosing" | LookSelection | null;

export type ActiveLookMode = Exclude<LookMode, null>;

export const LOOK_KICKER = "Look";

/** The prompt names the player's current Look key, not a stale default. */
export function lookPrompt(keymap: Keymap = DEFAULT_KEYMAP): string {
  const lookKey = bindingLabelForAction("look", keymap);
  return `Choose a direction to look. Press the same direction again to look one square farther; ${
    lookKey ? `${lookKey} or ` : ""
  }Escape exits.`;
}

export const LOOK_PROMPT = lookPrompt();

export function toggleLookMode(mode: LookMode): LookMode {
  return mode === null ? "choosing" : null;
}

export function lookToward(mode: ActiveLookMode, dx: number, dy: number): LookSelection {
  if (mode !== "choosing" && mode.dx === dx && mode.dy === dy) {
    return mode.distance === 2 ? mode : { dx, dy, distance: 2 };
  }

  return { dx, dy, distance: 1 };
}

export function lookMessage(
  game: GameState,
  mode: ActiveLookMode,
  keymap: Keymap = DEFAULT_KEYMAP,
): string {
  return mode === "choosing" ? lookPrompt(keymap) : describeLookTarget(game, mode);
}
