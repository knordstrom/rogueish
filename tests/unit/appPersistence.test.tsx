import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { createGame } from "../../src/engine/game";
import { clearLocalGame, loadLocalSave, saveLocalGame } from "../../src/platform/localSave";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: () => (
    <canvas role="img" aria-label="Map viewport" data-testid="game-canvas">
      Map viewport
    </canvas>
  ),
}));

beforeEach(async () => {
  await clearLocalGame();
});

describe("App persistence and pack", () => {
  it("autosaves, resumes the run, and abandons its cache", async () => {
    const user = userEvent.setup();
    const base = createGame(4242);
    const saved = {
      ...base,
      groundItems: {
        ...base.groundItems,
        town: [
          ...(base.groundItems.town ?? []),
          {
            x: base.player.x,
            y: base.player.y,
            stack: { id: "candle", count: 1, quality: "fine" as const },
          },
        ],
      },
    };
    await saveLocalGame(saved);

    const first = render(<App createSeed={() => 999} sync={false} />);
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    expect(screen.getByTestId("seed-label")).toHaveTextContent("4242");

    await user.click(screen.getByRole("tab", { name: "Pack" }));
    const pack = screen.getByTestId("pack-panel");
    expect(within(pack).getByText("Storm lantern")).toBeInTheDocument();
    expect(within(pack).getByRole("button", { name: "Pick up" })).toBeInTheDocument();

    await user.click(within(pack).getByRole("button", { name: "Pick up" }));
    expect(within(pack).getByRole("button", { name: "Use Candle ×2" })).toBeInTheDocument();

    await user.click(within(pack).getByRole("button", { name: "Equip Walking staff" }));
    expect(within(pack).getByText("Walking staff")).toBeInTheDocument();

    await user.click(within(pack).getByRole("button", { name: "Use Candle ×2" }));
    expect(within(pack).getByRole("button", { name: "Unequip Light" })).toBeInTheDocument();

    await user.click(within(pack).getByRole("button", { name: "Drop Field ration ×2" }));
    fireEvent.keyDown(window, { key: "," });
    expect(within(pack).getByText("Nothing within reach.")).toBeInTheDocument();

    await user.click(within(pack).getByRole("button", { name: "Drop Field ration ×2" }));
    await user.click(within(pack).getByRole("button", { name: "Pick up" }));
    await user.click(within(pack).getByRole("button", { name: "Unequip Light" }));

    await new Promise((resolve) => setTimeout(resolve, 350));
    const savedAfterActions = await loadLocalSave();
    expect(savedAfterActions?.game.seed).toBe(4242);
    expect(
      savedAfterActions?.game.groundItems.town?.some(
        (item) =>
          item.x === savedAfterActions.game.player.x &&
          item.y === savedAfterActions.game.player.y &&
          item.stack.id === "field_ration",
      ),
    ).toBe(false);

    first.unmount();
    render(<App createSeed={() => 999} sync={false} />);
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook"));
    await user.click(screen.getByRole("tab", { name: "Pack" }));
    expect(screen.getByRole("button", { name: "Unequip Weapon" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Abandon" }));
    await waitFor(() => expect(screen.getByTestId("area-label")).toHaveTextContent("No run"));
    await waitFor(async () => {
      expect(await loadLocalSave()).toBeNull();
    });
  });
});
