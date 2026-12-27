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

function findNearby(map: AreaMap, preferred: Position, used: Set<string>): Position {
  if (free(map, preferred) && !used.has(`${preferred.x},${preferred.y}`)) {
    return preferred;
  }

  for (let radius = 1; radius <= 6; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const candidate = { x: preferred.x + dx, y: preferred.y + dy };

        if (free(map, candidate) && !used.has(`${candidate.x},${candidate.y}`)) {
          return candidate;
        }
      }
    }
  }

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const candidate = { x, y };

      if (free(map, candidate) && !used.has(`${candidate.x},${candidate.y}`)) {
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
): NpcState {
  const template = NPC_TEMPLATES[templateId];
  const rng = new Rng(deriveSeed(seed >>> 0, `npc:${areaId}:${templateId}`));
  const name = template.names[rng.nextInt(template.names.length)]!;
  const position = findNearby(map, preferred, used);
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
    npcs.push(
      createNpc(
        "cave_scout",
        seed,
        areaId,
        { x: map.arrival.x + 2, y: map.arrival.y },
        used,
        usedColors,
        map,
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
