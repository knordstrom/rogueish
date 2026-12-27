import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SkillTreeOverlay } from "../../src/components/SkillTreeOverlay";
import { dispatch } from "../../src/engine/commands";
import type { GameState } from "../../src/engine/game";
import type { SkillState } from "../../src/engine/skills";
import { makeArena } from "./combatUtils";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

function withSkill(game: GameState, skill: Partial<SkillState>): GameState {
  return {
    ...game,
    character: {
      ...game.character,
      skills: {
        ...game.character.skills,
        melee: { ...game.character.skills.melee, ...skill },
      },
    },
  };
}

describe("skill tree overlay", () => {
  it("shows tiers and routes a regular pick", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const game = withSkill(makeArena(), { level: 2 });
    render(
      <SkillTreeOverlay game={game} skillId="melee" onCommand={onCommand} onClose={vi.fn()} />,
    );

    expect(screen.getByRole("dialog", { name: "Melee" })).toBeInTheDocument();
    expect(screen.getByText(/Tier 3 \(exclusive\)/)).toBeInTheDocument();
    expect(screen.getByText(/Regular picks waiting: 1\./)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Choose Melee: Footwork" }));
    expect(onCommand).toHaveBeenCalledWith({
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1a",
      mode: "regular",
    });
  });

  it("routes an insight pick once a nonexclusive tier has a regular choice", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const game = withSkill(makeArena(), {
      level: 2,
      picks: { regular: { "1": "melee-t1a" }, insight: [] },
    });
    render(
      <SkillTreeOverlay game={game} skillId="melee" onCommand={onCommand} onClose={vi.fn()} />,
    );

    expect(screen.getByText(/No regular picks are waiting\./)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Use insight for Melee: Grip" }));

    expect(onCommand).toHaveBeenCalledWith({
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1b",
      mode: "insight",
    });
  });

  it("closes the overlay with the close button", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <SkillTreeOverlay
        game={withSkill(makeArena(), { level: 2 })}
        skillId="melee"
        onCommand={vi.fn()}
        onClose={onClose}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("moves focus inside, traps it, closes with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const Harness = createDialogHarness((close) => (
      <SkillTreeOverlay
        game={withSkill(makeArena(), { level: 2 })}
        skillId="melee"
        onCommand={vi.fn()}
        onClose={() => {
          onClose();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Melee" });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Melee" })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("recovers focus inside the dialog when a chosen node replaces its button", async () => {
    const user = userEvent.setup();

    function InteractiveSkillTree() {
      const [game, setGame] = useState(() => withSkill(makeArena(), { level: 2 }));

      return (
        <SkillTreeOverlay
          game={game}
          skillId="melee"
          onCommand={(command) => setGame((current) => dispatch(current, command))}
          onClose={() => undefined}
        />
      );
    }

    render(<InteractiveSkillTree />);
    const dialog = screen.getByRole("dialog", { name: "Melee" });
    const choose = within(dialog).getByRole("button", { name: "Choose Melee: Footwork" });
    await user.click(choose);

    await waitFor(() =>
      expect(
        within(dialog).queryByRole("button", { name: "Choose Melee: Footwork" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
  });
});
