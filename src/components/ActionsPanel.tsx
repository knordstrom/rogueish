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

const MOVE_HINT = (["moveUp", "moveDown", "moveLeft", "moveRight"] as const)
  .map((action) => keyLabelsForAction(action).join("/"))
  .join(" ");

const DIAGONAL_HINT = (["moveUpLeft", "moveUpRight", "moveDownLeft", "moveDownRight"] as const)
  .map((action) => keyLabelsForAction(action).join("/"))
  .join(" ");

const PACK_KEY_HINT = (["inventory", "drop", "use", "equip"] as const)
  .map((action) => keyLabelsForAction(action).join(" or "))
  .join(" ");

const SPRINT_MODIFIER = ACTIONS.sprint.modifier ?? "Shift";
const ACTION_HINT = `${SPRINT_MODIFIER} + move: sprint. Wait: ${keyLabelsForAction("wait").join(" or ")} · Pick up: ${keyLabelsForAction("pickup").join(" or ")}`;

const PANEL_HINT = `Pack: ${PACK_KEY_HINT} · ${actionLabel("recipes")}: ${bindingLabelForAction("recipes")} · ${actionLabel("fire")}: ${bindingLabelForAction("fire")} · ${actionLabel("help")}: ${bindingLabelForAction("help")}`;

function shortcutLabel(command: Command, game: GameState): string | null {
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

  return bindingLabelForAction(action);
}

type ActionsPanelProps = {
  game: GameState;
  open: boolean;
  onToggle: () => void;
  onAction: (command: Command) => void;
  toggleRef?: Ref<HTMLButtonElement>;
};

export function ActionsPanel({ game, open, onToggle, onAction, toggleRef }: ActionsPanelProps) {
  const actions = useMemo(() => (open ? availableActions(game) : []), [game, open]);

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
              const shortcut = shortcutLabel(action.command, game);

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
          Move: {MOVE_HINT} · diagonals {DIAGONAL_HINT}.
          <br />
          {ACTION_HINT}
          <br />
          {PANEL_HINT}
          <br />
          Items: use and equip from the Pack tab.
        </p>
      </section>
    </div>
  );
}
