import { describe, expect, it } from "vitest";
import { ADVANCEMENT } from "../../src/content/advancement";
import { dispatch } from "../../src/engine/commands";
import { playerAttackBonus } from "../../src/engine/combat";
import { movementAllowanceFor } from "../../src/engine/encumbrance";
import { moveGame, restGame } from "../../src/engine/game";
import { hungerStage, hungerStageFor } from "../../src/engine/hunger";
import { makeArena } from "./combatUtils";

describe("hunger and satiety", () => {
  it("maps satiety to the five documented stages", () => {
    expect(hungerStage(100)).toBe("sated");
    expect(hungerStage(80)).toBe("sated");
    expect(hungerStage(79)).toBe("normal");
    expect(hungerStage(50)).toBe("normal");
    expect(hungerStage(49)).toBe("hungry");
    expect(hungerStage(25)).toBe("hungry");
    expect(hungerStage(24)).toBe("famished");
    expect(hungerStage(1)).toBe("famished");
    expect(hungerStage(0)).toBe("starving");
  });

  it("burns one satiety per turn and naturally heals only when fed", () => {
    const fed = makeArena({
      satiety: 100,
      turns: 9,
      character: { ...makeArena().character, hp: 10 },
    });
    const afterFed = moveGame(fed, 1, 0);
    expect(afterFed.satiety).toBe(99);
    expect(afterFed.turns).toBe(10);
    expect(afterFed.character.hp).toBe(11);

    const hungry = makeArena({
      satiety: 30,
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

  it("deals starving damage on the configured cadence", () => {
    const state = makeArena({
      satiety: 1,
      turns: 4,
      character: { ...makeArena().character, hp: 10 },
    });
    const next = moveGame(state, 1, 0);

    expect(next.satiety).toBe(0);
    expect(next.turns).toBe(5);
    expect(next.character.hp).toBe(9);
  });

  it("restores satiety and health from a cooked meal, with quality mattering", () => {
    const base = makeArena({
      satiety: 50,
      inventory: [{ id: "warm_ration", count: 1, quality: "fine" }],
    });
    const state = {
      ...base,
      character: { ...base.character, hp: 10 },
    };
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.satiety).toBe(50 + 35 - 1);
    expect(next.character.hp).toBe(11);
    expect(next.wellFedTurns).toBe(9);
    expect(next.inventory.some((stack) => stack.id === "warm_ration")).toBe(false);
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

  it("burns satiety on rest and cannot heal while starving", () => {
    const fed = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      satiety: 100,
      character: { ...makeArena().character, hp: 10 },
    });
    const rested = restGame(fed);
    expect(rested.satiety).toBe(100 - ADVANCEMENT.hunger.restBurn);
    expect(rested.character.hp).toBe(rested.character.maxHp);
    expect(rested.clock.day).toBe(2);

    const starving = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      satiety: 10,
      character: { ...makeArena().character, hp: 10 },
    });
    const starvingRest = restGame(starving);
    expect(starvingRest.satiety).toBe(0);
    expect(starvingRest.character.hp).toBe(10);
    expect(starvingRest.log.some((entry) => entry.message.includes("hunger keeps you"))).toBe(true);
  });
});
