import { describe, expect, it } from "vitest";
import {
  DEFAULT_KEYMAP,
  actionForCommand,
  actionLabel,
  actionsForKey,
  bindingLabelForAction,
  displayKey,
  findKeymapIssues,
  isBindableKey,
  isMoveAction,
  keyLabelsForAction,
  keymapHasIssues,
  movementForKey,
  movementVectorForAction,
  resolveKey,
  unshiftedKey,
  type Keymap,
} from "../../src/ui/keymap";

describe("default ADOM keymap", () => {
  it("binds arrow and numpad movement and no WASD or vi movement defaults", () => {
    expect(DEFAULT_KEYMAP.moveUp).toEqual(["ArrowUp", "8"]);
    expect(DEFAULT_KEYMAP.moveDown).toEqual(["ArrowDown", "2"]);
    expect(DEFAULT_KEYMAP.moveLeft).toEqual(["ArrowLeft", "4"]);
    expect(DEFAULT_KEYMAP.moveRight).toEqual(["ArrowRight", "6"]);
    expect(DEFAULT_KEYMAP.moveUpLeft).toEqual(["7"]);
    expect(DEFAULT_KEYMAP.moveUpRight).toEqual(["9"]);
    expect(DEFAULT_KEYMAP.moveDownLeft).toEqual(["1"]);
    expect(DEFAULT_KEYMAP.moveDownRight).toEqual(["3"]);

    for (const key of ["w", "a", "s", "d", "h", "j", "k", "l", "y", "u", "b", "n"]) {
      expect(movementForKey(key)).toBeNull();
    }
  });

  it("binds the required action keys and keeps sprint modifier-only", () => {
    expect(DEFAULT_KEYMAP.sprint).toEqual([]);
    expect(DEFAULT_KEYMAP.wait).toEqual(["5", "."]);
    expect(DEFAULT_KEYMAP.pickup).toEqual([",", ";"]);
    expect(DEFAULT_KEYMAP.inventory).toEqual(["i"]);
    expect(DEFAULT_KEYMAP.drop).toEqual(["d"]);
    expect(DEFAULT_KEYMAP.use).toEqual(["u"]);
    expect(DEFAULT_KEYMAP.equip).toEqual(["w"]);
    expect(DEFAULT_KEYMAP.eat).toEqual(["e"]);
    expect(DEFAULT_KEYMAP.look).toEqual(["l"]);
    expect(DEFAULT_KEYMAP.interact).toEqual(["a"]);
    expect(DEFAULT_KEYMAP.throw).toEqual(["t"]);
    expect(DEFAULT_KEYMAP.fire).toEqual(["f"]);
    expect(DEFAULT_KEYMAP.rest).toEqual(["r"]);
    expect(DEFAULT_KEYMAP.sneak).toEqual(["z"]);
    expect(DEFAULT_KEYMAP.recipes).toEqual(["R"]);
    expect(DEFAULT_KEYMAP.help).toEqual(["?"]);
  });

  it("resolves movement, wait, and the remaining action keys", () => {
    expect(resolveKey("ArrowUp")).toEqual({ action: "moveUp", direction: [0, -1] });
    expect(resolveKey("3")).toEqual({ action: "moveDownRight", direction: [1, 1] });
    expect(resolveKey("5")).toEqual({ action: "wait" });
    expect(resolveKey(".")).toEqual({ action: "wait" });
    expect(resolveKey(",")).toEqual({ action: "pickup" });
    expect(resolveKey(";")).toEqual({ action: "pickup" });
    expect(resolveKey("i")).toEqual({ action: "inventory" });
    expect(resolveKey("d")).toEqual({ action: "drop" });
    expect(resolveKey("u")).toEqual({ action: "use" });
    expect(resolveKey("w")).toEqual({ action: "equip" });
    expect(resolveKey("e")).toEqual({ action: "eat" });
    expect(resolveKey("l")).toEqual({ action: "look" });
    expect(resolveKey("a")).toEqual({ action: "interact" });
    expect(resolveKey("t")).toEqual({ action: "throw" });
    expect(resolveKey("f")).toEqual({ action: "fire" });
    expect(resolveKey("z")).toEqual({ action: "sneak" });
    expect(resolveKey("?")).toEqual({ action: "help" });
  });

  it("keeps letter case and treats non-movement Shift presses by their key value", () => {
    expect(resolveKey("R")).toEqual({ action: "recipes" });
    expect(resolveKey("r")).toEqual({ action: "rest" });
    expect(resolveKey("R", { shift: true })).toEqual({ action: "recipes" });
    expect(resolveKey("r", { shift: true })).toEqual({ action: "rest" });
    expect(resolveKey("W")).toBeNull();
    expect(resolveKey("s")).toBeNull();
    expect(resolveKey("k")).toBeNull();
  });

  it("resolves Shift + movement as sprint and keeps look-mode movement unmodified", () => {
    expect(resolveKey("ArrowRight", { shift: true })).toEqual({
      action: "sprint",
      direction: [1, 0],
    });
    expect(resolveKey("6", { shift: true })).toEqual({
      action: "sprint",
      direction: [1, 0],
    });
    expect(movementForKey("ArrowRight")).toEqual({ action: "moveRight", direction: [1, 0] });
    expect(movementForKey("6")).toEqual({ action: "moveRight", direction: [1, 0] });
    expect(movementForKey("w")).toBeNull();
    expect(movementForKey("l")).toBeNull();
  });

  it("looks up movement vectors and action metadata", () => {
    expect(movementVectorForAction("moveUpLeft")).toEqual([-1, -1]);
    expect(movementVectorForAction("moveDownRight")).toEqual([1, 1]);
    expect(movementVectorForAction("wait")).toBeNull();
    expect(isMoveAction("moveUp")).toBe(true);
    expect(isMoveAction("interact")).toBe(false);
    expect(actionLabel("pickup")).toBe("Pick up");
    expect(actionLabel("recipes")).toBe("Recipes");
  });

  it("formats display labels without changing letter case", () => {
    expect(displayKey("ArrowUp")).toBe("↑");
    expect(displayKey("ArrowLeft")).toBe("←");
    expect(displayKey("r")).toBe("r");
    expect(displayKey("R")).toBe("R");
    expect(keyLabelsForAction("moveUp")).toEqual(["↑", "8"]);
    expect(keyLabelsForAction("pickup")).toEqual([",", ";"]);
    expect(bindingLabelForAction("pickup")).toBe(", / ;");
    expect(bindingLabelForAction("recipes")).toBe("R");
    expect(bindingLabelForAction("rest")).toBe("r");
    expect(bindingLabelForAction("sprint")).toBe("");
  });

  it("maps direct command types to action IDs", () => {
    expect(actionForCommand({ type: "wait" })).toBe("wait");
    expect(actionForCommand({ type: "quickEat" })).toBe("eat");
    expect(actionForCommand({ type: "pickup" })).toBe("pickup");
    expect(actionForCommand({ type: "interact" })).toBe("interact");
    expect(actionForCommand({ type: "rest" })).toBe("rest");
    expect(actionForCommand({ type: "throwNearest" })).toBe("throw");
    expect(actionForCommand({ type: "fire" })).toBe("fire");
    expect(actionForCommand({ type: "toggleSneak" })).toBe("sneak");
    expect(actionForCommand({ type: "look" })).toBe("look");
    expect(actionForCommand({ type: "use" })).toBeNull();
    expect(actionForCommand({ type: "drop" })).toBeNull();
    expect(actionForCommand({ type: "equip" })).toBeNull();
  });

  it("keeps Shift + remapped movement sprinting even when Shift changes the key value", () => {
    const remapped: Keymap = {
      ...DEFAULT_KEYMAP,
      moveRight: ["h"],
      moveUp: ["j", "ArrowUp", "8"],
    };

    expect(resolveKey("h", { keymap: remapped })).toEqual({
      action: "moveRight",
      direction: [1, 0],
    });
    expect(resolveKey("H", { keymap: remapped })).toBeNull();
    expect(resolveKey("H", { shift: true, keymap: remapped })).toEqual({
      action: "sprint",
      direction: [1, 0],
    });
    expect(resolveKey("J", { shift: true, keymap: remapped })).toEqual({
      action: "sprint",
      direction: [0, -1],
    });
    expect(movementForKey("H", remapped, { shift: true })).toEqual({
      action: "moveRight",
      direction: [1, 0],
    });
    expect(movementForKey("H", remapped)).toBeNull();
  });

  it("finds the unshifted movement binding for shifted symbols and digits", () => {
    expect(resolveKey("!", { shift: true })).toEqual({
      action: "sprint",
      direction: [-1, 1],
    });
    expect(resolveKey("*", { shift: true })).toEqual({
      action: "sprint",
      direction: [0, -1],
    });
    expect(unshiftedKey("!")).toBe("1");
    expect(unshiftedKey("?")).toBe("/");
    expect(unshiftedKey("ArrowUp")).toBe("ArrowUp");
  });

  it("keeps an exact non-movement binding ahead of a shifted movement fallback", () => {
    const remapped: Keymap = {
      ...DEFAULT_KEYMAP,
      moveUp: ["j"],
      wait: ["J"],
    };

    expect(resolveKey("J", { shift: true, keymap: remapped })).toEqual({ action: "wait" });
    expect(resolveKey("j", { keymap: remapped })).toEqual({
      action: "moveUp",
      direction: [0, -1],
    });
  });

  it("treats a movement action bound to a shifted key as sprint-only", () => {
    const remapped: Keymap = {
      ...DEFAULT_KEYMAP,
      moveUp: ["J"],
    };

    expect(resolveKey("J", { shift: true, keymap: remapped })).toEqual({
      action: "sprint",
      direction: [0, -1],
    });
  });

  it("reserves modifier-only keys, Tab, and Escape as non-bindable", () => {
    for (const key of [
      "Shift",
      "Control",
      "Alt",
      "Meta",
      "CapsLock",
      "Tab",
      "Escape",
      "",
      "Dead",
    ]) {
      expect(isBindableKey(key)).toBe(false);
    }

    for (const key of ["r", "R", "?", " ", "ArrowUp", "F5", "Enter"]) {
      expect(isBindableKey(key)).toBe(true);
    }
  });

  it("validates the default keymap and reports duplicates and cross-action conflicts", () => {
    expect(findKeymapIssues()).toEqual([]);
    expect(keymapHasIssues()).toBe(false);

    const conflicted: Keymap = {
      ...DEFAULT_KEYMAP,
      moveUp: ["ArrowUp", "w"],
      equip: [],
      inventory: ["w"],
      pickup: [",", ","],
    };

    expect(findKeymapIssues(conflicted)).toEqual([
      { kind: "duplicate", key: ",", action: "pickup" },
      { kind: "conflict", key: "w", actions: ["moveUp", "inventory"] },
    ]);
    expect(keymapHasIssues(conflicted)).toBe(true);
    expect(actionsForKey("w")).toEqual(["equip"]);
    expect(actionsForKey("w", conflicted)).toEqual(["moveUp", "inventory"]);
    expect(actionsForKey("s")).toEqual([]);
  });
});
