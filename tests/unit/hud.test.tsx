import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CharacterStatus } from "../../src/components/CharacterStatus";
import { LogPanel } from "../../src/components/LogPanel";
import { RunEndSummary } from "../../src/components/RunEndSummary";
import { dispatch } from "../../src/engine/commands";
import { createGame, moveGame, restGame } from "../../src/engine/game";
import { createRunSummary } from "../../src/engine/runSummary";
import { makeArena, makeMonster } from "./combatUtils";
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

  it("shows the in-game clock, date, and day or night symbol beside hunger", () => {
    const state = {
      ...createGame(12345),
      clock: { day: 7, timestamp: Date.UTC(2026, 2, 4, 14, 5) / 1000 },
    };
    const { rerender } = render(<CharacterStatus game={state} onRest={vi.fn()} />);
    const hungerRow = screen.getByTestId("hunger-label").closest(".status-row");
    const clockRow = screen.getByTestId("day-label").closest(".status-row");

    expect(hungerRow?.nextElementSibling).toBe(clockRow);
    expect(screen.getByTestId("day-label")).toHaveTextContent("Day 7");
    expect(screen.getByTestId("clock-label")).toHaveTextContent("14:05");
    expect(screen.getByTestId("date-label")).toHaveTextContent("Mar 4, 2026");
    expect(screen.getByTestId("day-phase")).toHaveTextContent("☀");
    expect(screen.getByTestId("day-phase")).toHaveAccessibleName("Daytime");

    const night = {
      ...state,
      clock: { day: 7, timestamp: Date.UTC(2026, 2, 4, 22, 30) / 1000 },
    };
    rerender(<CharacterStatus game={night} onRest={vi.fn()} />);
    expect(screen.getByTestId("clock-label")).toHaveTextContent("22:30");
    expect(screen.getByTestId("date-label")).toHaveTextContent("Mar 4, 2026");
    expect(screen.getByTestId("day-phase")).toHaveTextContent("☾");
    expect(screen.getByTestId("day-phase")).toHaveAccessibleName("Nighttime");
  });
});

describe("log and run summary", () => {
  it("shows distinct empty play log and event log sections", () => {
    const state = { ...createGame(12345), log: [], playLog: [] };
    render(<LogPanel game={state} />);

    const playLog = screen.getByRole("region", { name: "Play log" });
    const events = screen.getByRole("region", { name: "Events" });

    expect(within(playLog).getByText("No player actions yet.")).toBeInTheDocument();
    expect(within(events).getByText("No events yet.")).toBeInTheDocument();
  });

  it("renders play actions newest first with turn labels and retains world events", () => {
    const playLog = [
      { turn: 1, message: "Move east" },
      { turn: 2, message: "Quick-eat Field ration" },
    ];
    const originalPlayLog = playLog.map((entry) => ({ ...entry }));
    const log = [{ turn: 2, message: "You eat the Field ration.", tone: "info" as const }];
    const originalLog = log.map((entry) => ({ ...entry }));
    const state = { ...createGame(12345), log, playLog };
    render(<LogPanel game={state} />);

    const playLogRegion = screen.getByRole("region", { name: "Play log" });
    const items = within(playLogRegion).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("T2");
    expect(items[0]).toHaveTextContent("Quick-eat Field ration");
    expect(items[1]).toHaveTextContent("T1");
    expect(items[1]).toHaveTextContent("Move east");

    const events = screen.getByRole("region", { name: "Events" });
    expect(events).toHaveTextContent("You eat the Field ration.");
    expect(state.playLog).toEqual(originalPlayLog);
    expect(state.log).toEqual(originalLog);
  });

  it("shows a pickup confirmation in Events without adding it to the Play log", () => {
    const base = makeArena({ turns: 4 });
    const before = {
      ...base,
      groundItems: {
        arena: [
          {
            x: base.player.x,
            y: base.player.y,
            stack: { id: "healing_tonic", count: 1, quality: "plain" as const },
          },
        ],
      },
    };
    const picked = dispatch(before, { type: "pickup" });
    const originalPlayLog = picked.playLog.map((entry) => ({ ...entry }));
    render(<LogPanel game={picked} />);

    const playLogRegion = screen.getByRole("region", { name: "Play log" });
    const events = screen.getByRole("region", { name: "Events" });

    expect(within(playLogRegion).getByText(/Pick up Healing tonic/)).toHaveTextContent("T5");
    expect(within(events).getByText(/You pick up the Healing tonic\./)).toHaveTextContent("T5");
    expect(playLogRegion).not.toHaveTextContent("You pick up the Healing tonic.");
    expect(picked.playLog).toEqual(originalPlayLog);
  });

  it("shows all retained play actions and events up to the engine caps", () => {
    const playLog = Array.from({ length: 500 }, (_, index) => ({
      turn: index,
      message: `Action ${index}`,
    }));
    const log = Array.from({ length: 200 }, (_, index) => ({
      turn: index,
      message: `Event ${index}`,
      tone: "info" as const,
    }));
    const state = { ...createGame(12345), log, playLog };
    render(<LogPanel game={state} />);

    const playItems = within(screen.getByRole("region", { name: "Play log" })).getAllByRole(
      "listitem",
    );
    expect(playItems).toHaveLength(500);
    expect(playItems[0]).toHaveTextContent("Action 499");
    expect(playItems[499]).toHaveTextContent("Action 0");

    const eventItems = within(screen.getByRole("region", { name: "Events" })).getAllByRole(
      "listitem",
    );
    expect(eventItems).toHaveLength(200);
    expect(eventItems[0]).toHaveTextContent("Event 199");
    expect(eventItems[199]).toHaveTextContent("Event 0");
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

    expect(screen.getByRole("heading", { name: "Why it ended" })).toBeInTheDocument();
    expect(screen.getByText("Slain by a cave rat.")).toBeInTheDocument();
    expect(screen.getByText("No player actions were recorded.")).toBeInTheDocument();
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
