import { computeFov } from "./fov";
import { isWalkable } from "./tiles";
import { generateCave, generateYard, MAP_HEIGHT, MAP_WIDTH } from "./world";
import type { AreaId, Position, Tile } from "./tiles";
import type { AreaMap } from "./world";

export interface AreaState {
  map: AreaMap;
  remembered: boolean[];
}

export interface GameState {
  seed: number;
  areas: Record<AreaId, AreaState>;
  currentArea: AreaId;
  player: Position;
  visible: boolean[];
  turns: number;
}

function withVision(state: GameState, areaId: AreaId, player: Position): GameState {
  const area = state.areas[areaId];
  const visible = computeFov(area.map, player);
  const remembered = area.remembered.slice();

  for (let index = 0; index < visible.length; index += 1) {
    if (visible[index]) {
      remembered[index] = true;
    }
  }

  return {
    ...state,
    currentArea: areaId,
    player,
    visible,
    areas: {
      ...state.areas,
      [areaId]: {
        ...area,
        remembered,
      },
    },
  };
}

export function createGame(seed: number): GameState {
  const normalizedSeed = seed >>> 0;
  const yard = generateYard(normalizedSeed);
  const cave = generateCave(normalizedSeed);
  const state: GameState = {
    seed: normalizedSeed,
    areas: {
      yard: { map: yard, remembered: Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, () => false) },
      cave: { map: cave, remembered: Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, () => false) },
    },
    currentArea: "yard",
    player: yard.arrival,
    visible: Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, () => false),
    turns: 0,
  };

  return withVision(state, "yard", yard.arrival);
}

function tileAt(area: AreaState, x: number, y: number): Tile {
  return area.map.tiles[y * area.map.width + x]!;
}

export function moveGame(state: GameState, deltaX: number, deltaY: number): GameState {
  const area = state.areas[state.currentArea];
  const x = state.player.x + deltaX;
  const y = state.player.y + deltaY;

  if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
    return state;
  }

  const tile = tileAt(area, x, y);

  if (!isWalkable(tile)) {
    return state;
  }

  const turns = state.turns + 1;

  if (tile === "portal") {
    const destination: AreaId = state.currentArea === "yard" ? "cave" : "yard";
    const destinationMap = state.areas[destination].map;

    return withVision({ ...state, turns }, destination, destinationMap.arrival);
  }

  return withVision({ ...state, turns }, state.currentArea, { x, y });
}
