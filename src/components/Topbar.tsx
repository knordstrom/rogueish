import type { GameState } from "../engine/game";
import { bindingLabelForAction, keyLabelsForAction } from "../ui/keymap";
import { useKeymap } from "../ui/keymapContext";

type TopbarProps = {
  name: string;
  version: string;
  game: GameState | null;
  onNewGame: () => void;
  onOpenHelp: () => void;
  onOpenAdmin: () => void;
  onOpenDisplay: () => void;
  onOpenOvermap: () => void;
  onAbandon: () => void;
  onOpenGames?: () => void;
  onSaveNow?: () => void;
  syncStatus?: string | null;
  paused?: boolean;
  busy?: boolean;
  newGameDisabled?: boolean;
};

export function Topbar({
  name,
  version,
  game,
  onNewGame,
  onOpenHelp,
  onOpenAdmin,
  onOpenDisplay,
  onOpenOvermap,
  onAbandon,
  onOpenGames,
  onSaveNow,
  syncStatus,
  paused = false,
  busy = false,
  newGameDisabled = false,
}: TopbarProps) {
  const { keymap } = useKeymap();
  const areaName = game ? game.areas[game.currentArea]!.map.name : "No run";
  const helpShortcut = bindingLabelForAction("help", keymap);
  const helpKeyshortcuts = keyLabelsForAction("help", keymap).join(" ");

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
        {syncStatus ? (
          <>
            <span className="status-separator" aria-hidden="true">
              ·
            </span>
            <span
              className={`sync-status${paused ? " sync-status--paused" : ""}`}
              data-testid="sync-status"
            >
              {syncStatus}
            </span>
          </>
        ) : null}
      </p>
      <div className="topbar-actions">
        <button
          type="button"
          className="overmap-button"
          onClick={onOpenHelp}
          disabled={paused}
          aria-haspopup="dialog"
          aria-keyshortcuts={helpKeyshortcuts || undefined}
          data-testid="help-button"
          title={helpShortcut ? `Open Help & Controls (${helpShortcut})` : "Open Help & Controls"}
        >
          {helpShortcut ? `Help (${helpShortcut})` : "Help"}
        </button>
        <button
          type="button"
          className="overmap-button"
          onClick={onOpenAdmin}
          aria-haspopup="dialog"
          data-testid="admin-button"
          title="Admin: key bindings"
        >
          Admin
        </button>
        <button
          type="button"
          className="overmap-button"
          onClick={onOpenDisplay}
          aria-haspopup="dialog"
          data-testid="display-button"
          title="Display settings: text size and reduced motion"
        >
          Display
        </button>
        <button type="button" className="overmap-button" onClick={onOpenOvermap} disabled={!game}>
          Overmap
        </button>
        {onOpenGames ? (
          <button
            type="button"
            className="overmap-button"
            onClick={onOpenGames}
            disabled={busy}
            data-testid="games-button"
          >
            Games
          </button>
        ) : null}
        {onSaveNow ? (
          <button
            type="button"
            className="overmap-button"
            onClick={onSaveNow}
            disabled={!game || busy}
            data-testid="save-now"
          >
            Save now
          </button>
        ) : null}
        <button type="button" className="new-game" onClick={onNewGame} disabled={newGameDisabled}>
          New game
        </button>
        <button type="button" className="abandon-button" onClick={onAbandon} disabled={!game}>
          Abandon
        </button>
      </div>
    </header>
  );
}
