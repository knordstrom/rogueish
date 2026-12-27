import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteMessage } from "../../src/components/SiteMessage";
import { createGame, moveGame } from "../../src/engine/game";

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
});
