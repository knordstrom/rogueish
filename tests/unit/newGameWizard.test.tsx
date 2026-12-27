import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewGameWizard } from "../../src/components/NewGameWizard";
import { validateCreation } from "../../src/engine/creation";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

describe("new game wizard", () => {
  it("validates the name, spends the full pool, reviews, and creates the character", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<NewGameWizard onCreate={onCreate} onCancel={vi.fn()} />);

    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toBeDisabled();

    await user.type(screen.getByRole("textbox", { name: "Character name" }), "<script>");
    expect(screen.getByRole("alert")).toHaveTextContent("letters, numbers");
    expect(next).toBeDisabled();

    await user.clear(screen.getByRole("textbox", { name: "Character name" }));
    await user.type(screen.getByRole("textbox", { name: "Character name" }), "Mira");
    await user.click(next);

    await user.click(screen.getByRole("button", { name: "Scholar" }));
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText(/8 of 8 points remaining/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Increase Strength" }));
    expect(screen.getByText(/7 of 8 points remaining/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Decrease Strength" }));
    expect(screen.getByText(/8 of 8 points remaining/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spend remaining" }));
    expect(screen.getByText(/0 of 8 points remaining/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByRole("heading", { name: "Review" })).toBeInTheDocument();
    expect(screen.getByText("Mira")).toBeInTheDocument();
    expect(screen.getByText("Scholar")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect(onCreate).toHaveBeenCalledOnce();
    const creation = onCreate.mock.calls[0]![0];

    expect(creation).toMatchObject({ name: "Mira", calling: "scholar" });
    expect(validateCreation(creation)).toEqual([]);
  });

  it("can go back, keeps progress, and cancels", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<NewGameWizard onCreate={vi.fn()} onCancel={onCancel} />);

    await user.type(screen.getByRole("textbox", { name: "Character name" }), "Tester");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Tinkerer" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Tinkerer" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("textbox", { name: "Character name" })).toHaveValue("Tester");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("moves focus inside, traps it, cancels with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const Harness = createDialogHarness((close) => (
      <NewGameWizard
        onCreate={vi.fn()}
        onCancel={() => {
          onCancel();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "New game" });
    const name = within(dialog).getByRole("textbox", { name: "Character name" });

    expect(name).toHaveFocus();
    await user.type(name, "Tester");
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onCancel).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "New game" })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("recovers focus inside the wizard when Back removes the focused button", async () => {
    const user = userEvent.setup();
    render(<NewGameWizard onCreate={vi.fn()} onCancel={vi.fn()} />);

    await user.type(screen.getByRole("textbox", { name: "Character name" }), "Tester");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Back" }));

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Character name" })).toHaveFocus(),
    );
  });
});
