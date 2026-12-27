import { Rng, deriveSeed } from "./rng";
import { createAreaMap, setTransition } from "./world";
import { generateCavePlan } from "./cave";
import type { CavePlan } from "./cave";
import type { AreaMap } from "./world";
import type { AreaId, Position, Tile } from "./tiles";

export const TOWN_WIDTH = 192;
export const TOWN_HEIGHT = 96;

const ROAD_XS = [8, 40, 72, 104, 136, 168];
const ROAD_YS = [8, 32, 56, 80];
const BLOCK_XS = [9, 41, 73, 105, 137];
const BLOCK_YS = [9, 33, 57];
const BLOCK_WIDTH = 31;
const BLOCK_HEIGHT = 23;
const HOME_BLOCK_COLUMN = 0;
const HOME_BLOCK_ROW = 1;
const HOME_HOUSE_X = 18;
const HOME_HOUSE_Y = 37;
const HOME_HOUSE_WIDTH = 13;
const HOME_HOUSE_HEIGHT = 8;
const HOME_FRONT_DOOR: Position = { x: 24, y: 37 };
const HOME_BACK_DOOR: Position = { x: 24, y: 44 };
const HOME_FRONT_OUTSIDE: Position = { x: 24, y: 36 };
const HOME_BACK_OUTSIDE: Position = { x: 24, y: 45 };
const TOWN_START: Position = { x: 24, y: 48 };
const TOWN_PORTAL: Position = { x: 24, y: 52 };
const TOWN_REFLECT: Position = { x: 150, y: 86 };
const FRONT_DOOR_X = 4;

const FURNITURE_STYLES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [2, 2],
    [3, 3],
  ],
  [
    [1, 2],
    [3, 2],
  ],
  [
    [2, 3],
    [3, 3],
  ],
  [
    [1, 3],
    [3, 4],
  ],
];

interface HouseLot {
  interior: AreaMap;
  exteriorDoor: Position;
  frontOutside: Position;
  frontInside: Position;
  frontDoorInterior: Position;
}

export interface GeneratedWorld {
  areas: Record<AreaId, AreaMap>;
  startArea: AreaId;
  startPlayer: Position;
  cavePlan: CavePlan;
}

function setTile(map: AreaMap, x: number, y: number, tile: Tile): void {
  map.tiles[y * map.width + x] = tile;
}

function tileAt(map: AreaMap, x: number, y: number): Tile {
  return map.tiles[y * map.width + x]!;
}

function fillRect(
  map: AreaMap,
  x: number,
  y: number,
  width: number,
  height: number,
  tile: Tile,
): void {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      setTile(map, column, row, tile);
    }
  }
}

function paintRoads(map: AreaMap): void {
  for (const roadX of ROAD_XS) {
    fillRect(map, roadX, 0, 1, map.height, "road");
  }

  for (const roadY of ROAD_YS) {
    fillRect(map, 0, roadY, map.width, 1, "road");
  }
}

function paintTownBorder(map: AreaMap): void {
  fillRect(map, 0, 0, map.width, 1, "tree");
  fillRect(map, 0, map.height - 1, map.width, 1, "tree");
  fillRect(map, 0, 0, 1, map.height, "tree");
  fillRect(map, map.width - 1, 0, 1, map.height, "tree");
}

