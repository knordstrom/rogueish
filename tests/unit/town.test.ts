import { describe, expect, it } from "vitest";
import { isWalkable } from "../../src/engine/tiles";
import { generateWorld, TOWN_HEIGHT, TOWN_WIDTH } from "../../src/engine/town";
import type { AreaMap, Transition } from "../../src/engine/world";
import type { Position, Tile } from "../../src/engine/tiles";
import type { GeneratedWorld } from "../../src/engine/town";

const ROAD: Position = { x: 8, y: 8 };

function tileAt(map: AreaMap, position: Position): Tile {
  return map.tiles[position.y * map.width + position.x]!;
}

function findTiles(map: AreaMap, tile: Tile): Position[] {
  const found: Position[] = [];

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      if (map.tiles[y * map.width + x] === tile) {
        found.push({ x, y });
      }
    }
  }

  return found;
}

function entries(map: AreaMap): Array<{ from: Position; transition: Transition }> {
  return Object.entries(map.transitions).map(([index, transition]) => {
    const numericIndex = Number(index);

    return {
      from: { x: numericIndex % map.width, y: Math.floor(numericIndex / map.width) },
      transition,
    };
  });
}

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

function canReachObject(map: AreaMap, start: Position, target: Position): boolean {
  if (isWalkable(tileAt(map, target))) {
    return canReach(map, start, target);
  }

  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].some(([offsetX, offsetY]) => {
    const neighbor = { x: target.x + offsetX!, y: target.y + offsetY! };

    return (
      neighbor.x >= 0 &&
      neighbor.y >= 0 &&
      neighbor.x < map.width &&
      neighbor.y < map.height &&
      isWalkable(tileAt(map, neighbor)) &&
      canReach(map, start, neighbor)
    );
  });
}

