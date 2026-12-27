import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ActionsPanel } from "../../src/components/ActionsPanel";
import type { Command } from "../../src/engine/commands";
import { createGame, moveGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { makeArena, makeMonster } from "./combatUtils";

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
    expect(within(panel).getByRole("button", { name: "Sneak" })).toHaveTextContent("z");
    expect(
      within(panel).getByText(/Move: ↑\/8 ↓\/2 ←\/4 →\/6 · diagonals 7 9 1 3/),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText(/Shift \+ move: sprint\. Wait: 5 or \. · Pick up: , or ;/),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText(/Pack: i d u w · Recipes: R · Fire: f · Help: \?/),
    ).toBeInTheDocument();
    expect(within(panel).getByText(/Items: use and equip from the Pack tab/)).toBeInTheDocument();
    expect(within(panel).queryByText(/WASD|vi keys|vi h j k l/)).toBeNull();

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
    expect(within(look).getByText("l")).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "Perform with the hand drum" })).toBeNull();

    await user.click(look);

    expect(onAction).toHaveBeenCalledWith({ type: "look" });
  });

  it("derives labels from command types for pickup, interact, rest, and the nearest fire target", () => {
    const pickupGame = moveGame(
      moveGame(moveGame(moveGame(createGame(12345), 0, -1), 0, -1), 0, -1),
      0,
      -1,
    );
    const pickupRender = render(
      <ActionsPanel game={pickupGame} open onToggle={() => undefined} onAction={vi.fn()} />,
    );
    let panel = screen.getByRole("region", { name: "Available actions" });
    expect(
      within(panel).getByRole("button", { name: "Pick up Grandmother's notes" }),
    ).toHaveTextContent(", / ;");
    pickupRender.unmount();

    const neighbor = moveGame(moveGame(createGame(12345), 0, -1), 1, 0);
    const neighborRender = render(
      <ActionsPanel game={neighbor} open onToggle={() => undefined} onAction={vi.fn()} />,
    );
    panel = screen.getByRole("region", { name: "Available actions" });
    expect(within(panel).getByRole("button", { name: /Talk to/ })).toHaveTextContent("a");
    neighborRender.unmount();

    const campfire = moveGame(moveGame(moveGame(createGame(12345), 1, 0), 1, 0), 1, 0);
    const campfireRender = render(
      <ActionsPanel game={campfire} open onToggle={() => undefined} onAction={vi.fn()} />,
    );
    panel = screen.getByRole("region", { name: "Available actions" });
    expect(within(panel).getByRole("button", { name: "Rest at the campfire" })).toHaveTextContent(
      "r",
    );
    campfireRender.unmount();

    const bowArena = makeArena({
      seed: 1,
      monsters: [
        makeMonster("cave_rat", 5, 4, { id: "near-rat" }),
        makeMonster("cave_rat", 7, 4, { id: "far-rat" }),
      ],
      inventory: [{ id: "wooden_arrows", count: 2, quality: "plain" }],
    });
    const bowGame = {
      ...bowArena,
      equipment: {
        ...bowArena.equipment,
        weapon: { id: "short_bow", count: 1, quality: "plain" as const },
      },
    };
    render(<ActionsPanel game={bowGame} open onToggle={() => undefined} onAction={vi.fn()} />);
    panel = screen.getByRole("region", { name: "Available actions" });
    const fireButtons = within(panel).getAllByRole("button", { name: "Fire at the cave rat" });
    expect(fireButtons).toHaveLength(2);
    expect(
      fireButtons.filter((button) => button.querySelector("kbd")?.textContent === "f"),
    ).toHaveLength(1);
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
