import { describe, expect, it } from "vitest";
import { getItemDefinition, ITEMS, QUALITY_NAMES } from "../../src/content/items";
import { LOOT_TABLES } from "../../src/content/loot";

describe("item content", () => {
  it("defines every item consistently", () => {
    for (const [key, item] of Object.entries(ITEMS)) {
      expect(item.id).toBe(key);
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.description.length).toBeGreaterThan(0);
      expect(item.tags.length).toBeGreaterThan(0);
      expect(item.weight).toBeGreaterThan(0);
      expect(getItemDefinition(key)).toBe(item);
    }

    expect(Object.keys(QUALITY_NAMES)).toEqual(["plain", "fine", "masterwork"]);
    expect(getItemDefinition("missing_item")).toBeUndefined();
  });

  it("points every loot entry at a real item", () => {
    for (const table of Object.values(LOOT_TABLES)) {
      expect(table.dropsMin).toBeGreaterThan(0);
      expect(table.dropsMax).toBeGreaterThanOrEqual(table.dropsMin);

      for (const entry of table.entries) {
        expect(getItemDefinition(entry.itemId)).toBeDefined();
        expect(entry.weight).toBeGreaterThan(0);
      }
    }
  });
});
