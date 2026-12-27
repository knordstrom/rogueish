import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CharacterStatus } from "../../src/components/CharacterStatus";
import { LogPanel } from "../../src/components/LogPanel";
import { RunEndSummary } from "../../src/components/RunEndSummary";
import { createGame, moveGame, restGame } from "../../src/engine/game";
import { createRunSummary } from "../../src/engine/runSummary";
import { makeMonster } from "./combatUtils";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

function campfireState() {
  let state = createGame(12345);

  for (let step = 0; step < 3; step += 1) {
    state = moveGame(state, 1, 0);
  }

  return state;
}

describe("character status", () => {
  it("explains each blocked rest reason and the ready prompt", () => {
    const { rerender } = render(<CharacterStatus game={createGame(12345)} onRest={vi.fn()} />);
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("Find a bed or campfire");
    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeDisabled();

    const campfire = campfireState();
    rerender(<CharacterStatus game={campfire} onRest={vi.fn()} />);
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("Rest at the campfire");
    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeEnabled();

    const rested = restGame(campfire);
    rerender(<CharacterStatus game={rested} onRest={vi.fn()} />);
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("meaningful action");

    const hostile = {
      ...campfire,
      monsters: {
        ...campfire.monsters,
        town: [makeMonster("cave_rat", campfire.player.x + 1, campfire.player.y)],
      },
    };
    rerender(<CharacterStatus game={hostile} onRest={vi.fn()} />);
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("Hostiles are too close");

    const dead = {
      ...createGame(12345),
      character: { ...createGame(12345).character, hp: 0 },
      deathCause: "Slain by a cave rat.",
    };
    rerender(<CharacterStatus game={dead} onRest={vi.fn()} />);
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("The run is over");
    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeDisabled();
  });

  it("shows a max-level XP readout", () => {
    const state = createGame(12345);
    const maxed = {
      ...state,
      character: { ...state.character, level: 20, xp: 16400, maxHp: 115, hp: 115 },
    };
    render(<CharacterStatus game={maxed} onRest={vi.fn()} />);
    expect(screen.getByTestId("xp-label")).toHaveTextContent("16400 XP");
  });
});

describe("log and run summary", () => {
  it("shows an empty state for a silent log", () => {
    const state = { ...createGame(12345), log: [] };
    render(<LogPanel game={state} />);
    expect(screen.getByText("No events yet.")).toBeInTheDocument();
  });

  it("renders a summary error without losing the close action", () => {
    const onClose = vi.fn();
    const state = createGame(12345);
    const summary = createRunSummary({ ...state, deathCause: "Slain by a cave rat." }, "Run 3");
    render(
      <RunEndSummary
        summary={summary}
        error="The save service is unreachable."
        onClose={onClose}
      />,
    );

    expect(screen.getByText("The save service is unreachable.")).toBeInTheDocument();
    expect(screen.getByText(/could not confirm/)).toBeInTheDocument();
    screen.getByRole("button", { name: "Close" }).click();
    expect(onClose).toHaveBeenCalled();
  });

  it("moves focus inside, traps it, closes with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const state = createGame(12345);
    const summary = createRunSummary({ ...state, deathCause: "Slain by a cave rat." }, "Run 3");
    const Harness = createDialogHarness((close) => (
      <RunEndSummary
        summary={summary}
        onClose={() => {
          onClose();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "The run ends" });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "The run ends" })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
