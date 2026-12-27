import { Rng, deriveSeed } from "./rng";
import { createAreaMap, setTransition } from "./world";
import type { AreaId, Position, Tile } from "./tiles";

export const CAVE_WIDTH = 80;
export const CAVE_HEIGHT = 80;

export type SpecialSite = "settlement" | "shrine" | "lake" | "nest" | "resonator";

export type CaveBand = "The Shallows" | "The Lantern Deeps" | "The Drowned Galleries" | "The Root";

export type CaveEdgeTile = "portal" | "stairsUp" | "stairsDown" | "shaft";

export interface CaveEdge {
  from: Position;
  to: AreaId;
  arrival: Position;
  tile: CaveEdgeTile;
}

export interface CaveLevelSpec {
  id: AreaId;
  name: string;
  depth: number;
  band: CaveBand;
  site: SpecialSite | null;
  role: "main" | "site";
  seed: number;
  arrival: Position;
  edges: CaveEdge[];
}

export interface CavePlan {
  entry: AreaId;
  mainCount: number;
  levels: Record<AreaId, CaveLevelSpec>;
}

const MAIN_NAMES = [
  "The Shallows",
  "Waterlogged Steps",
  "The Lantern Deeps",
  "Old Vein Gallery",
  "The Drowned Galleries",
  "The Rooted Deep",
];

const SITE_NAMES: Record<SpecialSite, string> = {
  settlement: "Emberfall",
  shrine: "The Still Shrine",
  lake: "The Sunken Mirror",
  nest: "The Hollow Nest",
  resonator: "The Resonator",
};

const SITE_DEPTHS: Record<SpecialSite, number> = {
  settlement: 2,
  shrine: 4,
  lake: 6,
  nest: 8,
  resonator: 9,
};

const SITE_SLOTS: Record<SpecialSite, Position> = {
  settlement: { x: CAVE_WIDTH - 7, y: 6 },
  shrine: { x: 6, y: CAVE_HEIGHT - 7 },
  lake: { x: Math.floor(CAVE_WIDTH / 2), y: 6 },
  nest: { x: Math.floor(CAVE_WIDTH / 2), y: CAVE_HEIGHT - 7 },
  resonator: { x: Math.floor(CAVE_WIDTH / 2), y: Math.floor(CAVE_HEIGHT / 2) },
};

const UP: Position = { x: 6, y: 6 };
const DOWN: Position = { x: CAVE_WIDTH - 7, y: CAVE_HEIGHT - 7 };
const MAIN_ENTRY_ARRIVAL: Position = { x: 7, y: 6 };
const SHAFT_A: Position = { x: CAVE_WIDTH - 7, y: Math.floor(CAVE_HEIGHT / 2) };
const SHAFT_B: Position = { x: 6, y: Math.floor(CAVE_HEIGHT / 2) };

function bandForDepth(depth: number): CaveBand {
  const index = Math.min(3, Math.floor((depth - 1) / 2));
  return (["The Shallows", "The Lantern Deeps", "The Drowned Galleries", "The Root"] as const)[
    index
  ]!;
}

function addEdge(
  spec: CaveLevelSpec,
  from: Position,
  to: AreaId,
  arrival: Position,
  tile: CaveEdgeTile,
): void {
  spec.edges.push({ from, to, arrival, tile });
}

