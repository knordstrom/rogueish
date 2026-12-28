import { describe, expect, it } from "vitest";
import { ABILITY_IDS } from "../../src/content/abilities";
import { ADVANCEMENT } from "../../src/content/advancement";
import { maxHpForCharacter } from "../../src/engine/classes";
import { SKILL_IDS } from "../../src/content/skills";
import { getMonsterDefinition } from "../../src/content/monsters";
import { dispatch } from "../../src/engine/commands";
import { createGame, equipInventoryItem, isPlayerAlive, moveGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { isWalkable } from "../../src/engine/tiles";
import { Rng, deriveSeed } from "../../src/engine/rng";

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

function assertInvariants(state: GameState, previous: GameState): void {
  expect(state.turns).toBeGreaterThanOrEqual(previous.turns);
  expect(state.clock.day).toBeGreaterThanOrEqual(1);
  expect(Number.isFinite(state.clock.timestamp)).toBe(true);
  expect(state.clock.timestamp).toBeGreaterThanOrEqual(previous.clock.timestamp);
  expect(state.character.level).toBeGreaterThanOrEqual(ADVANCEMENT.character.startingLevel);
  expect(state.character.level).toBeLessThanOrEqual(ADVANCEMENT.character.maxLevel);
  expect(state.character.xp).toBeGreaterThanOrEqual(0);
  expect(state.character.hp).toBeGreaterThanOrEqual(0);
  expect(state.character.hp).toBeLessThanOrEqual(state.character.maxHp);
  expect(state.character.maxHp).toBe(maxHpForCharacter(state.character));
  expect(state.character.classRank).toBeGreaterThanOrEqual(1);
  expect(state.character.classRank).toBeLessThanOrEqual(ADVANCEMENT.classes.ranks.length);
  expect(state.character.classStage).toBeGreaterThanOrEqual(1);
  expect(state.character.classStage).toBeLessThanOrEqual(ADVANCEMENT.classes.stagesPerRank);
  expect(state.character.classXp).toBeGreaterThanOrEqual(0);
  for (const skill of SKILL_IDS) {
    const progress = state.character.skills[skill];
    expect(progress.level).toBeGreaterThanOrEqual(1);
    expect(progress.level).toBeLessThanOrEqual(ADVANCEMENT.skills.maxLevel);
    expect(progress.practice).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(progress.level)).toBe(true);
    expect(Number.isInteger(progress.practice)).toBe(true);
  }
  for (const ability of ABILITY_IDS) {
    const progress = state.character.abilities[ability];
    expect(Number.isInteger(progress.value)).toBe(true);
    expect(progress.value).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(progress.practice)).toBe(true);
    expect(progress.practice).toBeGreaterThanOrEqual(0);
  }
  expect(typeof state.sneaking).toBe("boolean");
  expect(typeof state.sprintRecovery).toBe("boolean");
  expect(state.character.insight).toBeGreaterThanOrEqual(0);
  expect(state.character.kills).toBeGreaterThanOrEqual(0);
  expect(state.log.length).toBeLessThanOrEqual(200);
  expect(state.visited).toContain(state.currentArea);

  if (state.character.hp === 0) {
    expect(state.deathCause).toEqual(expect.any(String));
  } else {
    expect(state.deathCause).toBeNull();
  }

  const current = state.areas[state.currentArea]!;
  expect(state.visible).toHaveLength(current.map.width * current.map.height);
  expect(state.player.x).toBeGreaterThanOrEqual(0);
  expect(state.player.y).toBeGreaterThanOrEqual(0);
  expect(state.player.x).toBeLessThan(current.map.width);
  expect(state.player.y).toBeLessThan(current.map.height);

  for (const [areaId, area] of Object.entries(state.areas)) {
    const map = area.map;
    expect(map.id).toBe(areaId);
    expect(state.monsters[areaId] ?? []).toBeDefined();

    for (const item of state.groundItems[areaId] ?? []) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.y).toBeGreaterThanOrEqual(0);
      expect(item.x).toBeLessThan(map.width);
      expect(item.y).toBeLessThan(map.height);
    }

    const monsters = state.monsters[areaId] ?? [];
    const ids = new Set<string>();
    const positions = new Set<string>();

    for (const monster of monsters) {
      const definition = getMonsterDefinition(monster.species);
      expect(definition).toBeDefined();
      expect(monster.hp).toBeGreaterThan(0);
      expect(monster.hp).toBeLessThanOrEqual(monster.maxHp);
      expect(monster.maxHp).toBe(definition!.maxHp);
      expect(["wander", "chase", "attack", "flee"]).toContain(monster.mode);
      expect(monster.x).toBeGreaterThanOrEqual(0);
      expect(monster.y).toBeGreaterThanOrEqual(0);
      expect(monster.x).toBeLessThan(map.width);
      expect(monster.y).toBeLessThan(map.height);
      expect(isWalkable(map.tiles[monster.y * map.width + monster.x]!)).toBe(true);
      expect(map.transitions[monster.y * map.width + monster.x]).toBeUndefined();
      expect(ids.has(monster.id)).toBe(false);
      ids.add(monster.id);
      const key = `${monster.x},${monster.y}`;
      expect(positions.has(key)).toBe(false);
      positions.add(key);

      if (areaId === state.currentArea) {
        expect(monster.x === state.player.x && monster.y === state.player.y).toBe(false);
      }
    }
  }
}

describe("fuzz bot", () => {
  it("keeps world and character invariants over random legal actions across seeds", () => {
    for (let seed = 0; seed < 8; seed += 1) {
      let state = equipInventoryItem(createGame(seed), 0);

      for (let step = 0; step < 4; step += 1) {
        state = moveGame(state, 0, 1);
      }

      const rng = new Rng(deriveSeed(seed, "fuzz-bot"));

      for (let step = 0; step < 80; step += 1) {
        const previous = state;

        if (!isPlayerAlive(state)) {
          expect(moveGame(state, 0, 1)).toBe(state);
          break;
        }

        const roll = rng.nextInt(10);

        if (roll < 5) {
          const direction = DIRECTIONS[rng.nextInt(DIRECTIONS.length)]!;
          state = moveGame(state, direction[0], direction[1]);
        } else if (roll === 5) {
          state = dispatch(state, { type: "pickup" });
        } else if (roll === 6) {
          state = dispatch(state, { type: "throwNearest" });
        } else if (roll === 7) {
          state = dispatch(state, { type: "rest" });
        } else if (roll === 8 && state.inventory.length > 0) {
          state = dispatch(state, {
            type: "drop",
            index: rng.nextInt(state.inventory.length),
          });
        } else if (roll === 9) {
          state = dispatch(state, {
            type: "equip",
            index: rng.nextInt(state.inventory.length + 1),
          });
        }

        assertInvariants(state, previous);
      }
    }
  }, 40_000);
});
