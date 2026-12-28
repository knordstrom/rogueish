import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import type { Command } from "../../src/engine/commands";
import type { GameState } from "../../src/engine/game";
import { makeArena, makeMonster } from "./combatUtils";
import { newHeroGame } from "./i9Helpers";

function appendedEventMessages(before: GameState, after: GameState): string[] {
  return after.log.slice(before.log.length).map((entry) => entry.message);
}

function arenaWithGround(
  items: Array<{ id: string; count: number; quality: "plain" | "fine" | "masterwork" }>,
  turns = 0,
): GameState {
  const base = makeArena({ turns });
  return {
    ...base,
    groundItems: {
      arena: items.map((stack) => ({
        x: base.player.x,
        y: base.player.y,
        stack,
      })),
    },
  };
}

describe("item action confirmations", () => {
  it("confirms a single pickup with the item name and resulting turn", () => {
    const before = arenaWithGround([{ id: "healing_tonic", count: 1, quality: "plain" }], 4);
    const after = dispatch(before, { type: "pickup" });

    expect(after.turns).toBe(5);
    expect(appendedEventMessages(before, after)).toEqual(["You pick up the Healing tonic."]);
    expect(after.log.at(-1)).toEqual({
      turn: 5,
      message: "You pick up the Healing tonic.",
      tone: "info",
    });
  });

  it("confirms stacked, quality, and multiple pickups with readable labels", () => {
    const stackedBase = arenaWithGround([{ id: "field_ration", count: 3, quality: "plain" }]);
    const stacked = dispatch(stackedBase, { type: "pickup" });
    expect(appendedEventMessages(stackedBase, stacked)).toEqual(["You pick up 3× Field ration."]);

    const fineBase = arenaWithGround([{ id: "healing_tonic", count: 1, quality: "fine" }]);
    const fine = dispatch(fineBase, { type: "pickup" });
    expect(appendedEventMessages(fineBase, fine)).toEqual(["You pick up the Fine Healing tonic."]);

    const multipleBase = arenaWithGround([
      { id: "field_ration", count: 3, quality: "plain" },
      { id: "scrap_metal", count: 1, quality: "plain" },
    ]);
    const multiple = dispatch(multipleBase, { type: "pickup" });
    expect(appendedEventMessages(multipleBase, multiple)).toEqual([
      "You pick up 3× Field ration, Scrap metal.",
    ]);
  });

  it.each<{
    label: string;
    before: () => GameState;
    command: Command;
    expected: string;
  }>([
    {
      label: "drop",
      before: () =>
        makeArena({
          turns: 6,
          inventory: [{ id: "field_ration", count: 2, quality: "plain" }],
        }),
      command: { type: "drop", index: 0 },
      expected: "You drop the Field ration.",
    },
    {
      label: "drop a fine item",
      before: () =>
        makeArena({
          inventory: [{ id: "field_ration", count: 2, quality: "fine" }],
        }),
      command: { type: "drop", index: 0 },
      expected: "You drop the Fine Field ration.",
    },
    {
      label: "equip",
      before: () =>
        makeArena({
          turns: 6,
          inventory: [{ id: "walking_staff", count: 1, quality: "plain" }],
          equipment: { weapon: null, body: null, light: null, charm: null },
        }),
      command: { type: "equip", index: 0 },
      expected: "You equip the Walking staff.",
    },
    {
      label: "equip a fine item",
      before: () =>
        makeArena({
          inventory: [{ id: "walking_staff", count: 1, quality: "fine" }],
          equipment: { weapon: null, body: null, light: null, charm: null },
        }),
      command: { type: "equip", index: 0 },
      expected: "You equip the Fine Walking staff.",
    },
    {
      label: "unequip",
      before: () =>
        makeArena({
          turns: 6,
          equipment: {
            weapon: null,
            body: null,
            light: { id: "storm_lantern", count: 1, quality: "plain" },
            charm: null,
          },
        }),
      command: { type: "unequip", slot: "light" },
      expected: "You unequip the Storm lantern.",
    },
    {
      label: "unequip a fine item",
      before: () =>
        makeArena({
          equipment: {
            weapon: null,
            body: null,
            light: { id: "storm_lantern", count: 1, quality: "fine" },
            charm: null,
          },
        }),
      command: { type: "unequip", slot: "light" },
      expected: "You unequip the Fine Storm lantern.",
    },
  ])("confirms $label with its item name", ({ before, command, expected }) => {
    const start = before();
    const after = dispatch(start, command);

    expect(appendedEventMessages(start, after)).toEqual([expected]);
    expect(after.log.at(-1)).toEqual({
      turn: start.turns + 1,
      message: expected,
      tone: "info",
    });
  });

  it("adds no confirmation for empty pickups or failed item actions", () => {
    const empty = makeArena();
    expect(dispatch(empty, { type: "pickup" })).toBe(empty);
    expect(empty.log).toEqual([]);

    const failedDrop = makeArena();
    expect(dispatch(failedDrop, { type: "drop", index: 99 })).toBe(failedDrop);
    expect(failedDrop.log).toEqual([]);

    const notEquippable = makeArena({
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });
    expect(dispatch(notEquippable, { type: "equip", index: 0 })).toBe(notEquippable);
    expect(notEquippable.log).toEqual([]);

    const bareEquipment = makeArena({
      equipment: { weapon: null, body: null, light: null, charm: null },
    });
    expect(dispatch(bareEquipment, { type: "unequip", slot: "charm" })).toBe(bareEquipment);
    expect(bareEquipment.log).toEqual([]);

    const unusable = makeArena({
      inventory: [{ id: "scrap_metal", count: 1, quality: "plain" }],
    });
    expect(dispatch(unusable, { type: "use", index: 0 })).toBe(unusable);
    expect(unusable.log).toEqual([]);
  });

  it("keeps existing use, drink, and equip-via-use confirmations single", () => {
    const useEquipBase = makeArena({
      inventory: [{ id: "candle", count: 1, quality: "plain" }],
    });
    const equipped = dispatch(useEquipBase, { type: "use", index: 0 });
    expect(equipped.equipment.light?.id).toBe("candle");
    expect(appendedEventMessages(useEquipBase, equipped)).toEqual(["You equip the Candle."]);
    expect(equipped.playLog).toEqual([{ turn: 1, message: "Use Candle" }]);

    const drinkBase = makeArena({
      inventory: [{ id: "healing_tonic", count: 1, quality: "plain" }],
    });
    const hurt = {
      ...drinkBase,
      character: { ...drinkBase.character, hp: 5 },
    };
    const drunk = dispatch(hurt, { type: "use", index: 0 });
    expect(appendedEventMessages(hurt, drunk)).toEqual([
      "You drink the Healing tonic. You recover 12 health.",
    ]);
    expect(drunk.playLog).toEqual([{ turn: 1, message: "Use Healing tonic" }]);

    const eatBase = makeArena({
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });
    const eaten = dispatch(eatBase, { type: "use", index: 0 });
    const eatEvents = appendedEventMessages(eatBase, eaten);
    expect(eatEvents).toHaveLength(1);
    expect(eatEvents[0]).toMatch(/^You eat the Field ration\./);
    expect(eaten.playLog).toEqual([{ turn: 1, message: "Use Field ration" }]);
  });

  it("gives every successful item action an Events confirmation", () => {
    const coverageCases: Array<{
      label: string;
      setup: () => { before: GameState; command: Command };
      expected: string;
    }> = [
      {
        label: "pickup",
        setup: () => ({
          before: arenaWithGround([{ id: "healing_tonic", count: 1, quality: "plain" }]),
          command: { type: "pickup" },
        }),
        expected: "You pick up the Healing tonic.",
      },
      {
        label: "drop",
        setup: () => ({
          before: makeArena({
            inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
          }),
          command: { type: "drop", index: 0 },
        }),
        expected: "You drop the Field ration.",
      },
      {
        label: "equip",
        setup: () => ({
          before: makeArena({
            inventory: [{ id: "walking_staff", count: 1, quality: "plain" }],
            equipment: { weapon: null, body: null, light: null, charm: null },
          }),
          command: { type: "equip", index: 0 },
        }),
        expected: "You equip the Walking staff.",
      },
      {
        label: "unequip",
        setup: () => ({
          before: makeArena(),
          command: { type: "unequip", slot: "light" },
        }),
        expected: "You unequip the Storm lantern.",
      },
      {
        label: "use to eat",
        setup: () => ({
          before: makeArena({
            inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
          }),
          command: { type: "use", index: 0 },
        }),
        expected: "You eat the Field ration.",
      },
      {
        label: "quick eat",
        setup: () => ({
          before: makeArena({
            inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
          }),
          command: { type: "quickEat" },
        }),
        expected: "You eat the Field ration.",
      },
      {
        label: "use to drink",
        setup: () => ({
          before: makeArena({
            inventory: [{ id: "healing_tonic", count: 1, quality: "plain" }],
          }),
          command: { type: "use", index: 0 },
        }),
        expected: "You drink the Healing tonic.",
      },
      {
        label: "use to invoke",
        setup: () => ({
          before: makeArena({
            seed: 1,
            inventory: [{ id: "ward_charm", count: 1, quality: "plain", charges: 3 }],
          }),
          command: { type: "use", index: 0 },
        }),
        expected: "You invoke the Ward charm.",
      },
      {
        label: "use to perform",
        setup: () => {
          const before = newHeroGame(12345, "street_musician");
          const index = before.inventory.findIndex((stack) => stack.id === "hand_drum");
          return { before, command: { type: "use", index } };
        },
        expected: "You play the Hand drum",
      },
      {
        label: "use to equip",
        setup: () => ({
          before: makeArena({
            inventory: [{ id: "candle", count: 1, quality: "plain" }],
          }),
          command: { type: "use", index: 0 },
        }),
        expected: "You equip the Candle.",
      },
      {
        label: "throw",
        setup: () => ({
          before: makeArena({
            monster: makeMonster("cave_rat", 5, 4),
            inventory: [{ id: "throwing_stone", count: 1, quality: "plain" }],
          }),
          command: { type: "throw", index: 0 },
        }),
        expected: "You throw the Throwing stone",
      },
      {
        label: "throw nearest",
        setup: () => ({
          before: makeArena({
            monster: makeMonster("cave_rat", 5, 4),
            inventory: [{ id: "throwing_stone", count: 1, quality: "plain" }],
          }),
          command: { type: "throwNearest" },
        }),
        expected: "You throw the Throwing stone",
      },
      {
        label: "fire a ranged weapon",
        setup: () => ({
          before: makeArena({
            monster: makeMonster("cave_rat", 5, 4),
            inventory: [{ id: "wooden_arrows", count: 1, quality: "plain" }],
            equipment: {
              weapon: { id: "short_bow", count: 1, quality: "plain" },
              body: null,
              light: null,
              charm: null,
            },
          }),
          command: { type: "fire" },
        }),
        expected: "short bow",
      },
      {
        label: "craft",
        setup: () => ({
          before: makeArena({
            seed: 1,
            tiles: [{ x: 5, y: 4, tile: "campfire" }],
            inventory: [{ id: "field_ration", count: 2, quality: "plain" }],
          }),
          command: { type: "craft", recipeId: "warm_ration" },
        }),
        expected: "You craft 1× Warm ration",
      },
      {
        label: "buy an item",
        setup: () => ({
          before: { ...newHeroGame(), vendorOpen: "town_vendor" },
          command: {
            type: "buyVendorItem",
            vendorId: "town_vendor",
            itemId: "field_ration",
          },
        }),
        expected: "You buy Field ration",
      },
      {
        label: "sell an item",
        setup: () => {
          const before = { ...newHeroGame(), vendorOpen: "town_vendor" };
          const index = before.inventory.findIndex((stack) => stack.id === "hand_drum");
          return {
            before,
            command: { type: "sellVendorItem", vendorId: "town_vendor", index },
          };
        },
        expected: "You sell Hand drum",
      },
      {
        label: "buy a vendor service",
        setup: () => {
          const base = newHeroGame();
          return {
            before: {
              ...base,
              vendorOpen: "town_vendor",
              character: { ...base.character, hp: base.character.maxHp - 10 },
            },
            command: {
              type: "buyVendorService",
              vendorId: "town_vendor",
              serviceId: "hot_meal",
            },
          };
        },
        expected: "You pay 6 coins for Hot meal.",
      },
    ];

    for (const { label, setup, expected } of coverageCases) {
      const { before, command } = setup();
      const after = dispatch(before, command);

      expect(after, label).not.toBe(before);
      expect(
        appendedEventMessages(before, after).some((message) => message.includes(expected)),
        label,
      ).toBe(true);
    }
  });
});
