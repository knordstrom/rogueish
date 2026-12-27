import { describe, expect, it } from "vitest";
import { DEFAULT_KEYMAP, type Keymap } from "../../src/ui/keymap";
import { addKeyBinding, bindingErrorMessage, removeKeyBinding } from "../../src/ui/keymapEditing";

describe("key binding editing", () => {
  it("adds a key to a movement action without mutating the current keymap", () => {
    const result = addKeyBinding(DEFAULT_KEYMAP, "moveUp", "j");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected the key binding to be accepted");
    }

    expect(result.keymap.moveUp).toEqual(["ArrowUp", "8", "j"]);
    expect(DEFAULT_KEYMAP.moveUp).toEqual(["ArrowUp", "8"]);
    expect(result.keymap.wait).toEqual(DEFAULT_KEYMAP.wait);
  });

  it("supports multiple movement keys and more than one key per action", () => {
    const first = addKeyBinding(DEFAULT_KEYMAP, "moveLeft", "j");
    if (!first.ok) {
      throw new Error("expected j to be accepted");
    }

    const second = addKeyBinding(first.keymap, "moveLeft", "k");
    if (!second.ok) {
      throw new Error("expected k to be accepted");
    }

    expect(second.keymap.moveLeft).toEqual(["ArrowLeft", "4", "j", "k"]);
  });

  it("keeps r and R distinct when adding lowercase and uppercase keys", () => {
    const lower = addKeyBinding(DEFAULT_KEYMAP, "wait", "q");
    if (!lower.ok) {
      throw new Error("expected q to be accepted");
    }

    const upper = addKeyBinding(lower.keymap, "wait", "Q");
    if (!upper.ok) {
      throw new Error("expected Q to be accepted");
    }

    expect(upper.keymap.wait).toEqual(["5", ".", "q", "Q"]);
  });

  it("rejects duplicate keys with an error that names the action and key", () => {
    const result = addKeyBinding(DEFAULT_KEYMAP, "moveUp", "ArrowUp");

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected the duplicate to be rejected");
    }

    expect(result.error).toEqual({ kind: "duplicate", key: "ArrowUp", action: "moveUp" });
    expect(bindingErrorMessage(result.error)).toContain("Move up already uses");
    expect(bindingErrorMessage(result.error)).toContain("↑");
  });

  it("rejects a key owned by another action and names that action", () => {
    const result = addKeyBinding(DEFAULT_KEYMAP, "moveUp", "i");

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected the conflict to be rejected");
    }

    expect(result.error).toEqual({
      kind: "conflict",
      key: "i",
      action: "moveUp",
      conflicts: ["inventory"],
    });
    expect(bindingErrorMessage(result.error)).toContain("Cannot bind");
    expect(bindingErrorMessage(result.error)).toContain("Move up");
    expect(bindingErrorMessage(result.error)).toContain("Inventory");
    expect(bindingErrorMessage(result.error)).toContain('"i"');
  });

  it("rejects movement keys used by another movement action, including diagonals", () => {
    const result = addKeyBinding(DEFAULT_KEYMAP, "wait", "1");

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected the movement conflict to be rejected");
    }

    expect(result.error).toMatchObject({ kind: "conflict", conflicts: ["moveDownLeft"] });
    expect(bindingErrorMessage(result.error)).toContain("Move down-left");
  });

  it("treats uppercase and lowercase keys as different when checking conflicts", () => {
    const lowercase = addKeyBinding(DEFAULT_KEYMAP, "wait", "r");
    expect(lowercase.ok).toBe(false);
    if (!lowercase.ok) {
      expect(lowercase.error).toMatchObject({ kind: "conflict", conflicts: ["rest"] });
    }

    const uppercase = addKeyBinding(DEFAULT_KEYMAP, "wait", "R");
    expect(uppercase.ok).toBe(false);
    if (!uppercase.ok) {
      expect(uppercase.error).toMatchObject({ kind: "conflict", conflicts: ["recipes"] });
    }
  });

  it("rejects modifier-only keys, Tab, Escape, and the modifier-only sprint action", () => {
    for (const key of [
      "Shift",
      "Control",
      "Alt",
      "Meta",
      "Tab",
      "Escape",
      "CapsLock",
      "",
      "Dead",
    ]) {
      const result = addKeyBinding(DEFAULT_KEYMAP, "wait", key);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe("unbindable");
        expect(bindingErrorMessage(result.error)).toContain("cannot be bound");
      }
    }

    const sprint = addKeyBinding(DEFAULT_KEYMAP, "sprint", "s");
    expect(sprint.ok).toBe(false);
  });

  it("removes one binding while leaving the rest of the action and other actions alone", () => {
    const next = removeKeyBinding(DEFAULT_KEYMAP, "moveUp", "ArrowUp");

    expect(next.moveUp).toEqual(["8"]);
    expect(next.moveDown).toEqual(DEFAULT_KEYMAP.moveDown);
    expect(DEFAULT_KEYMAP.moveUp).toEqual(["ArrowUp", "8"]);

    expect(removeKeyBinding(DEFAULT_KEYMAP, "moveUp", "not-bound")).toBe(DEFAULT_KEYMAP);
    expect(removeKeyBinding(DEFAULT_KEYMAP, "sprint", "s")).toBe(DEFAULT_KEYMAP);
  });

  it("allows an action to become unbound", () => {
    const afterFirst = removeKeyBinding(DEFAULT_KEYMAP, "pickup", ",");
    const afterSecond = removeKeyBinding(afterFirst, "pickup", ";");

    expect(afterSecond.pickup).toEqual([]);
    const added = addKeyBinding(afterSecond, "pickup", "g");
    expect(added.ok).toBe(true);
    if (added.ok) {
      expect(added.keymap.pickup).toEqual(["g"]);
    }
  });

  it("keeps the full keymap readonly in shape while sharing unaffected bindings", () => {
    const result = addKeyBinding(DEFAULT_KEYMAP, "wait", "q");
    if (!result.ok) {
      throw new Error("expected q to be accepted");
    }

    const keymap: Keymap = result.keymap;
    expect(Object.keys(keymap).sort()).toEqual(Object.keys(DEFAULT_KEYMAP).sort());
  });
});
