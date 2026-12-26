import { CharacterSheet } from "./CharacterSheet";
import type { Command } from "../engine/commands";
import type { GameState } from "../engine/game";

type CharacterPaneProps = {
  game?: GameState | null;
  onCommand?: (command: Command) => void;
};

export function CharacterPane({ game, onCommand }: CharacterPaneProps) {
  return (
    <aside
      className="character-pane"
      data-testid="character-pane"
      aria-label="Character and skills"
    >
      {game && onCommand ? (
        <CharacterSheet game={game} onCommand={onCommand} />
      ) : (
        <>
          <h2>Character and skills</h2>
          <p>Start a run to see abilities, practice, and derived stats.</p>
        </>
      )}
    </aside>
  );
}
