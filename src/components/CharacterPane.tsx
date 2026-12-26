import { CharacterSheet } from "./CharacterSheet";
import type { Command } from "../engine/commands";
import type { GameState } from "../engine/game";
import type { SkillId } from "../content/skills";

type CharacterPaneProps = {
  game?: GameState | null;
  onCommand?: (command: Command) => void;
  onOpenSkillTree?: (skillId: SkillId) => void;
};

export function CharacterPane({ game, onCommand, onOpenSkillTree }: CharacterPaneProps) {
  return (
    <aside
      className="character-pane"
      data-testid="character-pane"
      aria-label="Character and skills"
    >
      {game && onCommand ? (
        <CharacterSheet game={game} onCommand={onCommand} onOpenSkillTree={onOpenSkillTree} />
      ) : (
        <>
          <h2>Character and skills</h2>
          <p>Start a run to see abilities, practice, and derived stats.</p>
        </>
      )}
    </aside>
  );
}
