import { computeFov } from "./fov";
import { isWalkable } from "./tiles";
import { generateWorld } from "./town";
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
  visited: AreaId[];
}

function withVision(state: GameState, areaId: AreaId, player: Position): GameState {
  const area = state.areas[areaId]!;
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
  const world = generateWorld(normalizedSeed);
  const areas: Record<AreaId, AreaState> = {};

  for (const [id, map] of Object.entries(world.areas)) {
    areas[id] = {
      map,
      remembered: Array.from({ length: map.width * map.height }, () => false),
    };
  }

  const state: GameState = {
    seed: normalizedSeed,
    areas,
    currentArea: world.startArea,
    player: world.startPlayer,
    visible: [],
    turns: 0,
    visited: [world.startArea],
  };

  return withVision(state, world.startArea, world.startPlayer);
}

function tileAt(area: AreaState, x: number, y: number): Tile {
  return area.map.tiles[y * area.map.width + x]!;
}

export function moveGame(state: GameState, deltaX: number, deltaY: number): GameState {
  const area = state.areas[state.currentArea]!;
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
  const transition = area.map.transitions[y * area.map.width + x];

  if (transition) {
    const visited = state.visited.includes(transition.to)
      ? state.visited
      : [...state.visited, transition.to];

    return withVision({ ...state, turns, visited }, transition.to, transition.arrival);
  }

  return withVision({ ...state, turns }, state.currentArea, { x, y });
}
