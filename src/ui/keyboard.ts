import { dispatch } from "../engine/commands";
import type { GameState } from "../engine/game";

export type Direction = readonly [number, number];

const KEY_DIRECTIONS: Readonly<Record<string, Direction>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  a: [-1, 0],
  s: [0, 1],
  d: [1, 0],
  k: [0, -1],
  h: [-1, 0],
  j: [0, 1],
  l: [1, 0],
  y: [-1, -1],
  u: [1, -1],
  b: [-1, 1],
  n: [1, 1],
  "8": [0, -1],
  "2": [0, 1],
  "4": [-1, 0],
  "6": [1, 0],
  "7": [-1, -1],
  "9": [1, -1],
  "1": [-1, 1],
  "3": [1, 1],
};

export function directionForKey(key: string): Direction | null {
  const normalized = key.length === 1 ? key.toLowerCase() : key;
  return KEY_DIRECTIONS[normalized] ?? null;
}

export function applyKey(state: GameState | null, key: string): GameState | null {
  if (!state) {
    return state;
  }

  const direction = directionForKey(key);

  if (!direction) {
    return state;
  }

  return dispatch(state, { type: "move", dx: direction[0], dy: direction[1] });
}
