import type { GameState } from "../engine/game";

type TopbarProps = {
  name: string;
  version: string;
  game: GameState | null;
  onNewGame: () => void;
  onOpenOvermap: () => void;
  onAbandon: () => void;
};

export function Topbar({ name, version, game, onNewGame, onOpenOvermap, onAbandon }: TopbarProps) {
  const areaName = game ? game.areas[game.currentArea]!.map.name : "No run";

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          @
        </span>
        <h1>{name}</h1>
        <span className="version">v{version}</span>
      </div>
      <p className="game-status" aria-live="polite">
        <span data-testid="area-label">{areaName}</span>
        {game ? (
          <>
            <span className="status-separator" aria-hidden="true">
              ·
            </span>
            <span data-testid="turn-label">Turn {game.turns}</span>
            <span className="status-separator" aria-hidden="true">
              ·
            </span>
            <span>
              Seed <span data-testid="seed-label">{game.seed}</span>
            </span>
          </>
        ) : null}
      </p>
      <div className="topbar-actions">
        <button type="button" className="overmap-button" onClick={onOpenOvermap} disabled={!game}>
          Overmap
        </button>
        <button type="button" className="new-game" onClick={onNewGame}>
          New game
        </button>
        <button type="button" className="abandon-button" onClick={onAbandon} disabled={!game}>
          Abandon
        </button>
      </div>
    </header>
  );
}
