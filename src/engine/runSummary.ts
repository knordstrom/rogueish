import { ENDING_TITLES, endingEpilogue } from "../content/endings";
import type { EndingId } from "../content/endings";
import type { PlayLogEntry } from "./character";
import type { GameState } from "./game";

const RECENT_ACTION_LIMIT = 10;
const ENDING_REASONS: Record<EndingId, string> = {
  bind: "You chose to bind the Current.",
  seal: "You chose to seal the Resonator.",
};
const FALLBACK_REASON = "The run ended.";

export interface RunSummary {
  label: string;
  level: number;
  xp: number;
  insight: number;
  kills: number;
  turns: number;
  day: number;
  cause: string;
  reason: string;
  recentActions: PlayLogEntry[];
  ending: EndingId | null;
  epilogue: string | null;
}

export function createRunSummary(game: GameState, label: string): RunSummary {
  const epilogue = game.ending ? endingEpilogue(game, game.ending) : null;
  const cause = game.ending
    ? `${ENDING_TITLES[game.ending]}. ${epilogue}`
    : (game.deathCause ?? FALLBACK_REASON);

  return {
    label,
    level: game.character.level,
    xp: game.character.xp,
    insight: game.character.insight,
    kills: game.character.kills,
    turns: game.turns,
    day: game.clock.day,
    cause,
    reason: game.ending ? ENDING_REASONS[game.ending] : cause,
    recentActions: (game.playLog ?? []).slice(-RECENT_ACTION_LIMIT),
    ending: game.ending,
    epilogue,
  };
}
