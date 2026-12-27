import { describe, expect, it } from "vitest";
import { getItemDefinition } from "../../src/content/items";
import { getVendorDefinition } from "../../src/content/vendors";
import { buyVendorItemGame, buyVendorServiceGame, sellVendorItemGame } from "../../src/engine/game";
import {
  buyVendorItem,
  buyVendorService,
  sellInventoryItem,
  vendorBuyPrice,
  vendorSellPrice,
  vendorServicePriceFor,
  vendorStock,
} from "../../src/engine/vendors";
import { inventoryCount } from "../../src/engine/quests";
import { newHeroGame } from "./i9Helpers";

describe("town vendor and economy", () => {
  it("sells stock at item values and restocks each day", () => {
    const start = newHeroGame();
    const stock = vendorStock(start, "town_vendor");
    const ration = stock.find((entry) => entry.itemId === "field_ration")!;

    expect(ration.price).toBe(vendorBuyPrice(start, getItemDefinition("field_ration")!.value));
    expect(ration.remaining).toBe(6);

    const bought = buyVendorItemGame(start, "town_vendor", "field_ration");
    expect(bought.coins).toBe(start.coins - ration.price);
    expect(inventoryCount(bought.inventory, "field_ration")).toBe(
      inventoryCount(start.inventory, "field_ration") + 1,
    );
    expect(
      vendorStock(bought, "town_vendor").find((entry) => entry.itemId === "field_ration")!
        .remaining,
    ).toBe(5);
    expect(bought.character.abilities.charisma.practice).toBeGreaterThan(
      start.character.abilities.charisma.practice,
    );
    expect(bought.character.skills.persuasion.practice).toBeGreaterThan(
      start.character.skills.persuasion.practice,
    );

    const nextDay = {
      ...bought,
      clock: { ...bought.clock, day: bought.clock.day + 1 },
    };
    expect(
      vendorStock(nextDay, "town_vendor").find((entry) => entry.itemId === "field_ration")!
        .remaining,
    ).toBe(6);
  });

  it("buys, sells, and serves while enforcing coins and health", () => {
    const start = newHeroGame();
    const drumIndex = start.inventory.findIndex((stack) => stack.id === "hand_drum");
    expect(drumIndex).toBeGreaterThanOrEqual(0);

    const sellPrice = vendorSellPrice(start, getItemDefinition("hand_drum")!.value);
    const sold = sellVendorItemGame(start, "town_vendor", drumIndex);
    expect(sold.coins).toBe(start.coins + sellPrice);
    expect(inventoryCount(sold.inventory, "hand_drum")).toBe(0);
    expect(sold.character.skills.persuasion.practice).toBeGreaterThan(
      start.character.skills.persuasion.practice,
    );

    const hurt = {
      ...start,
      character: { ...start.character, hp: start.character.maxHp - 20 },
    };
    const healed = buyVendorServiceGame(hurt, "town_vendor", "hot_meal");
    expect(healed.coins).toBe(hurt.coins - 6);
    expect(healed.character.hp).toBe(hurt.character.hp + 10);

    const full = buyVendorServiceGame(start, "town_vendor", "hot_meal");
    expect(full.coins).toBe(start.coins);
    expect(full.character.hp).toBe(start.character.hp);

    const broke = buyVendorItemGame({ ...start, coins: 0 }, "town_vendor", "field_ration");
    expect(broke.coins).toBe(0);
    expect(inventoryCount(broke.inventory, "field_ration")).toBe(
      inventoryCount(start.inventory, "field_ration"),
    );
    expect(broke.log.at(-1)?.message).toContain("cannot afford");
  });

  it("rejects unknown, sold-out, unaffordable, and invalid trade operations", () => {
    const start = newHeroGame();
    const vendor = getVendorDefinition("town_vendor")!;

    expect(vendorStock(start, "nope")).toEqual([]);
    expect(vendorServicePriceFor(start, vendor, "nope")).toBeNull();
    expect(buyVendorItem(start, "nope", "field_ration")).toBe(start);
    expect(buyVendorItem(start, "town_vendor", "nope")).toBe(start);
    expect(buyVendorService(start, "town_vendor", "nope")).toBe(start);
    expect(sellInventoryItem(start, "nope", 0)).toBe(start);
    expect(sellInventoryItem(start, "town_vendor", 999)).toBe(start);

    const withNotes = {
      ...start,
      inventory: [
        ...start.inventory,
        { id: "grandmothers_notes", count: 1, quality: "plain" as const },
      ],
    };
    const noteIndex = withNotes.inventory.findIndex((stack) => stack.id === "grandmothers_notes");
    expect(noteIndex).toBeGreaterThanOrEqual(0);
    expect(sellInventoryItem(withNotes, "town_vendor", noteIndex)).toBe(withNotes);

    const soldOut = {
      ...start,
      vendorSales: {
        town_vendor: { day: start.clock.day, sold: { field_ration: 6 } },
      },
    };
    expect(buyVendorItem(soldOut, "town_vendor", "field_ration").log.at(-1)?.message).toContain(
      "out of",
    );

    const brokeService = buyVendorService(
      { ...start, coins: 0, character: { ...start.character, hp: start.character.maxHp - 5 } },
      "town_vendor",
      "hot_meal",
    );
    expect(brokeService.coins).toBe(0);
    expect(brokeService.character.hp).toBe(start.character.maxHp - 5);

    const dead = { ...start, character: { ...start.character, hp: 0 } };
    expect(buyVendorItem(dead, "town_vendor", "field_ration")).toBe(dead);
    expect(buyVendorService(dead, "town_vendor", "hot_meal")).toBe(dead);
    expect(sellInventoryItem(dead, "town_vendor", 0)).toBe(dead);
  });

  it("lets Charisma and Looks move prices in both directions", () => {
    const start = newHeroGame();
    const social = {
      ...start,
      character: {
        ...start.character,
        abilities: {
          ...start.character.abilities,
          charisma: { ...start.character.abilities.charisma, value: 18 },
          looks: { ...start.character.abilities.looks, value: 18 },
        },
      },
    };

    expect(vendorBuyPrice(social, 25)).toBeLessThan(vendorBuyPrice(start, 25));
    expect(vendorSellPrice(social, 25)).toBeGreaterThan(vendorSellPrice(start, 25));
    expect(vendorBuyPrice(social, 3)).toBeGreaterThan(0);
    expect(vendorSellPrice(start, 3)).toBeGreaterThan(0);
  });
});
