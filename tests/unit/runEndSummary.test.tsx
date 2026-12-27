import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RunEndSummary } from "../../src/components/RunEndSummary";
import { ENDING_TITLES } from "../../src/content/endings";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { createRunSummary } from "../../src/engine/runSummary";

function summaryWith(overrides: Partial<GameState>, label = "Run 1") {
  return createRunSummary({ ...createGame(12345), ...overrides }, label);
}

function renderSummary(summary: ReturnType<typeof createRunSummary>, error: string | null = null) {
  const onClose = vi.fn();
  render(<RunEndSummary summary={summary} error={error} onClose={onClose} />);
  return onClose;
}

function playLog(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    turn: index + 1,
    message: `Action ${index + 1}`,
  }));
}

describe("RunEndSummary", () => {
  it("opens a death neutrally and shows the cause once under Why it ended", () => {
    renderSummary(summaryWith({ deathCause: "Slain by a cave rat." }));

    const dialog = screen.getByRole("dialog", { name: "The run ends" });

    expect(within(dialog).getByText("Run ended")).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "What happened" })).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription("This run has ended.");
    expect(within(dialog).getByRole("heading", { name: "Why it ended" })).toBeInTheDocument();
    expect(within(dialog).getAllByText("Slain by a cave rat.")).toHaveLength(1);

    expect(within(dialog).getByRole("heading", { name: "Journey" })).toBeInTheDocument();
    expect(within(dialog).getByText(/0 kills · 0 turns · day 1/)).toBeInTheDocument();
  });

  it.each(["bind", "seal"] as const)(
    "shows the %s ending epilogue and the choice that ended the run",
    (ending) => {
      const summary = summaryWith({ ending });
      renderSummary(summary);

      const dialog = screen.getByRole("dialog", { name: ENDING_TITLES[ending] });

      expect(within(dialog).getByText("Ending")).toBeInTheDocument();
      expect(within(dialog).getByRole("heading", { name: "What happened" })).toBeInTheDocument();
      expect(dialog).toHaveAccessibleDescription(summary.epilogue!);
      expect(within(dialog).getAllByText(summary.epilogue!)).toHaveLength(1);
      expect(within(dialog).getByRole("heading", { name: "Why it ended" })).toBeInTheDocument();
      expect(
        within(dialog).getByText(
          ending === "bind" ? "You chose to bind the Current." : "You chose to seal the Resonator.",
        ),
      ).toBeInTheDocument();
    },
  );

  it("shows exactly ten recorded actions oldest first", () => {
    renderSummary(summaryWith({ playLog: playLog(10) }));

    const region = screen.getByRole("region", { name: "Last 10 play-log entries" });
    const items = within(region).getAllByRole("listitem");

    expect(items).toHaveLength(10);
    expect(items[0]).toHaveTextContent("T1 Action 1");
    expect(items[9]).toHaveTextContent("T10 Action 10");
    expect(items.map((item) => item.querySelector(".log-turn")?.textContent)).toEqual(
      Array.from({ length: 10 }, (_, index) => `T${index + 1}`),
    );
  });

  it("shows fewer than ten actions without reversing them", () => {
    renderSummary(summaryWith({ playLog: playLog(3) }));

    const region = screen.getByRole("region", { name: "Last 10 play-log entries" });
    const items = within(region).getAllByRole("listitem");

    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("T1 Action 1");
    expect(items[2]).toHaveTextContent("T3 Action 3");
    expect(within(region).queryByText("No player actions were recorded.")).not.toBeInTheDocument();
  });

  it("keeps only the last ten actions and their chronological order", () => {
    renderSummary(summaryWith({ playLog: playLog(13) }));

    const region = screen.getByRole("region", { name: "Last 10 play-log entries" });
    const items = within(region).getAllByRole("listitem");

    expect(items).toHaveLength(10);
    expect(items[0]).toHaveTextContent("T4 Action 4");
    expect(items[9]).toHaveTextContent("T13 Action 13");
    expect(items.map((item) => item.querySelector(".log-turn")?.textContent)).toEqual(
      Array.from({ length: 10 }, (_, index) => `T${index + 4}`),
    );
  });

  it("handles an empty play log with an explicit empty message", () => {
    renderSummary(summaryWith({ playLog: [] }));

    const region = screen.getByRole("region", { name: "Last 10 play-log entries" });

    expect(within(region).getByText("No player actions were recorded.")).toBeInTheDocument();
    expect(within(region).queryByRole("listitem")).not.toBeInTheDocument();
    expect(within(region).queryByRole("list")).not.toBeInTheDocument();
  });
});
