import { describe, expect, it } from "vitest";
import { createCharacter } from "../../src/engine/character";
import {
  attackMonster,
  hostileInSight,
  nearestVisibleMonster,
  playerAttackBonus,
  playerDefense,
  playerWeaponDamage,
  runMonsterTurn,
  throwInventoryItem,
  visibleMonsters,
} from "../../src/engine/combat";
import {
  isPlayerAlive,
  moveGame,
  restGame,
  throwInventoryItem as throwFromGame,
  throwNearestInventoryItem,
} from "../../src/engine/game";
import { createRunSummary } from "../../src/engine/runSummary";
import type { GameState } from "../../src/engine/game";
import type { ItemStack } from "../../src/engine/items";
import type { Tile } from "../../src/engine/tiles";
import { makeArena, makeMonster } from "./combatUtils";

describe("combat math and equipment", () => {
  it("derives weapon damage, quality bonuses, unarmed damage, and armor", () => {
    const base = makeArena();
    expect(playerWeaponDamage(base)).toBe(4);
    expect(playerDefense(base)).toBe(11);
    expect(playerAttackBonus(base)).toBe(0);

    const fine = {
      ...base,
      equipment: {
        ...base.equipment,
        weapon: { id: "walking_staff", count: 1, quality: "fine" as const },
      },
    };
    const masterwork = {
      ...base,
      equipment: {
        ...base.equipment,
        weapon: { id: "walking_staff", count: 1, quality: "masterwork" as const },
      },
    };
    const unarmed = {
      ...base,
      equipment: {
        ...base.equipment,
        weapon: null,
        body: null,
      },
    };

    expect(playerWeaponDamage(fine)).toBe(5);
    expect(playerWeaponDamage(masterwork)).toBe(6);
    expect(playerWeaponDamage(unarmed)).toBe(1);
    expect(playerDefense(unarmed)).toBe(10);

    const strong = {
      ...base,
      character: {
        ...base.character,
        abilities: {
          ...base.character.abilities,
          strength: { value: 20, practice: 0 },
        },
      },
    };
    expect(playerWeaponDamage(strong)).toBe(9);
  });
});

describe("bump melee", () => {
  it("kills an adjacent monster and grants kill XP that levels the character", () => {
    let result: GameState | null = null;

    for (let turn = 0; turn < 80; turn += 1) {
      const state = makeArena({
        monster: makeMonster("cave_rat", 5, 4, { hp: 1 }),
        character: { ...createCharacter(), xp: 90 },
        turns: turn,
      });
      const next = moveGame(state, 1, 0);

      if (next.character.kills === 1) {
        result = next;
        break;
      }
    }

    expect(result).not.toBeNull();
    expect(result?.player).toEqual({ x: 4, y: 4 });
    expect(result?.character).toMatchObject({
      level: 2,
      xp: 105,
      hp: 25,
      maxHp: 25,
      insight: 2,
      kills: 1,
    });
    expect(result?.monsters.arena).toEqual([]);
    expect(result?.log.some((entry) => entry.message.includes("cave rat"))).toBe(true);
    expect(result?.log.some((entry) => entry.tone === "reward")).toBe(true);
    expect(result?.character.abilities.dexterity.practice).toBeGreaterThan(0);
    expect(result?.character.skills.melee.practice).toBeGreaterThan(0);
  });

  it("uses a weapon attack and clears the rest lock when a monster is hit", () => {
    let result: GameState | null = null;

    for (let turn = 0; turn < 80; turn += 1) {
      const state = makeArena({
        monster: makeMonster("cave_rat", 5, 4),
        restLocked: true,
        turns: turn,
      });
      const next = moveGame(state, 1, 0);

      if (next.monsters.arena![0]?.hp === 2) {
        result = next;
        break;
      }
    }

    expect(result).not.toBeNull();
    expect(result?.restLocked).toBe(false);
    expect(result?.log.some((entry) => entry.message.includes("You hit"))).toBe(true);
    expect(result?.character.skills.melee.practice).toBeGreaterThan(0);
  });
});

