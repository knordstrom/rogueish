export type AreaId = "yard" | "cave";

export type Tile = "grass" | "path" | "fence" | "tree" | "house" | "portal" | "floor" | "wall";

export interface Position {
  x: number;
  y: number;
}

const GLYPHS: Record<Tile, string> = {
  grass: ",",
  path: ".",
  fence: "#",
  tree: "T",
  house: "H",
  portal: ">",
  floor: ".",
  wall: "#",
};

const WALKABLE = new Set<Tile>(["grass", "path", "portal", "floor"]);
const OPAQUE = new Set<Tile>(["fence", "tree", "house", "wall"]);

export function isWalkable(tile: Tile): boolean {
  return WALKABLE.has(tile);
}

export function isOpaque(tile: Tile): boolean {
  return OPAQUE.has(tile);
}

export function tileGlyph(tile: Tile, areaId: AreaId): string {
  if (tile === "portal") {
    return areaId === "yard" ? ">" : "<";
  }

  return GLYPHS[tile];
}
