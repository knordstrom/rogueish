export interface Point {
  x: number;
  y: number;
}

export const CELL_SIZE = 12;

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

export function cameraTarget(
  player: Point,
  mapWidth: number,
  mapHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  cellSize = CELL_SIZE,
): Point {
  const maxX = Math.max(0, mapWidth * cellSize - viewportWidth);
  const maxY = Math.max(0, mapHeight * cellSize - viewportHeight);

  return {
    x: clamp(player.x * cellSize + cellSize / 2 - viewportWidth / 2, 0, maxX),
    y: clamp(player.y * cellSize + cellSize / 2 - viewportHeight / 2, 0, maxY),
  };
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