function generateInterior(seed: number, id: AreaId, name: string, isHome: boolean): AreaMap {
  const rng = new Rng(seed);
  const width = isHome ? 22 + rng.nextInt(2) : 17 + rng.nextInt(3);
  const height = isHome ? 16 + rng.nextInt(2) : 12 + rng.nextInt(2);
  const map = createAreaMap(id, name, "interior", width, height, "floor", 8, {
    x: FRONT_DOOR_X,
    y: 1,
  });
  const splitX = Math.floor(width * 0.55);
  const secondGapX = width - 4;
  const backDoorX = width - 5;

  fillRect(map, 0, 0, width, 1, "wall");
  fillRect(map, 0, height - 1, width, 1, "wall");
  fillRect(map, 0, 0, 1, height, "wall");
  fillRect(map, width - 1, 0, 1, height, "wall");

  for (let x = 1; x < width - 1; x += 1) {
    if (x !== FRONT_DOOR_X && x !== secondGapX) {
      setTile(map, x, 5, "wall");
      setTile(map, x, 8, "wall");
    }
  }

  for (let y = 1; y < 5; y += 1) {
    setTile(map, splitX, y, "wall");
  }

  for (let y = 9; y < height - 1; y += 1) {
    setTile(map, splitX, y, "wall");
  }

  setTile(map, FRONT_DOOR_X, 0, "door");
  setTile(map, splitX, 9, "forceDoor");

  if (isHome) {
    setTile(map, backDoorX, height - 1, "door");
    setTile(map, 2, 2, "desk");
    setTile(map, 3, 2, "books");
    setTile(map, 2, 3, "notes");
    setTile(map, width - 2, 6, "mirror");
    setTile(map, 3, 4, "furniture");
    setTile(map, 5, 2, "alchemyBench");
    setTile(map, 6, 2, "fletchingBench");
    setTile(map, 7, 2, "poweredWorkbench");
    setTile(map, 8, 2, "enchantingBench");
    setTile(map, width - 2, height - 2, "reflect");
  } else {
    const style = FURNITURE_STYLES[rng.nextInt(FURNITURE_STYLES.length)]!;

    for (const [furnitureX, furnitureY] of style) {
      setTile(map, furnitureX, furnitureY, "furniture");
    }
  }

  setTile(map, width - 3, 2, "kitchen");
  setTile(map, 2, height - 3, "bed");

  for (let y = height - 3; y < height - 1; y += 1) {
    for (let x = splitX + 2; x < splitX + 4; x += 1) {
      setTile(map, x, y, "garage");
    }
  }

  return map;
}

function paintHomeLot(town: AreaMap): void {
  fillRect(town, HOME_HOUSE_X, HOME_HOUSE_Y, HOME_HOUSE_WIDTH, HOME_HOUSE_HEIGHT, "house");
  setTile(town, HOME_FRONT_DOOR.x, HOME_FRONT_DOOR.y, "door");
  setTile(town, HOME_BACK_DOOR.x, HOME_BACK_DOOR.y, "door");

  for (let y = 33; y < HOME_HOUSE_Y; y += 1) {
    setTile(town, HOME_FRONT_DOOR.x, y, "path");
  }

  for (let y = HOME_BACK_DOOR.y + 1; y < 52; y += 1) {
    setTile(town, HOME_BACK_DOOR.x, y, "path");
  }

  setTile(town, TOWN_PORTAL.x, TOWN_PORTAL.y, "portal");

  const homeBlockRight = BLOCK_XS[HOME_BLOCK_COLUMN]! + BLOCK_WIDTH - 1;

  for (let x = HOME_HOUSE_X - 8; x <= homeBlockRight; x += 1) {
    setTile(town, x, 55, "fence");
  }

  for (let y = HOME_BACK_DOOR.y + 1; y < 56; y += 1) {
    setTile(town, HOME_HOUSE_X - 9, y, "fence");
  }

  setTile(town, 12, 46, "tree");
  setTile(town, 36, 46, "tree");
  setTile(town, 12, 53, "tree");
  setTile(town, 36, 53, "tree");
}

function generateOtherHouse(
  town: AreaMap,
  townRng: Rng,
  normalizedSeed: number,
  houseNumber: number,
  blockX: number,
  blockY: number,
  areas: Record<AreaId, AreaMap>,
): void {
  const width = 11 + townRng.nextInt(5);
  const height = 7 + townRng.nextInt(3);
  const x = blockX + Math.floor((BLOCK_WIDTH - width) / 2);
  const y = blockY + 4;
  const doorX = x + Math.floor(width / 2);
  const id = `house-${houseNumber}`;
  const interior = generateInterior(
    deriveSeed(normalizedSeed, `interior:${id}`),
    id,
    `House ${houseNumber}`,
    false,
  );
  const frontOutside: Position = { x: doorX, y: y - 1 };
  const lot: HouseLot = {
    interior,
    exteriorDoor: { x: doorX, y },
    frontOutside,
    frontInside: { x: FRONT_DOOR_X, y: 1 },
    frontDoorInterior: { x: FRONT_DOOR_X, y: 0 },
  };

  fillRect(town, x, y, width, height, "house");
  setTile(town, doorX, y, "door");

  for (let pathY = blockY; pathY < y; pathY += 1) {
    setTile(town, doorX, pathY, "path");
  }

  setTile(town, blockX + 1, blockY + BLOCK_HEIGHT - 1, "fence");

  for (let fenceX = blockX + 1; fenceX < blockX + BLOCK_WIDTH - 1; fenceX += 1) {
    setTile(town, fenceX, blockY + BLOCK_HEIGHT - 1, "fence");
  }

  for (let tree = 0; tree < 8; tree += 1) {
    const treeX = blockX + 1 + townRng.nextInt(BLOCK_WIDTH - 2);
    const treeY = blockY + 1 + townRng.nextInt(BLOCK_HEIGHT - 2);

    if (tileAt(town, treeX, treeY) === "grass") {
      setTile(town, treeX, treeY, "tree");
    }
  }

  setTransition(town, lot.exteriorDoor, id, lot.frontInside);
  setTransition(interior, lot.frontDoorInterior, "town", lot.frontOutside);
  areas[id] = interior;
}