describe("thrown attacks", () => {
  it("throws the best thrown stack at the nearest visible monster and consumes it", () => {
    const inventory: ItemStack[] = [
      { id: "candle", count: 2, quality: "plain" },
      { id: "throwing_stone", count: 2, quality: "plain" },
    ];
    let result: GameState | null = null;

    for (let turn = 0; turn < 80; turn += 1) {
      const state = makeArena({
        monster: makeMonster("cave_rat", 7, 4, { hp: 1 }),
        inventory,
        turns: turn,
      });
      const next = throwNearestInventoryItem(state);

      if (next.character.kills === 1) {
        result = next;
        break;
      }
    }

    expect(result).not.toBeNull();
    expect(result?.character.kills).toBe(1);
    expect(result?.inventory).toEqual([
      { id: "candle", count: 2, quality: "plain" },
      { id: "throwing_stone", count: 1, quality: "plain" },
    ]);
    expect(result?.monsters.arena).toEqual([]);
    expect(result?.character.skills.ranged.practice).toBeGreaterThan(0);
  });

  it("refuses a throw without a target and keeps a visible-target list", () => {
    const noTarget = makeArena({
      inventory: [{ id: "throwing_stone", count: 2, quality: "plain" }],
      visible: Array.from({ length: 81 }, () => false),
    });
    expect(throwFromGame(noTarget, 0)).toBe(noTarget);

    const visible = makeArena({
      monster: makeMonster("cave_rat", 7, 4),
    });
    expect(visibleMonsters(visible)).toHaveLength(1);
    expect(nearestVisibleMonster(visible)?.species).toBe("cave_rat");
    expect(hostileInSight(visible)).toBe(true);
    expect(
      visibleMonsters(makeArena({ visible: Array.from({ length: 81 }, () => false) })),
    ).toEqual([]);
  });
});

