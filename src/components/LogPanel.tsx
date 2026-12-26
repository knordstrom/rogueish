import type { GameState } from "../engine/game";

type LogPanelProps = {
  game: GameState;
};

export function LogPanel({ game }: LogPanelProps) {
  const entries = game.log.slice(-80).reverse();

  return (
    <div className="log-panel" data-testid="log-panel">
      <h2>Log</h2>
      {entries.length === 0 ? (
        <p>No events yet.</p>
      ) : (
        <ol className="log-list">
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
    </div>
  );
}
