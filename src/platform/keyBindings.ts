import {
  ACTION_IDS,
  DEFAULT_KEYMAP,
  findKeymapIssues,
  isBindableKey,
  type ActionId,
  type Keymap,
} from "../ui/keymap";

/** Local browser preference; key bindings never enter game state, saves, or the server. */
export const KEY_BINDINGS_STORAGE_KEY = "rogueish.keyBindings";

/** Only actions whose bindings differ from the defaults are stored. */
export type KeyBindingsOverrides = Partial<Record<ActionId, readonly string[]>>;

function browserStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidBindingList(value: unknown): value is string[] {
  if (!Array.isArray(value)) {
    return false;
  }

  const seen = new Set<string>();

  for (const key of value) {
    if (typeof key !== "string" || !isBindableKey(key) || seen.has(key)) {
      return false;
    }

    seen.add(key);
  }

  return true;
}

function sameBindings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((key, index) => key === right[index]);
}

/**
 * Validate a stored override payload. Unknown action names, non-arrays, invalid
 * keys, and duplicate keys inside one action are ignored, so corrupt data can
 * never replace a valid default binding.
 */
export function parseKeyOverrides(raw: string | null): KeyBindingsOverrides {
  if (!raw) {
    return {};
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }

  if (!isRecord(parsed)) {
    return {};
  }

  const overrides: KeyBindingsOverrides = {};

  for (const action of ACTION_IDS) {
    if (action === "sprint" || !Object.prototype.hasOwnProperty.call(parsed, action)) {
      continue;
    }

    const value = parsed[action];

    if (isValidBindingList(value)) {
      overrides[action] = [...value];
    }
  }

  return overrides;
}

function buildKeymap(
  defaults: Keymap,
  overrides: KeyBindingsOverrides,
  allowed: ReadonlySet<ActionId>,
): Keymap {
  const result = {} as Record<ActionId, readonly string[]>;

  for (const action of ACTION_IDS) {
    if (action === "sprint") {
      result[action] = [];
      continue;
    }

    const override = allowed.has(action) ? overrides[action] : undefined;
    result[action] = override ? [...override] : [...defaults[action]];
  }

  return result;
}

/**
 * Merge valid overrides over the defaults and then guarantee the result has no
 * duplicates or cross-action conflicts. If an override conflicts with a default
 * or another override, the overrides involved are dropped (their defaults stay)
 * until the map is valid; unrelated overrides are kept. As a last resort the
 * ADOM defaults are returned.
 */
export function applyKeyOverrides(
  overrides: KeyBindingsOverrides,
  defaults: Keymap = DEFAULT_KEYMAP,
): Keymap {
  const sanitized: KeyBindingsOverrides = {};

  for (const action of ACTION_IDS) {
    if (action === "sprint") {
      continue;
    }

    const bindings = overrides[action];

    if (bindings && isValidBindingList(bindings)) {
      sanitized[action] = [...bindings];
    }
  }

  const allowed = new Set<ActionId>(Object.keys(sanitized) as ActionId[]);

  while (allowed.size > 0) {
    const candidate = buildKeymap(defaults, sanitized, allowed);
    const issues = findKeymapIssues(candidate);

    if (issues.length === 0) {
      return candidate;
    }

    const offenders = new Set<ActionId>();

    for (const issue of issues) {
      if (issue.kind === "duplicate") {
        if (allowed.has(issue.action)) {
          offenders.add(issue.action);
        }
        continue;
      }

      for (const action of issue.actions) {
        if (allowed.has(action)) {
          offenders.add(action);
        }
      }
    }

    if (offenders.size === 0) {
      break;
    }

    for (const offender of offenders) {
      allowed.delete(offender);
    }
  }

  return buildKeymap(defaults, sanitized, new Set());
}

/** The minimal override object for a keymap: only actions that differ from the defaults. */
export function keymapToOverrides(
  keymap: Keymap,
  defaults: Keymap = DEFAULT_KEYMAP,
): KeyBindingsOverrides {
  const overrides: KeyBindingsOverrides = {};

  for (const action of ACTION_IDS) {
    if (action === "sprint") {
      continue;
    }

    const bindings = keymap[action];

    if (isValidBindingList(bindings) && !sameBindings(bindings, defaults[action])) {
      overrides[action] = [...bindings];
    }
  }

  return overrides;
}

/** Read this browser's bindings, falling back safely to the ADOM defaults. */
export function loadKeymap(storage: Storage | null = browserStorage()): Keymap {
  if (!storage) {
    return applyKeyOverrides({});
  }

  try {
    return applyKeyOverrides(parseKeyOverrides(storage.getItem(KEY_BINDINGS_STORAGE_KEY)));
  } catch {
    return applyKeyOverrides({});
  }
}

/**
 * Persist only the differences from the defaults, after validating them again.
 * A storage failure returns false while the caller's in-memory keymap still applies.
 */
export function saveKeymap(keymap: Keymap, storage: Storage | null = browserStorage()): boolean {
  if (!storage) {
    return false;
  }

  const validKeymap = applyKeyOverrides(keymapToOverrides(keymap));
  const overrides = keymapToOverrides(validKeymap);

  try {
    if (Object.keys(overrides).length === 0) {
      storage.removeItem(KEY_BINDINGS_STORAGE_KEY);
    } else {
      storage.setItem(KEY_BINDINGS_STORAGE_KEY, JSON.stringify(overrides));
    }

    return true;
  } catch {
    return false;
  }
}

/** Restore the ADOM defaults by removing this browser's saved overrides. */
export function clearKeymap(storage: Storage | null = browserStorage()): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.removeItem(KEY_BINDINGS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