function paintReflectSite(town: AreaMap): void {
  for (let y = 81; y <= TOWN_REFLECT.y; y += 1) {
    setTile(town, TOWN_REFLECT.x, y, "path");
  }

  setTile(town, TOWN_REFLECT.x, TOWN_REFLECT.y, "reflect");
  setTile(town, TOWN_REFLECT.x - 3, 83, "tree");
  setTile(town, TOWN_REFLECT.x + 3, 83, "tree");
  setTile(town, TOWN_REFLECT.x - 3, 89, "tree");
  setTile(town, TOWN_REFLECT.x + 3, 89, "tree");
}

export function generateWorld(seed: number): GeneratedWorld {
  const normalizedSeed = seed >>> 0;
  const townRng = new Rng(deriveSeed(normalizedSeed, "town"));
  const town = createAreaMap(
    "town",
    "Millbrook",
    "town",
    TOWN_WIDTH,
    TOWN_HEIGHT,
    "grass",
    18,
    TOWN_START,
    TOWN_PORTAL,
  );
  const areas: Record<AreaId, AreaMap> = {};
  const home = generateInterior(
    deriveSeed(normalizedSeed, "interior:home"),
    "home",
    "Your home",
    true,
  );
  const homeFrontInside: Position = { x: FRONT_DOOR_X, y: 1 };
  const homeBackInside: Position = { x: home.width - 5, y: home.height - 2 };

  fillRect(town, 0, 0, TOWN_WIDTH, TOWN_HEIGHT, "grass");
  paintRoads(town);
  paintTownBorder(town);
  paintHomeLot(town);
  setTile(town, 28, 47, "campfire");
  setTile(town, 31, 47, "forge");
  setTile(town, 20, 46, "herbPatch");
  setTile(town, 31, 49, "herbPatch");
  setTile(town, 20, 47, "alchemyBench");
  setTile(town, 33, 47, "fletchingBench");
  setTile(town, 35, 47, "poweredWorkbench");
  setTile(town, 36, 47, "enchantingBench");
  setTile(town, 28, 55, "ledge");
  paintReflectSite(town);

  let houseNumber = 1;

  for (let row = 0; row < BLOCK_YS.length; row += 1) {
    for (let column = 0; column < BLOCK_XS.length; column += 1) {
      if (row === HOME_BLOCK_ROW && column === HOME_BLOCK_COLUMN) {
        continue;
      }

      generateOtherHouse(
        town,
        townRng,
        normalizedSeed,
        houseNumber,
        BLOCK_XS[column]!,
        BLOCK_YS[row]!,
        areas,
      );
      houseNumber += 1;
    }
  }

  const cavePlan = generateCavePlan(normalizedSeed, TOWN_START);

  setTransition(town, HOME_FRONT_DOOR, "home", homeFrontInside);
  setTransition(town, HOME_BACK_DOOR, "home", homeBackInside);
  setTransition(home, { x: FRONT_DOOR_X, y: 0 }, "town", HOME_FRONT_OUTSIDE);
  setTransition(home, { x: home.width - 5, y: home.height - 1 }, "town", HOME_BACK_OUTSIDE);
  const entry = cavePlan.levels[cavePlan.entry]!;

  setTransition(town, TOWN_PORTAL, cavePlan.entry, entry.arrival);

  areas.town = town;
  areas.home = home;

  return { areas, startArea: "town", startPlayer: TOWN_START, cavePlan };
}
