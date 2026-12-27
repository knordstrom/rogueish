import type { AreaKind, Tile } from "../engine/tiles";

export const TILE_NAMES: Record<Tile, string> = {
  grass: "Grass",
  road: "Road",
  sidewalk: "Sidewalk",
  path: "Path",
  fence: "Fence",
  tree: "Tree",
  house: "House",
  door: "Door",
  portal: "Portal",
  stairsUp: "Stairs up",
  stairsDown: "Stairs down",
  shaft: "Shaft",
  floor: "Floor",
  wall: "Wall",
  bed: "Bed",
  kitchen: "Kitchen",
  desk: "Desk",
  books: "Books",
  notes: "Notes",
  mirror: "Mirror",
  reflect: "Reflect site",
  furniture: "Furniture",
  garage: "Garage",
  water: "Water",
  lantern: "Lantern",
  nest: "Nest",
  resonator: "Resonator",
  campfire: "Campfire",
  ledge: "Ledge",
  rubble: "Rubble",
  forceDoor: "Force door",
  forge: "Forge",
  oreVein: "Ore vein",
  herbPatch: "Herb patch",
  alchemyBench: "Alchemy bench",
  fletchingBench: "Fletching bench",
  caveLab: "Cave lab",
  workbench: "Workbench",
  poweredWorkbench: "Powered workbench",
  enchantingBench: "Enchanting bench",
  leySite: "Ley site",
};

export function tileName(tile: Tile): string {
  return TILE_NAMES[tile];
}

/** The town's portal is the ring in the yard; other portals are portals. */
export function portalLabel(areaKind: AreaKind, active: boolean): string {
  const noun = areaKind === "town" ? "ring" : "portal";
  return active ? `${noun[0]!.toUpperCase()}${noun.slice(1)}` : `Dormant ${noun}`;
}
