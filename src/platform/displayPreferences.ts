export const DISPLAY_PREFERENCES_STORAGE_KEY = "rogueish.displayPreferences";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export type TextSizePreference = "normal" | "large" | "larger";
export type MotionPreference = "system" | "reduced" | "full";

export type DisplayPreferences = {
  textSize: TextSizePreference;
  motion: MotionPreference;
};

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  textSize: "normal",
  motion: "system",
};

const TEXT_SIZE_PREFERENCES: readonly TextSizePreference[] = ["normal", "large", "larger"];
const MOTION_PREFERENCES: readonly MotionPreference[] = ["system", "reduced", "full"];

function isTextSizePreference(value: unknown): value is TextSizePreference {
  return typeof value === "string" && (TEXT_SIZE_PREFERENCES as readonly string[]).includes(value);
}

function isMotionPreference(value: unknown): value is MotionPreference {
  return typeof value === "string" && (MOTION_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Reads a stored preference payload. Malformed or unknown values fall back to the
 * defaults one field at a time, so a bad text size cannot discard a valid motion
 * choice and vice versa.
 */
export function parseDisplayPreferences(raw: string | null): DisplayPreferences {
  if (!raw) {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }

  if (typeof parsed !== "object" || parsed === null) {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }

  const stored = parsed as Record<string, unknown>;

  return {
    textSize: isTextSizePreference(stored.textSize)
      ? stored.textSize
      : DEFAULT_DISPLAY_PREFERENCES.textSize,
    motion: isMotionPreference(stored.motion) ? stored.motion : DEFAULT_DISPLAY_PREFERENCES.motion,
  };
}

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

/** Preferences are local UI state; an unavailable storage falls back to defaults. */
export function loadDisplayPreferences(
  storage: Storage | null = browserStorage(),
): DisplayPreferences {
  if (!storage) {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }

  try {
    return parseDisplayPreferences(storage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }
}

/** Returns false when storage is unavailable, but still lets the in-memory choice apply. */
export function saveDisplayPreferences(
  preferences: DisplayPreferences,
  storage: Storage | null = browserStorage(),
): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

/** System follows the browser; Reduced and Full are explicit overrides. */
export function resolveReducedMotion(
  motion: MotionPreference,
  systemPrefersReducedMotion: boolean,
): boolean {
  if (motion === "reduced") {
    return true;
  }

  if (motion === "full") {
    return false;
  }

  return systemPrefersReducedMotion;
}

export function reducedMotionMediaQuery(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }

  try {
    return window.matchMedia(REDUCED_MOTION_QUERY);
  } catch {
    return null;
  }
}

export function prefersReducedMotion(): boolean {
  return reducedMotionMediaQuery()?.matches ?? false;
}

/**
 * The document attributes drive CSS text scaling and the reduced-motion guard. The
 * map canvas keeps its own fixed glyph size and reads the effective motion state
 * through the React hook instead.
 */
export function applyDisplayPreferences(
  preferences: DisplayPreferences,
  systemPrefersReducedMotion: boolean,
): void {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;

  root.dataset.textSize = preferences.textSize;
  root.dataset.motion = resolveReducedMotion(preferences.motion, systemPrefersReducedMotion)
    ? "reduced"
    : "full";
}
