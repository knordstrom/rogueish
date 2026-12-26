import { Rng, deriveSeed } from "./rng";
import type { AreaId, AreaKind, Position, Tile } from "./tiles";

export const CAVE_WIDTH = 80;
export const CAVE_HEIGHT = 80;

export interface Transition {
  to: AreaId;
  arrival: Position;
}

export interface AreaMap {
  id: AreaId;
  name: string;
  kind: AreaKind;
  width: number;
  height: number;
  tiles: Tile[];
  arrival: Position;
  portal?: Position;
  fovRadius: number;
  transitions: Record<number, Transition>;
}

export function createAreaMap(
  id: AreaId,
  name: string,
  kind: AreaKind,
  width: number,
  height: number,
  fill: Tile,
  fovRadius: number,
  arrival: Position,
  portal?: Position,
): AreaMap {
  return {
    id,
    name,
    kind,
    width,
    height,
    tiles: Array.from({ length: width * height }, () => fill),
    arrival,
    portal,
    fovRadius,
    transitions: {},
  };
}

export function setTransition(map: AreaMap, from: Position, to: AreaId, arrival: Position): void {
  map.transitions[from.y * map.width + from.x] = { to, arrival };
}

function setTile(map: AreaMap, x: number, y: number, tile: Tile): void {
  map.tiles[y * map.width + x] = tile;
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

export function generateCave(seed: number): AreaMap {
  const rng = new Rng(deriveSeed(seed, "cave"));
  const map = createAreaMap(
    "cave",
    "The Under",
    "cave",
    CAVE_WIDTH,
    CAVE_HEIGHT,
    "wall",
    9,
    { x: 39, y: 40 },
    { x: 40, y: 40 },
  );

  carveRoom(map, 33, 36, 14, 9);
  const mainCenter: Position = { x: 40, y: 40 };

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

  setTile(map, 39, 40, "floor");
  setTile(map, 40, 40, "portal");
  return map;
}
