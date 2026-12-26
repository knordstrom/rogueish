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
      "stairsUp",
      "stairsDown",
      "shaft",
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
      "water",
      "lantern",
      "nest",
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

  it("gives the map features their glyphs", () => {
    expect(tileGlyph("portal")).toBe("O");
    expect(tileGlyph("stairsUp")).toBe("<");
    expect(tileGlyph("stairsDown")).toBe(">");
    expect(tileGlyph("shaft")).toBe("v");
    expect(tileGlyph("tree")).toBe("T");
    expect(tileGlyph("wall")).toBe("#");
    expect(tileGlyph("door")).toBe("+");
    expect(tileGlyph("reflect")).toBe("R");
    expect(tileGlyph("water")).toBe("~");
    expect(tileGlyph("campfire")).toBe("*");
  });
});
