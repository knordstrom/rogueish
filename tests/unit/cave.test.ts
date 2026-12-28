import { describe, expect, it } from "vitest";
import {
  CAVE_HEIGHT,
  CAVE_WIDTH,
  generateCaveLevel,
  generateCavePlan,
} from "../../src/engine/cave";
import type { CaveLevelSpec, CavePlan, SpecialSite } from "../../src/engine/cave";
import { isWalkable } from "../../src/engine/tiles";
import type { AreaMap } from "../../src/engine/world";
import type { Position, Tile } from "../../src/engine/tiles";
import {
  CAVE_NETWORK_CI_LIMIT_MS,
  formatSummary,
  measureMs,
  summarizeTimings,
} from "./performanceBudgets";

const TOWN_ARRIVAL: Position = { x: 24, y: 48 };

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

function allWalkableReachable(map: AreaMap): boolean {
  const start = map.arrival.y * map.width + map.arrival.x;
  const queue = [start];
  const seen = new Set<number>([start]);

  while (queue.length > 0) {
    const current = queue.shift()!;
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

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      if (isWalkable(map.tiles[y * map.width + x]!) && !seen.has(y * map.width + x)) {
        return false;
      }
    }
  }

  return true;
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

function canReachObject(map: AreaMap, target: Position): boolean {
  if (isWalkable(map.tiles[target.y * map.width + target.x]!)) {
    return canReach(map, map.arrival, target);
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
      isWalkable(map.tiles[neighbor.y * map.width + neighbor.x]!) &&
      canReach(map, map.arrival, neighbor)
    );
  });
}

function siteSpec(plan: CavePlan, site: SpecialSite): CaveLevelSpec {
  return Object.values(plan.levels).find((level) => level.site === site)!;
}

function mainChainCount(plan: CavePlan): number {
  return Object.values(plan.levels).filter((level) => level.role === "main").length;
}

function topologySignature(plan: CavePlan): string {
  return Object.values(plan.levels)
    .map(
      (level) =>
        `${level.id}:${level.edges
          .map((edge) => `${edge.from.x},${edge.from.y}>${edge.to}:${edge.tile}`)
          .join("|")}`,
    )
    .join(";");
}

describe("cave network", () => {
  it("builds a graph across four depth bands with all four special sites", () => {
    const plan = generateCavePlan(12345, TOWN_ARRIVAL);
    const levels = Object.values(plan.levels);
    const sites = levels.filter((level) => level.role === "site");
    const mains = levels.filter((level) => level.role === "main");

    expect(plan.entry).toBe("cave-1");
    expect(plan.mainCount).toBe(6);
    expect(mains).toHaveLength(plan.mainCount);
    expect(sites).toHaveLength(5);
    expect(levels).toHaveLength(plan.mainCount + 5);
    expect(new Set(levels.map((level) => level.band)).size).toBe(4);
    expect(levels.find((level) => level.id === "cave-1")?.arrival).toEqual({ x: 7, y: 6 });

    expect(siteSpec(plan, "settlement").depth).toBe(2);
    expect(siteSpec(plan, "shrine").depth).toBe(4);
    expect(siteSpec(plan, "lake").depth).toBe(6);
    expect(siteSpec(plan, "nest").depth).toBe(8);
    expect(siteSpec(plan, "resonator").depth).toBe(9);
    expect(siteSpec(plan, "settlement").name).toBe("Emberfall");
    expect(siteSpec(plan, "nest").band).toBe("The Root");

    for (let index = 1; index < plan.mainCount; index += 1) {
      const upper = plan.levels[`cave-${index}`]!;
      const lower = plan.levels[`cave-${index + 1}`]!;

      expect(upper.edges.some((edge) => edge.to === lower.id && edge.tile === "stairsDown")).toBe(
        true,
      );
      expect(lower.edges.some((edge) => edge.to === upper.id && edge.tile === "stairsUp")).toBe(
        true,
      );
    }

    expect(
      plan.levels["cave-1"]!.edges.some(
        (edge) => edge.to === "town" && edge.arrival.x === TOWN_ARRIVAL.x,
      ),
    ).toBe(true);

    for (const site of sites) {
      const parent = site.edges.find((edge) => edge.tile === "stairsUp")!.to;
      expect(plan.levels[parent]!.edges.some((edge) => edge.to === site.id)).toBe(true);
    }
  });

  it("includes one-way shafts and a complete descent path of at least five levels", () => {
    const plan = generateCavePlan(12345, TOWN_ARRIVAL);
    const shafts = Object.values(plan.levels).flatMap((level) =>
      level.edges.filter((edge) => edge.tile === "shaft").map((edge) => ({ level, edge })),
    );

    expect(shafts).toHaveLength(2);
    for (const { level, edge } of shafts) {
      expect(plan.levels[edge.to]!.depth).toBeGreaterThan(level.depth);
      expect(
        plan.levels[edge.to]!.edges.some(
          (reverse) => reverse.to === level.id && reverse.tile === "shaft",
        ),
      ).toBe(false);
    }

    expect(mainChainCount(plan)).toBe(6);
    const deepestMain = `cave-${plan.mainCount}`;
    expect(plan.levels[deepestMain]!.depth).toBeGreaterThanOrEqual(5);
  });

  it("replays the plan for a seed and produces a different network for another seed", () => {
    const first = generateCavePlan(12345, TOWN_ARRIVAL);
    const second = generateCavePlan(12345, TOWN_ARRIVAL);
    const other = generateCavePlan(54321, TOWN_ARRIVAL);

    expect(first).toEqual(second);
    expect(first).not.toEqual(other);
    expect(topologySignature(first)).not.toBe(topologySignature(other));
    expect(generateCaveLevel(first.levels["cave-1"]!).tiles).not.toEqual(
      generateCaveLevel(other.levels["cave-1"]!).tiles,
    );
  });

  it("varies the cave topology across seeds", () => {
    const signatures = new Set<string>();

    for (let seed = 0; seed < 40; seed += 1) {
      signatures.add(topologySignature(generateCavePlan(seed, TOWN_ARRIVAL)));
    }

    expect(signatures.size).toBeGreaterThan(1);
  });
});

