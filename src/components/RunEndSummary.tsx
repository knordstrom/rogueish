import { ENDING_TITLES } from "../content/endings";
import type { RunSummary } from "../engine/runSummary";
import { useDialogFocus } from "../ui/useDialogFocus";

const RECENT_ACTION_LIMIT = 10;

type RunEndSummaryProps = {
  summary: RunSummary;
  error?: string | null;
  onClose: () => void;
};

export function RunEndSummary({ summary, error, onClose }: RunEndSummaryProps) {
  const dialogRef = useDialogFocus<HTMLDivElement>({ onEscape: onClose });
  const recentActions = summary.recentActions.slice(-RECENT_ACTION_LIMIT);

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
            <p className="overlay-kicker">{summary.ending ? "Ending" : "Run ended"}</p>
            <h2 id="run-end-title">
              {summary.ending ? ENDING_TITLES[summary.ending] : "The run ends"}
            </h2>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>
        <section className="run-end-section" aria-labelledby="run-end-what-title">
          <h3 id="run-end-what-title" className="run-end-section-title">
            What happened
          </h3>
          <p id="run-end-description" className="overlay-copy">
            {summary.epilogue ?? "This run has ended."}
          </p>
        </section>
        <section className="run-end-reason" aria-labelledby="run-end-reason-title">
          <h3 id="run-end-reason-title" className="run-end-reason-title">
            Why it ended
          </h3>
          <p className="run-end-reason-copy">{summary.reason}</p>
        </section>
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
        <section className="run-end-section" aria-labelledby="run-end-actions-title">
          <h3 id="run-end-actions-title" className="run-end-section-title">
            Last 10 play-log entries
          </h3>
          {recentActions.length === 0 ? (
            <p className="log-empty">No player actions were recorded.</p>
          ) : (
            <>
              <p className="run-end-actions-note">Oldest first.</p>
              <ol className="log-list" data-testid="run-end-actions">
                {recentActions.map((entry, index) => (
                  <li key={`${entry.turn}-${index}-${entry.message}`} className="log-entry">
                    <span className="log-turn">T{entry.turn}</span> {entry.message}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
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
