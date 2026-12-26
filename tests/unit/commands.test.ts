import { describe, expect, it } from "vitest";
import { createGame } from "../../src/engine/game";
import { dispatch } from "../../src/engine/commands";

describe("command dispatch", () => {
  it("routes movement through the engine", () => {
    const state = createGame(12345);
    const moved = dispatch(state, { type: "move", dx: 1, dy: 0 });

    expect(moved.player).toEqual({ x: 25, y: 48 });
    expect(moved.turns).toBe(1);
  });

  it("routes pickup, drop, equip, use, and unequip commands", () => {
    const base = createGame(12345);
    const withGround = {
      ...base,
      groundItems: {
        ...base.groundItems,
        town: [
          ...(base.groundItems.town ?? []),
          {
            x: base.player.x,
            y: base.player.y,
            stack: { id: "scrap_metal", count: 1, quality: "plain" as const },
          },
        ],
      },
    };
    let state = dispatch(withGround, { type: "pickup" });
    expect(state.inventory.some((item) => item.id === "scrap_metal")).toBe(true);

    const staffIndex = state.inventory.findIndex((item) => item.id === "walking_staff");
    state = dispatch(state, { type: "equip", index: staffIndex });
    expect(state.equipment.weapon?.id).toBe("walking_staff");

    const candleIndex = state.inventory.findIndex((item) => item.id === "candle");
    state = dispatch(state, { type: "use", index: candleIndex });
    expect(state.equipment.light?.id).toBe("candle");

    state = dispatch(state, { type: "unequip", slot: "light" });
    expect(state.equipment.light).toBeNull();

    const scrapIndex = state.inventory.findIndex((item) => item.id === "scrap_metal");
    state = dispatch(state, { type: "drop", index: scrapIndex });
    expect(
      state.groundItems.town?.some(
        (item) => item.stack.id === "scrap_metal" && item.x === base.player.x,
      ),
    ).toBe(true);
  });
});
