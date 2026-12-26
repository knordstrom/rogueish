import { describe, expect, it } from "vitest";
import { computeFov } from "../../src/engine/fov";
import type { AreaMap } from "../../src/engine/world";

function makeMap(rows: string[], fovRadius = 4): AreaMap {
  return {
    id: "cave",
    name: "Fixture",
    kind: "cave",
    width: rows[0]!.length,
    height: rows.length,
    tiles: rows
      .join("")
      .split("")
      .map((glyph) => (glyph === "#" ? "wall" : "floor")),
    arrival: { x: 0, y: 0 },
    portal: { x: 0, y: 0 },
    fovRadius,
    transitions: {},
  };
}

describe("field of view", () => {
  it("reveals walls but not the cells behind them", () => {
    const map = makeMap([".....", ".....", "..#..", ".....", "....."]);
    const visible = computeFov(map, { x: 1, y: 2 });

    expect(visible[2 * map.width + 1]).toBe(true);
    expect(visible[2 * map.width + 2]).toBe(true);
    expect(visible[2 * map.width + 3]).toBe(false);
  });

  it("respects the sight radius", () => {
    const map = makeMap([".....", ".....", ".....", ".....", "....."], 1);
    const visible = computeFov(map, { x: 1, y: 1 });

    expect(visible[1 * map.width + 1]).toBe(true);
    expect(visible[1 * map.width + 2]).toBe(true);
    expect(visible[1 * map.width + 3]).toBe(false);
  });
});
