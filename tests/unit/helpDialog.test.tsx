import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HelpDialog } from "../../src/components/HelpDialog";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

describe("HelpDialog", () => {
  it("covers first steps, controls, pack, map panels, and saves concisely", () => {
    render(<HelpDialog onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Help & Controls" });

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription(/Press \? or choose Help/);

    for (const heading of [
      "First steps",
      "Move and fight",
      "Interact and rest",
      "Pack and equipment",
      "Map panels",
      "Saving and slots",
    ]) {
      expect(within(dialog).getByRole("heading", { name: heading })).toBeInTheDocument();
    }

    expect(within(dialog).getByText(/optionally\s+enter a world seed/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Leave the seed blank for a random world/)).toBeInTheDocument();
    expect(within(dialog).getByText(/grandmother's notes/)).toBeInTheDocument();
    expect(within(dialog).getByText("Arrow keys or numpad 8 2 4 6.")).toBeInTheDocument();
    expect(within(dialog).getByText("Numpad 7 9 1 3.")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Shift \+ a movement key \(not a separate key\)/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/5 or \. spends one turn without resting/)).toBeInTheDocument();
    expect(within(dialog).getByText("z toggles sneaking.")).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/WASD|vi h j k l/);
    expect(
      within(dialog).getByText(/, or ; picks up everything on your tile\./),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/a interacts with what is available/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /talk to a person, study, reflect, groom at a mirror, force a door, lift furniture, mine or forage, or climb/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/first applicable interaction/)).not.toBeInTheDocument();
    expect(
      within(dialog).getByText(/Walking into a fence, ledge, or rubble also attempts a climb/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/t throws the highest-damage carried thrown item/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/f fires your equipped ranged weapon/)).toBeInTheDocument();
    expect(within(dialog).getByText(/r rests at a bed or campfire/)).toBeInTheDocument();
    expect(within(dialog).getByText(/costs 20 satiety/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Rest is locked again until you fight, craft, or move to a new area/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/skips to the next day/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Games ignores Escape while busy, and the unsaved-tail recovery dialog/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/i opens the Pack tab/)).toBeInTheDocument();
    expect(within(dialog).getByText(/d, u, and w also open the Pack tab/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/e eats the first carried food and spends a turn/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/R opens the Craft tab to see known recipes/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Weapon, Body, Light, and Charm/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Eat, Drink, or Perform for food/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Use \/ Equip to equip gear or trigger an effect/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Using a charm or wand spends one charge/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Throw throws one item from the stack/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Drop leaves one item from the stack on your tile/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Legend lists the glyphs/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Actions lists what you can do right now/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Games manages every slot/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Only one slot per player/)).toBeInTheDocument();
    expect(within(dialog).getByText(/play pauses and Help is disabled/)).toBeInTheDocument();
  });

  it("documents look mode, its message bar, and what each square reveals", () => {
    render(<HelpDialog onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Help & Controls" });

    expect(dialog).toHaveTextContent("l enters or exits look mode.");
    expect(dialog).toHaveTextContent("press the same direction again to look one square farther");
    expect(dialog).toHaveTextContent("Looking never moves your character or advances the turn");
    expect(dialog).toHaveTextContent("Shift + direction looks instead of sprinting");
    expect(dialog).toHaveTextContent("Here line under the map becomes the Look message");
    expect(dialog).toHaveTextContent(
      "Visible squares name their terrain, people, creatures, and items",
    );
    expect(dialog).toHaveTextContent("remembered terrain is named without its occupants");
    expect(dialog).toHaveTextContent("hidden squares are reported as unseen");
    expect(dialog).toHaveTextContent("squares that are off the map are reported as off-map");
    expect(dialog).toHaveTextContent("Look is always in the Actions panel");
    expect(dialog).toHaveTextContent(
      "Opening Legend, Actions, Help, Display, Overmap, Games, a skill tree, or a sidebar tab, or saving now, leaves look mode",
    );
    expect(dialog).toHaveTextContent("l is ignored while a dialog or other modal blocks play");
  });

  it("moves focus inside, traps it, closes with Escape, and returns focus to the opener", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const Harness = createDialogHarness((close) => (
      <HelpDialog
        onClose={() => {
          onClose();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Help & Controls" });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("closes from its Close button", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<HelpDialog onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
