import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TailRecovery } from "../../src/components/TailRecovery";
import { createGame } from "../../src/engine/game";
import { createSave } from "../../src/platform/saveFormat";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

describe("TailRecovery", () => {
  it("shows the unknown-area fallback and an error, and discards the tail", async () => {
    const user = userEvent.setup();
    const game = createGame(12345);
    game.currentArea = "missing";
    const onSaveAsNewSlot = vi.fn();
    const onDiscard = vi.fn();

    render(
      <TailRecovery
        tail={{ slotId: "slot-1", revision: 4, save: createSave(game) }}
        busy={false}
        error="The tail could not be saved."
        onSaveAsNewSlot={onSaveAsNewSlot}
        onDiscard={onDiscard}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Unknown area" })).toBeInTheDocument();
    expect(within(dialog).getByRole("alert")).toHaveTextContent("The tail could not be saved.");

    await user.click(within(dialog).getByRole("button", { name: "Save as new slot" }));
    await user.click(within(dialog).getByRole("button", { name: "Discard tail" }));

    expect(onSaveAsNewSlot).toHaveBeenCalledOnce();
    expect(onDiscard).toHaveBeenCalledOnce();
  });

  it("moves focus inside, traps it, ignores Escape, and returns focus when it unmounts", async () => {
    const user = userEvent.setup();
    const game = createGame(12345);
    const onSaveAsNewSlot = vi.fn();
    const onDiscard = vi.fn();
    const tail = { slotId: "slot-1", revision: 4, save: createSave(game) };
    const Harness = createDialogHarness((close) => (
      <TailRecovery
        tail={tail}
        busy={false}
        error={null}
        onSaveAsNewSlot={() => {
          onSaveAsNewSlot();
          close();
        }}
        onDiscard={onDiscard}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Recover the unsaved tail?" });

    expect(within(dialog).getByRole("button", { name: "Save as new slot" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Recover the unsaved tail?" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Save as new slot" }));

    expect(onSaveAsNewSlot).toHaveBeenCalledOnce();
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
