import { computeFov } from "./fov";
import { isWalkable } from "./tiles";
import { generateWorld } from "./town";
import { generateCaveLevel } from "./cave";
import type { CavePlan } from "./cave";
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
  cavePlan: CavePlan;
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
    cavePlan: world.cavePlan,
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
    let areas = state.areas;

    if (!areas[transition.to]) {
      const spec = state.cavePlan.levels[transition.to]!;
      const map = generateCaveLevel(spec);
      areas = {
        ...areas,
        [transition.to]: {
          map,
          remembered: Array.from({ length: map.width * map.height }, () => false),
        },
      };
    }

    return withVision({ ...state, areas, turns, visited }, transition.to, transition.arrival);
  }

  return withVision({ ...state, turns }, state.currentArea, { x, y });
}
