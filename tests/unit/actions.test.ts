import { describe, expect, it } from "vitest";
import type { AbilityId } from "../../src/content/abilities";
import { createCharacter } from "../../src/engine/character";
import type { CharacterState } from "../../src/engine/character";
import {
  activateInventoryItem,
  createGame,
  forceGame,
  liftGame,
  moveGame,
  reflectGame,
  restGame,
  sprintGame,
  studyGame,
  toggleSneakGame,
} from "../../src/engine/game";
import {
  carriedWeight,
  encumbranceChallenge,
  isOverCapacity,
  movementAllowanceFor,
} from "../../src/engine/encumbrance";
import { playerDefense } from "../../src/engine/combat";
import { awardCheckLuck } from "../../src/engine/training";
import type { AbilityCheckResult } from "../../src/engine/abilities";
import { makeArena, makeMonster } from "./combatUtils";

function withAbility(
  character: CharacterState,
  ability: AbilityId,
  value: number,
  practice: number,
): CharacterState {
  return {
    ...character,
    abilities: {
      ...character.abilities,
      [ability]: { value, practice },
    },
  };
}

function atPractice(ability: AbilityId, practice: number): CharacterState {
  return withAbility(createCharacter(), ability, 10, practice);
}

describe("Study and Reflect", () => {
  it("studies a neighbouring Study object and trains Intelligence", () => {
    const state = makeArena({
      character: atPractice("intelligence", 24),
      tiles: [{ x: 4, y: 3, tile: "books" }],
    });

    const next = studyGame(state);
    expect(next.turns).toBe(1);
    expect(next.character.abilities.intelligence).toEqual({ value: 11, practice: 4 });
    expect(next.character.skills.lore.practice).toBeGreaterThan(0);
    expect(next.log.some((entry) => entry.message.includes("study"))).toBe(true);
    expect(next.log.some((entry) => entry.tone === "training")).toBe(true);

    expect(studyGame(makeArena())).toEqual(makeArena());
  });

  it("reflects at a quiet site and trains Wisdom", () => {
    const state = makeArena({
      character: atPractice("wisdom", 24),
      tiles: [{ x: 4, y: 4, tile: "reflect" }],
    });
    const next = reflectGame(state);

    expect(next.turns).toBe(1);
    expect(next.character.abilities.wisdom).toEqual({ value: 11, practice: 2 });
    expect(next.log.some((entry) => entry.message.includes("reflect"))).toBe(true);
    expect(reflectGame(makeArena())).toEqual(makeArena());
  });

  it("gives no practice for an action that has become trivial", () => {
    const state = makeArena({
      character: withAbility(createCharacter(), "intelligence", 20, 0),
      tiles: [{ x: 4, y: 3, tile: "notes" }],
    });
    const next = studyGame(state);

    expect(next.turns).toBe(1);
    expect(next.character.abilities.intelligence).toEqual({ value: 20, practice: 0 });
  });
});

