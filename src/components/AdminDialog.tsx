import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ACTION_IDS,
  ACTIONS,
  actionLabel,
  displayKey,
  isBindableKey,
  type ActionCategory,
  type ActionId,
} from "../ui/keymap";
import { addKeyBinding, bindingErrorMessage, removeKeyBinding } from "../ui/keymapEditing";
import { useKeymap } from "../ui/keymapContext";
import { useDialogFocus } from "../ui/useDialogFocus";

type AdminDialogProps = {
  onClose: () => void;
};

const CATEGORY_ORDER: readonly ActionCategory[] = ["movement", "action", "panel", "system"];

const CATEGORY_LABELS: Record<ActionCategory, string> = {
  movement: "Movement",
  action: "Actions",
  panel: "Panels",
  system: "System",
};

const EDITABLE_ACTION_IDS = ACTION_IDS.filter((action) => action !== "sprint");

export function AdminDialog({ onClose }: AdminDialogProps) {
  const { keymap, replaceKeymap, resetKeymap } = useKeymap();
  const [captureAction, setCaptureAction] = useState<ActionId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusAction, setFocusAction] = useState<ActionId | null>(null);
  const addButtonRefs = useRef(new Map<ActionId, HTMLButtonElement>());
  const captureStateRef = useRef({ captureAction, keymap, replaceKeymap });

  const dialogRef = useDialogFocus<HTMLDivElement>({
    onEscape: () => {
      if (captureStateRef.current.captureAction) {
        cancelCapture();
        return;
      }

      onClose();
    },
  });

  useLayoutEffect(() => {
    captureStateRef.current = { captureAction, keymap, replaceKeymap };
  });

  // This listener is registered in a layout effect, before useDialogFocus adds
  // its window listener. While a key is being captured it consumes every
  // bindable press and Tab before the focus trap or app shortcuts can see them.
  // Escape is deliberately left to useDialogFocus, whose onEscape cancels the
  // capture above instead of closing the dialog.
  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = captureStateRef.current;
      const action = state.captureAction;

      if (!action || event.key === "Escape") {
        return;
      }

      if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.repeat) {
        return;
      }

      if (!isBindableKey(event.key)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      const result = addKeyBinding(state.keymap, action, event.key);

      if (!result.ok) {
        setError(bindingErrorMessage(result.error));
        setNotice(null);
        return;
      }

      const saved = state.replaceKeymap(result.keymap);

      setError(null);
      setCaptureAction(null);
      setNotice(
        saved
          ? `Bound ${displayKey(event.key)} to ${actionLabel(action)}.`
          : `Bound ${displayKey(event.key)} to ${actionLabel(action)} in this session, but this browser blocked saving; it will be lost on reload.`,
      );
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  useEffect(() => {
    if (!focusAction) {
      return;
    }

    addButtonRefs.current.get(focusAction)?.focus();
    setFocusAction(null);
  }, [focusAction]);

  function cancelCapture() {
    setCaptureAction(null);
    setError(null);
    setNotice("Key capture cancelled.");
  }

  function startCapture(action: ActionId) {
    setCaptureAction(action);
    setError(null);
    setNotice(null);
  }

  function removeBinding(action: ActionId, key: string) {
    const saved = replaceKeymap(removeKeyBinding(keymap, action, key));

    setCaptureAction(null);
    setError(null);
    setNotice(
      saved
        ? `Removed ${displayKey(key)} from ${actionLabel(action)}.`
        : `Removed ${displayKey(key)} from ${actionLabel(action)} in this session, but this browser blocked saving; it will be lost on reload.`,
    );
    setFocusAction(action);
  }

  function handleReset() {
    const cleared = resetKeymap();

    setCaptureAction(null);
    setError(null);
    setNotice(
      cleared
        ? "All key bindings reset to ADOM defaults."
        : "Reset to ADOM defaults in this session, but this browser blocked clearing the saved bindings; they may return on reload.",
    );
  }

  return (
    <div
      ref={dialogRef}
      className="overlay admin-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-title"
      aria-describedby="admin-description"
      tabIndex={-1}
      data-testid="admin-dialog"
    >
      <div className="overlay-panel admin-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Preferences</p>
            <h2 id="admin-title">Admin</h2>
            <p id="admin-description" className="overlay-copy">
              Choose keys for game actions. Changes apply immediately. When this browser allows
              local storage, they are saved for this browser only; they never change your character,
              run, or saves. Press Escape or Close to return to the previous screen.
            </p>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>

        <section className="admin-key-bindings" aria-labelledby="admin-key-bindings-title">
          <div className="admin-toolbar">
            <div>
              <h3 id="admin-key-bindings-title">Key bindings</h3>
              <p className="admin-copy">
                Bindings are case-sensitive: <kbd>r</kbd> and <kbd>R</kbd> are different keys. Shift
                + a movement key sprints unless another action owns the shifted key; that exact
                binding wins. A movement action bound to a shifted key can only sprint. Select Add
                key, then press the key you want; Escape cancels capture without closing Admin.
              </p>
            </div>
            <button type="button" className="admin-reset" onClick={handleReset}>
              Reset to ADOM defaults
            </button>
          </div>

          {captureAction ? (
            <div className="admin-capture" data-testid="key-capture">
              <p role="status" data-testid="key-capture-status">
                Press a key for {actionLabel(captureAction)}. Escape cancels.
              </p>
              <button type="button" className="admin-cancel-capture" onClick={cancelCapture}>
                Cancel capture
              </button>
            </div>
          ) : null}

          {error ? (
            <p className="admin-error" role="alert" data-testid="key-bindings-error">
              {error}
            </p>
          ) : null}

          {notice ? (
            <p className="admin-notice" role="status" data-testid="key-bindings-status">
              {notice}
            </p>
          ) : null}

          <section
            className="admin-sprint"
            aria-labelledby="admin-sprint-title"
            data-testid="sprint-note"
          >
            <h4 id="admin-sprint-title">Sprint</h4>
            <p>
              <kbd>Shift</kbd> + any movement key, unless that shifted key is bound to another
              action (exact bindings win). A movement action bound to a shifted key can only sprint.
              Sprint is not a single-key binding and cannot be edited here.
            </p>
          </section>

          <div className="admin-groups">
            {CATEGORY_ORDER.map((category) => {
              const actions = EDITABLE_ACTION_IDS.filter(
                (action) => ACTIONS[action].category === category,
              );

              if (actions.length === 0) {
                return null;
              }

              return (
                <section
                  key={category}
                  className="admin-group"
                  aria-labelledby={`admin-group-${category}`}
                >
                  <h4 id={`admin-group-${category}`}>{CATEGORY_LABELS[category]}</h4>
                  <ul className="admin-action-list">
                    {actions.map((action) => {
                      const keys = keymap[action];
                      const label = actionLabel(action);

                      return (
                        <li
                          key={action}
                          className="admin-action-row"
                          data-testid={`binding-row-${action}`}
                        >
                          <span id={`binding-label-${action}`} className="admin-action-label">
                            {label}
                          </span>
                          <div
                            className="admin-bindings"
                            role="group"
                            aria-labelledby={`binding-label-${action}`}
                          >
                            {keys.length === 0 ? (
                              <span className="admin-unbound">Unbound</span>
                            ) : (
                              keys.map((key, index) => (
                                <span key={`${key}-${index}`} className="admin-binding">
                                  <kbd>{displayKey(key)}</kbd>
                                  <button
                                    type="button"
                                    className="admin-binding-remove"
                                    aria-label={`Remove ${displayKey(key)} from ${label}`}
                                    onClick={() => removeBinding(action, key)}
                                  >
                                    Remove
                                  </button>
                                </span>
                              ))
                            )}
                            <button
                              type="button"
                              className="admin-add-key"
                              aria-label={`Add key for ${label}`}
                              ref={(element) => {
                                if (element) {
                                  addButtonRefs.current.set(action, element);
                                } else {
                                  addButtonRefs.current.delete(action);
                                }
                              }}
                              onClick={() => startCapture(action)}
                            >
                              Add key
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
