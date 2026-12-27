import { describe, expect, it } from "vitest";
import { TILE_NAMES, tileName } from "../../src/content/tileNames";
import { isClimbable, isOpaque, isWalkable, TILE_IDS, tileGlyph } from "../../src/engine/tiles";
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
      "resonator",
      "ledge",
      "rubble",
      "forceDoor",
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

  it("marks climbable obstacles separately from solid walls", () => {
    expect(isClimbable("fence")).toBe(true);
    expect(isClimbable("ledge")).toBe(true);
    expect(isClimbable("rubble")).toBe(true);
    expect(isClimbable("wall")).toBe(false);
    expect(isClimbable("forceDoor")).toBe(false);
    expect(isWalkable("fence")).toBe(false);
  });

  it("names every terrain tile", () => {
    expect(Object.keys(TILE_NAMES).sort()).toEqual([...TILE_IDS].sort());

    for (const tile of TILE_IDS) {
      expect(tileName(tile).length).toBeGreaterThan(0);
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
    expect(tileGlyph("ledge")).toBe("_");
    expect(tileGlyph("rubble")).toBe("%");
    expect(tileGlyph("forceDoor")).toBe("D");
  });
});
