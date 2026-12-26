import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TailRecovery } from "../../src/components/TailRecovery";
import { createGame } from "../../src/engine/game";
import { createSave } from "../../src/platform/saveFormat";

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
});
