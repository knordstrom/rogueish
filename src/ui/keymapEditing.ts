import {
  ACTION_IDS,
  actionLabel,
  displayKey,
  isBindableKey,
  type ActionId,
  type Keymap,
} from "./keymap";

export type KeyBindingError =
  | { kind: "unbindable"; key: string; action: ActionId }
  | { kind: "duplicate"; key: string; action: ActionId }
  | { kind: "conflict"; key: string; action: ActionId; conflicts: ActionId[] };

export type AddKeyBindingResult =
  { ok: true; keymap: Keymap } | { ok: false; error: KeyBindingError };

/**
 * Add one literal key to an action. The current keymap must stay free of
 * duplicates and cross-action conflicts: a key already used by another action
 * is rejected and named, never stolen. Case is preserved, so "r" and "R" can
 * belong to different actions.
 */
export function addKeyBinding(keymap: Keymap, action: ActionId, key: string): AddKeyBindingResult {
  if (action === "sprint" || !isBindableKey(key)) {
    return { ok: false, error: { kind: "unbindable", key, action } };
  }

  if (keymap[action].includes(key)) {
    return { ok: false, error: { kind: "duplicate", key, action } };
  }

  const conflicts = ACTION_IDS.filter(
    (candidate) => candidate !== action && keymap[candidate].includes(key),
  );

  if (conflicts.length > 0) {
    return { ok: false, error: { kind: "conflict", key, action, conflicts } };
  }

  return {
    ok: true,
    keymap: { ...keymap, [action]: [...keymap[action], key] },
  };
}

/** Remove one binding without touching any other action. Sprint is never editable. */
export function removeKeyBinding(keymap: Keymap, action: ActionId, key: string): Keymap {
  if (action === "sprint" || !keymap[action].includes(key)) {
    return keymap;
  }

  return {
    ...keymap,
    [action]: keymap[action].filter((binding) => binding !== key),
  };
}

function actionNames(actions: readonly ActionId[]): string {
  const labels = actions.map(actionLabel);

  if (labels.length <= 1) {
    return labels[0] ?? "";
  }

  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

/** Accessible error copy for a rejected binding; always names the action involved. */
export function bindingErrorMessage(error: KeyBindingError): string {
  const key = displayKey(error.key);

  if (error.kind === "unbindable") {
    return `"${key}" cannot be bound. Modifier keys, Tab, and Escape are reserved.`;
  }

  if (error.kind === "duplicate") {
    return `${actionLabel(error.action)} already uses "${key}". Choose another key.`;
  }

  return `Cannot bind "${key}" to ${actionLabel(error.action)}: it is already bound to ${actionNames(
    error.conflicts,
  )}. Remove it there first.`;
}
