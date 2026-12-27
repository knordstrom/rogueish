import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CraftPanel } from "../../src/components/CraftPanel";
import { makeArena } from "./combatUtils";

describe("CraftPanel", () => {
  it("shows known recipe requirements and crafts at a nearby station", async () => {
    const user = userEvent.setup();
    const onCraft = vi.fn();
    const game = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      inventory: [{ id: "field_ration", count: 2, quality: "plain" }],
    });

    render(<CraftPanel game={game} onCraft={onCraft} />);

    const card = screen.getByTestId("recipe-warm_ration");
    expect(within(card).getByText("Warm ration")).toBeInTheDocument();
    expect(within(card).getByText(/Wisdom \+ Cooking · Tier 1 · DC 10/)).toBeInTheDocument();
    expect(within(card).getByText(/Station: Kitchen or Campfire/)).toHaveTextContent("nearby");

    await user.click(screen.getByRole("button", { name: "Craft Warm ration" }));
    expect(onCraft).toHaveBeenCalledWith("warm_ration");
  });

  it("shows a portable kit as the reason a basic recipe can be made", () => {
    const game = makeArena({
      inventory: [
        { id: "field_ration", count: 1, quality: "plain" },
        { id: "cook_kit", count: 1, quality: "plain" },
      ],
    });

    render(<CraftPanel game={game} onCraft={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Craft Warm ration" })).toBeEnabled();
    expect(screen.getByTestId("recipe-warm_ration")).toHaveTextContent("using portable kit");
  });

  it("disables crafting away from every station and explains what is missing", () => {
    const game = makeArena({
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });

    render(<CraftPanel game={game} onCraft={vi.fn()} />);

    const button = screen.getByRole("button", { name: "Craft Warm ration" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", expect.stringContaining("Kitchen or Campfire"));
  });
});
