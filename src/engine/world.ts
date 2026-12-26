import type { AreaId, AreaKind, Position, Tile } from "./tiles";

export interface Transition {
  to: AreaId;
  arrival: Position;
}

export interface AreaMap {
  id: AreaId;
  name: string;
  kind: AreaKind;
  width: number;
  height: number;
  tiles: Tile[];
  arrival: Position;
  portal?: Position;
  fovRadius: number;
  transitions: Record<number, Transition>;
}

export function createAreaMap(
  id: AreaId,
  name: string,
  kind: AreaKind,
  width: number,
  height: number,
  fill: Tile,
  fovRadius: number,
  arrival: Position,
  portal?: Position,
): AreaMap {
  return {
    id,
    name,
    kind,
    width,
    height,
    tiles: Array.from({ length: width * height }, () => fill),
    arrival,
    portal,
    fovRadius,
    transitions: {},
  };
}

export function setTransition(map: AreaMap, from: Position, to: AreaId, arrival: Position): void {
  map.transitions[from.y * map.width + from.x] = { to, arrival };
}
