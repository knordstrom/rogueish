import { describe, expect, it } from "vitest";
import {
  ITEM_COLOR,
  MONSTER_FALLBACK_COLOR,
  PERSON_COLORS,
  TILE_COLORS,
  VOID_COLOR,
  personColor,
} from "../../src/content/colors";
import { MONSTERS } from "../../src/content/monsters";
import { TILE_IDS } from "../../src/engine/tiles";

function channels(color: string): [number, number, number] {
  expect(color).toMatch(/^#[0-9a-f]{6}$/i);
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ];
}

function chroma(color: string): number {
  const [red, green, blue] = channels(color);
  return Math.max(red, green, blue) - Math.min(red, green, blue);
}

function luminance(color: string): number {
  const linear = channels(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(color: string, background: string): number {
  const first = luminance(color);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe("full-color palette", () => {
  it("assigns a color to every tile and keeps the streets gray and grass green", () => {
    expect(new Set(TILE_IDS).size).toBe(TILE_IDS.length);
    expect(Object.keys(TILE_COLORS).sort()).toEqual([...TILE_IDS].sort());

    for (const tile of TILE_IDS) {
      expect(channels(TILE_COLORS[tile])).toHaveLength(3);
    }

    const grass = channels(TILE_COLORS.grass);
    const water = channels(TILE_COLORS.water);

    expect(grass[1]).toBeGreaterThan(grass[0] + 40);
    expect(grass[1]).toBeGreaterThan(grass[2] + 40);
    expect(chroma(TILE_COLORS.road)).toBeLessThanOrEqual(20);
    expect(chroma(TILE_COLORS.sidewalk)).toBeLessThanOrEqual(20);
    expect(water[2]).toBeGreaterThan(water[0] + 40);
  });

  it("gives every creature its own species color", () => {
    const creatures = Object.values(MONSTERS);
    const colors = creatures.map((creature) => creature.color);

    expect(creatures).toHaveLength(25);

    for (const creature of creatures) {
      expect(channels(creature.color)).toHaveLength(3);
    }

    expect(new Set(colors).size).toBe(colors.length);
    expect(channels(MONSTER_FALLBACK_COLOR)).toHaveLength(3);
  });

  it("provides varied brown person colors and deterministic name-based tones", () => {
    expect(PERSON_COLORS.length).toBeGreaterThan(2);

    for (const tone of PERSON_COLORS) {
      const [red, green, blue] = channels(tone);
      expect(red).toBeGreaterThan(green);
      expect(green).toBeGreaterThan(blue);
      expect(red - blue).toBeGreaterThan(30);
    }

    expect(personColor("Mira")).toBe(personColor("Mira"));
    expect(PERSON_COLORS).toContain(personColor("Mira"));
    expect(PERSON_COLORS).toContain(personColor("Wanderer"));
    expect(
      new Set(["Mira", "O'Neil", "Tamsin", "Wanderer", "Ari"].map(personColor)).size,
    ).toBeGreaterThan(1);
  });

  it("keeps every foreground readable against the dark map", () => {
    const foregrounds = [
      ...Object.values(TILE_COLORS),
      ...Object.values(MONSTERS).map((creature) => creature.color),
      ...PERSON_COLORS,
      ITEM_COLOR,
      MONSTER_FALLBACK_COLOR,
    ];

    for (const color of foregrounds) {
      expect(contrast(color, VOID_COLOR)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps item and void colors deliberate", () => {
    expect(channels(ITEM_COLOR)).toHaveLength(3);
    expect(channels(VOID_COLOR)).toHaveLength(3);
    expect(ITEM_COLOR).not.toBe(VOID_COLOR);
    expect(ITEM_COLOR).not.toBe(MONSTER_FALLBACK_COLOR);
  });
});
