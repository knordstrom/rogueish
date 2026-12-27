import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MapLegend } from "../../src/components/MapLegend";
import { createGame } from "../../src/engine/game";
import type { View } from "../../src/engine/display";

function LegendHarness({ game, view }: { game: ReturnType<typeof createGame>; view: View }) {
  const [open, setOpen] = useState(false);

  return (
    <MapLegend game={game} view={view} open={open} onToggle={() => setOpen((value) => !value)} />
  );
}

describe("MapLegend", () => {
  it("toggles a legend for the characters currently in view", async () => {
    const user = userEvent.setup();
    render(<LegendHarness game={createGame(12345)} view={{ x: 6, y: 30, cols: 37, rows: 37 }} />);

    const toggle = screen.getByRole("button", { name: "Legend" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Characters on screen" })).not.toBeInTheDocument();

    await user.click(toggle);

    const panel = screen.getByRole("region", { name: "Characters on screen" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(panel).getByText("You (Wanderer)")).toBeInTheDocument();
    expect(within(panel).getByText("Path")).toBeInTheDocument();
    expect(within(panel).getByText("Grass")).toBeInTheDocument();

    await user.click(toggle);
    expect(screen.queryByRole("region", { name: "Characters on screen" })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
