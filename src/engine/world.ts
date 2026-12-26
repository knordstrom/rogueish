import { Rng, deriveSeed } from "./rng";
import type { AreaId, Position, Tile } from "./tiles";

export const MAP_WIDTH = 80;
export const MAP_HEIGHT = 80;

const YARD_CORRIDOR_Y = 40;
const YARD_START_X = 2;
const YARD_PORTAL_X = 40;
const CAVE_PORTAL: Position = { x: 40, y: 40 };
const CAVE_ARRIVAL: Position = { x: 39, y: 40 };

export interface AreaMap {
  id: AreaId;
  name: string;
  width: number;
  height: number;
  tiles: Tile[];
  arrival: Position;
  portal: Position;
  fovRadius: number;
}

function createTiles(width: number, height: number, tile: Tile): Tile[] {
  return Array.from({ length: width * height }, () => tile);
}

function tileIndex(map: AreaMap, x: number, y: number): number {
  return y * map.width + x;
}

function setTile(map: AreaMap, x: number, y: number, tile: Tile): void {
  map.tiles[tileIndex(map, x, y)] = tile;
}

function getTile(map: AreaMap, x: number, y: number): Tile {
  return map.tiles[tileIndex(map, x, y)]!;
}

function carveRoom(map: AreaMap, x: number, y: number, width: number, height: number): void {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      setTile(map, column, row, "floor");
    }
  }
}

function carveCorridor(map: AreaMap, from: Position, to: Position): void {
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

export function generateYard(seed: number): AreaMap {
  const rng = new Rng(deriveSeed(seed, "yard"));
  const map: AreaMap = {
    id: "yard",
    name: "Backyard",
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    tiles: createTiles(MAP_WIDTH, MAP_HEIGHT, "grass"),
    arrival: { x: YARD_START_X, y: YARD_CORRIDOR_Y },
    portal: { x: YARD_PORTAL_X, y: YARD_CORRIDOR_Y },
    fovRadius: 10,
  };

  for (let x = 0; x < map.width; x += 1) {
    setTile(map, x, 0, "fence");
    setTile(map, x, map.height - 1, "fence");
  }

  for (let y = 0; y < map.height; y += 1) {
    setTile(map, 0, y, "fence");
    setTile(map, map.width - 1, y, "fence");
  }

  const houseWidth = 12;
  const houseHeight = 8;
  const houseX = 6 + rng.nextInt(30);
  const houseY = 4 + rng.nextInt(14);

  for (let y = houseY; y < houseY + houseHeight; y += 1) {
    for (let x = houseX; x < houseX + houseWidth; x += 1) {
      setTile(map, x, y, "house");
    }
  }

  for (let attempt = 0; attempt < 260; attempt += 1) {
    const x = 1 + rng.nextInt(map.width - 2);
    const y = 1 + rng.nextInt(map.height - 2);
    const tile: Tile = rng.nextInt(2) === 0 ? "tree" : "fence";

    if (getTile(map, x, y) === "grass") {
      setTile(map, x, y, tile);
    }
  }

  for (let x = YARD_START_X; x <= YARD_PORTAL_X; x += 1) {
    setTile(map, x, YARD_CORRIDOR_Y, "path");
  }

  setTile(map, YARD_PORTAL_X, YARD_CORRIDOR_Y, "portal");
  return map;
}

export function generateCave(seed: number): AreaMap {
  const rng = new Rng(deriveSeed(seed, "cave"));
  const map: AreaMap = {
    id: "cave",
    name: "The Under",
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    tiles: createTiles(MAP_WIDTH, MAP_HEIGHT, "wall"),
    arrival: CAVE_ARRIVAL,
    portal: CAVE_PORTAL,
    fovRadius: 9,
  };

  carveRoom(map, 33, 36, 14, 9);
  const mainCenter: Position = { x: CAVE_PORTAL.x, y: CAVE_PORTAL.y };

  for (let roomIndex = 0; roomIndex < 3; roomIndex += 1) {
    const roomWidth = 5 + rng.nextInt(5);
    const roomHeight = 4 + rng.nextInt(4);
    const roomX = 4 + rng.nextInt(map.width - roomWidth - 7);
    const roomY = 4 + rng.nextInt(map.height - roomHeight - 7);

    carveRoom(map, roomX, roomY, roomWidth, roomHeight);
    carveCorridor(map, mainCenter, {
      x: roomX + Math.floor(roomWidth / 2),
      y: roomY + Math.floor(roomHeight / 2),
    });
  }

  setTile(map, CAVE_ARRIVAL.x, CAVE_ARRIVAL.y, "floor");
  setTile(map, CAVE_PORTAL.x, CAVE_PORTAL.y, "portal");
  return map;
}
