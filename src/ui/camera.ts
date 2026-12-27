export interface Point {
  x: number;
  y: number;
}

export const CELL_SIZE = 12;

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function axisTarget(
  playerCoordinate: number,
  mapSize: number,
  viewportSize: number,
  cellSize: number,
): number {
  const mapPixels = mapSize * cellSize;

  if (mapPixels <= viewportSize) {
    return (mapPixels - viewportSize) / 2;
  }

  return clamp(
    playerCoordinate * cellSize + cellSize / 2 - viewportSize / 2,
    0,
    mapPixels - viewportSize,
  );
}

export function cameraTarget(
  player: Point,
  mapWidth: number,
  mapHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  cellSize = CELL_SIZE,
): Point {
  return {
    x: axisTarget(player.x, mapWidth, viewportWidth, cellSize),
    y: axisTarget(player.y, mapHeight, viewportHeight, cellSize),
  };
}

export function moveCamera(
  current: Point,
  target: Point,
  deltaSeconds: number,
  reducedMotion = false,
): Point {
  return reducedMotion ? target : easeCamera(current, target, deltaSeconds);
}

export function easeCamera(
  current: Point,
  target: Point,
  deltaSeconds: number,
  stiffness = 12,
): Point {
  const alpha = 1 - Math.exp(-stiffness * Math.max(0, deltaSeconds));

  return {
    x: current.x + (target.x - current.x) * alpha,
    y: current.y + (target.y - current.y) * alpha,
  };
}
