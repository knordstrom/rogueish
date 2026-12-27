import type { Command } from "../engine/commands";

export type Direction = readonly [number, number];

/**
 * The eight movement actions and their board-space vectors. Movement actions
 * are the only actions that can be turned into sprint with the Shift modifier.
 */
export const MOVE_VECTORS = {
  moveUp: [0, -1],
  moveDown: [0, 1],
  moveLeft: [-1, 0],
  moveRight: [1, 0],
  moveUpLeft: [-1, -1],
  moveUpRight: [1, -1],
  moveDownLeft: [-1, 1],
  moveDownRight: [1, 1],
} as const satisfies Record<string, Direction>;

export type MoveActionId = keyof typeof MOVE_VECTORS;

export type ActionId =
  | MoveActionId
  | "sprint"
  | "wait"
  | "pickup"
  | "inventory"
  | "drop"
  | "use"
  | "equip"
  | "eat"
  | "look"
  | "interact"
  | "throw"
  | "fire"
  | "rest"
  | "sneak"
  | "recipes"
  | "help";

export type ActionCategory = "movement" | "action" | "panel" | "system";

export type ActionMetadata = {
  id: ActionId;
  label: string;
  category: ActionCategory;
  /** Present for the eight movement actions. */
  direction?: Direction;
  /** Present when the action is a modifier over another action instead of a key. */
  modifier?: "Shift";
  /** Present for actions that open a sidebar tab instead of dispatching a command. */
  panel?: "pack" | "craft";
};

export const ACTIONS: Readonly<Record<ActionId, ActionMetadata>> = {
  moveUp: {
    id: "moveUp",
    label: "Move up",
    category: "movement",
    direction: MOVE_VECTORS.moveUp,
  },
  moveDown: {
    id: "moveDown",
    label: "Move down",
    category: "movement",
    direction: MOVE_VECTORS.moveDown,
  },
  moveLeft: {
    id: "moveLeft",
    label: "Move left",
    category: "movement",
    direction: MOVE_VECTORS.moveLeft,
  },
  moveRight: {
    id: "moveRight",
    label: "Move right",
    category: "movement",
    direction: MOVE_VECTORS.moveRight,
  },
  moveUpLeft: {
    id: "moveUpLeft",
    label: "Move up-left",
    category: "movement",
    direction: MOVE_VECTORS.moveUpLeft,
  },
  moveUpRight: {
    id: "moveUpRight",
    label: "Move up-right",
    category: "movement",
    direction: MOVE_VECTORS.moveUpRight,
  },
  moveDownLeft: {
    id: "moveDownLeft",
    label: "Move down-left",
    category: "movement",
    direction: MOVE_VECTORS.moveDownLeft,
  },
  moveDownRight: {
    id: "moveDownRight",
    label: "Move down-right",
    category: "movement",
    direction: MOVE_VECTORS.moveDownRight,
  },
  sprint: { id: "sprint", label: "Sprint", category: "movement", modifier: "Shift" },
  wait: { id: "wait", label: "Wait", category: "action" },
  pickup: { id: "pickup", label: "Pick up", category: "action" },
  inventory: { id: "inventory", label: "Inventory", category: "panel", panel: "pack" },
  drop: { id: "drop", label: "Drop", category: "panel", panel: "pack" },
  use: { id: "use", label: "Use", category: "panel", panel: "pack" },
  equip: { id: "equip", label: "Equip", category: "panel", panel: "pack" },
  eat: { id: "eat", label: "Eat", category: "action" },
  look: { id: "look", label: "Look", category: "action" },
  interact: { id: "interact", label: "Interact", category: "action" },
  throw: { id: "throw", label: "Throw", category: "action" },
  fire: { id: "fire", label: "Fire", category: "action" },
  rest: { id: "rest", label: "Rest", category: "action" },
  sneak: { id: "sneak", label: "Sneak", category: "action" },
  recipes: { id: "recipes", label: "Recipes", category: "panel", panel: "craft" },
  help: { id: "help", label: "Help", category: "system" },
};

export const ACTION_IDS = Object.keys(ACTIONS) as ActionId[];

export const MODIFIER_ONLY_KEYS: ReadonlySet<string> = new Set([
  "Alt",
  "AltGraph",
  "CapsLock",
  "Control",
  "Fn",
  "FnLock",
  "Hyper",
  "Meta",
  "NumLock",
  "OS",
  "ScrollLock",
  "Shift",
  "Super",
  "Symbol",
  "SymbolLock",
]);

