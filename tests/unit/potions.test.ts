import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import { craftRecipeGame } from "../../src/engine/game";
import { satietyAfterSeconds } from "../../src/engine/hunger";
import { runMonsterTurn } from "../../src/engine/combat";
import { makeArena, makeMonster } from "./combatUtils";

function alchemyState(seed: number) {
  return makeArena({
    seed,
    tiles: [{ x: 5, y: 4, tile: "alchemyBench" }],
    inventory: [
      { id: "wild_herbs", count: 2, quality: "plain" },
      { id: "empty_bottle", count: 1, quality: "plain" },
    ],
  });
}

describe("alchemy and potions", () => {
  it("heals with a healing tonic and consumes it", () => {
    const base = makeArena({
      inventory: [{ id: "healing_tonic", count: 1, quality: "plain" }],
    });
    const state = { ...base, character: { ...base.character, hp: 5 } };
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.character.hp).toBe(17);
    expect(next.inventory.some((stack) => stack.id === "healing_tonic")).toBe(false);
    expect(next.log.at(-1)?.message).toContain("You drink the Healing tonic");
  });

  it("reports only the health actually restored by a potion", () => {
    const base = makeArena({
      inventory: [{ id: "healing_tonic", count: 1, quality: "plain" }],
    });
    const state = {
      ...base,
      character: { ...base.character, hp: base.character.maxHp - 1 },
    };
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.character.hp).toBe(base.character.maxHp);
    expect(next.log.at(-1)?.message).toContain("You recover 1 health");
  });

  it("applies a buff, resistance, and utility restore", () => {
    const buff = dispatch(
      makeArena({ inventory: [{ id: "steadying_tonic", count: 1, quality: "plain" }] }),
      { type: "use", index: 0 },
    );
    expect(buff.wellFedTurns).toBe(19);

    const ward = dispatch(
      makeArena({ inventory: [{ id: "warding_tonic", count: 1, quality: "plain" }] }),
      { type: "use", index: 0 },
    );
    expect(ward.resistanceTurns).toBe(19);

    const utility = dispatch(
      makeArena({
        satiety: 50,
        inventory: [{ id: "clearwater_tonic", count: 1, quality: "plain" }],
      }),
      { type: "use", index: 0 },
    );
    expect(utility.satiety).toBeCloseTo(satietyAfterSeconds(100, 10), 5);
  });

  it("reduces incoming damage while warded", () => {
    const base = makeArena({
      seed: 9,
      monster: makeMonster("cave_rat", 5, 4),
      equipment: { weapon: null, body: null, light: null, charm: null },
    });
    const unwarded = runMonsterTurn(base);
    const warded = runMonsterTurn({ ...base, resistanceTurns: 10 });

    expect(unwarded.character.hp).toBe(18);
    expect(warded.character.hp).toBe(19);
  });

  it("creates sludge on a failed alchemy check and backlash on a critical failure", () => {
    const failed = craftRecipeGame(alchemyState(46), "healing_tonic");
    expect(failed.inventory.some((stack) => stack.id === "alchemy_sludge")).toBe(true);
    expect(failed.character.hp).toBe(alchemyState(46).character.hp);
    expect(failed.log.some((entry) => entry.message.includes("turns to sludge"))).toBe(true);

    const backlashed = craftRecipeGame(alchemyState(2), "healing_tonic");
    expect(backlashed.inventory.some((stack) => stack.id === "alchemy_sludge")).toBe(true);
    expect(backlashed.character.hp).toBe(alchemyState(2).character.hp - 2);
    expect(backlashed.log.some((entry) => entry.message.includes("backlashes"))).toBe(true);
  });
});
