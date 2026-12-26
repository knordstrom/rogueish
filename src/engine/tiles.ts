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
  | "stairsUp"
  | "stairsDown"
  | "shaft"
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
  | "garage"
  | "water"
  | "lantern"
  | "nest"
  | "campfire";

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
  portal: "O",
  stairsUp: "<",
  stairsDown: ">",
  shaft: "v",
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
  water: "~",
  lantern: "L",
  nest: "N",
  campfire: "*",
};

const WALKABLE = new Set<Tile>([
  "grass",
  "road",
  "sidewalk",
  "path",
  "door",
  "portal",
  "stairsUp",
  "stairsDown",
  "shaft",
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
  "water",
  "lantern",
  "nest",
]);

export function isWalkable(tile: Tile): boolean {
  return WALKABLE.has(tile);
}

export function isOpaque(tile: Tile): boolean {
  return OPAQUE.has(tile);
}

export function tileGlyph(tile: Tile): string {
  return GLYPHS[tile];
}

export function isTile(value: unknown): value is Tile {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(GLYPHS, value);
}