export function generateCavePlan(seed: number, townArrival: Position): CavePlan {
  const normalizedSeed = seed >>> 0;
  const rng = new Rng(deriveSeed(normalizedSeed, "cave-plan"));
  const mainCount = 6;
  const siteParents: Record<SpecialSite, number> = {
    settlement: 1 + rng.nextInt(2),
    shrine: 3 + rng.nextInt(2),
    lake: 5 + rng.nextInt(mainCount - 4),
    nest: mainCount - 1 + rng.nextInt(2),
    resonator: mainCount,
  };
  const levels: Record<AreaId, CaveLevelSpec> = {};

  for (let index = 1; index <= mainCount; index += 1) {
    const id = `cave-${index}`;
    levels[id] = {
      id,
      name: MAIN_NAMES[index - 1]!,
      depth: index,
      band: bandForDepth(index),
      site: null,
      role: "main",
      seed: deriveSeed(normalizedSeed, `cave:${id}`),
      arrival: index === 1 ? MAIN_ENTRY_ARRIVAL : UP,
      edges: [],
    };
  }

  for (const site of ["settlement", "shrine", "lake", "nest", "resonator"] as const) {
    const id = `cave-${site}`;
    const depth = SITE_DEPTHS[site];
    levels[id] = {
      id,
      name: SITE_NAMES[site],
      depth,
      band: bandForDepth(depth),
      site,
      role: "site",
      seed: deriveSeed(normalizedSeed, `cave:${id}`),
      arrival: UP,
      edges: [],
    };
  }

  addEdge(levels["cave-1"]!, { x: 6, y: 6 }, "town", townArrival, "portal");

  for (let index = 1; index < mainCount; index += 1) {
    const upperId = `cave-${index}`;
    const lowerId = `cave-${index + 1}`;
    addEdge(levels[upperId]!, DOWN, lowerId, UP, "stairsDown");
    addEdge(levels[lowerId]!, UP, upperId, DOWN, "stairsUp");
  }

  for (const site of ["settlement", "shrine", "lake", "nest", "resonator"] as const) {
    const siteId = `cave-${site}`;
    const parentId = `cave-${siteParents[site]}`;
    const parent = levels[parentId]!;
    const siteLevel = levels[siteId]!;
    const slot = SITE_SLOTS[site];

    addEdge(parent, slot, siteId, siteLevel.arrival, "stairsDown");
    addEdge(siteLevel, UP, parentId, slot, "stairsUp");
  }

  addEdge(levels["cave-2"]!, SHAFT_A, "cave-4", UP, "shaft");
  addEdge(levels["cave-3"]!, SHAFT_B, "cave-5", UP, "shaft");

  return { entry: "cave-1", mainCount, levels };
}

function setTile(map: ReturnType<typeof createAreaMap>, x: number, y: number, tile: Tile): void {
  map.tiles[y * map.width + x] = tile;
}

function carveRoom(
  map: ReturnType<typeof createAreaMap>,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      setTile(map, column, row, "floor");
    }
  }
}

function carveCorridor(map: ReturnType<typeof createAreaMap>, from: Position, to: Position): void {
  const startX = Math.min(from.x, to.x);
  const endX = Math.max(from.x, to.x);

  for (let x = startX; x <= endX; x += 1) {
    setTile(map, x, from.y, "floor");
  }

  const startY = Math.min(from.y, to.y);
  const endY = Math.max(from.y, to.y);

  for (let y = startY; y <= endY; y += 1) {
    setTile(map, to.x, y, "floor");
  }
}

function carveClearing(map: ReturnType<typeof createAreaMap>, position: Position): void {
  carveRoom(map, position.x - 1, position.y - 1, 3, 3);
}

function positionKey(position: Position): string {
  return `${position.x},${position.y}`;
}

interface SiteBase {
  connection: Position;
}

function carveSiteBase(map: ReturnType<typeof createAreaMap>, site: SpecialSite): SiteBase {
  if (site === "settlement") {
    carveRoom(map, 24, 24, 24, 18);
    return { connection: { x: 36, y: 33 } };
  }

  if (site === "shrine") {
    carveRoom(map, 48, 48, 16, 14);
    return { connection: { x: 56, y: 55 } };
  }

  if (site === "resonator") {
    carveRoom(map, 28, 28, 24, 20);
    return { connection: { x: 40, y: 37 } };
  }

  if (site === "lake") {
    carveRoom(map, 40, 16, 28, 22);

    for (let y = 16; y < 38; y += 1) {
      for (let x = 48; x < 68; x += 1) {
        setTile(map, x, y, "water");
      }
    }

    return { connection: { x: 43, y: 27 } };
  }

  carveRoom(map, 38, 44, 22, 18);
  return { connection: { x: 41, y: 53 } };
}

