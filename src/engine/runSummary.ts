import { ENDING_TITLES, endingEpilogue } from "../content/endings";
import type { EndingId } from "../content/endings";
import type { GameState } from "./game";

export interface RunSummary {
  label: string;
  level: number;
  xp: number;
  insight: number;
  kills: number;
  turns: number;
  day: number;
  cause: string;
  ending: EndingId | null;
  epilogue: string | null;
}

export function createRunSummary(game: GameState, label: string): RunSummary {
  const epilogue = game.ending ? endingEpilogue(game, game.ending) : null;

  return {
    label,
    level: game.character.level,
    xp: game.character.xp,
    insight: game.character.insight,
    kills: game.character.kills,
    turns: game.turns,
    day: game.clock.day,
    cause: game.ending
      ? `${ENDING_TITLES[game.ending]}. ${epilogue}`
      : (game.deathCause ?? "The run ended."),
    ending: game.ending,
    epilogue,
  };
}
