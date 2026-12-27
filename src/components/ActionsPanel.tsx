import { useMemo } from "react";
import type { Ref } from "react";
import type { Command } from "../engine/commands";
import { availableActions } from "../engine/game";
import type { GameState } from "../engine/game";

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
            {actions.map((action) => (
              <li key={action.id}>
                <button
                  type="button"
                  className="action-button"
                  aria-label={action.label}
                  onClick={() => onAction(action.command)}
                >
                  <span>{action.label}</span>
                  {action.shortcut ? (
                    <kbd className="action-shortcut">{action.shortcut}</kbd>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="actions-empty">No actions available.</p>
        )}
        <p className="actions-hint">
          Move: arrows, WASD, vi, or numpad.
          <br />
          Shift + move: sprint.
          <br />
          Items: use and equip from the Pack tab.
          <br />
          F: fire an equipped ranged weapon with matching ammo.
        </p>
      </section>
    </div>
  );
}
