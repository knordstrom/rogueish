import type { XpTier } from "./advancement";
import { Rng, deriveSeed } from "../engine/rng";
import { computeFov } from "../engine/fov";
import { isWalkable } from "../engine/tiles";
import type { AreaMap } from "../engine/world";
import type { Position } from "../engine/tiles";

export type MonsterMode = "wander" | "chase" | "attack" | "flee";

export interface MonsterDefinition {
  id: string;
  name: string;
  glyph: string;
  color: string;
  maxHp: number;
  attackBonus: number;
  defense: number;
  damageMin: number;
  damageMax: number;
  xpTier: XpTier;
}

export const MONSTERS = {
  cave_rat: {
    id: "cave_rat",
    name: "Cave rat",
    glyph: "r",
    color: "#b07a5a",
    maxHp: 6,
    attackBonus: 0,
    defense: 8,
    damageMin: 1,
    damageMax: 2,
    xpTier: "vermin",
  },
  cave_bat: {
    id: "cave_bat",
    name: "Cave bat",
    glyph: "b",
    color: "#9b8cff",
    maxHp: 5,
    attackBonus: 1,
    defense: 9,
    damageMin: 1,
    damageMax: 2,
    xpTier: "vermin",
  },
  cave_lizard: {
    id: "cave_lizard",
    name: "Cave lizard",
    glyph: "l",
    color: "#58b56b",
    maxHp: 7,
    attackBonus: 1,
    defense: 9,
    damageMin: 1,
    damageMax: 3,
    xpTier: "beast",
  },
  goblin_scavenger: {
    id: "goblin_scavenger",
    name: "Goblin scavenger",
    glyph: "g",
    color: "#a7c957",
    maxHp: 8,
    attackBonus: 1,
    defense: 9,
    damageMin: 2,
    damageMax: 3,
    xpTier: "beast",
  },
  bone_walker: {
    id: "bone_walker",
    name: "Bone walker",
    glyph: "B",
    color: "#e7dfc6",
    maxHp: 10,
    attackBonus: 1,
    defense: 10,
    damageMin: 2,
    damageMax: 3,
    xpTier: "brute",
  },
  stone_brute: {
    id: "stone_brute",
    name: "Stone brute",
    glyph: "S",
    color: "#8b95a3",
    maxHp: 14,
    attackBonus: 1,
    defense: 11,
    damageMin: 2,
    damageMax: 4,
    xpTier: "brute",
  },
  resonator_shade: {
    id: "resonator_shade",
    name: "Resonator shade",
    glyph: "R",
    color: "#77d9e8",
    maxHp: 18,
    attackBonus: 2,
    defense: 12,
    damageMin: 3,
    damageMax: 5,
    xpTier: "horror",
  },
  deep_horror: {
    id: "deep_horror",
    name: "Deep horror",
    glyph: "H",
    color: "#d96bb0",
    maxHp: 14,
    attackBonus: 1,
    defense: 11,
    damageMin: 2,
    damageMax: 4,
    xpTier: "horror",
  },
} as const satisfies Record<string, MonsterDefinition>;

export type MonsterId = keyof typeof MONSTERS;

export function getMonsterDefinition(id: string): MonsterDefinition | undefined {
  return Object.hasOwn(MONSTERS, id)
    ? (MONSTERS as Record<string, MonsterDefinition>)[id]
    : undefined;
}

interface SpawnEntry {
  species: MonsterId;
  weight: number;
}

interface SpawnBand {
  minDepth: number;
  maxDepth: number;
  count: number;
  entries: readonly SpawnEntry[];
}

