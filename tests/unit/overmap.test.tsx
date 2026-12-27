import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import type { GameState } from "../../src/engine/game";
import { createGame } from "../../src/engine/game";
import { Overmap } from "../../src/components/Overmap";
import { ADVANCEMENT_VERSION } from "../../src/content/advancement";
import { createCharacter, createClock } from "../../src/engine/character";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

describe("overmap", () => {
  it("describes a discovered cave site with its depth and band", async () => {
    const user = userEvent.setup();
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const spec = Object.values(plan.levels).find((level) => level.site === "settlement")!;
    const map = generateCaveLevel(spec);
    const state: GameState = {
      seed: 12345,
      areas: {
        [spec.id]: {
          map,
          remembered: Array.from({ length: map.width * map.height }, () => true),
        },
      },
      currentArea: spec.id,
      player: map.arrival,
      visible: Array.from({ length: map.width * map.height }, () => true),
      turns: 0,
      visited: [spec.id],
      cavePlan: plan,
      inventory: [],
      equipment: { weapon: null, body: null, light: null, charm: null },
      groundItems: {},
      advancementVersion: ADVANCEMENT_VERSION,
      character: createCharacter(),
      clock: createClock(),
      monsters: {},
      restLocked: false,
      deathCause: null,
      log: [],
      playLog: [],
      sneaking: false,
      sprintRecovery: false,
      portalActive: true,
      coins: 0,
      flags: {},
      act: 1,
      ending: null,
      npcs: {},
      quests: { accepted: {}, completed: [], tracked: null },
      dialogue: null,
      vendorOpen: null,
      vendorSales: {},
      satiety: 100,
      wellFedTurns: 0,
      resistanceTurns: 0,
      knownRecipes: [
        "warm_ration",
        "mushroom_skillet",
        "ash_club",
        "iron_knife",
        "healing_tonic",
        "steadying_tonic",
        "short_bow",
        "wooden_arrows",
        "signal_lantern",
        "power_cell",
        "rune_shard",
        "ward_charm",
      ],
      nodeHarvests: {},
    };
    const onClose = vi.fn();

    render(<Overmap game={state} onClose={onClose} />);

    expect(screen.getByRole("heading", { name: "Emberfall" })).toBeInTheDocument();
    expect(
      screen.getByText("Cave · depth 2 · The Shallows · Settlement · Current location"),
    ).toBeInTheDocument();
    expect(screen.getByText("No discovered connections")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("moves focus inside, traps it, closes with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const Harness = createDialogHarness((close) => (
      <Overmap
        game={createGame(12345)}
        onClose={() => {
          onClose();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Overmap" });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Overmap" })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
