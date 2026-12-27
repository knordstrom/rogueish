import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewGameWizard } from "../../src/components/NewGameWizard";
import { validateCreation } from "../../src/engine/creation";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

async function advanceToReview(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByRole("textbox", { name: "Character name" }), "Mira");
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByRole("button", { name: "Scholar" }));
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByRole("button", { name: "Spend remaining" }));
  await user.click(screen.getByRole("button", { name: "Next" }));
}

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

  it("focuses the seed field on review, validates it inline, and submits the exact seed with Enter", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<NewGameWizard onCreate={onCreate} onCancel={vi.fn()} />);

    await advanceToReview(user);

    const seed = screen.getByRole("textbox", { name: "World seed (optional)" });
    await waitFor(() => expect(seed).toHaveFocus());
    expect(seed).toHaveAccessibleDescription(/Leave this blank to use a random seed/);
    expect(screen.getByRole("button", { name: "Start run" })).toBeEnabled();

    await user.type(seed, "-1");
    expect(screen.getByRole("alert")).toHaveTextContent(/whole digits/);
    expect(seed).toHaveAttribute("aria-invalid", "true");
    expect(seed).toHaveAccessibleDescription(/whole digits/);
    expect(screen.getByRole("button", { name: "Start run" })).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(onCreate).not.toHaveBeenCalled();

    await user.clear(seed);
    await user.type(seed, "4294967296");
    expect(screen.getByRole("alert")).toHaveTextContent(/between 0 and 4294967295/);
    expect(screen.getByRole("button", { name: "Start run" })).toBeDisabled();

    await user.clear(seed);
    await user.type(seed, " 42 ");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(seed).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("button", { name: "Start run" })).toBeEnabled();

    await user.keyboard("{Enter}");

    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.calls[0]![1]).toBe(42);
    expect(validateCreation(onCreate.mock.calls[0]![0])).toEqual([]);
  });

  it("starts a random run from the keyboard when the seed is blank", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<NewGameWizard onCreate={onCreate} onCancel={vi.fn()} />);

    await advanceToReview(user);

    const seed = screen.getByRole("textbox", { name: "World seed (optional)" });
    await waitFor(() => expect(seed).toHaveFocus());
    expect(seed).toHaveValue("");
    expect(seed).toHaveAttribute("aria-invalid", "false");

    await user.keyboard("{Enter}");

    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.calls[0]![1]).toBeUndefined();
    expect(validateCreation(onCreate.mock.calls[0]![0])).toEqual([]);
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

  it("moves focus to Next after Spend remaining disables the spent control", async () => {
    const user = userEvent.setup();
    render(<NewGameWizard onCreate={vi.fn()} onCancel={vi.fn()} />);

    await user.type(screen.getByRole("textbox", { name: "Character name" }), "Tester");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Scholar" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Spend remaining" }));

    expect(screen.getByText(/0 of 8 points remaining/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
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