describe("lifting, forcing, and climbing", () => {
  it("lifts furniture and trains Strength", () => {
    const state = makeArena({
      character: atPractice("strength", 24),
      tiles: [{ x: 5, y: 4, tile: "furniture" }],
    });
    const next = liftGame(state);

    expect(next.turns).toBe(1);
    expect(next.character.abilities.strength).toEqual({ value: 11, practice: 6 });
    expect(next.character.skills.athletics.practice).toBeGreaterThan(0);
    expect(next.log.some((entry) => entry.tone === "training")).toBe(true);
    expect(liftGame(makeArena())).toEqual(makeArena());
  });

  it("forces a door with a Strength check and opens it", () => {
    const strong = makeArena({
      character: withAbility(createCharacter(), "strength", 40, 0),
      tiles: [{ x: 5, y: 4, tile: "forceDoor" }],
    });
    const opened = forceGame(strong);

    expect(opened.areas.arena!.map.tiles[4 * 9 + 5]).toBe("floor");
    expect(opened.log.some((entry) => entry.message.includes("force"))).toBe(true);

    const training = makeArena({
      character: atPractice("strength", 24),
      tiles: [{ x: 5, y: 4, tile: "forceDoor" }],
    });
    expect(forceGame(training).character.abilities.strength.value).toBe(11);
    expect(forceGame(makeArena())).toEqual(makeArena());
  });

  it("climbs over a fence and trains Agility, with failure still consuming the action", () => {
    const crossing = makeArena({
      character: withAbility(createCharacter(), "agility", 40, 0),
      tiles: [{ x: 5, y: 4, tile: "fence" }],
    });
    const crossed = moveGame(crossing, 1, 0);

    expect(crossed.player).toEqual({ x: 6, y: 4 });
    expect(crossed.turns).toBe(1);

    const training = makeArena({
      character: atPractice("agility", 24),
      tiles: [{ x: 5, y: 4, tile: "rubble" }],
    });
    const trained = moveGame(training, 1, 0);
    expect(trained.character.abilities.agility.value).toBe(11);
    expect(trained.character.skills.athletics.practice).toBeGreaterThan(0);
    expect(trained.turns).toBe(1);

    const blocked = makeArena({
      player: { x: 7, y: 4 },
      tiles: [{ x: 8, y: 4, tile: "ledge" }],
    });
    expect(moveGame(blocked, 1, 0)).toEqual(blocked);
  });
});

describe("movement allowance, sprint, and stealth", () => {
  it("uses Speed for movement steps and sprinting, then costs the next move action", () => {
    const fast = makeArena({
      character: withAbility(createCharacter(), "speed", 20, 0),
    });
    expect(movementAllowanceFor(fast, "walk")).toBe(2);
    expect(moveGame(fast, 1, 0).player).toEqual({ x: 6, y: 4 });

    const sprint = makeArena({
      character: atPractice("speed", 24),
    });
    const sprinted = sprintGame(sprint, 1, 0);
    expect(sprinted.player).toEqual({ x: 6, y: 4 });
    expect(sprinted.sprintRecovery).toBe(true);
    expect(sprinted.character.abilities.speed).toEqual({ value: 11, practice: 6 });
    expect(sprinted.character.skills.athletics.practice).toBeGreaterThan(0);

    const recovering = moveGame(sprinted, 1, 0);
    expect(recovering.player).toEqual({ x: 6, y: 4 });
    expect(recovering.sprintRecovery).toBe(false);
    expect(recovering.turns).toBe(2);
    expect(recovering.log.at(-1)?.message).toContain("catch your breath");
  });

  it("caps sneaking movement and trains Agility only when creatures could notice", () => {
    const nearMonster = makeArena({
      character: atPractice("agility", 24),
      monster: makeMonster("cave_rat", 7, 4),
    });
    const sneaking = toggleSneakGame(nearMonster);
    expect(sneaking.sneaking).toBe(true);
    expect(sneaking.turns).toBe(0);

    const moved = moveGame(sneaking, 1, 0);
    expect(moved.player).toEqual({ x: 5, y: 4 });
    expect(moved.character.abilities.agility).toEqual({ value: 11, practice: 6 });
    expect(moved.character.skills.stealth.practice).toBeGreaterThan(0);

    const empty = makeArena({ character: atPractice("agility", 24), sneaking: true });
    expect(moveGame(empty, 1, 0).character.abilities.agility.value).toBe(10);

    const fastSneak = makeArena({
      character: withAbility(createCharacter(), "speed", 20, 0),
      sneaking: true,
    });
    expect(moveGame(fastSneak, 1, 0).player).toEqual({ x: 5, y: 4 });
  });
});

