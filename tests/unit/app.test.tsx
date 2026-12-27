import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { completeNewGameWizard } from "./newGameWizardHelpers";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: () => (
    <canvas role="img" aria-label="Map viewport" data-testid="game-canvas">
      Map viewport
    </canvas>
  ),
}));

describe("App shell", () => {
  it("renders the header, map pane, and side panels before a run", () => {
    render(<App createSeed={() => 12345} sync={false} />);

    expect(screen.getByRole("heading", { name: "rogueish" })).toBeInTheDocument();
    expect(screen.getByTestId("character-pane")).toBeInTheDocument();
    expect(screen.getByTestId("map-pane")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Map viewport" })).toBeInTheDocument();
    expect(screen.getByTestId("tabbed-sidebar")).toBeInTheDocument();
    expect(screen.getByTestId("area-label")).toHaveTextContent("No run");
    expect(screen.getByTestId("map-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("seed-label")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overmap" })).toBeDisabled();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("area-label")).toHaveTextContent("No run");
  });

  it("starts a run, enters the cave, and returns to the yard", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    await completeNewGameWizard({ name: "Tester" });

    expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook");
    expect(screen.getByTestId("seed-label")).toHaveTextContent("12345");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    expect(screen.queryByTestId("map-empty")).not.toBeInTheDocument();

    // Act 1: fetch grandmother's notes from home, then wake the ring.
    for (let step = 0; step < 4; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowUp" });
    }
    fireEvent.keyDown(window, { key: "," });
    fireEvent.keyDown(window, { key: "ArrowDown" });
    for (let step = 0; step < 7; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowDown" });
    }

    expect(screen.getByTestId("area-label")).toHaveTextContent("The Shallows");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 13");

    await user.click(screen.getByRole("button", { name: "Overmap" }));
    const caveDialog = screen.getByRole("dialog", { name: "Overmap" });
    expect(within(caveDialog).getByRole("heading", { name: "The Shallows" })).toBeInTheDocument();
    expect(
      within(caveDialog).getByText(/Cave · depth 1 · The Shallows · Current location/),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });

    fireEvent.keyDown(window, { key: "ArrowLeft" });

    expect(screen.getByTestId("area-label")).toHaveTextContent("Millbrook");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 14");
  });

  it("starts a local run with an explicit zero seed without calling the random seed source", async () => {
    const createSeed = vi.fn(() => 11111);
    render(<App createSeed={createSeed} sync={false} />);

    await completeNewGameWizard({ name: "Seeded", seed: "0" });

    expect(screen.getByTestId("seed-label")).toHaveTextContent("0");
    expect(createSeed).not.toHaveBeenCalled();
  });

  it("falls back to the injected random seed when the seed field is blank", async () => {
    const createSeed = vi.fn(() => 11111);
    render(<App createSeed={createSeed} sync={false} />);

    await completeNewGameWizard({ name: "Random" });

    expect(createSeed).toHaveBeenCalledOnce();
    expect(screen.getByTestId("seed-label")).toHaveTextContent("11111");
  });

  it("enters the home and opens the discovered-sites overmap", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    await completeNewGameWizard({ name: "Tester" });
    fireEvent.keyDown(window, { key: "ArrowUp" });

    const overmapButton = screen.getByRole("button", { name: "Overmap" });
    await user.click(overmapButton);

    const firstDialog = screen.getByRole("dialog", { name: "Overmap" });
    expect(within(firstDialog).getByText("Millbrook")).toBeInTheDocument();
    expect(within(firstDialog).queryByText("Your home")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Overmap" })).not.toBeInTheDocument();

    for (let step = 0; step < 3; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowUp" });
    }

    expect(screen.getByTestId("area-label")).toHaveTextContent("Your home");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 4");

    await user.click(screen.getByRole("button", { name: "Overmap" }));
    const secondDialog = screen.getByRole("dialog", { name: "Overmap" });
    expect(within(secondDialog).getByText("Your home")).toBeInTheDocument();
    expect(within(secondDialog).getByText("Millbrook")).toBeInTheDocument();
    expect(within(secondDialog).getByText("Connections: Millbrook")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 4");

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Overmap" })).not.toBeInTheDocument();
  });

  it("blocks movement while the new-game wizard is open and returns focus on Escape", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    const newGameButton = screen.getByRole("button", { name: "New game" });
    await user.click(newGameButton);
    const dialog = screen.getByRole("dialog", { name: "New game" });
    const name = within(dialog).getByRole("textbox", { name: "Character name" });
    expect(name).toHaveFocus();

    fireEvent.keyDown(name, { key: "ArrowRight" });
    fireEvent.keyDown(name, { key: "," });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog", { name: "New game" })).not.toBeInTheDocument();
    expect(newGameButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
  });

  it("ignores unbound and modified keys", async () => {
    render(<App createSeed={() => 12345} sync={false} />);

    await completeNewGameWizard({ name: "Tester" });
    fireEvent.keyDown(window, { key: "q" });
    fireEvent.keyDown(window, { key: "ArrowRight", metaKey: true });
    fireEvent.keyDown(window, { key: "ArrowRight", ctrlKey: true });
    fireEvent.keyDown(window, { key: "ArrowRight", altKey: true });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
  });

  it("switches between the sidebar panels", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    const panels = [
      ["Pack", "Inventory and equipment will appear here."],
      ["Journal", "Quests and story notes will appear here."],
      ["Log", "Combat and world events will appear here."],
      ["Craft", "Known recipes will appear here."],
      ["Character", "Abilities, class ranks, and skill trees will appear here."],
    ] as const;

    for (const [tab, copy] of panels) {
      await user.click(screen.getByRole("tab", { name: tab }));
      expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tabpanel")).toHaveTextContent(copy);
    }
  });

  it("shows the character status, rests at the campfire, and logs the night", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    await completeNewGameWizard({ name: "Tester" });

    expect(screen.getByTestId("character-status")).toBeInTheDocument();
    expect(screen.getByTestId("hp-label")).toHaveTextContent("20 / 20");
    expect(screen.getByTestId("level-label")).toHaveTextContent("Level 1");
    expect(screen.getByTestId("day-label")).toHaveTextContent("Day 1");
    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeDisabled();
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("Find a bed or campfire");

    for (let step = 0; step < 3; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }

    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeEnabled();
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("Rest at the campfire");

    await user.click(screen.getByRole("button", { name: "Rest (r)" }));
    expect(screen.getByTestId("day-label")).toHaveTextContent("Day 2");
    expect(screen.getByRole("button", { name: "Rest (r)" })).toBeDisabled();
    expect(screen.getByTestId("rest-hint")).toHaveTextContent("meaningful action");

    await user.click(screen.getByRole("tab", { name: "Log" }));
    const log = screen.getByTestId("log-panel");
    expect(log).toHaveTextContent("You rest by the campfire until the next day.");
    expect(log).toHaveTextContent("You stand in the backyard.");
  });

  it("keeps movement and shortcuts live while the legend is open and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    const toggle = screen.getByRole("button", { name: "Legend" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    const legend = screen.getByRole("region", { name: "Characters on screen" });
    expect(legend).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(legend).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "z" });
    const sidebar = screen.getByTestId("tabbed-sidebar");
    expect(within(sidebar).getByRole("button", { name: "Sneak: on (z)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(legend).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Characters on screen" })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");

    fireEvent.keyDown(window, { key: "z" });
    expect(within(sidebar).getByRole("button", { name: "Sneak: off (z)" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps movement live while actions are open and closes them with Escape", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    await user.click(screen.getByRole("button", { name: "Legend" }));
    expect(screen.getByRole("region", { name: "Characters on screen" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Actions" }));
    expect(screen.queryByRole("region", { name: "Characters on screen" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Available actions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sneak" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(screen.getByRole("region", { name: "Available actions" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Available actions" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actions" })).toHaveFocus();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");
  });

  it("handles sneak, interact, and shift-sprint input", async () => {
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    fireEvent.keyDown(window, { key: "z" });
    const sidebar = screen.getByTestId("tabbed-sidebar");
    expect(within(sidebar).getByRole("button", { name: "Sneak: on (z)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("status-effects")).toHaveTextContent("Sneaking");

    fireEvent.keyDown(window, { key: "a" });
    fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    expect(screen.getByTestId("status-effects")).toHaveTextContent("Recovering");
    expect(within(sidebar).getByTestId("ability-speed")).toHaveTextContent("12 / 30 practice");
  });

  it("moves with arrows and numpad and ignores WASD and vi movement defaults", async () => {
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    for (const key of ["w", "a", "s", "d", "h", "j", "k", "y", "u", "b", "n"]) {
      fireEvent.keyDown(window, { key });
    }

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    fireEvent.keyDown(window, { key: "l" });
    expect(screen.getByTestId("site-message")).toHaveTextContent("Look");
    fireEvent.keyDown(window, { key: "l" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    fireEvent.keyDown(window, { key: "8" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    fireEvent.keyDown(window, { key: "2" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");
  });

  it("opens Pack with i, d, u, and w and Recipes with R without acting on an item", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    for (const key of ["i", "d", "u", "w"]) {
      await user.click(screen.getByRole("tab", { name: "Character" }));
      fireEvent.keyDown(window, { key });
      expect(screen.getByRole("tab", { name: "Pack" })).toHaveAttribute("aria-selected", "true");
    }

    const pack = screen.getByTestId("pack-panel");
    expect(within(pack).getByText("Nothing within reach.")).toBeInTheDocument();
    expect(within(pack).getByRole("button", { name: "Drop Field ration ×2" })).toBeInTheDocument();
    expect(within(pack).getByText("Field ration ×2")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "r" });
    expect(screen.getByRole("tab", { name: "Pack" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("day-label")).toHaveTextContent("Day 1");

    await user.click(screen.getByRole("tab", { name: "Character" }));
    fireEvent.keyDown(window, { key: "R" });
    expect(screen.getByRole("tab", { name: "Craft" })).toHaveAttribute("aria-selected", "true");

    for (let step = 0; step < 3; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    fireEvent.keyDown(window, { key: "r" });
    expect(screen.getByTestId("day-label")).toHaveTextContent("Day 2");
  });

  it("waits with 5 or . and quick-eats the first carried food with e", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    fireEvent.keyDown(window, { key: "5" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");
    fireEvent.keyDown(window, { key: "." });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 2");

    fireEvent.keyDown(window, { key: "e" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 3");

    await user.click(screen.getByRole("tab", { name: "Log" }));
    expect(screen.getByTestId("log-panel")).toHaveTextContent("You eat the Field ration.");
  });

  it("shows player actions and world events together in the Log tab", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    fireEvent.keyDown(window, { key: "5" });
    fireEvent.keyDown(window, { key: "e" });

    await user.click(screen.getByRole("tab", { name: "Log" }));
    const panel = screen.getByTestId("log-panel");
    const playLog = within(panel).getByRole("region", { name: "Play log" });
    const events = within(panel).getByRole("region", { name: "Events" });

    expect(playLog).toHaveTextContent("T1");
    expect(playLog).toHaveTextContent("Wait");
    expect(playLog).toHaveTextContent("T2");
    expect(playLog).toHaveTextContent("Quick-eat Field ration");
    expect(events).toHaveTextContent("You stand in the backyard.");
    expect(events).toHaveTextContent("You eat the Field ration.");
  });
});
