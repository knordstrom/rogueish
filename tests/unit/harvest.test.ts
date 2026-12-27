import { describe, expect, it } from "vitest";
import { availableActions, harvestGame } from "../../src/engine/game";
import { makeArena } from "./combatUtils";

function labels(state: ReturnType<typeof makeArena>): string[] {
  return availableActions(state).map((action) => action.label);
}

describe("mining and foraging nodes", () => {
  it("mines ore, trains Strength, and exhausts the node for the day", () => {
    const state = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "oreVein" }],
    });

    expect(labels(state)).toContain("Mine the ore vein");
    const after = harvestGame(state);

    expect(after.inventory.find((stack) => stack.id === "iron_ore")?.count).toBe(1);
    expect(after.character.abilities.strength.practice).toBeGreaterThan(0);
    expect(after.nodeHarvests["arena:5,4"]).toBe(after.clock.day);
    expect(labels(after)).not.toContain("Mine the ore vein");

    const nextDay = {
      ...after,
      clock: { ...after.clock, day: after.clock.day + 1 },
    };
    expect(labels(nextDay)).toContain("Mine the ore vein");
  });

  it("forages herbs and trains Survival", () => {
    const state = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "herbPatch" }],
    });

    expect(labels(state)).toContain("Forage the herb patch");
    const after = harvestGame(state);

    expect(after.inventory.find((stack) => stack.id === "wild_herbs")?.count).toBe(1);
    expect(after.character.skills.survival.practice).toBeGreaterThan(0);
    expect(after.nodeHarvests["arena:5,4"]).toBe(after.clock.day);
  });

  it("logs a no-op when a node was already worked today", () => {
    const state = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "oreVein" }],
    });
    const after = harvestGame(state);
    const again = harvestGame(after);

    expect(again.inventory).toEqual(after.inventory);
    expect(again.character.abilities.strength.practice).toBe(
      after.character.abilities.strength.practice,
    );
    expect(again.log.at(-1)?.message).toContain("already been worked today");
  });
});
