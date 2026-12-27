import { ENDING_TITLES } from "../content/endings";
import type { RunSummary } from "../engine/runSummary";
import { useDialogFocus } from "../ui/useDialogFocus";

type RunEndSummaryProps = {
  summary: RunSummary;
  error?: string | null;
  onClose: () => void;
};

export function RunEndSummary({ summary, error, onClose }: RunEndSummaryProps) {
  const dialogRef = useDialogFocus<HTMLDivElement>({ onEscape: onClose });

  return (
    <div
      ref={dialogRef}
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="run-end-title"
      aria-describedby="run-end-description"
      tabIndex={-1}
    >
      <div className="overlay-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">{summary.ending ? "Ending" : "Run complete"}</p>
            <h2 id="run-end-title">
              {summary.ending ? ENDING_TITLES[summary.ending] : "The run ends"}
            </h2>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>
        <p id="run-end-description" className="overlay-copy">
          {summary.epilogue ?? summary.cause}
        </p>
        <ul className="site-list">
          <li className="site-card">
            <h3>{summary.label}</h3>
            <p className="site-kind">
              Level {summary.level} · {summary.xp} XP · {summary.insight} insight
            </p>
          </li>
          <li className="site-card">
            <h3>Journey</h3>
            <p className="site-kind">
              {summary.kills} kills · {summary.turns} turns · day {summary.day}
            </p>
          </li>
        </ul>
        {error ? (
          <p className="games-error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="overlay-copy">
          {error
            ? "The save service could not confirm that this slot was cleared."
            : "The active slot and its save have been cleared. Other slots belong to this player and are untouched."}
        </p>
      </div>
    </div>
  );
}