it("trains Speed from real fleeing and pursuit moves", () => {
  const fleeing = makeArena({
    character: atPractice("speed", 24),
    monster: makeMonster("cave_rat", 6, 4),
  });
  const ranAway = moveGame(fleeing, -1, 0);
  expect(ranAway.character.abilities.speed.value).toBe(11);

  const fleeingMonster = makeArena({
    character: atPractice("speed", 24),
    monster: makeMonster("cave_rat", 7, 4, { hp: 1 }),
  });
  const pursued = moveGame(fleeingMonster, 1, 0);
  expect(pursued.character.abilities.speed.value).toBe(11);
});

describe("encumbrance and eating", () => {
  it("penalizes movement and evasion over capacity and trains Strength on the move", () => {
    const heavyItems = Array.from({ length: 5 }, () => ({
      id: "iron_maul" as const,
      count: 1,
      quality: "plain" as const,
    }));
    const state = makeArena({
      character: withAbility(createCharacter(), "speed", 20, 0),
      inventory: heavyItems,
    });
    const strongState = {
      ...state,
      character: {
        ...state.character,
        abilities: {
          ...state.character.abilities,
          strength: { value: 10, practice: 24 },
        },
      },
    };

    expect(carriedWeight(strongState)).toBeGreaterThan(20);
    expect(isOverCapacity(strongState)).toBe(true);
    expect(movementAllowanceFor(strongState, "walk")).toBe(1);
    expect(playerDefense(strongState)).toBe(9);
    expect(encumbranceChallenge(strongState)).toBe(12);

    const moved = moveGame(strongState, 1, 0);
    expect(moved.character.abilities.strength).toEqual({ value: 11, practice: 6 });
    expect(moved.character.skills.athletics.practice).toBeGreaterThan(0);
  });

  it("eats food and trains Healthiness", () => {
    const state = makeArena({
      character: atPractice("healthiness", 24),
      inventory: [{ id: "field_ration", count: 2, quality: "plain" }],
    });
    const next = activateInventoryItem(state, 0);

    expect(next.inventory[0]?.count).toBe(1);
    expect(next.character.abilities.healthiness.value).toBe(11);
    expect(next.character.maxHp).toBe(21);
    expect(next.turns).toBe(1);
  });
});

it("trains Wisdom when a new area is explored", () => {
  let state = createGame(12345);
  expect(state.character.abilities.wisdom.practice).toBe(0);

  for (let step = 0; step < 4; step += 1) {
    state = moveGame(state, 0, 1);
  }

  expect(state.currentArea).toBe("cave-1");
  expect(state.character.abilities.wisdom.practice).toBeGreaterThan(0);
});

describe("rest and training memory", () => {
  it("keeps practice across rest and does not grant training by resting", () => {
    // Resting is tested through the real campfire path so the rest lock applies.
    let state = createGame(12345);

    for (let step = 0; step < 3; step += 1) {
      state = moveGame(state, 1, 0);
    }

    const practiced = {
      ...state,
      character: withAbility(state.character, "strength", 10, 20),
    };
    const rested = restGame(practiced);

    expect(rested.turns).toBeGreaterThan(practiced.turns);
    expect(rested.character.abilities.strength).toEqual({ value: 10, practice: 20 });
  });
});

describe("Luck from calculated risk", () => {
  it("trains Luck on a successful check that was a real gamble or a critical success", () => {
    const state = makeArena({ character: atPractice("luck", 24) });
    const bold: AbilityCheckResult = {
      roll: 15,
      modifier: 0,
      total: 15,
      dc: 14,
      success: true,
      criticalSuccess: false,
      criticalFailure: false,
      margin: 1,
    };
    const lucky = awardCheckLuck(state, bold, 10);

    expect(lucky.character.abilities.luck.value).toBe(11);

    const failure: AbilityCheckResult = { ...bold, success: false };
    expect(awardCheckLuck(state, failure, 10)).toBe(state);
    const notBold = awardCheckLuck(state, { ...bold, dc: 12, total: 12, margin: 0 }, 10);
    expect(notBold).toBe(state);
  });
});
