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
}

export function createRunSummary(game: GameState, label: string): RunSummary {
  return {
    label,
    level: game.character.level,
    xp: game.character.xp,
    insight: game.character.insight,
    kills: game.character.kills,
    turns: game.turns,
    day: game.clock.day,
    cause: game.deathCause ?? "The run ended.",
  };
}
