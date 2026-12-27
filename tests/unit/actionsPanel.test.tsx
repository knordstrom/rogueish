import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ActionsPanel } from "../../src/components/ActionsPanel";
import type { Command } from "../../src/engine/commands";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { makeArena } from "./combatUtils";

function ActionsHarness({
  game,
  onAction,
}: {
  game: GameState;
  onAction: (command: Command) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <ActionsPanel
      game={game}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      onAction={onAction}
    />
  );
}

describe("ActionsPanel", () => {
  it("toggles the contextual action list and routes action buttons", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<ActionsHarness game={createGame(12345)} onAction={onAction} />);

    const toggle = screen.getByRole("button", { name: "Actions" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Available actions" })).not.toBeInTheDocument();

    await user.click(toggle);
    const panel = screen.getByRole("region", { name: "Available actions" });
    expect(within(panel).getByRole("button", { name: "Perform with the hand drum" })).toBeEnabled();
    expect(within(panel).getByText("Sneak")).toBeInTheDocument();
    expect(within(panel).getByText(/Move: arrows, WASD, vi, or numpad/)).toBeInTheDocument();
    expect(within(panel).getByText(/Items: use and equip from the Pack tab/)).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Sneak" }));
    expect(onAction).toHaveBeenCalledWith({ type: "toggleSneak" });

    await user.click(toggle);
    expect(screen.queryByRole("region", { name: "Available actions" })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("always renders Look and routes it even without another contextual action", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<ActionsPanel game={makeArena()} open onToggle={() => undefined} onAction={onAction} />);

    const panel = screen.getByRole("region", { name: "Available actions" });
    const look = within(panel).getByRole("button", { name: "Look" });
    expect(look).toBeEnabled();
    expect(within(look).getByText("X")).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "Perform with the hand drum" })).toBeNull();

    await user.click(look);

    expect(onAction).toHaveBeenCalledWith({ type: "look" });
  });

  it("shows the empty state when nothing can be done", () => {
    const game = createGame(12345);
    const dead = {
      ...game,
      character: { ...game.character, hp: 0 },
      deathCause: "Slain.",
    };
    render(<ActionsPanel game={dead} open onToggle={() => undefined} onAction={vi.fn()} />);

    expect(screen.getByText("No actions available.")).toBeInTheDocument();
  });
});
