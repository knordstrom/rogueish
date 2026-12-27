import type { Tile } from "../engine/tiles";

/**
 * Every map cell gets a deliberate color. Glyphs and labels still carry all
 * meaning; color is a second, redundant cue and never the only one.
 */
export const TILE_COLORS: Record<Tile, string> = {
  grass: "#5fb85f",
  road: "#8a8f96",
  sidewalk: "#b1b6bc",
  path: "#b8a98a",
  fence: "#b38356",
  tree: "#2f8f4b",
  house: "#d08a55",
  door: "#e0a64a",
  portal: "#b388ff",
  stairsUp: "#b7c7d9",
  stairsDown: "#8fa2b8",
  shaft: "#6d7d90",
  floor: "#b6b0a4",
  wall: "#8f98a6",
  bed: "#d287a2",
  kitchen: "#e5a552",
  desk: "#c19164",
  books: "#d7914a",
  notes: "#e7d58b",
  mirror: "#8fd5ea",
  reflect: "#c3b1ff",
  furniture: "#aa7b52",
  garage: "#a5988b",
  water: "#4fa8e8",
  lantern: "#ffd166",
  nest: "#b57b4f",
  resonator: "#7de3ff",
  campfire: "#ff8a3d",
  ledge: "#cfa878",
  rubble: "#9a9a9a",
  forceDoor: "#f0c36a",
  forge: "#e07a3f",
  oreVein: "#c2a46b",
  herbPatch: "#7fbf7a",
  alchemyBench: "#b78de0",
  fletchingBench: "#d4a56a",
  caveLab: "#9c7bd6",
  workbench: "#c58d55",
  poweredWorkbench: "#6ab0e6",
  enchantingBench: "#c17bd9",
  leySite: "#7bdcf0",
};

/** Brown skin-tone palette used for the player and, in I9, townspeople. */
export const PERSON_COLORS = [
  "#f1c27d",
  "#e0ac69",
  "#d19a66",
  "#c68642",
  "#b37b45",
  "#bd8a5a",
] as const;

export const ITEM_COLOR = "#f5b83d";
export const VOID_COLOR = "#070c11";
export const MONSTER_FALLBACK_COLOR = "#ef7b7b";
export const INACTIVE_PORTAL_COLOR = "#8f86a3";

/** Stable, name-derived skin tone so a person keeps the same color across saves. */
export function personColor(name: string): string {
  let hash = 0;

  for (const character of name.trim()) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }

  return PERSON_COLORS[hash % PERSON_COLORS.length]!;
}
