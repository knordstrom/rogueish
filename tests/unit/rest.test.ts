import { describe, expect, it } from "vitest";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import { computeFov } from "../../src/engine/fov";
import {
  createGame,
  moveGame,
  restBlockReason,
  restGame,
  restSpotNear,
} from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { makeMonster } from "./combatUtils";

function campfireState() {
  let state = createGame(12345);

  for (let step = 0; step < 3; step += 1) {
    state = moveGame(state, 1, 0);
  }

  return state;
}

describe("resting", () => {
  it("restores HP and advances the day at a campfire, but refuses a repeat", () => {
    const start = createGame(12345);
    expect(restBlockReason(start)).toBe("not-resting");
    expect(restGame(start)).toBe(start);

    const atCampfire = campfireState();
    expect(restSpotNear(atCampfire)).toBe("campfire");
    expect(restBlockReason(atCampfire)).toBeNull();

    const wounded = {
      ...atCampfire,
      character: { ...atCampfire.character, hp: 5 },
    };
    const rested = restGame(wounded);

    expect(rested.character.hp).toBe(rested.character.maxHp);
    expect(rested.clock.day).toBe(atCampfire.clock.day + 1);
    expect(rested.clock.timestamp).toBe(atCampfire.clock.timestamp + 86400);
    expect(rested.restLocked).toBe(true);
    expect(rested.turns).toBe(wounded.turns + 1);
    expect(rested.log.some((entry) => entry.message.includes("campfire"))).toBe(true);

    expect(restBlockReason(rested)).toBe("rested");
    expect(restGame(rested)).toBe(rested);
    expect(rested.clock.day).toBe(atCampfire.clock.day + 1);
  });

  it("refuses rest next to a hostile without advancing the day", () => {
    const state = campfireState();
    const monster = makeMonster("cave_rat", state.player.x + 1, state.player.y, {
      hp: 1,
    });
    const withMonster = {
      ...state,
      monsters: { ...state.monsters, town: [monster] },
    };

    expect(restBlockReason(withMonster)).toBe("hostile");
    expect(restGame(withMonster)).toBe(withMonster);
    expect(withMonster.clock).toEqual(state.clock);
    expect(withMonster.character.hp).toBe(state.character.hp);
  });

  it("allows a new rest after a fight and also rests at a bed", () => {
    const rested = restGame({
      ...campfireState(),
      character: { ...campfireState().character, hp: 5 },
    });
    const monster = makeMonster("cave_rat", rested.player.x + 1, rested.player.y, {
      hp: 1,
    });
    let fighting: GameState = {
      ...rested,
      monsters: { ...rested.monsters, town: [monster] },
    };

    for (let step = 0; step < 80 && (fighting.monsters.town?.length ?? 0) > 0; step += 1) {
      fighting = moveGame(fighting, 1, 0);
    }

    expect(fighting.restLocked).toBe(false);
    expect(fighting.monsters.town).toEqual([]);
    expect(restBlockReason(fighting)).toBeNull();
    const restedAgain = restGame(fighting);
    expect(restedAgain).not.toBe(fighting);
    expect(restedAgain.clock.day).toBe(rested.clock.day + 1);

    const homeState = createGame(12345);
    const home = homeState.areas.home!;
    const bedIndex = home.map.tiles.indexOf("bed");
    const bed = {
      x: bedIndex % home.map.width,
      y: Math.floor(bedIndex / home.map.width),
    };
    const candidates = [
      { x: bed.x + 1, y: bed.y },
      { x: bed.x - 1, y: bed.y },
      { x: bed.x, y: bed.y + 1 },
      { x: bed.x, y: bed.y - 1 },
    ];
    const adjacent = candidates.find(
      (position) => home.map.tiles[position.y * home.map.width + position.x] === "floor",
    )!;
    const inHome = {
      ...homeState,
      currentArea: "home",
      player: adjacent,
      visible: computeFov(home.map, adjacent, 8),
    };

    expect(restSpotNear(inHome)).toBe("bed");
    expect(restBlockReason(inHome)).toBeNull();
    const bedRest = restGame(inHome);
    expect(bedRest.clock.day).toBe(2);
    expect(bedRest.log.some((entry) => entry.message.includes("bed"))).toBe(true);
  });

  it("advances the day when an ordinary move crosses midnight", () => {
    const timestamp = Date.UTC(2026, 0, 1, 23, 59, 55) / 1000;
    const state = {
      ...createGame(12345),
      clock: { day: 1, timestamp },
    };
    const next = moveGame(state, 1, 0);
    expect(next.clock).toEqual({ day: 2, timestamp: timestamp + 10 });
  });

  it("places campfires in the settlement and town and beds in interiors", () => {
    const plan = generateCavePlan(12345, { x: 24, y: 48 });
    const settlementSpec = Object.values(plan.levels).find((level) => level.site === "settlement")!;
    const settlement = generateCaveLevel(settlementSpec);
    const world = createGame(12345);

    expect(settlement.tiles).toContain("campfire");
    expect(settlement.tiles).toContain("bed");
    expect(world.areas.town!.map.tiles).toContain("campfire");
    expect(world.areas.home!.map.tiles).toContain("bed");
  });
});
