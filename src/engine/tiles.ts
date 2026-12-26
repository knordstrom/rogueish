export type AreaId = string;

export type AreaKind = "town" | "interior" | "cave";

export type Tile =
  | "grass"
  | "road"
  | "sidewalk"
  | "path"
  | "fence"
  | "tree"
  | "house"
  | "door"
  | "portal"
  | "floor"
  | "wall"
  | "bed"
  | "kitchen"
  | "desk"
  | "books"
  | "notes"
  | "mirror"
  | "reflect"
  | "furniture"
  | "garage";

export interface Position {
  x: number;
  y: number;
}

const GLYPHS: Record<Tile, string> = {
  grass: ",",
  road: ":",
  sidewalk: ".",
  path: ".",
  fence: "#",
  tree: "T",
  house: "H",
  door: "+",
  portal: ">",
  floor: ".",
  wall: "#",
  bed: "=",
  kitchen: "K",
  desk: "D",
  books: "b",
  notes: "n",
  mirror: "m",
  reflect: "R",
  furniture: "f",
  garage: "G",
};

const WALKABLE = new Set<Tile>([
  "grass",
  "road",
  "sidewalk",
  "path",
  "door",
  "portal",
  "floor",
  "reflect",
  "garage",
]);

const OPAQUE = new Set<Tile>([
  "fence",
  "tree",
  "house",
  "wall",
  "bed",
  "kitchen",
  "desk",
  "books",
  "notes",
  "mirror",
  "furniture",
]);

export function isWalkable(tile: Tile): boolean {
  return WALKABLE.has(tile);
}

export function isOpaque(tile: Tile): boolean {
  return OPAQUE.has(tile);
}

export function tileGlyph(tile: Tile, areaKind: AreaKind): string {
  if (tile === "portal") {
    return areaKind === "cave" ? "<" : ">";
  }

  return GLYPHS[tile];
}
