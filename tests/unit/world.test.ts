import { describe, expect, it } from "vitest";
import { isWalkable } from "../../src/engine/tiles";
import { generateCave, generateYard, MAP_HEIGHT, MAP_WIDTH } from "../../src/engine/world";
import type { AreaMap } from "../../src/engine/world";
import type { Position } from "../../src/engine/tiles";

function canReach(map: AreaMap, from: Position, to: Position): boolean {
  const start = from.y * map.width + from.x;
  const target = to.y * map.width + to.x;
  const queue = [start];
  const seen = new Set<number>([start]);

  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current === target) {
      return true;
    }

    const x = current % map.width;
    const y = Math.floor(current / map.width);

    for (const [offsetX, offsetY] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;

      if (nextX < 0 || nextY < 0 || nextX >= map.width || nextY >= map.height) {
        continue;
      }

      const next = nextY * map.width + nextX;

      if (seen.has(next) || !isWalkable(map.tiles[next]!)) {
        continue;
      }

      seen.add(next);
      queue.push(next);
    }
  }

  return false;
}

describe("world generation", () => {
  it("generates a yard with a reachable portal", () => {
    const yard = generateYard(12345);

    expect(yard.id).toBe("yard");
    expect(yard.name).toBe("Backyard");
    expect(yard.width).toBe(MAP_WIDTH);
    expect(yard.height).toBe(MAP_HEIGHT);
    expect(yard.arrival).toEqual({ x: 2, y: 40 });
    expect(yard.portal).toEqual({ x: 40, y: 40 });
    expect(isWalkable(yard.tiles[yard.arrival.y * yard.width + yard.arrival.x]!)).toBe(true);
    expect(isWalkable(yard.tiles[yard.portal.y * yard.width + yard.portal.x]!)).toBe(true);
    expect(canReach(yard, yard.arrival, yard.portal)).toBe(true);
  });

  it("generates a cave with a reachable exit portal", () => {
    const cave = generateCave(12345);

    expect(cave.id).toBe("cave");
    expect(cave.name).toBe("The Under");
    expect(cave.arrival).toEqual({ x: 39, y: 40 });
    expect(cave.portal).toEqual({ x: 40, y: 40 });
    expect(isWalkable(cave.tiles[cave.arrival.y * cave.width + cave.arrival.x]!)).toBe(true);
    expect(isWalkable(cave.tiles[cave.portal.y * cave.width + cave.portal.x]!)).toBe(true);
    expect(canReach(cave, cave.arrival, cave.portal)).toBe(true);
  });

  it("keeps every generated portal reachable", () => {
    for (const seed of [0, 1, 2, 3, 4, 5, 99, 12345, 0xffffffff]) {
      const yard = generateYard(seed);
      const cave = generateCave(seed);

      expect(canReach(yard, yard.arrival, yard.portal)).toBe(true);
      expect(canReach(cave, cave.arrival, cave.portal)).toBe(true);
    }
  });

  it("replays the same seed and varies different seeds", () => {
    expect(generateYard(7).tiles).toEqual(generateYard(7).tiles);
    expect(generateCave(7).tiles).toEqual(generateCave(7).tiles);
    expect(generateYard(7).tiles).not.toEqual(generateYard(8).tiles);
    expect(generateCave(7).tiles).not.toEqual(generateCave(8).tiles);
  });
});
