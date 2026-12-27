import { fireEvent, screen, within } from "@testing-library/react";

export async function completeNewGameWizard(
  options: {
    name?: string;
    calling?: string;
    seed?: string;
  } = {},
): Promise<void> {
  const { name = "Run 1", calling = "Scholar", seed } = options;
  fireEvent.click(screen.getByRole("button", { name: "New game" }));
  const dialog = await screen.findByRole("dialog", { name: "New game" });
  const wizard = within(dialog);

  fireEvent.change(wizard.getByRole("textbox", { name: "Character name" }), {
    target: { value: name },
  });
  fireEvent.click(wizard.getByRole("button", { name: "Next" }));
  fireEvent.click(wizard.getByRole("button", { name: calling }));
  fireEvent.click(wizard.getByRole("button", { name: "Next" }));
  fireEvent.click(wizard.getByRole("button", { name: "Spend remaining" }));
  fireEvent.click(wizard.getByRole("button", { name: "Next" }));
  if (seed !== undefined) {
    fireEvent.change(wizard.getByRole("textbox", { name: "World seed (optional)" }), {
      target: { value: seed },
    });
  }
  fireEvent.click(wizard.getByRole("button", { name: "Start run" }));
}
