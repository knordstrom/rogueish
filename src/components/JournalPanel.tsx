import type { GameState } from "../engine/game";
import { progressFor, questCatalog } from "../engine/quests";

type JournalPanelProps = {
  game: GameState;
  onTrack?: (questId: string) => void;
};

export function JournalPanel({ game, onTrack }: JournalPanelProps) {
  const catalog = questCatalog(game.seed);
  const active = Object.values(catalog).filter(
    (quest) => game.quests.accepted[quest.id] && !game.quests.completed.includes(quest.id),
  );
  const completed = Object.values(catalog).filter((quest) =>
    game.quests.completed.includes(quest.id),
  );

  return (
    <section className="journal-panel" aria-labelledby="journal-heading">
      <header className="journal-header">
        <p className="journal-kicker">Quests</p>
        <h2 id="journal-heading">Journal</h2>
      </header>

      <section className="journal-section" aria-labelledby="journal-active-heading">
        <h3 id="journal-active-heading">Active quests</h3>
        {active.length > 0 ? (
          <ul className="journal-quest-list">
            {active.map((quest) => (
              <li key={quest.id} className="journal-quest">
                <div className="journal-quest-heading">
                  <h4>{quest.name}</h4>
                  {game.quests.tracked === quest.id ? (
                    <span className="journal-tracked">Tracked</span>
                  ) : onTrack ? (
                    <button
                      type="button"
                      className="journal-track"
                      aria-label={`Track ${quest.name}`}
                      onClick={() => onTrack(quest.id)}
                    >
                      Track
                    </button>
                  ) : null}
                </div>
                <p className="journal-summary">{quest.summary}</p>
                <p className="journal-hint">{quest.hint}</p>
                <ul className="journal-objectives">
                  {quest.objectives.map((objective) => (
                    <li key={objective.id} className="journal-objective">
                      <span className="journal-objective-text">{objective.text}</span>
                      <span className="journal-progress">
                        {progressFor(game.quests, quest.id, objective.id)} / {objective.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="journal-empty">No active quests.</p>
        )}
      </section>

      <section className="journal-section" aria-labelledby="journal-completed-heading">
        <h3 id="journal-completed-heading">Completed quests</h3>
        {completed.length > 0 ? (
          <ul className="journal-quest-list">
            {completed.map((quest) => (
              <li key={quest.id} className="journal-quest journal-quest--completed">
                <h4>{quest.name}</h4>
                <p className="journal-summary">{quest.summary}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="journal-empty">No completed quests yet.</p>
        )}
      </section>
    </section>
  );
}
