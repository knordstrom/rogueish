import { isOpaque } from "./tiles";
import type { AreaMap } from "./world";
import type { Position, Tile } from "./tiles";

function tileAt(map: AreaMap, x: number, y: number): Tile {
  return map.tiles[y * map.width + x]!;
}

function hasLineOfSight(map: AreaMap, from: Position, to: Position): boolean {
  let x = from.x;
  let y = from.y;
  const deltaX = Math.abs(to.x - from.x);
  const stepX = from.x < to.x ? 1 : -1;
  const deltaY = -Math.abs(to.y - from.y);
  const stepY = from.y < to.y ? 1 : -1;
  let error = deltaX + deltaY;

  while (true) {
    if (x === to.x && y === to.y) {
      return true;
    }

    if (!(x === from.x && y === from.y) && isOpaque(tileAt(map, x, y))) {
      return false;
    }

    const doubledError = 2 * error;

    if (doubledError >= deltaY) {
      error += deltaY;
      x += stepX;
    }

    if (doubledError <= deltaX) {
      error += deltaX;
      y += stepY;
    }
  }
}

export function computeFov(map: AreaMap, origin: Position): boolean[] {
  const visible = Array.from({ length: map.width * map.height }, () => false);
  const radius = map.fovRadius;
  const radiusSquared = radius * radius;
  const minX = Math.max(0, origin.x - radius);
  const maxX = Math.min(map.width - 1, origin.x + radius);
  const minY = Math.max(0, origin.y - radius);
  const maxY = Math.min(map.height - 1, origin.y + radius);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const deltaX = x - origin.x;
      const deltaY = y - origin.y;

      if (deltaX * deltaX + deltaY * deltaY > radiusSquared) {
        continue;
      }

      if (hasLineOfSight(map, origin, { x, y })) {
        visible[y * map.width + x] = true;
      }
    }
  }

  return visible;
}
