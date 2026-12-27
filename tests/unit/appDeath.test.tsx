import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { createGame } from "../../src/engine/game";
import { clearLocalGame, loadLocalSave, saveLocalGame } from "../../src/platform/localSave";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: () => (
    <canvas role="img" aria-label="Map viewport" data-testid="game-canvas">
      Map viewport
    </canvas>
  ),
}));

afterEach(async () => {
  cleanup();
  await clearLocalGame();
});

describe("run end", () => {
  it("shows the ending summary when a locally loaded run has reached Act 4's ending", async () => {
    const ended = createGame(12345);
    ended.ending = "bind";
    ended.act = 4;
    await saveLocalGame(ended);

    render(<App createSeed={() => 12345} sync={false} />);

    await waitFor(
      () => expect(screen.getByRole("heading", { name: "The Current Bound" })).toBeInTheDocument(),
      { timeout: 5000 },
    );
    expect(screen.getByText(/The Current folds back/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "The Current Bound" })).toBeInTheDocument();
    expect(await loadLocalSave()).toBeNull();
  });

  it("shows a summary when a locally loaded run is dead and clears its cache", async () => {
    const user = userEvent.setup();
    const dead = createGame(12345);
    dead.character = { ...dead.character, hp: 0 };
    dead.deathCause = "Slain by a cave rat.";
    await saveLocalGame(dead);

    render(<App createSeed={() => 12345} sync={false} />);

    await waitFor(
      () => expect(screen.getByRole("heading", { name: "The run ends" })).toBeInTheDocument(),
      { timeout: 5000 },
    );
    expect(screen.getByText("Slain by a cave rat.")).toBeInTheDocument();
    expect(screen.getByText(/Level 1 · 0 XP · 1 insight/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "The run ends" })).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("area-label")).toHaveTextContent("No run");
    expect(await loadLocalSave()).toBeNull();
  });
});
