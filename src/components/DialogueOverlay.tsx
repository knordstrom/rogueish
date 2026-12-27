import { getNpcTemplate, npcRoleName } from "../content/npcs";
import type { Command } from "../engine/commands";
import { dialogueNode } from "../engine/dialogue";
import type { GameState } from "../engine/game";
import { useDialogFocus } from "../ui/useDialogFocus";

type DialogueOverlayProps = {
  game: GameState;
  onCommand: (command: Command) => void;
  onClose: () => void;
};

function findNpc(game: GameState, npcId: string) {
  const local = (game.npcs[game.currentArea] ?? []).find((npc) => npc.id === npcId);

  if (local) {
    return local;
  }

  for (const npcs of Object.values(game.npcs)) {
    const found = npcs.find((npc) => npc.id === npcId);

    if (found) {
      return found;
    }
  }

  return undefined;
}

export function DialogueOverlay({ game, onCommand, onClose }: DialogueOverlayProps) {
  const node = dialogueNode(game);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    active: node !== null,
    onEscape: onClose,
  });

  if (!node) {
    return null;
  }

  const npcId = game.dialogue?.npcId ?? "";
  const template = getNpcTemplate(npcId);
  const npc = findNpc(game, npcId);
  const name = npc?.name ?? template?.names[0] ?? npcId;
  const color = npc?.color ?? "#e6b45d";
  const role = template ? npcRoleName(template.role) : "Conversation";

  return (
    <div
      ref={dialogRef}
      className="overlay dialogue-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialogue-heading"
      aria-describedby="dialogue-text"
      tabIndex={-1}
    >
      <div className="overlay-panel dialogue-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">{role}</p>
            <h2 id="dialogue-heading">Talk to {name}</h2>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="dialogue-npc">
          <span
            className="dialogue-npc-glyph"
            style={{ color, borderColor: color }}
            aria-hidden="true"
          >
            {template?.glyph ?? "?"}
          </span>
          <div>
            <p className="dialogue-npc-name">{name}</p>
            <p className="dialogue-npc-role">{role}</p>
          </div>
        </div>

        <p id="dialogue-text" className="dialogue-text">
          {node.text}
        </p>

        {node.choices.length > 0 ? (
          <div className="dialogue-choices" role="group" aria-label="Dialogue choices">
            {node.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className="dialogue-choice"
                onClick={() => onCommand({ type: "dialogueChoice", choiceId: choice.id })}
              >
                {choice.text}
              </button>
            ))}
          </div>
        ) : (
          <p className="dialogue-empty">Nothing more to say.</p>
        )}
      </div>
    </div>
  );
}
