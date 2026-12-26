import { describe, expect, it } from "vitest";
import { createGame } from "../../src/engine/game";
import { dispatch } from "../../src/engine/commands";

describe("command dispatch", () => {
  it("routes a move command through the engine", () => {
    const state = createGame(12345);
    const moved = dispatch(state, { type: "move", dx: 1, dy: 0 });

    expect(moved.player).toEqual({ x: 25, y: 48 });
    expect(moved.turns).toBe(1);
  });
});