function placeSiteDetails(map: ReturnType<typeof createAreaMap>, site: SpecialSite): void {
  if (site === "settlement") {
    setTile(map, 26, 26, "lantern");
    setTile(map, 45, 26, "lantern");
    setTile(map, 29, 30, "furniture");
    setTile(map, 31, 30, "furniture");
    setTile(map, 38, 36, "rubble");
    setTile(map, 43, 30, "kitchen");
    setTile(map, 43, 38, "bed");
    setTile(map, 41, 38, "campfire");
    setTile(map, 39, 31, "forge");
    setTile(map, 31, 27, "herbPatch");
    setTile(map, 45, 35, "oreVein");
    setTile(map, 35, 34, "caveLab");
    setTile(map, 36, 32, "workbench");
    setTile(map, 40, 34, "leySite");
    setTile(map, 41, 34, "poweredWorkbench");
    setTile(map, 26, 37, "desk");
    setTile(map, 27, 37, "books");
    setTile(map, 26, 38, "notes");
    setTile(map, 45, 38, "reflect");
    return;
  }

  if (site === "shrine") {
    setTile(map, 52, 50, "mirror");
    setTile(map, 55, 50, "lantern");
    setTile(map, 60, 50, "lantern");
    setTile(map, 54, 57, "furniture");
    setTile(map, 60, 58, "reflect");
    return;
  }

  if (site === "resonator") {
    setTile(map, 40, 38, "resonator");
    setTile(map, 36, 30, "lantern");
    setTile(map, 44, 30, "lantern");
    setTile(map, 36, 44, "lantern");
    setTile(map, 44, 44, "lantern");
    setTile(map, 37, 35, "notes");
    setTile(map, 38, 35, "books");
    return;
  }

  if (site === "lake") {
    setTile(map, 42, 23, "desk");
    setTile(map, 43, 23, "books");
    setTile(map, 42, 24, "notes");
    setTile(map, 44, 25, "lantern");
    return;
  }

  setTile(map, 52, 52, "nest");
  setTile(map, 53, 52, "nest");
  setTile(map, 52, 53, "nest");
  setTile(map, 53, 53, "nest");
  setTile(map, 42, 50, "desk");
  setTile(map, 43, 50, "books");
  setTile(map, 42, 51, "notes");
}

export function generateCaveLevel(spec: CaveLevelSpec) {
  const map = createAreaMap(
    spec.id,
    spec.name,
    "cave",
    CAVE_WIDTH,
    CAVE_HEIGHT,
    "wall",
    9,
    spec.arrival,
  );
  const rng = new Rng(spec.seed);
  const features: Position[] = [];
  const seen = new Set<string>();
  const addFeature = (position: Position) => {
    const key = positionKey(position);

    if (!seen.has(key)) {
      seen.add(key);
      features.push(position);
      carveClearing(map, position);
    }
  };

  addFeature(spec.arrival);

  for (const edge of spec.edges) {
    addFeature(edge.from);
  }

  if (spec.site) {
    const site = carveSiteBase(map, spec.site);
    addFeature(site.connection);
  } else {
    const roomCount = 4 + rng.nextInt(4);

    for (let roomIndex = 0; roomIndex < roomCount; roomIndex += 1) {
      const width = 5 + rng.nextInt(5);
      const height = 4 + rng.nextInt(4);
      const x = 2 + rng.nextInt(map.width - width - 4);
      const y = 2 + rng.nextInt(map.height - height - 4);
      const center = { x: x + Math.floor(width / 2), y: y + Math.floor(height / 2) };

      carveRoom(map, x, y, width, height);
      addFeature(center);
    }
  }

  for (const feature of features) {
    carveCorridor(map, spec.arrival, feature);
  }

  if (spec.site) {
    placeSiteDetails(map, spec.site);
  }

  for (const edge of spec.edges) {
    setTile(map, edge.from.x, edge.from.y, edge.tile);
    setTransition(map, edge.from, edge.to, edge.arrival);

    if (edge.tile === "portal") {
      map.portal = edge.from;
    }
  }

  return map;
}
