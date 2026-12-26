import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewGameWizard } from "../../src/components/NewGameWizard";
import { validateCreation } from "../../src/engine/creation";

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
});
