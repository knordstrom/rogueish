import { describe, expect, it } from "vitest";
import {
  applyKeyOverrides,
  clearKeymap,
  KEY_BINDINGS_STORAGE_KEY,
  keymapToOverrides,
  loadKeymap,
  parseKeyOverrides,
  saveKeymap,
} from "../../src/platform/keyBindings";
import {
  DEFAULT_KEYMAP,
  findKeymapIssues,
  keymapHasIssues,
  type Keymap,
} from "../../src/ui/keymap";

class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.items.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.items.set(key, String(value));
  }
}

function raw(overrides: unknown): string {
  return JSON.stringify(overrides);
}

describe("key binding local preferences", () => {
  it("uses the ADOM defaults when nothing is stored or storage is unavailable", () => {
    expect(loadKeymap(new MemoryStorage())).toEqual(DEFAULT_KEYMAP);
    expect(loadKeymap(null)).toEqual(DEFAULT_KEYMAP);
  });

  it("ignores corrupt payloads, unknown actions, invalid keys, and duplicate keys", () => {
    expect(parseKeyOverrides("not json")).toEqual({});
    expect(parseKeyOverrides("[]")).toEqual({});
    expect(parseKeyOverrides("null")).toEqual({});
    expect(
      parseKeyOverrides(
        raw({
          wait: ["q"],
          moveUp: ["j"],
          help: ["h"],
          unknown: ["x"],
          sprint: ["s"],
          pickup: ["Tab"],
          look: "j",
          eat: ["e", "e"],
          rest: ["r", "Shift"],
          inventory: [42],
        }),
      ),
    ).toEqual({ wait: ["q"], moveUp: ["j"], help: ["h"] });
  });

  it("keeps a valid empty key list so an action can be intentionally unbound", () => {
    const overrides = parseKeyOverrides(raw({ wait: [] }));

    expect(overrides).toEqual({ wait: [] });
    expect(applyKeyOverrides(overrides).wait).toEqual([]);
  });

  it("loads valid overrides merged over the unchanged defaults", () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY_BINDINGS_STORAGE_KEY, raw({ moveUp: ["j"], wait: ["q"] }));

    const keymap = loadKeymap(storage);

    expect(keymap.moveUp).toEqual(["j"]);
    expect(keymap.wait).toEqual(["q"]);
    expect(keymap.look).toEqual(DEFAULT_KEYMAP.look);
    expect(keymap.recipes).toEqual(DEFAULT_KEYMAP.recipes);
    expect(findKeymapIssues(keymap)).toEqual([]);
  });

  it("never lets a stored override conflict with a valid default", () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY_BINDINGS_STORAGE_KEY, raw({ moveUp: ["w"], wait: ["q"], pickup: ["i"] }));

    const keymap = loadKeymap(storage);

    expect(keymap.moveUp).toEqual(DEFAULT_KEYMAP.moveUp);
    expect(keymap.equip).toEqual(DEFAULT_KEYMAP.equip);
    expect(keymap.pickup).toEqual(DEFAULT_KEYMAP.pickup);
    expect(keymap.wait).toEqual(["q"]);
    expect(keymapHasIssues(keymap)).toBe(false);
  });

  it("rejects stored overrides that conflict with each other and keeps unrelated ones", () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY_BINDINGS_STORAGE_KEY, raw({ moveUp: ["x"], moveDown: ["x"], wait: ["q"] }));

    const keymap = loadKeymap(storage);

    expect(keymap.moveUp).toEqual(DEFAULT_KEYMAP.moveUp);
    expect(keymap.moveDown).toEqual(DEFAULT_KEYMAP.moveDown);
    expect(keymap.wait).toEqual(["q"]);
    expect(findKeymapIssues(keymap)).toEqual([]);
  });

  it("accepts a valid pair of stored overrides that swap two keys", () => {
    const storage = new MemoryStorage();
    storage.setItem(KEY_BINDINGS_STORAGE_KEY, raw({ rest: ["f"], fire: ["r"] }));

    const keymap = loadKeymap(storage);

    expect(keymap.rest).toEqual(["f"]);
    expect(keymap.fire).toEqual(["r"]);
    expect(findKeymapIssues(keymap)).toEqual([]);
  });

  it("drops invalid override values even when applyKeyOverrides is called directly", () => {
    const corrupt = { wait: ["q", "q"], look: ["j"] } as unknown as Parameters<
      typeof applyKeyOverrides
    >[0];
    const keymap = applyKeyOverrides(corrupt);

    expect(keymap.wait).toEqual(DEFAULT_KEYMAP.wait);
    expect(keymap.look).toEqual(["j"]);
    expect(findKeymapIssues(keymap)).toEqual([]);
  });

  it("stores only differences from the defaults, not the whole prompt map", () => {
    const overrides = keymapToOverrides({ ...DEFAULT_KEYMAP, wait: ["q"], moveUp: ["j"] });

    expect(overrides).toEqual({ moveUp: ["j"], wait: ["q"] });
    expect(keymapToOverrides({ ...DEFAULT_KEYMAP, wait: [] })).toEqual({ wait: [] });
    expect(keymapToOverrides({ ...DEFAULT_KEYMAP, sprint: ["s"] })).toEqual({});
    expect(keymapToOverrides(DEFAULT_KEYMAP)).toEqual({});
  });

  it("saves, loads, and clears overrides while resetting to the ADOM defaults", () => {
    const storage = new MemoryStorage();
    const custom: Keymap = { ...DEFAULT_KEYMAP, moveUp: ["j"], wait: ["q"] };

    expect(saveKeymap(custom, storage)).toBe(true);
    expect(JSON.parse(storage.getItem(KEY_BINDINGS_STORAGE_KEY)!)).toEqual({
      moveUp: ["j"],
      wait: ["q"],
    });
    expect(loadKeymap(storage).moveUp).toEqual(["j"]);

    expect(saveKeymap(DEFAULT_KEYMAP, storage)).toBe(true);
    expect(storage.getItem(KEY_BINDINGS_STORAGE_KEY)).toBeNull();
    expect(loadKeymap(storage)).toEqual(DEFAULT_KEYMAP);

    expect(saveKeymap(custom, storage)).toBe(true);
    expect(clearKeymap(storage)).toBe(true);
    expect(storage.length).toBe(0);
    expect(loadKeymap(storage)).toEqual(DEFAULT_KEYMAP);
  });

  it("sanitizes a conflicting keymap before saving it", () => {
    const storage = new MemoryStorage();
    const conflicting: Keymap = {
      ...DEFAULT_KEYMAP,
      moveUp: ["ArrowUp", "8", "w"],
      equip: ["w"],
    };

    expect(saveKeymap(conflicting, storage)).toBe(true);
    expect(storage.getItem(KEY_BINDINGS_STORAGE_KEY)).toBeNull();
    expect(findKeymapIssues(loadKeymap(storage))).toEqual([]);
  });

  it("reports storage failures without throwing", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;

    expect(loadKeymap(throwing)).toEqual(DEFAULT_KEYMAP);
    expect(saveKeymap(DEFAULT_KEYMAP, throwing)).toBe(false);
    expect(clearKeymap(throwing)).toBe(false);
    expect(saveKeymap(DEFAULT_KEYMAP, null)).toBe(false);
    expect(clearKeymap(null)).toBe(false);
  });

  it("never writes key bindings into the game save namespace", () => {
    const storage = new MemoryStorage();
    saveKeymap({ ...DEFAULT_KEYMAP, moveUp: ["j"] }, storage);

    expect(storage.key(0)).toBe(KEY_BINDINGS_STORAGE_KEY);
    expect(JSON.parse(storage.getItem(KEY_BINDINGS_STORAGE_KEY)!)).toEqual({
      moveUp: ["j"],
    });
  });
});
