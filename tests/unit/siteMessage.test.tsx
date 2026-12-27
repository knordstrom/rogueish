import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteMessage } from "../../src/components/SiteMessage";
import { createGame, moveGame } from "../../src/engine/game";
import { makeArena } from "./combatUtils";

const LOOK_PROMPT =
  "Choose a direction to look. Press the same direction again to look one square farther; l or Escape exits.";

describe("SiteMessage", () => {
  it("shows the surface and area under the player", () => {
    render(<SiteMessage game={createGame(12345)} />);
    expect(screen.getByTestId("site-message")).toHaveTextContent(
      "You stand on the path in Millbrook.",
    );
  });

  it("updates with items underfoot when the player changes tile", () => {
    let game = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      game = moveGame(game, 0, -1);
    }

    render(<SiteMessage game={game} />);
    expect(screen.getByTestId("site-message")).toHaveTextContent(
      "You stand on the floor in Your home. Underfoot: Grandmother's notes.",
    );
  });

  it("shows the Look kicker and prompt while choosing a direction", () => {
    render(<SiteMessage game={createGame(12345)} lookMode="choosing" />);

    const message = screen.getByTestId("site-message");
    expect(within(message).getByText("Look")).toBeInTheDocument();
    expect(message).toHaveTextContent(LOOK_PROMPT);
    expect(message).not.toHaveTextContent("You stand on the");
  });

  it("shows the Look kicker and the described square for a selection", () => {
    const game = makeArena({ tiles: [{ x: 5, y: 4, tile: "road" }] });
    render(<SiteMessage game={game} lookMode={{ dx: 1, dy: 0, distance: 1 }} />);

    const message = screen.getByTestId("site-message");
    expect(within(message).getByText("Look")).toBeInTheDocument();
    expect(message).toHaveTextContent("East, 1 square away: road.");
    expect(message).not.toHaveTextContent("You stand on the");
  });

  it("keeps the status role and live region for all look messages", () => {
    render(<SiteMessage game={createGame(12345)} lookMode="choosing" />);

    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });
});
