import { PERSON_COLORS, personColor } from "../content/colors";
import { getNpcTemplate, NPC_TEMPLATES } from "../content/npcs";
import type { NpcId } from "../content/npcs";
import { Rng, deriveSeed } from "./rng";
import { isWalkable } from "./tiles";
import type { AreaId, Position } from "./tiles";
import type { AreaMap } from "./world";

export interface NpcState {
  id: NpcId;
  name: string;
  color: string;
  x: number;
  y: number;
}

export type NpcStates = Record<AreaId, NpcState[]>;

const TOWN_POSITIONS: Partial<Record<NpcId, Position>> = {
  town_neighbor: { x: 26, y: 46 },
  town_vendor: { x: 29, y: 46 },
};

function free(map: AreaMap, position: Position): boolean {
  if (position.x < 0 || position.y < 0 || position.x >= map.width || position.y >= map.height) {
    return false;
  }

  const index = position.y * map.width + position.x;
  return isWalkable(map.tiles[index]!) && map.transitions[index] === undefined;
}

function reachableWalkableCount(map: AreaMap, blocked?: Position): number {
  const start = map.arrival.y * map.width + map.arrival.x;

  if (!isWalkable(map.tiles[start]!)) {
    return 0;
  }

  const blockedIndex = blocked === undefined ? -1 : blocked.y * map.width + blocked.x;
  const seen = new Set<number>([start]);
  const queue = [start];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const x = current % map.width;
    const y = Math.floor(current / map.width);

    for (const [offsetX, offsetY] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;

      if (nextX < 0 || nextY < 0 || nextX >= map.width || nextY >= map.height) {
        continue;
      }

      const next = nextY * map.width + nextX;

      if (next === blockedIndex || seen.has(next) || !isWalkable(map.tiles[next]!)) {
        continue;
      }

      seen.add(next);
      queue.push(next);
    }
  }

  return seen.size;
}

function findNearby(
  map: AreaMap,
  preferred: Position,
  used: Set<string>,
  acceptable: (position: Position) => boolean = () => true,
): Position {
  const available = (position: Position): boolean =>
    free(map, position) && !used.has(`${position.x},${position.y}`) && acceptable(position);

  if (available(preferred)) {
    return preferred;
  }

  for (let radius = 1; radius <= 6; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const candidate = { x: preferred.x + dx, y: preferred.y + dy };

        if (available(candidate)) {
          return candidate;
        }
      }
    }
  }

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const candidate = { x, y };

      if (available(candidate)) {
        return candidate;
      }
    }
  }

  return preferred;
}

function createNpc(
  templateId: NpcId,
  seed: number,
  areaId: AreaId,
  preferred: Position,
  used: Set<string>,
  usedColors: Set<string>,
  map: AreaMap,
  acceptable?: (position: Position) => boolean,
): NpcState {
  const template = NPC_TEMPLATES[templateId];
  const rng = new Rng(deriveSeed(seed >>> 0, `npc:${areaId}:${templateId}`));
  const name = template.names[rng.nextInt(template.names.length)]!;
  const position = findNearby(map, preferred, used, acceptable);
  used.add(`${position.x},${position.y}`);
  let color = personColor(name);

  if (usedColors.has(color)) {
    color = PERSON_COLORS.find((tone) => !usedColors.has(tone)) ?? color;
  }
  usedColors.add(color);

  return {
    id: templateId,
    name,
    color,
    x: position.x,
    y: position.y,
  };
}

export function createNpcsForArea(
  seed: number,
  areaId: AreaId,
  map: AreaMap,
  occupied: Iterable<string> = [],
): NpcState[] {
  const used = new Set(occupied);
  const usedColors = new Set<string>();
  const npcs: NpcState[] = [];

  if (areaId === "town") {
    for (const templateId of ["town_neighbor", "town_vendor"] as const) {
      npcs.push(
        createNpc(
          templateId,
          seed,
          areaId,
          TOWN_POSITIONS[templateId] ?? map.arrival,
          used,
          usedColors,
          map,
        ),
      );
    }
  }

  if (areaId === "cave-1") {
    const walkableCount = reachableWalkableCount(map);
    const safeScoutTile = (position: Position): boolean =>
      (position.x !== map.arrival.x || position.y !== map.arrival.y) &&
      reachableWalkableCount(map, position) === walkableCount - 1;

    npcs.push(
      createNpc(
        "cave_scout",
        seed,
        areaId,
        // Start beside the arrival and fall back to the nearest tile whose
        // occupation cannot block the rest of the cave.
        { x: map.arrival.x, y: map.arrival.y + 1 },
        used,
        usedColors,
        map,
        safeScoutTile,
      ),
    );
  }

  if (areaId === "cave-resonator") {
    npcs.push(createNpc("hollow_warden", seed, areaId, { x: 40, y: 35 }, used, usedColors, map));
  }

  return npcs;
}

export function createNpcsForWorld(
  seed: number,
  areas: Record<AreaId, AreaMap>,
  occupiedByArea: Record<string, Iterable<string>> = {},
): NpcStates {
  const npcs: NpcStates = {};

  for (const [areaId, map] of Object.entries(areas)) {
    npcs[areaId] = createNpcsForArea(seed, areaId, map, occupiedByArea[areaId]);
  }

  return npcs;
}

export function npcAt(
  state: { npcs: NpcStates; currentArea: AreaId },
  position: Position,
): NpcState | undefined {
  return (state.npcs[state.currentArea] ?? []).find(
    (npc) => npc.x === position.x && npc.y === position.y,
  );
}

export function adjacentNpc(state: {
  npcs: NpcStates;
  currentArea: AreaId;
  player: Position;
}): NpcState | undefined {
  return (state.npcs[state.currentArea] ?? []).find((npc) => {
    const dx = Math.abs(npc.x - state.player.x);
    const dy = Math.abs(npc.y - state.player.y);
    return Math.max(dx, dy) === 1;
  });
}

export function npcNameFor(id: NpcId): string {
  return getNpcTemplate(id)?.names[0] ?? id;
}
