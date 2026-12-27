import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DISPLAY_PREFERENCES,
  DISPLAY_PREFERENCES_STORAGE_KEY,
  applyDisplayPreferences,
  loadDisplayPreferences,
  parseDisplayPreferences,
  prefersReducedMotion,
  reducedMotionMediaQuery,
  resolveReducedMotion,
  saveDisplayPreferences,
} from "../../src/platform/displayPreferences";
import type { DisplayPreferences, MotionPreference } from "../../src/platform/displayPreferences";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  keys(): string[] {
    return [...this.values.keys()];
  }
}

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  delete document.documentElement.dataset.textSize;
  delete document.documentElement.dataset.motion;
  vi.restoreAllMocks();
});

describe("display preference payloads", () => {
  it("defaults to Normal text and System motion", () => {
    expect(parseDisplayPreferences(null)).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(loadDisplayPreferences(null)).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(DEFAULT_DISPLAY_PREFERENCES).toEqual({ textSize: "normal", motion: "system" });
  });

  it("falls back per field for malformed or unknown payloads", () => {
    expect(parseDisplayPreferences("not json")).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(parseDisplayPreferences("null")).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(parseDisplayPreferences("[]")).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(
      parseDisplayPreferences(JSON.stringify({ textSize: "massive", motion: "reduced" })),
    ).toEqual({ textSize: "normal", motion: "reduced" });
    expect(parseDisplayPreferences(JSON.stringify({ textSize: "larger", motion: "warp" }))).toEqual(
      { textSize: "larger", motion: "system" },
    );
  });

  it("round-trips explicit choices through storage and writes only its own key", () => {
    const storage = new MemoryStorage();
    const preferences: DisplayPreferences = { textSize: "larger", motion: "full" };

    expect(loadDisplayPreferences(storage)).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(
      storage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify({ textSize: "bogus" })),
    ).toBeUndefined();
    expect(loadDisplayPreferences(storage)).toEqual(DEFAULT_DISPLAY_PREFERENCES);

    expect(saveDisplayPreferences(preferences, storage)).toBe(true);
    expect(storage.keys()).toEqual([DISPLAY_PREFERENCES_STORAGE_KEY]);
    expect(storage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY)).toBe(JSON.stringify(preferences));
    expect(loadDisplayPreferences(storage)).toEqual(preferences);
  });

  it("falls back to defaults and reports failure when storage is unavailable or throws", () => {
    const storage = new MemoryStorage();
    vi.spyOn(storage, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    expect(loadDisplayPreferences(storage)).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(saveDisplayPreferences(DEFAULT_DISPLAY_PREFERENCES, storage)).toBe(false);
    expect(saveDisplayPreferences(DEFAULT_DISPLAY_PREFERENCES, null)).toBe(false);
  });
});

describe("motion resolution", () => {
  it("follows the system for System and honors explicit overrides", () => {
    expect(resolveReducedMotion("system", true)).toBe(true);
    expect(resolveReducedMotion("system", false)).toBe(false);
    expect(resolveReducedMotion("reduced", false)).toBe(true);
    expect(resolveReducedMotion("full", true)).toBe(false);
  });

  it("reads the browser reduced-motion query and handles missing or failing matchMedia", () => {
    window.matchMedia = vi.fn(
      () => ({ matches: true, media: "(prefers-reduced-motion: reduce)" }) as MediaQueryList,
    );
    expect(reducedMotionMediaQuery()).not.toBeNull();
    expect(prefersReducedMotion()).toBe(true);

    window.matchMedia = vi.fn(() => {
      throw new Error("matchMedia blocked");
    }) as unknown as typeof window.matchMedia;
    expect(reducedMotionMediaQuery()).toBeNull();
    expect(prefersReducedMotion()).toBe(false);

    (window as unknown as { matchMedia?: typeof window.matchMedia }).matchMedia = undefined;
    expect(reducedMotionMediaQuery()).toBeNull();
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe("document application", () => {
  it("sets text size and effective motion attributes", () => {
    applyDisplayPreferences({ textSize: "large", motion: "system" }, true);
    expect(document.documentElement.dataset.textSize).toBe("large");
    expect(document.documentElement.dataset.motion).toBe("reduced");

    applyDisplayPreferences({ textSize: "larger", motion: "full" }, true);
    expect(document.documentElement.dataset.textSize).toBe("larger");
    expect(document.documentElement.dataset.motion).toBe("full");

    applyDisplayPreferences({ textSize: "normal", motion: "reduced" }, false);
    expect(document.documentElement.dataset.textSize).toBe("normal");
    expect(document.documentElement.dataset.motion).toBe("reduced");
  });

  it("covers every bounded motion preference", () => {
    const values: MotionPreference[] = ["system", "reduced", "full"];

    for (const motion of values) {
      applyDisplayPreferences({ textSize: "normal", motion }, false);
      expect(document.documentElement.dataset.motion).toBe(
        motion === "reduced" ? "reduced" : "full",
      );
    }
  });
});
