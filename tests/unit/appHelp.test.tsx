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

describe("Help & Controls access", () => {
  it("is reachable before a run by button and by the ? shortcut", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    const helpButton = screen.getByRole("button", { name: "Help (?)" });
    expect(helpButton).toBeEnabled();
    expect(helpButton).toHaveAttribute("aria-haspopup", "dialog");
    expect(helpButton).toHaveAttribute("aria-keyshortcuts", "?");

    await user.click(helpButton);

    const dialog = screen.getByRole("dialog", { name: "Help & Controls" });
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    expect(within(dialog).getByRole("heading", { name: "First steps" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(helpButton).toHaveFocus();

    await user.keyboard("?");
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByTestId("area-label")).toHaveTextContent("No run");
  });

  it("opens during a run, blocks game input, and restores movement after closing", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    const helpButton = screen.getByRole("button", { name: "Help (?)" });
    await user.click(helpButton);

    const dialog = screen.getByRole("dialog", { name: "Help & Controls" });
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "," });
    fireEvent.keyDown(window, { key: "z" });
    fireEvent.keyDown(window, { key: "a" });
    fireEvent.keyDown(window, { key: "?" });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");
    expect(screen.queryByTestId("status-effects")).not.toBeInTheDocument();
    expect(screen.getAllByRole("dialog", { name: "Help & Controls" })).toHaveLength(1);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(helpButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 1");

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
  });

  it("does not fire while the wizard, its name input, or a dialogue has focus", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    await user.click(screen.getByRole("button", { name: "New game" }));
    const wizard = screen.getByRole("dialog", { name: "New game" });
    const name = within(wizard).getByRole("textbox", { name: "Character name" });

    await user.type(name, "?");
    expect(name).toHaveValue("?");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "New game" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "a" });
    const dialogue = await screen.findByRole("dialog", { name: /Talk to/ });

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /Talk to/ })).toBeInTheDocument();
    expect(dialogue).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Talk to/ })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
  });

  it("does not fire while the vendor or overmap is open", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    for (let step = 0; step < 5; step += 1) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "a" });

    const talk = await screen.findByRole("dialog", { name: /Talk to/ });
    await user.click(within(talk).getByRole("button", { name: "Show me your wares." }));
    const vendor = await screen.findByRole("dialog", { name: "Millbrook Supply" });

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Millbrook Supply" })).toBeInTheDocument();
    expect(vendor).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Millbrook Supply" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Overmap" }));
    const overmap = screen.getByRole("dialog", { name: "Overmap" });

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Overmap" })).toBeInTheDocument();
    expect(overmap).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Overmap" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
  });
});
