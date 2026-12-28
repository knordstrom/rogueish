import { describe, expect, it } from "vitest";
import { ADVANCEMENT } from "../../src/content/advancement";
import { dispatch } from "../../src/engine/commands";
import { playerAttackBonus } from "../../src/engine/combat";
import { movementAllowanceFor } from "../../src/engine/encumbrance";
import { moveGame, restGame } from "../../src/engine/game";
import {
  applyHunger,
  hungerStage,
  hungerStageFor,
  satietyAfterSeconds,
} from "../../src/engine/hunger";
import { makeArena } from "./combatUtils";

const HOURS = 3600;

describe("hunger and satiety", () => {
  it("maps satiety to the five documented stages", () => {
    expect(hungerStage(100)).toBe("sated");
    expect(hungerStage(80)).toBe("sated");
    expect(hungerStage(79)).toBe("normal");
    expect(hungerStage(50)).toBe("hungry");
    expect(hungerStage(34)).toBe("hungry");
    expect(hungerStage(33)).toBe("famished");
    expect(hungerStage(1)).toBe("famished");
    expect(hungerStage(0)).toBe("starving");
  });

  it("gets hungry three hours after being sated, weakens after 24 hours, and dies after 72", () => {
    expect(hungerStage(satietyAfterSeconds(100, 3 * HOURS - 1))).toBe("normal");
    expect(hungerStage(satietyAfterSeconds(100, 3 * HOURS))).toBe("hungry");
    expect(hungerStage(satietyAfterSeconds(100, 27 * HOURS - 1))).toBe("hungry");
    expect(hungerStage(satietyAfterSeconds(100, 27 * HOURS))).toBe("famished");
    expect(hungerStage(satietyAfterSeconds(100, 75 * HOURS - 1))).toBe("famished");
    expect(hungerStage(satietyAfterSeconds(100, 75 * HOURS))).toBe("starving");
  });

  it("dies of starvation after 72 hours of being hungry", () => {
    const state = makeArena({
      satiety: 100,
      character: { ...makeArena().character, hp: 20 },
    });

    const alive = applyHunger(state, 74 * HOURS);
    expect(alive.deathCause).toBeNull();
    expect(alive.character.hp).toBe(20);

    const dead = applyHunger(state, 75 * HOURS);
    expect(dead.deathCause).toBe("Starved to death.");
    expect(dead.character.hp).toBe(0);
  });

  it("spends satiety over elapsed game time and naturally heals only when fed", () => {
    const fed = makeArena({
      satiety: 100,
      turns: 9,
      character: { ...makeArena().character, hp: 10 },
    });
    const afterFed = moveGame(fed, 1, 0);
    expect(afterFed.satiety).toBeCloseTo(satietyAfterSeconds(100, 10), 6);
    expect(afterFed.turns).toBe(10);
    expect(afterFed.character.hp).toBe(11);

    const hungry = makeArena({
      satiety: 40,
      turns: 9,
      character: { ...makeArena().character, hp: 10 },
    });
    const afterHungry = moveGame(hungry, 1, 0);
    expect(afterHungry.character.hp).toBe(10);
  });

  it("reduces movement while famished or starving", () => {
    const normal = makeArena({ satiety: 100 });
    const famished = makeArena({ satiety: 20 });
    const expected = ADVANCEMENT.hunger.famishedMovementPenalty;

    expect(movementAllowanceFor(famished, "walk")).toBe(
      Math.max(1, movementAllowanceFor(normal, "walk") - expected),
    );
    expect(hungerStageFor(famished)).toBe("famished");
  });

  it("restores full satiety and quality-scaled health from a cooked ration", () => {
    const base = makeArena({
      satiety: 50,
      inventory: [{ id: "warm_ration", count: 1, quality: "masterwork" }],
    });
    const state = {
      ...base,
      character: { ...base.character, hp: 10 },
    };
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.satiety).toBeCloseTo(satietyAfterSeconds(100, 10), 5);
    expect(next.character.hp).toBe(12);
    expect(next.wellFedTurns).toBe(9);
    expect(next.inventory.some((stack) => stack.id === "warm_ration")).toBe(false);
  });

  it.each([0, 25, 50, 75, 99, 100])(
    "fills satiety to the maximum with a plain field ration from %i satiety",
    (startingSatiety) => {
      const state = makeArena({
        satiety: startingSatiety,
        inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
      });
      const next = dispatch(state, { type: "use", index: 0 });

      expect(next.satiety).toBeCloseTo(satietyAfterSeconds(100, 10), 5);
      expect(next.log.at(-1)?.message).toContain("Satiety: sated.");
    },
  );

  it("adds half satiety from a plain snack and caps at the maximum", () => {
    const low = makeArena({
      satiety: 20,
      inventory: [{ id: "wild_berry", count: 1, quality: "plain" }],
    });
    const afterLow = dispatch(low, { type: "use", index: 0 });
    expect(afterLow.satiety).toBeCloseTo(satietyAfterSeconds(70, 10), 5);

    const nearFull = makeArena({
      satiety: 75,
      inventory: [{ id: "wild_berry", count: 1, quality: "plain" }],
    });
    const afterNearFull = dispatch(nearFull, { type: "use", index: 0 });
    expect(afterNearFull.satiety).toBeCloseTo(satietyAfterSeconds(100, 10), 5);
  });

  it("grants a well-fed check bonus and lets it fade", () => {
    const base = makeArena();
    const fed = { ...base, wellFedTurns: 1 };
    expect(playerAttackBonus(fed)).toBe(playerAttackBonus(base) + 1);

    const next = moveGame(fed, 1, 0);
    expect(next.wellFedTurns).toBe(0);
    expect(next.log.some((entry) => entry.message.includes("well-fed feeling fades"))).toBe(true);
  });

  it("can make a character sick from raw cave food", () => {
    const state = makeArena({
      seed: 1,
      inventory: [{ id: "cave_mushroom", count: 1, quality: "plain" }],
    });
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.character.hp).toBe(state.character.hp - 2);
    expect(next.log.some((entry) => entry.message.includes("raw food turns your stomach"))).toBe(
      true,
    );
  });

  it("advances hunger through rest and cannot heal when the rest would starve", () => {
    const fed = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      satiety: 100,
      character: { ...makeArena().character, hp: 10 },
    });
    const rested = restGame(fed);
    expect(rested.satiety).toBeCloseTo(satietyAfterSeconds(100, 86400), 5);
    expect(rested.character.hp).toBe(rested.character.maxHp);
    expect(rested.clock.day).toBe(fed.clock.day + 1);

    const starving = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      satiety: 10,
      character: { ...makeArena().character, hp: 10 },
    });
    const starvingRest = restGame(starving);
    expect(starvingRest.satiety).toBe(0);
    expect(starvingRest.character.hp).toBe(0);
    expect(starvingRest.deathCause).toBe("Starved to death.");
    expect(starvingRest.log.some((entry) => entry.message.includes("hunger keeps you"))).toBe(true);
  });
});
