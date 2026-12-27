import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import { canFireRangedWeapon, fireRangedWeapon } from "../../src/engine/combat";
import { availableActions } from "../../src/engine/game";
import { makeArena, makeMonster } from "./combatUtils";

function bowState() {
  const base = makeArena({
    seed: 1,
    monster: makeMonster("cave_rat", 7, 4),
    inventory: [{ id: "wooden_arrows", count: 2, quality: "plain" }],
  });
  return {
    ...base,
    equipment: {
      ...base.equipment,
      weapon: { id: "short_bow", count: 1, quality: "plain" as const },
    },
  };
}

describe("ranged weapons and ammunition", () => {
  it("offers a fire action and consumes one matching ammo", () => {
    const state = bowState();
    expect(canFireRangedWeapon(state)).toBe(true);
    expect(availableActions(state).map((action) => action.label)).toContain("Fire at the cave rat");

    const next = fireRangedWeapon(state);
    expect(next.inventory.find((stack) => stack.id === "wooden_arrows")?.count).toBe(1);
    expect(next.monsters.arena![0]!.hp).toBeLessThan(state.monsters.arena![0]!.hp);
    expect(next.character.skills.ranged.practice).toBeGreaterThan(0);
  });

  it("fires through the command path and spends a turn", () => {
    const next = dispatch(bowState(), { type: "fire" });
    expect(next.turns).toBe(1);
    expect(next.inventory.find((stack) => stack.id === "wooden_arrows")?.count).toBe(1);
  });

  it("can target a chosen visible hostile rather than only the nearest", () => {
    const base = makeArena({
      seed: 1,
      monsters: [
        makeMonster("cave_rat", 5, 4, { id: "near-rat" }),
        makeMonster("cave_rat", 7, 4, { id: "far-rat" }),
      ],
      inventory: [{ id: "wooden_arrows", count: 2, quality: "plain" }],
    });
    const state = {
      ...base,
      equipment: {
        ...base.equipment,
        weapon: { id: "short_bow", count: 1, quality: "plain" as const },
      },
    };
    const next = dispatch(state, { type: "fire", targetId: "far-rat" });
    expect(next.monsters.arena!.find((monster) => monster.id === "far-rat")!.hp).toBeLessThan(
      state.monsters.arena!.find((monster) => monster.id === "far-rat")!.hp,
    );
    expect(next.monsters.arena?.find((monster) => monster.id === "near-rat")?.hp).toBe(
      state.monsters.arena?.find((monster) => monster.id === "near-rat")!.hp,
    );
  });

  it("uses plain ammunition before finer stacks", () => {
    const base = bowState();
    const mixed = {
      ...base,
      inventory: [
        { id: "wooden_arrows", count: 1, quality: "fine" as const },
        { id: "wooden_arrows", count: 1, quality: "plain" as const },
      ],
    };
    const next = fireRangedWeapon(mixed);

    expect(next.inventory).toEqual(
      expect.arrayContaining([{ id: "wooden_arrows", count: 1, quality: "fine" }]),
    );
    expect(
      next.inventory.some((stack) => stack.id === "wooden_arrows" && stack.quality === "plain"),
    ).toBe(false);
  });

  it("requires matching ammo and reports no fire action without it", () => {
    const base = bowState();
    const noAmmo = { ...base, inventory: [] };
    expect(canFireRangedWeapon(noAmmo)).toBe(false);
    expect(availableActions(noAmmo).map((action) => action.label)).not.toContain(
      "Fire at the cave rat",
    );

    const noWeapon = {
      ...base,
      equipment: { ...base.equipment, weapon: null },
    };
    expect(canFireRangedWeapon(noWeapon)).toBe(false);
  });
});
