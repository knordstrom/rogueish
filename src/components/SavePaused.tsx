type SavePausedProps = {
  reason: string;
  busy: boolean;
  onRetry: () => void;
  onOpenGames: () => void;
};

export function SavePaused({ reason, busy, onRetry, onOpenGames }: SavePausedProps) {
  return (
    <div className="save-paused" role="alert" data-testid="save-paused">
      <div>
        <p className="save-paused-title">Save paused</p>
        <p className="save-paused-reason">{reason}</p>
      </div>
      <div className="save-paused-actions">
        <button type="button" className="overlay-close" onClick={onRetry} disabled={busy}>
          Retry save
        </button>
        <button
          type="button"
          className="overlay-close games-secondary"
          onClick={onOpenGames}
          disabled={busy}
        >
          Open Games
        </button>
      </div>
    </div>
  );
}