const UNBINDABLE_KEYS: ReadonlySet<string> = new Set([
  "Dead",
  "Esc",
  "Escape",
  "Process",
  "Tab",
  "Unidentified",
]);

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) <= 0x1f) {
      return true;
    }
  }

  return false;
}

/**
 * Whether a `KeyboardEvent.key` value may be stored as a single-key binding.
 * Modifier-only presses, Tab, Escape, and keys a browser cannot identify are
 * reserved; everything else (including Space) is bindable.
 */
export function isBindableKey(key: string): boolean {
  return (
    typeof key === "string" &&
    key.length > 0 &&
    key.length <= 32 &&
    !hasControlCharacter(key) &&
    !MODIFIER_ONLY_KEYS.has(key) &&
    !UNBINDABLE_KEYS.has(key)
  );
}

const SHIFTED_SYMBOL_KEYS: Readonly<Record<string, string>> = {
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/",
  "~": "`",
};

/**
 * What a key would have been without Shift. Shift changes `event.key` ("j"
 * becomes "J" and "8" becomes "*"), so a movement binding stored as the plain
 * key can still be found when Shift is held to sprint. This fallback is used
 * only for Shift; ordinary presses always match the stored value exactly, so
 * "r" and "R" remain separate bindings.
 */
export function unshiftedKey(key: string): string {
  if (key.length !== 1) {
    return key;
  }

  if (key >= "A" && key <= "Z") {
    return key.toLowerCase();
  }

  return SHIFTED_SYMBOL_KEYS[key] ?? key;
}

/**
 * A keymap stores the literal `KeyboardEvent.key` values for each action.
 * Values are case-sensitive on purpose: "r" rests and "R" opens Recipes.
 * Sprint is never a key; it is Shift plus a movement binding unless another
 * action owns the exact shifted key.
 */
export type Keymap = Readonly<Record<ActionId, readonly string[]>>;

export const DEFAULT_KEYMAP: Keymap = {
  moveUp: ["ArrowUp", "8"],
  moveDown: ["ArrowDown", "2"],
  moveLeft: ["ArrowLeft", "4"],
  moveRight: ["ArrowRight", "6"],
  moveUpLeft: ["7"],
  moveUpRight: ["9"],
  moveDownLeft: ["1"],
  moveDownRight: ["3"],
  sprint: [],
  wait: ["5", "."],
  pickup: [",", ";"],
  inventory: ["i"],
  drop: ["d"],
  use: ["u"],
  equip: ["w"],
  eat: ["e"],
  look: ["l"],
  interact: ["a"],
  throw: ["t"],
  fire: ["f"],
  rest: ["r"],
  sneak: ["z"],
  recipes: ["R"],
  help: ["?"],
};

export type ResolvedKey = {
  action: ActionId;
  direction?: Direction;
};

export function isMoveAction(action: ActionId): action is MoveActionId {
  return action in MOVE_VECTORS;
}

export function movementVectorForAction(action: ActionId): Direction | null {
  return isMoveAction(action) ? MOVE_VECTORS[action] : null;
}

export function keyBindingsForAction(
  action: ActionId,
  keymap: Keymap = DEFAULT_KEYMAP,
): readonly string[] {
  return keymap[action];
}

export function actionsForKey(key: string, keymap: Keymap = DEFAULT_KEYMAP): ActionId[] {
  return ACTION_IDS.filter((action) => keymap[action].includes(key));
}

/**
 * Resolve one key press into an action. Shift turns any movement binding into
 * Sprint; for every other action Shift is irrelevant and the key itself carries
 * its case (so Shift+r, which reports "R", resolves to Recipes). If Shift
 * changes the reported key so it no longer exactly matches a movement binding,
 * the unshifted key is tried after any exact action match, so a movement key
 * remapped to "j" still sprints on Shift+j (reported as "J"). Resolution returns
 * the first action in registry order if a keymap has a conflict; use
 * findKeymapIssues to surface conflicts in an editor.
 */