const SPAWN_BANDS: readonly SpawnBand[] = [
  {
    minDepth: 1,
    maxDepth: 2,
    count: 2,
    entries: [
      { species: "cave_rat", weight: 3 },
      { species: "cave_bat", weight: 2 },
    ],
  },
  {
    minDepth: 3,
    maxDepth: 4,
    count: 2,
    entries: [
      { species: "cave_bat", weight: 2 },
      { species: "cave_lizard", weight: 2 },
      { species: "goblin_scavenger", weight: 2 },
    ],
  },
  {
    minDepth: 5,
    maxDepth: 6,
    count: 2,
    entries: [
      { species: "cave_lizard", weight: 1 },
      { species: "goblin_scavenger", weight: 1 },
      { species: "bone_walker", weight: 2 },
      { species: "stone_brute", weight: 1 },
    ],
  },
  {
    minDepth: 7,
    maxDepth: 8,
    count: 2,
    entries: [
      { species: "bone_walker", weight: 1 },
      { species: "stone_brute", weight: 2 },
      { species: "deep_horror", weight: 2 },
      { species: "resonator_shade", weight: 1 },
    ],
  },
];

export function spawnBandForDepth(depth: number): SpawnBand {
  return (
    SPAWN_BANDS.find((band) => depth >= band.minDepth && depth <= band.maxDepth) ??
    SPAWN_BANDS[SPAWN_BANDS.length - 1]!
  );
}

function chooseSpecies(entries: readonly SpawnEntry[], rng: Rng): MonsterId {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng.nextInt(total);

  for (const entry of entries) {
    if (roll < entry.weight) {
      return entry.species;
    }

    roll -= entry.weight;
  }

  return entries[entries.length - 1]!.species;
}

export interface SpawnedMonster {
  id: string;
  species: MonsterId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  mode: MonsterMode;
}

function distanceFromArrival(position: Position, arrival: Position): number {
  return Math.max(Math.abs(position.x - arrival.x), Math.abs(position.y - arrival.y));
}

function candidates(map: AreaMap, minimumDistance: number): Position[] {
  const positions: Position[] = [];

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const index = y * map.width + x;
      const tile = map.tiles[index]!;

      if (
        !isWalkable(tile) ||
        map.transitions[index] ||
        (x === map.arrival.x && y === map.arrival.y) ||
        distanceFromArrival({ x, y }, map.arrival) < minimumDistance
      ) {
        continue;
      }

      positions.push({ x, y });
    }
  }

  return positions;
}

/**
 * Spawns the current depth's hostiles on walkable tiles away from the arrival
 * and transition tiles. Monsters never spawn in the safe settlement.
 */
export function spawnMonsters(
  map: AreaMap,
  seed: number,
  areaId: string,
  depth: number,
  site: string | null,
): SpawnedMonster[] {
  if (map.kind !== "cave" || site === "settlement") {
    return [];
  }

  const band = spawnBandForDepth(depth);
  const rng = new Rng(deriveSeed(seed >>> 0, `monsters:${areaId}`));
  let positions = candidates(map, 6);

  if (positions.length < band.count) {
    positions = candidates(map, 2);
  }

  for (let index = positions.length - 1; index > 0; index -= 1) {
    const swapIndex = rng.nextInt(index + 1);
    const temporary = positions[index]!;
    positions[index] = positions[swapIndex]!;
    positions[swapIndex] = temporary;
  }

  if (depth === 1 && positions.length > 0) {
    const revealed = computeFov(map, map.arrival, 8);
    const visibleIndex = positions.findIndex(
      (position) => revealed[position.y * map.width + position.x] === true,
    );

    if (visibleIndex > 0) {
      const revealedPosition = positions[visibleIndex]!;
      positions[visibleIndex] = positions[0]!;
      positions[0] = revealedPosition;
    }
  }

  const monsters: SpawnedMonster[] = [];

  for (let index = 0; index < band.count && index < positions.length; index += 1) {
    const position = positions[index]!;
    const species = chooseSpecies(band.entries, rng);
    const definition = MONSTERS[species];

    monsters.push({
      id: `m-${areaId}-${index}`,
      species,
      x: position.x,
      y: position.y,
      hp: definition.maxHp,
      maxHp: definition.maxHp,
      mode: "wander",
    });
  }

  return monsters;
}
