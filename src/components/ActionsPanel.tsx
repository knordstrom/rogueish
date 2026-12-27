import { useMemo } from "react";
import type { Ref } from "react";
import { nearestVisibleMonster } from "../engine/combat";
import type { Command } from "../engine/commands";
import { availableActions } from "../engine/game";
import type { GameState } from "../engine/game";
import {
  ACTIONS,
  actionForCommand,
  actionLabel,
  bindingLabelForAction,
  keyLabelsForAction,
} from "../ui/keymap";
import type { ActionId, Keymap } from "../ui/keymap";
import { useKeymap } from "../ui/keymapContext";

const MOVE_ACTIONS = ["moveUp", "moveDown", "moveLeft", "moveRight"] as const;
const DIAGONAL_ACTIONS = ["moveUpLeft", "moveUpRight", "moveDownLeft", "moveDownRight"] as const;
const PACK_ACTIONS = ["inventory", "drop", "use", "equip"] as const;

const SPRINT_MODIFIER = ACTIONS.sprint.modifier ?? "Shift";

function keyLabel(action: ActionId, keymap: Keymap, separator: string): string {
  const labels = keyLabelsForAction(action, keymap);
  return labels.length > 0 ? labels.join(separator) : "unbound";
}

function buildHints(keymap: Keymap) {
  const move = MOVE_ACTIONS.map((action) => keyLabel(action, keymap, "/")).join(" ");
  const diagonal = DIAGONAL_ACTIONS.map((action) => keyLabel(action, keymap, "/")).join(" ");
  const pack = PACK_ACTIONS.map((action) => keyLabel(action, keymap, " or ")).join(" ");
  const actionHint = `${SPRINT_MODIFIER} + move: sprint. Wait: ${keyLabel("wait", keymap, " or ")} · Pick up: ${keyLabel("pickup", keymap, " or ")}`;
  const panelHint = `Pack: ${pack} · ${actionLabel("recipes")}: ${keyLabel("recipes", keymap, " / ")} · ${actionLabel("fire")}: ${keyLabel("fire", keymap, " / ")} · ${actionLabel("help")}: ${keyLabel("help", keymap, " / ")}`;

  return { move, diagonal, actionHint, panelHint };
}

function shortcutLabel(command: Command, game: GameState, keymap: Keymap): string | null {
  const action = actionForCommand(command);

  if (!action) {
    return null;
  }

  if (
    command.type === "fire" &&
    command.targetId !== undefined &&
    command.targetId !== nearestVisibleMonster(game)?.id
  ) {
    return null;
  }

  return bindingLabelForAction(action, keymap) || null;
}

type ActionsPanelProps = {
  game: GameState;
  open: boolean;
  onToggle: () => void;
  onAction: (command: Command) => void;
  toggleRef?: Ref<HTMLButtonElement>;
};

export function ActionsPanel({ game, open, onToggle, onAction, toggleRef }: ActionsPanelProps) {
  const { keymap } = useKeymap();
  const actions = useMemo(() => (open ? availableActions(game) : []), [game, open]);
  const hints = useMemo(() => buildHints(keymap), [keymap]);

  return (
    <div className="map-actions">
      <button
        type="button"
        className="map-actions-toggle"
        aria-expanded={open}
        aria-controls="map-actions-panel"
        data-testid="actions-toggle"
        ref={toggleRef}
        onClick={onToggle}
      >
        Actions
      </button>
      <section
        id="map-actions-panel"
        className="map-actions-panel"
        role="region"
        aria-label="Available actions"
        tabIndex={0}
        hidden={!open}
        data-testid="actions-panel"
      >
        <h2>Actions</h2>
        <p className="actions-subtitle">Available now</p>
        {actions.length > 0 ? (
          <ul className="actions-list">
            {actions.map((action) => {
              const shortcut = shortcutLabel(action.command, game, keymap);

              return (
                <li key={action.id}>
                  <button
                    type="button"
                    className="action-button"
                    aria-label={action.label}
                    onClick={() => onAction(action.command)}
                  >
                    <span>{action.label}</span>
                    {shortcut ? <kbd className="action-shortcut">{shortcut}</kbd> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="actions-empty">No actions available.</p>
        )}
        <p className="actions-hint">
          Move: {hints.move} · diagonals {hints.diagonal}.
          <br />
          {hints.actionHint}
          <br />
          {hints.panelHint}
          <br />
          Items: use and equip from the Pack tab.
        </p>
      </section>
    </div>
  );
}
