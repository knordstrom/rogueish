import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import { computeFov } from "../../src/engine/fov";
import { carryCapacity } from "../../src/engine/encumbrance";
import { createAreaMap } from "../../src/engine/world";
import { lightRadiusOf } from "../../src/engine/items";
import { craftRecipeGame } from "../../src/engine/game";
import { makeArena } from "./combatUtils";

function invocable(seed: number, id: string, charges = 3) {
  const base = makeArena({ seed });
  return {
    ...base,
    inventory: [{ id, count: 1, quality: "plain" as const, charges }],
  };
}

describe("charged items and devices", () => {
  it("invokes a charged charm, applies its effect, and spends a charge", () => {
    const state = invocable(1, "ward_charm");
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.inventory[0]?.charges).toBe(2);
    expect(next.resistanceTurns).toBe(19);
    expect(next.log.at(-1)?.message).toContain("2 charges remain");
  });

  it("can backlash when a charge is spent", () => {
    const state = invocable(3, "ward_charm");
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.character.hp).toBe(state.character.hp - 2);
    expect(next.log.some((entry) => entry.message.includes("backlashes"))).toBe(true);
  });

  it("refuses to invoke an empty charged item", () => {
    const state = invocable(1, "ward_charm", 0);
    const next = dispatch(state, { type: "use", index: 0 });

    expect(next.turns).toBe(0);
    expect(next.log.at(-1)?.message).toContain("no charges left");
  });

  it("repairs spent charges with a field repair kit", () => {
    const state = makeArena({
      inventory: [
        { id: "ward_charm", count: 1, quality: "plain", charges: 1 },
        { id: "field_repair_kit", count: 1, quality: "plain", charges: 1 },
      ],
    });
    const next = dispatch(state, { type: "use", index: 1 });

    expect(next.inventory.find((stack) => stack.id === "ward_charm")?.charges).toBe(3);
    expect(next.inventory.find((stack) => stack.id === "field_repair_kit")?.charges).toBe(0);
    expect(next.log.at(-1)?.message).toContain("whole again");
  });

  it("does not let repair kits recharge each other", () => {
    const state = makeArena({
      inventory: [
        { id: "ward_charm", count: 1, quality: "plain", charges: 1 },
        { id: "field_repair_kit", count: 1, quality: "plain", charges: 1 },
        { id: "field_repair_kit", count: 1, quality: "plain", charges: 1 },
      ],
    });
    const next = dispatch(state, { type: "use", index: 1 });

    expect(next.inventory.find((stack) => stack.id === "ward_charm")?.charges).toBe(3);
    expect(next.inventory[1]?.charges).toBe(0);
    expect(next.inventory[2]?.charges).toBe(1);
  });

  it("heals with a healing wand and gives a trail bag extra carrying room", () => {
    const base = makeArena({
      inventory: [{ id: "healing_wand", count: 1, quality: "plain", charges: 2 }],
    });
    const hurt = { ...base, character: { ...base.character, hp: 5 } };
    const healed = dispatch(hurt, { type: "use", index: 0 });
    expect(healed.character.hp).toBe(19);
    expect(healed.inventory[0]?.charges).toBe(1);

    const bare = makeArena();
    const bagged = makeArena({
      equipment: {
        ...bare.equipment,
        charm: { id: "trail_bag", count: 1, quality: "plain" },
      },
    });
    expect(carryCapacity(bagged)).toBe(carryCapacity(bare) + 3);
  });

  it("trains Electronics and Enchanting and crafts charged outputs", () => {
    const electronics = craftRecipeGame(
      makeArena({
        seed: 1,
        tiles: [{ x: 5, y: 4, tile: "poweredWorkbench" }],
        inventory: [
          { id: "scrap_metal", count: 2, quality: "plain" },
          { id: "copper_wire", count: 2, quality: "plain" },
          { id: "candle", count: 1, quality: "plain" },
        ],
      }),
      "signal_lantern",
    );
    expect(electronics.inventory.some((stack) => stack.id === "signal_lantern")).toBe(true);
    expect(electronics.character.skills.electronics.practice).toBeGreaterThan(0);

    const enchanting = craftRecipeGame(
      makeArena({
        seed: 1,
        tiles: [{ x: 5, y: 4, tile: "enchantingBench" }],
        inventory: [
          { id: "rune_shard", count: 1, quality: "plain" },
          { id: "copper_wire", count: 1, quality: "plain" },
        ],
      }),
      "ward_charm",
    );
    const ward = enchanting.inventory.find((stack) => stack.id === "ward_charm");
    expect(ward?.charges).toBe(3);
    expect(enchanting.character.skills.enchanting.practice).toBeGreaterThan(0);
  });

  it("levels both new skills through their own crafting", () => {
    const electronicsBase = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "poweredWorkbench" }],
      inventory: [
        { id: "scrap_metal", count: 6, quality: "plain" },
        { id: "copper_wire", count: 6, quality: "plain" },
        { id: "candle", count: 3, quality: "plain" },
      ],
    });
    const capable = {
      ...electronicsBase,
      character: {
        ...electronicsBase.character,
        abilities: {
          ...electronicsBase.character.abilities,
          intelligence: { value: 20, practice: 0 },
          wisdom: { value: 20, practice: 0 },
        },
      },
    };
    let electronics = capable;

    for (let craft = 0; craft < 3; craft += 1) {
      electronics = craftRecipeGame(electronics, "signal_lantern");
    }

    expect(electronics.character.skills.electronics.level).toBe(2);

    const enchantingBase = makeArena({
      seed: 1,
      tiles: [{ x: 5, y: 4, tile: "enchantingBench" }],
      inventory: [
        { id: "rune_shard", count: 3, quality: "plain" as const },
        { id: "copper_wire", count: 3, quality: "plain" as const },
      ],
    });
    let enchanting = { ...enchantingBase, character: capable.character };

    for (let craft = 0; craft < 3; craft += 1) {
      enchanting = craftRecipeGame(enchanting, "ward_charm");
    }

    expect(enchanting.character.skills.enchanting.level).toBe(2);
  });

  it("extends the light radius into the map FOV", () => {
    const map = createAreaMap("arena", "Arena", "cave", 31, 31, "floor", 30, { x: 15, y: 15 });
    const lantern = lightRadiusOf({ id: "storm_lantern", count: 1, quality: "plain" });
    const signal = lightRadiusOf({ id: "signal_lantern", count: 1, quality: "plain" });
    const small = computeFov(map, { x: 15, y: 15 }, lantern).filter(Boolean).length;
    const large = computeFov(map, { x: 15, y: 15 }, signal).filter(Boolean).length;

    expect(signal).toBeGreaterThan(lantern);
    expect(large).toBeGreaterThan(small);
  });
});
