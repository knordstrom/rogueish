import { describe, expect, it } from "vitest";
import { createGame } from "../../src/engine/game";
import { applyKey, directionForKey } from "../../src/ui/keyboard";

describe("keyboard controls", () => {
  it("maps arrows, wasd, vi keys, and numpad directions", () => {
    expect(directionForKey("ArrowUp")).toEqual([0, -1]);
    expect(directionForKey("W")).toEqual([0, -1]);
    expect(directionForKey("y")).toEqual([-1, -1]);
    expect(directionForKey("7")).toEqual([-1, -1]);
    expect(directionForKey("x")).toBeNull();
  });

  it("applies a move only to a live run and a mapped key", () => {
    const state = createGame(12345);

    expect(applyKey(null, "ArrowRight")).toBeNull();
    expect(applyKey(state, "x")).toBe(state);
    expect(applyKey(state, "ArrowRight")?.turns).toBe(1);
  });
});