function fingerprintWorld(world: GeneratedWorld): string {
  let hash = 2166136261;
  const feed = (value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
  };

  for (const id of Object.keys(world.areas).sort()) {
    feed(id);
    feed(world.areas[id]!.tiles.join(""));
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}

function interiorsOf(world: GeneratedWorld): Array<[string, AreaMap]> {
  return Object.entries(world.areas).filter(([id]) => id !== "town" && id !== "cave");
}

describe("town generation", () => {
  it("builds the required large town, streets, and area graph", () => {
    const world = generateWorld(12345);
    const town = world.areas.town!;

    expect(town.kind).toBe("town");
    expect(town.name).toBe("Millbrook");
    expect(town.width).toBe(TOWN_WIDTH);
    expect(town.height).toBe(TOWN_HEIGHT);
    expect(TOWN_WIDTH).toBeGreaterThanOrEqual(168);
    expect(TOWN_HEIGHT).toBeGreaterThanOrEqual(72);
    expect(world.startArea).toBe("town");
    expect(world.startPlayer).toEqual({ x: 24, y: 48 });
    expect(town.arrival).toEqual({ x: 24, y: 48 });
    expect(town.portal).toEqual({ x: 24, y: 52 });
    expect(tileAt(town, ROAD)).toBe("road");
    expect(tileAt(town, { x: 40, y: 55 })).toBe("road");
    expect(findTiles(town, "road").length).toBeGreaterThan(0);
    expect(findTiles(town, "fence").length).toBeGreaterThan(0);
    expect(findTiles(town, "tree").length).toBeGreaterThan(0);

    const ids = Object.keys(world.areas);
    expect(ids).toHaveLength(17);
    expect(ids.filter((id) => id.startsWith("house-"))).toHaveLength(14);
    expect(world.areas.home?.name).toBe("Your home");
    expect(world.areas.cave?.name).toBe("The Under");
    expect(interiorsOf(world)).toHaveLength(15);
  });

  it("wires every house door to an enterable interior and an exit", () => {
    const world = generateWorld(12345);
    const town = world.areas.town!;

    for (const [id, interior] of interiorsOf(world)) {
      const exits = entries(interior).filter((entry) => entry.transition.to === "town");
      const entrances = entries(town).filter((entry) => entry.transition.to === id);

      expect(interior.kind).toBe("interior");
      expect(exits.length).toBeGreaterThan(0);
      expect(entrances.length).toBeGreaterThan(0);

      for (const exit of exits) {
        expect(tileAt(interior, exit.from)).toBe("door");
        expect(isWalkable(tileAt(town, exit.transition.arrival))).toBe(true);
        expect(canReach(interior, interior.arrival, exit.from)).toBe(true);
        expect(canReach(town, ROAD, exit.transition.arrival)).toBe(true);
      }

      for (const entrance of entrances) {
        expect(tileAt(town, entrance.from)).toBe("door");
        expect(isWalkable(tileAt(interior, entrance.transition.arrival))).toBe(true);
        expect(canReach(interior, interior.arrival, entrance.transition.arrival)).toBe(true);
        expect(canReach(town, ROAD, entrance.from)).toBe(true);
      }
    }
  });

  it("keeps the portal and the town Reflect site reachable", () => {
    const world = generateWorld(12345);
    const town = world.areas.town!;
    const cave = world.areas.cave!;
    const portal = town.portal!;
    const cavePortal = cave.portal!;

    expect(tileAt(town, portal)).toBe("portal");
    expect(tileAt(cave, cavePortal)).toBe("portal");
    expect(canReach(town, town.arrival, portal)).toBe(true);
    expect(canReach(town, ROAD, portal)).toBe(true);
    expect(canReach(cave, cave.arrival, cavePortal)).toBe(true);
    expect(town.transitions[portal.y * town.width + portal.x]).toEqual({
      to: "cave",
      arrival: cave.arrival,
    });
    expect(cave.transitions[cavePortal.y * cave.width + cavePortal.x]).toEqual({
      to: "town",
      arrival: town.arrival,
    });

    const reflectSites = findTiles(town, "reflect");
    expect(reflectSites.length).toBeGreaterThan(0);
    expect(reflectSites.every((site) => canReach(town, ROAD, site))).toBe(true);
    for (const landmark of findTiles(town, "reflect")) {
      expect(canReachObject(town, ROAD, landmark)).toBe(true);
    }
  });

  it("makes the home's Study, kitchen, bed, mirror, Reflect corner, and yard reachable", () => {
    const world = generateWorld(12345);
    const town = world.areas.town!;
    const home = world.areas.home!;

    for (const tile of [
      "desk",
      "books",
      "notes",
      "mirror",
      "kitchen",
      "bed",
      "reflect",
      "furniture",
      "garage",
    ] as const) {
      const objects = findTiles(home, tile);

      expect(objects.length).toBeGreaterThan(0);
      for (const object of objects) {
        expect(canReachObject(home, home.arrival, object)).toBe(true);
      }
    }

    for (const exit of entries(home).filter((entry) => entry.transition.to === "town")) {
      expect(canReach(home, home.arrival, exit.from)).toBe(true);
      expect(canReach(town, exit.transition.arrival, town.portal!)).toBe(true);
    }
  });

  it("replays a seed and varies the town and interiors for another seed", () => {
    const first = generateWorld(12345);
    const second = generateWorld(12345);
    const other = generateWorld(12346);

    expect(first).toEqual(second);
    expect(first.areas.town!.tiles).not.toEqual(other.areas.town!.tiles);
    expect(first.areas.home!.tiles).not.toEqual(other.areas.home!.tiles);
    expect(first.areas["house-1"]!.tiles).not.toEqual(other.areas["house-1"]!.tiles);
  });

  it("produces stable golden-seed fingerprints", () => {
    expect(fingerprintWorld(generateWorld(12345))).toBe("7053657c");
    expect(fingerprintWorld(generateWorld(7))).toBe("a8331e52");
  });

  it("keeps every generated town connected and navigable across many seeds", () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const world = generateWorld(seed);
      const town = world.areas.town!;

      expect(Object.keys(world.areas)).toHaveLength(17);
      expect(canReach(town, ROAD, town.portal!)).toBe(true);
      expect(findTiles(town, "reflect").some((site) => canReach(town, ROAD, site))).toBe(true);

      for (const [id, interior] of interiorsOf(world)) {
        const entrances = entries(town).filter((entry) => entry.transition.to === id);

        expect(entrances.length).toBeGreaterThan(0);
        for (const entrance of entrances) {
          expect(canReach(town, ROAD, entrance.from)).toBe(true);
          expect(canReach(interior, interior.arrival, entrance.transition.arrival)).toBe(true);
        }

        for (const exit of entries(interior).filter((entry) => entry.transition.to === "town")) {
          expect(canReach(interior, interior.arrival, exit.from)).toBe(true);
        }
      }
    }
  });
});
