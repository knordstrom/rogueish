import { describe, expect, it } from "vitest";
import { isOpaque, isWalkable, tileGlyph } from "../../src/engine/tiles";
import type { Tile } from "../../src/engine/tiles";

describe("tile rules", () => {
  it("marks open terrain walkable and solid terrain blocking", () => {
    const walkable: Tile[] = [
      "grass",
      "road",
      "sidewalk",
      "path",
      "door",
      "portal",
      "floor",
      "reflect",
      "garage",
    ];
    const opaque: Tile[] = [
      "fence",
      "tree",
      "house",
      "wall",
      "bed",
      "kitchen",
      "desk",
      "books",
      "notes",
      "mirror",
      "furniture",
    ];

    for (const tile of walkable) {
      expect(isWalkable(tile)).toBe(true);
      expect(isOpaque(tile)).toBe(false);
    }

    for (const tile of opaque) {
      expect(isWalkable(tile)).toBe(false);
      expect(isOpaque(tile)).toBe(true);
    }
  });

  it("gives portals a direction-aware glyph", () => {
    expect(tileGlyph("portal", "town")).toBe(">");
    expect(tileGlyph("portal", "cave")).toBe("<");
    expect(tileGlyph("tree", "town")).toBe("T");
    expect(tileGlyph("wall", "cave")).toBe("#");
    expect(tileGlyph("door", "interior")).toBe("+");
    expect(tileGlyph("reflect", "interior")).toBe("R");
  });
});
