import { describe, expect, it } from "vitest";
import { getItemDefinition } from "../../src/content/items";
import type { ItemDefinition, ItemTag } from "../../src/content/items";
import { ITEM_GLYPHS, itemGlyph, itemGlyphClass } from "../../src/content/itemGlyphs";

const BASE_ITEM: ItemDefinition = {
  id: "test_item",
  name: "Test item",
  description: "A test item.",
  tags: [],
  weight: 1,
  value: 1,
  stackable: false,
};

function glyphForTags(tags: ItemTag[], ranged: ItemDefinition["ranged"] = undefined): string {
  return itemGlyph({ ...BASE_ITEM, tags, ranged });
}

describe("ADOM item glyphs", () => {
  it("uses ADOM's item symbols for every class", () => {
    expect(ITEM_GLYPHS).toEqual({
      scroll: "?",
      potion: "!",
      money: "$",
      food: "%",
      handWeapon: "(",
      missileWeapon: "}",
      missile: "/",
      rock: "*",
      armor: "[",
      amulet: "'",
      tool: "]",
      wand: "\\",
      ring: "=",
      instrument: "{",
      book: '"',
      bracer: "~",
    });
  });

  it("classifies ground items by their ADOM class", () => {
    const expected: ReadonlyArray<readonly [string, string]> = [
      ["healing_tonic", "!"],
      ["field_ration", "%"],
      ["iron_sword", "("],
      ["short_bow", "}"],
      ["wooden_arrows", "/"],
      ["throwing_stone", "*"],
      ["leather_armor", "["],
      ["lucky_coin", "'"],
      ["storm_lantern", "]"],
      ["healing_wand", "\\"],
      ["hand_drum", "{"],
      ["miners_pick", "("],
      ["trail_bag", "]"],
      ["cave_pearl", "'"],
    ];

    for (const [id, glyph] of expected) {
      const item = getItemDefinition(id);
      expect(item, id).toBeDefined();
      expect(itemGlyph(item), id).toBe(glyph);
    }
  });

  it("supports future scrolls, money, rings, books, and bracers", () => {
    expect(glyphForTags(["scroll"])).toBe("?");
    expect(glyphForTags(["money"])).toBe("$");
    expect(glyphForTags(["ring"])).toBe("=");
    expect(glyphForTags(["book"])).toBe('"');
    expect(glyphForTags(["bracer"])).toBe("~");
  });

  it("recognizes ranged and projectile tags as well as ranged weapons", () => {
    expect(glyphForTags(["ranged"])).toBe("}");
    expect(glyphForTags([], "bow")).toBe("}");
    expect(glyphForTags(["projectile"])).toBe("/");
    expect(itemGlyphClass({ ...BASE_ITEM, tags: ["weapon"] })).toBe("handWeapon");
    expect(glyphForTags([])).toBe("]");
    expect(itemGlyph(undefined)).toBe("]");
  });
});