describe("cave level generation", () => {
  it("generates every level with reachable floors and matching transitions", () => {
    const plan = generateCavePlan(12345, TOWN_ARRIVAL);

    for (const spec of Object.values(plan.levels)) {
      const map = generateCaveLevel(spec);

      expect(map.kind).toBe("cave");
      expect(map.width).toBe(CAVE_WIDTH);
      expect(map.height).toBe(CAVE_HEIGHT);
      expect(map.arrival).toEqual(spec.arrival);
      expect(allWalkableReachable(map)).toBe(true);

      for (const edge of spec.edges) {
        const index = edge.from.y * map.width + edge.from.x;

        expect(map.tiles[index]).toBe(edge.tile);
        expect(map.transitions[index]).toEqual({ to: edge.to, arrival: edge.arrival });
      }
    }
  });

  it("places reachable Reflect and Study objects in the special sites", () => {
    const plan = generateCavePlan(12345, TOWN_ARRIVAL);
    const expectedStudy = {
      settlement: ["desk", "books", "notes"],
      shrine: ["reflect", "mirror"],
      lake: ["desk", "books", "notes"],
      nest: ["desk", "books", "notes"],
      resonator: ["notes", "books", "resonator"],
    } as const;

    for (const site of Object.keys(expectedStudy) as SpecialSite[]) {
      const map = generateCaveLevel(siteSpec(plan, site));

      for (const tile of expectedStudy[site]) {
        const objects = findTiles(map, tile);

        expect(objects.length).toBeGreaterThan(0);
        for (const object of objects) {
          expect(canReachObject(map, object)).toBe(true);
        }
      }
    }

    expect(
      findTiles(generateCaveLevel(siteSpec(plan, "shrine")), "reflect").length,
    ).toBeGreaterThan(0);
    expect(
      findTiles(generateCaveLevel(siteSpec(plan, "settlement")), "reflect").length,
    ).toBeGreaterThan(0);
  });

  it("keeps every generated level connected across many seeds", () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const plan = generateCavePlan(seed, TOWN_ARRIVAL);

      expect(plan.mainCount).toBe(6);
      expect(new Set(Object.values(plan.levels).map((level) => level.band)).size).toBe(4);

      for (const spec of Object.values(plan.levels)) {
        const map = generateCaveLevel(spec);
        expect(allWalkableReachable(map)).toBe(true);
      }
    }
  });

  it("generates the whole network within the timing budget", () => {
    const samples = [12345, 54321, 98765].map((seed) =>
      measureMs(() => {
        const plan = generateCavePlan(seed, TOWN_ARRIVAL);

        for (const spec of Object.values(plan.levels)) {
          generateCaveLevel(spec);
        }
      }),
    );
    const summary = summarizeTimings(samples);

    console.info(formatSummary("full cave network generation", summary));
    expect(summary.medianMs).toBeLessThan(CAVE_NETWORK_CI_LIMIT_MS);
    expect(summary.p95Ms).toBeLessThan(CAVE_NETWORK_CI_LIMIT_MS);
  });
});
