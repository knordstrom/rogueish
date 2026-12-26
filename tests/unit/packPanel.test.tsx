import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PackPanel } from "../../src/components/PackPanel";
import { makeArena, makeMonster } from "./combatUtils";

function renderPack(arena: ReturnType<typeof makeArena>, onThrow = vi.fn()) {
  render(
    <PackPanel
      game={arena}
      onPickup={vi.fn()}
      onDrop={vi.fn()}
      onEquip={vi.fn()}
      onUse={vi.fn()}
      onThrow={onThrow}
      onUnequip={vi.fn()}
    />,
  );

  return onThrow;
}

describe("PackPanel thrown actions", () => {
  it("enables Throw for a visible target and calls back with the inventory index", async () => {
    const user = userEvent.setup();
    const arena = makeArena({
      monster: makeMonster("cave_rat", 7, 4),
      inventory: [{ id: "throwing_stone", count: 2, quality: "plain" }],
    });
    const onThrow = renderPack(arena);

    const button = screen.getByRole("button", { name: "Throw Throwing stone ×2" });
    expect(button).toBeEnabled();
    await user.click(button);
    expect(onThrow).toHaveBeenCalledWith(0);
  });

  it("disables Throw when there is no visible target", () => {
    const invisible = Array.from({ length: 81 }, () => false);
    const arena = makeArena({
      visible: invisible,
      inventory: [{ id: "throwing_stone", count: 2, quality: "plain" }],
    });
    renderPack(arena);

    expect(screen.getByRole("button", { name: "Throw Throwing stone ×2" })).toBeDisabled();
  });
});
