import type { CachedSnapshot } from "../platform/localSave";
import { useDialogFocus } from "../ui/useDialogFocus";

type TailRecoveryProps = {
  tail: CachedSnapshot;
  busy: boolean;
  error: string | null;
  onSaveAsNewSlot: () => void;
  onDiscard: () => void;
};

export function TailRecovery({ tail, busy, error, onSaveAsNewSlot, onDiscard }: TailRecoveryProps) {
  const game = tail.save.game;
  const dialogRef = useDialogFocus<HTMLDivElement>();

  return (
    <div
      ref={dialogRef}
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tail-title"
      aria-describedby="tail-description"
      tabIndex={-1}
    >
      <div className="overlay-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Unconfirmed autosave</p>
            <h2 id="tail-title">Recover the unsaved tail?</h2>
          </div>
        </header>
        <p id="tail-description" className="overlay-copy">
          The server-confirmed snapshot is loaded. A newer local autosave was interrupted before it
          could be confirmed. You can preserve it as a new game slot or discard it.
        </p>
        <ul className="site-list">
          <li className="site-card">
            <h3>{game.areas[game.currentArea]?.map.name ?? "Unknown area"}</h3>
            <p className="site-kind">
              Turn {game.turns} · Seed {game.seed} · Based on revision {tail.revision}
            </p>
          </li>
        </ul>
        {error ? (
          <p className="games-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="games-toolbar-actions">
          <button type="button" className="overlay-close" onClick={onSaveAsNewSlot} disabled={busy}>
            Save as new slot
          </button>
          <button
            type="button"
            className="overlay-close games-secondary"
            onClick={onDiscard}
            disabled={busy}
          >
            Discard tail
          </button>
        </div>
      </div>
    </div>
  );
}
