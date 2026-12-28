import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import { quickEatGame, waitGame } from "../../src/engine/game";
import { makeArena, makeMonster } from "./combatUtils";

const NEAR_MIDNIGHT = Date.UTC(2026, 0, 1, 23, 59, 55) / 1000;
const MORNING = Date.UTC(2026, 0, 1, 8, 0, 0) / 1000;

describe("wait command", () => {
  it("advances one turn, the clock, hunger, and monster turns", () => {
    const state = makeArena({
      monster: makeMonster("cave_rat", 5, 4),
      satiety: 60,
      clock: { day: 1, timestamp: NEAR_MIDNIGHT },
    });
    const waited = waitGame(state);

    expect(waited.turns).toBe(1);
    expect(waited.clock).toEqual({ day: 2, timestamp: NEAR_MIDNIGHT + 10 });
    expect(waited.satiety).toBeCloseTo(60 - (50 / 10800) * 10, 5);
    expect(waited.log.some((entry) => entry.message.startsWith("The cave rat"))).toBe(true);
  });

  it("does not rest or heal as a rest at a campfire", () => {
    const state = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      satiety: 100,
      clock: { day: 1, timestamp: MORNING },
    });
    const wounded = { ...state, character: { ...state.character, hp: 5 } };
    const waited = waitGame(wounded);

    expect(waited.turns).toBe(1);
    expect(waited.clock).toEqual({ day: 1, timestamp: MORNING + 10 });
    expect(waited.character.hp).toBe(5);
    expect(waited.restLocked).toBe(false);
    expect(waited.log.some((entry) => /campfire|rest/i.test(entry.message))).toBe(false);
  });

  it("clears sprint recovery and uses the recovery turn, like a move", () => {
    const waited = waitGame(makeArena({ sprintRecovery: true }));

    expect(waited.turns).toBe(1);
    expect(waited.sprintRecovery).toBe(false);
    expect(waited.log.at(-1)?.message).toContain("catch your breath");
  });

  it("is a no-op when dead or ended", () => {
    const base = makeArena();
    const dead = { ...base, character: { ...base.character, hp: 0 } };
    expect(waitGame(dead)).toBe(dead);

    const ended = { ...makeArena(), ending: "bind" as const };
    expect(waitGame(ended)).toBe(ended);
  });

  it("is dispatched through the command union", () => {
    const waited = dispatch(makeArena(), { type: "wait" });

    expect(waited.turns).toBe(1);
  });
});

describe("quickEat command", () => {
  it("eats the first carried food, consumes one, advances the turn, and logs the eat message", () => {
    const state = makeArena({
      inventory: [
        { id: "linen_bandage", count: 1, quality: "plain" },
        { id: "field_ration", count: 2, quality: "plain" },
        { id: "cave_stew", count: 1, quality: "plain" },
      ],
      satiety: 50,
    });
    const eaten = quickEatGame(state);

    expect(eaten.turns).toBe(1);
    expect(eaten.inventory).toEqual([
      { id: "linen_bandage", count: 1, quality: "plain" },
      { id: "field_ration", count: 1, quality: "plain" },
      { id: "cave_stew", count: 1, quality: "plain" },
    ]);
    expect(eaten.satiety).toBeCloseTo(100 - (50 / 10800) * 10, 5);
    expect(eaten.log.at(-1)?.message).toBe("You eat the Field ration. Satiety: sated.");
  });

  it("is a no-op when no edible item is carried, or when dead or ended", () => {
    const notFood = makeArena({
      inventory: [{ id: "linen_bandage", count: 1, quality: "plain" }],
    });
    expect(quickEatGame(notFood)).toBe(notFood);
    expect(quickEatGame(makeArena())).toEqual(makeArena());

    const base = makeArena({
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });
    const dead = { ...base, character: { ...base.character, hp: 0 } };
    expect(quickEatGame(dead)).toBe(dead);

    const ended = { ...base, ending: "seal" as const };
    expect(quickEatGame(ended)).toBe(ended);
  });

  it("is dispatched through the command union", () => {
    const state = makeArena({
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });
    const eaten = dispatch(state, { type: "quickEat" });

    expect(eaten.turns).toBe(1);
    expect(eaten.inventory).toEqual([]);
  });
});
