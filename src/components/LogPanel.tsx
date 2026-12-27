import { useId } from "react";
import type { GameState } from "../engine/game";

type LogPanelProps = {
  game: GameState;
};

/**
 * The Log tab holds two sections: "Play log" for the player's own actions and
 * "Events" for world and combat events. Both list their full retained log newest
 * first; the engine caps the play log at 500 entries and events at 200.
 */
export function LogPanel({ game }: LogPanelProps) {
  const playLogHeadingId = useId();
  const eventsHeadingId = useId();
  const playEntries = game.playLog.slice().reverse();
  const entries = game.log.slice().reverse();

  return (
    <div className="log-panel" data-testid="log-panel">
      <section className="log-section" aria-labelledby={playLogHeadingId} data-testid="play-log">
        <h2 id={playLogHeadingId}>Play log</h2>
        {playEntries.length === 0 ? (
          <p className="log-empty">No player actions yet.</p>
        ) : (
          <ol className="log-list" data-testid="play-log-list">
            {playEntries.map((entry, index) => (
              <li key={`${entry.turn}-${index}-${entry.message}`} className="log-entry">
                <span className="log-turn">T{entry.turn}</span> {entry.message}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="log-section" aria-labelledby={eventsHeadingId} data-testid="event-log">
        <h2 id={eventsHeadingId}>Events</h2>
        {entries.length === 0 ? (
          <p className="log-empty">No events yet.</p>
        ) : (
          <ol className="log-list" data-testid="event-log-list">
            {entries.map((entry, index) => (
              <li
                key={`${entry.turn}-${index}-${entry.message}`}
                className={`log-entry log-entry--${entry.tone}`}
              >
                <span className="log-turn">T{entry.turn}</span> {entry.message}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
