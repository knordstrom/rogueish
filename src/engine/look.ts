import { getMonsterDefinition } from "../content/monsters";
import { getNpcTemplate, npcRoleName } from "../content/npcs";
import { portalLabel, tileName } from "../content/tileNames";
import type { AreaState, GameState } from "./game";
import { itemStackLabel } from "./items";
import type { Tile } from "./tiles";

export interface LookSelection {
  dx: number;
  dy: number;
  distance: 1 | 2;
}

const ITEM_LIMIT = 5;

function directionName(dx: number, dy: number): string {
  const vertical = dy < 0 ? "North" : dy > 0 ? "South" : "";
  const horizontal = dx > 0 ? "East" : dx < 0 ? "West" : "";

  if (vertical && horizontal) {
    return `${vertical}${horizontal.toLowerCase()}`;
  }

  return vertical || horizontal || "Here";
}

function address(direction: string, distance: number): string {
  return `${direction}, ${distance} square${distance === 1 ? "" : "s"} away`;
}

function terrainName(state: GameState, area: AreaState, tile: Tile | undefined): string {
  const label: string | undefined =
    tile === "portal" ? portalLabel(area.map.kind, state.portalActive) : tileName(tile as Tile);

  return (label ?? "unknown terrain").toLowerCase();
}

function npcLabels(state: GameState, x: number, y: number): string[] {
  return (state.npcs[state.currentArea] ?? [])
    .filter((npc) => npc.x === x && npc.y === y)
    .map((npc) => {
      const template = getNpcTemplate(npc.id);
      return `${npc.name} — ${npcRoleName(template?.role)}`;
    })
    .sort();
}

function monsterLabels(state: GameState, x: number, y: number): string[] {
  return (state.monsters[state.currentArea] ?? [])
    .filter((monster) => monster.hp > 0 && monster.x === x && monster.y === y)
    .map((monster) => getMonsterDefinition(monster.species)?.name ?? monster.species)
    .sort();
}

function itemLabels(state: GameState, x: number, y: number): string[] {
  return (state.groundItems[state.currentArea] ?? [])
    .filter((item) => item.x === x && item.y === y)
    .map((item) => itemStackLabel(item.stack))
    .sort();
}

function describedItems(labels: string[]): string {
  const shown = labels.slice(0, ITEM_LIMIT);
  const remaining = labels.length - shown.length;
  const more = remaining > 0 ? `, and ${remaining} more` : "";

  return `${shown.join("; ")}${more}`;
}

function describeVisible(
  state: GameState,
  area: AreaState,
  index: number,
  x: number,
  y: number,
  location: string,
): string {
  const parts = [
    terrainName(state, area, area.map.tiles[index]),
    ...npcLabels(state, x, y),
    ...monsterLabels(state, x, y),
  ];
  const items = itemLabels(state, x, y);

  if (items.length > 0) {
    parts.push(describedItems(items));
  }

  return `${location}: ${parts.join("; ")}.`;
}

/**
 * Describe the square a look selection points at without changing game state.
 * Visible squares name their terrain and occupants; remembered squares name
 * only terrain, and unseen squares stay unknown.
 */
export function describeLookTarget(state: GameState, selection: LookSelection): string {
  const area = state.areas[state.currentArea]!;
  const x = state.player.x + selection.dx * selection.distance;
  const y = state.player.y + selection.dy * selection.distance;
  const location = address(directionName(selection.dx, selection.dy), selection.distance);

  if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
    return `${location}: that square is beyond the map.`;
  }

  const index = y * area.map.width + x;

  if (state.visible[index] === true) {
    return describeVisible(state, area, index, x, y, location);
  }

  if (area.remembered[index] === true) {
    return `${location}: remembered ${terrainName(state, area, area.map.tiles[index])}.`;
  }

  return `${location}: you cannot see that square.`;
}