export function resolveKey(
  key: string,
  options: { shift?: boolean; keymap?: Keymap } = {},
): ResolvedKey | null {
  const { shift = false, keymap = DEFAULT_KEYMAP } = options;
  const binding = resolveMovementKey(key, keymap);

  if (binding) {
    return shift ? { action: "sprint", direction: binding.direction } : binding;
  }

  const action = resolveActionKey(key, keymap);

  if (action) {
    return { action };
  }

  if (shift) {
    const unshifted = unshiftedKey(key);

    if (unshifted !== key) {
      const movement = resolveMovementKey(unshifted, keymap);

      if (movement) {
        return { action: "sprint", direction: movement.direction };
      }
    }
  }

  return null;
}

/**
 * Resolve only movement bindings. Look mode uses this so Shift + direction
 * looks instead of sprinting; the optional Shift fallback lets a remapped
 * letter movement key still look in its direction when Shift changes its case.
 */
export function movementForKey(
  key: string,
  keymap: Keymap = DEFAULT_KEYMAP,
  options: { shift?: boolean } = {},
): ResolvedKey | null {
  const direct = resolveMovementKey(key, keymap);

  if (direct) {
    return direct;
  }

  if (options.shift) {
    const unshifted = unshiftedKey(key);

    if (unshifted !== key) {
      return resolveMovementKey(unshifted, keymap);
    }
  }

  return null;
}

function resolveActionKey(key: string, keymap: Keymap): ActionId | null {
  for (const action of ACTION_IDS) {
    if (!isMoveAction(action) && keymap[action].includes(key)) {
      return action;
    }
  }

  return null;
}

function resolveMovementKey(key: string, keymap: Keymap): ResolvedKey | null {
  for (const action of ACTION_IDS) {
    if (isMoveAction(action) && keymap[action].includes(key)) {
      return { action, direction: MOVE_VECTORS[action] };
    }
  }

  return null;
}

const DISPLAY_KEYS: Readonly<Record<string, string>> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  " ": "Space",
  Escape: "Esc",
};

/** Human-readable key label; letters keep their case because bindings are case-sensitive. */
export function displayKey(key: string): string {
  return DISPLAY_KEYS[key] ?? key;
}

export function actionLabel(action: ActionId): string {
  return ACTIONS[action].label;
}

export function keyLabelsForAction(action: ActionId, keymap: Keymap = DEFAULT_KEYMAP): string[] {
  return keymap[action].map(displayKey);
}

/** Joined shortcut label, e.g. ", / ;" for pickup. Empty when the action has no key. */
export function bindingLabelForAction(action: ActionId, keymap: Keymap = DEFAULT_KEYMAP): string {
  return keyLabelsForAction(action, keymap).join(" / ");
}

const COMMAND_ACTIONS: Partial<Record<Command["type"], ActionId>> = {
  interact: "interact",
  pickup: "pickup",
  rest: "rest",
  throwNearest: "throw",
  fire: "fire",
  toggleSneak: "sneak",
  look: "look",
  wait: "wait",
  quickEat: "eat",
};

/**
 * Direct keyboard action for a command. Some actions need a payload (an item
 * or a target), so commands that open the Pack or require a selection do not
 * have a direct binding and return null here.
 */
export function actionForCommand(command: Pick<Command, "type">): ActionId | null {
  return COMMAND_ACTIONS[command.type] ?? null;
}

export type KeymapIssue =
  | { kind: "duplicate"; key: string; action: ActionId }
  | { kind: "conflict"; key: string; actions: ActionId[] };

/**
 * Validate a keymap for an editor: repeated keys within one action and keys
 * shared by multiple actions are both reported. A valid keymap has none.
 */
export function findKeymapIssues(keymap: Keymap = DEFAULT_KEYMAP): KeymapIssue[] {
  const issues: KeymapIssue[] = [];
  const actionsByKey = new Map<string, ActionId[]>();

  for (const action of ACTION_IDS) {
    const seen = new Set<string>();

    for (const key of keymap[action]) {
      if (seen.has(key)) {
        issues.push({ kind: "duplicate", key, action });
      }

      seen.add(key);

      const actions = actionsByKey.get(key) ?? [];

      if (!actions.includes(action)) {
        actions.push(action);
      }

      actionsByKey.set(key, actions);
    }
  }

  for (const [key, actions] of actionsByKey) {
    if (actions.length > 1) {
      issues.push({ kind: "conflict", key, actions });
    }
  }

  return issues;
}

export function keymapHasIssues(keymap: Keymap = DEFAULT_KEYMAP): boolean {
  return findKeymapIssues(keymap).length > 0;
}
