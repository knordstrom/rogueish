import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { JournalPanel } from "../../src/components/JournalPanel";
import { createGame } from "../../src/engine/game";
import { progressFor, questCatalog } from "../../src/engine/quests";

describe("JournalPanel", () => {
  it("shows the active quest with its summary, hint, and objective progress", () => {
    const game = createGame(12345);
    const quest = questCatalog(game.seed).ring_in_the_yard!;

    render(<JournalPanel game={game} />);

    expect(screen.getByRole("heading", { name: "Journal" })).toBeInTheDocument();

    const activeSection = screen.getByRole("region", { name: "Active quests" });
    expect(within(activeSection).getByRole("heading", { name: quest.name })).toBeInTheDocument();
    expect(within(activeSection).getByText(quest.summary)).toBeInTheDocument();
    expect(within(activeSection).getByText(quest.hint)).toBeInTheDocument();

    for (const objective of quest.objectives) {
      const objectiveText = within(activeSection).getByText(objective.text);
      const objectiveRow = objectiveText.closest("li")!;
      const progress = progressFor(game.quests, quest.id, objective.id);

      expect(
        within(objectiveRow).getByText(`${progress} / ${objective.count}`),
      ).toBeInTheDocument();
    }

    const completedSection = screen.getByRole("region", { name: "Completed quests" });
    expect(within(completedSection).getByText("No completed quests yet.")).toBeInTheDocument();
  });

  it("separates active and completed quests and shows recorded progress", () => {
    const base = createGame(12345);
    const catalog = questCatalog(base.seed);
    const activeQuest = catalog.side_fetch!;
    const completedQuest = catalog.ring_in_the_yard!;
    const progress = { [activeQuest.objectives[0]!.id]: 1 };
    const game = {
      ...base,
      quests: {
        accepted: { [activeQuest.id]: { progress } },
        completed: [completedQuest.id],
        tracked: activeQuest.id,
      },
    };

    render(<JournalPanel game={game} />);

    const activeSection = screen.getByRole("region", { name: "Active quests" });
    expect(
      within(activeSection).getByRole("heading", { name: activeQuest.name }),
    ).toBeInTheDocument();
    expect(
      within(activeSection).queryByRole("heading", { name: completedQuest.name }),
    ).not.toBeInTheDocument();

    const activeObjective = activeQuest.objectives[0]!;
    expect(within(activeSection).getByText("1 / 2")).toBeInTheDocument();
    expect(activeObjective.count).toBe(2);

    const completedSection = screen.getByRole("region", { name: "Completed quests" });
    expect(
      within(completedSection).getByRole("heading", { name: completedQuest.name }),
    ).toBeInTheDocument();
    expect(
      within(completedSection).queryByRole("heading", { name: activeQuest.name }),
    ).not.toBeInTheDocument();
  });

  it("offers manual tracking for active quests that are not already tracked", async () => {
    const user = userEvent.setup();
    const base = createGame(12345);
    const side = questCatalog(base.seed).side_fetch!;
    const game = {
      ...base,
      quests: {
        accepted: {
          ...base.quests.accepted,
          [side.id]: { progress: { deliver: 0 } },
        },
        completed: [],
        tracked: "ring_in_the_yard",
      },
    };
    const onTrack = vi.fn();

    render(<JournalPanel game={game} onTrack={onTrack} />);
    await user.click(screen.getByRole("button", { name: `Track ${side.name}` }));

    expect(onTrack).toHaveBeenCalledWith(side.id);
    expect(
      screen.queryByRole("button", { name: "Track The Ring in the Yard" }),
    ).not.toBeInTheDocument();
  });

  it("handles empty active and completed quest logs", () => {
    const game = {
      ...createGame(12345),
      quests: { accepted: {}, completed: [], tracked: null },
    };

    render(<JournalPanel game={game} />);

    expect(screen.getByText("No active quests.")).toBeInTheDocument();
    expect(screen.getByText("No completed quests yet.")).toBeInTheDocument();
  });
});