describe("monster AI", () => {
  it("wanders when unaware, chases when visible, attacks when adjacent, and flees when hurt", () => {
    const invisible = Array.from({ length: 81 }, () => false);
    const wanderState = makeArena({
      monster: makeMonster("cave_rat", 7, 7),
      visible: invisible,
    });
    const wandered = runMonsterTurn(wanderState);
    expect(wandered.monsters.arena![0]?.mode).toBe("wander");

    const chaseState = makeArena({
      monster: makeMonster("cave_rat", 6, 4),
    });
    const chased = runMonsterTurn(chaseState);
    expect(chased.monsters.arena![0]?.mode).toBe("chase");
    expect(
      Math.max(
        Math.abs(chased.monsters.arena![0]!.x - chaseState.player.x),
        Math.abs(chased.monsters.arena![0]!.y - chaseState.player.y),
      ),
    ).toBeLessThan(2);

    const attackState = makeArena({
      monster: makeMonster("cave_rat", 5, 4),
    });
    const attacked = runMonsterTurn(attackState);
    expect(attacked.monsters.arena![0]?.mode).toBe("attack");
    expect(attacked.log.some((entry) => entry.message.startsWith("The cave rat"))).toBe(true);

    const fleeState = makeArena({
      monster: makeMonster("cave_rat", 6, 4, { hp: 1 }),
    });
    const fled = runMonsterTurn(fleeState);
    expect(fled.monsters.arena![0]?.mode).toBe("flee");
    expect(
      Math.max(
        Math.abs(fled.monsters.arena![0]!.x - fleeState.player.x),
        Math.abs(fled.monsters.arena![0]!.y - fleeState.player.y),
      ),
    ).toBeGreaterThan(2);
  });

  it("lands monster attacks and kills the player at zero hit points", () => {
    let hit: GameState | null = null;

    for (let turn = 0; turn < 80; turn += 1) {
      const state = makeArena({
        monster: makeMonster("cave_rat", 5, 4),
        turns: turn,
      });
      const next = runMonsterTurn(state);

      if (next.character.hp < state.character.hp) {
        hit = next;
        break;
      }
    }

    expect(hit?.character.hp).toBeLessThan(20);
    expect(hit?.restLocked).toBe(false);
    expect(hit?.character.abilities.healthiness.practice).toBeGreaterThan(0);
    expect(hit?.character.skills.defense.practice).toBeGreaterThan(0);

    let dead: GameState | null = null;

    for (let turn = 0; turn < 80; turn += 1) {
      const state = makeArena({
        monster: makeMonster("cave_rat", 5, 4),
        character: { ...createCharacter(), hp: 1 },
        turns: turn,
      });
      const next = runMonsterTurn(state);

      if (next.character.hp === 0) {
        dead = next;
        break;
      }
    }

    expect(dead?.deathCause).toContain("cave rat");
    expect(isPlayerAlive(dead!)).toBe(false);
    expect(dead?.log.some((entry) => entry.message === "You die.")).toBe(true);
    expect(moveGame(dead!, 0, 1)).toBe(dead);
    expect(restGame(dead!)).toBe(dead);
    expect(attackMonster(dead!, "missing")).toBe(dead);
    expect(throwInventoryItem(dead!, 0)).toBe(dead);
    expect(createRunSummary(dead!, "Test run")).toMatchObject({
      label: "Test run",
      cause: expect.stringContaining("cave rat") as string,
    });
  });

  it("is deterministic for repeated monster turns and player actions", () => {
    const state = makeArena({
      monster: makeMonster("cave_bat", 6, 4),
      turns: 7,
    });

    expect(runMonsterTurn(state)).toEqual(runMonsterTurn(state));
    expect(moveGame(state, 0, -1)).toEqual(moveGame(state, 0, -1));
  });

  it("trains Agility when an attack misses and Speed during chase or flee checks", () => {
    let missed: GameState | null = null;

    for (let turn = 0; turn < 80; turn += 1) {
      const state = makeArena({
        monster: makeMonster("cave_rat", 5, 4),
        turns: turn,
      });
      const next = runMonsterTurn(state);

      if (next.log.some((entry) => entry.message.includes("misses you"))) {
        missed = next;
        break;
      }
    }

    expect(missed?.character.abilities.agility.practice).toBeGreaterThan(0);
    expect(missed?.character.skills.defense.practice).toBeGreaterThan(0);

    const speedCharacter = {
      ...createCharacter(),
      abilities: {
        ...createCharacter().abilities,
        speed: { value: 10, practice: 24 },
      },
    };
    const chased = makeArena({
      monster: makeMonster("cave_rat", 6, 4),
      character: speedCharacter,
    });
    const escaped = runMonsterTurn(chased, {
      fleeingFrom: new Set(["monster-1"]),
    });
    expect(escaped.character.abilities.speed.value).toBe(11);

    const fleeing = makeArena({
      monster: makeMonster("cave_rat", 6, 4, { hp: 1 }),
      character: speedCharacter,
    });
    const pursued = runMonsterTurn(fleeing, {
      chasing: new Set(["monster-1"]),
    });
    expect(pursued.character.abilities.speed.value).toBe(11);
  });

  it("keeps monsters off NPC tiles", () => {
    const tiles: Array<{ x: number; y: number; tile: Tile }> = [];

    for (let y = 0; y < 9; y += 1) {
      for (let x = 0; x < 9; x += 1) {
        tiles.push({ x, y, tile: y === 4 && x >= 3 && x <= 7 ? "floor" : "wall" });
      }
    }

    const base = makeArena({
      player: { x: 7, y: 4 },
      monster: makeMonster("cave_rat", 4, 4),
      tiles,
    });
    const state: GameState = {
      ...base,
      npcs: {
        arena: [{ id: "town_neighbor", name: "Mara", color: "#d19a66", x: 5, y: 4 }],
      },
    };

    const next = runMonsterTurn(state);
    expect(next.monsters.arena?.[0]?.x).toBe(4);
    expect(next.monsters.arena?.[0]?.y).toBe(4);
    expect(next.npcs.arena?.[0]).toEqual(state.npcs.arena?.[0]);
  });
});
