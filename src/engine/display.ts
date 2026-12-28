import { tileGlyph } from "./tiles";
import { getItemDefinition } from "../content/items";
import { itemGlyph } from "../content/itemGlyphs";
import { getMonsterDefinition } from "../content/monsters";
import {
  INACTIVE_PORTAL_COLOR,
  ITEM_COLOR,
  MONSTER_FALLBACK_COLOR,
  TILE_COLORS,
  VOID_COLOR,
  personColor,
} from "../content/colors";
import { getNpcTemplate } from "../content/npcs";
import { questMarkerForNpc } from "./quests";
import type { GameState } from "./game";
import type { Tile } from "./tiles";

export type Tone = "visible" | "remembered" | "hidden";

export interface DisplayCell {
  glyph: string;
  tone: Tone;
  kind: Tile | "player" | "item" | "monster" | "npc" | "void";
  color: string;
  marker?: "available" | "turnin";
  itemId?: string;
}

export interface View {
  x: number;
  y: number;
  cols: number;
  rows: number;
}

export function buildDisplayGrid(state: GameState, view: View): DisplayCell[][] {
  const area = state.areas[state.currentArea]!;
  const ground = state.groundItems[state.currentArea] ?? [];
  const monsters = state.monsters[state.currentArea] ?? [];
  const groundByPosition = new Map(
    ground.map((item) => [item.y * area.map.width + item.x, item] as const),
  );
  const grid: DisplayCell[][] = [];

  for (let row = 0; row < view.rows; row += 1) {
    const cells: DisplayCell[] = [];

    for (let column = 0; column < view.cols; column += 1) {
      const x = view.x + column;
      const y = view.y + row;

      if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
        cells.push({ glyph: " ", tone: "hidden", kind: "void", color: VOID_COLOR });
        continue;
      }

      if (state.player.x === x && state.player.y === y) {
        cells.push({
          glyph: "@",
          tone: "visible",
          kind: "player",
          color: personColor(state.character.name),
        });
        continue;
      }

      const index = y * area.map.width + x;
      const tile = area.map.tiles[index]!;

      if (state.visible[index]) {
        const monster = monsters.find(
          (candidate) => candidate.hp > 0 && candidate.x === x && candidate.y === y,
        );
        const groundItem = groundByPosition.get(index);

        if (monster) {
          const definition = getMonsterDefinition(monster.species);
          cells.push({
            glyph: definition?.glyph ?? "?",
            tone: "visible",
            kind: "monster",
            color: definition?.color ?? MONSTER_FALLBACK_COLOR,
          });
        } else if (
          (state.npcs[state.currentArea] ?? []).find((npc) => npc.x === x && npc.y === y)
        ) {
          const npc = (state.npcs[state.currentArea] ?? []).find(
            (candidate) => candidate.x === x && candidate.y === y,
          )!;
          const template = getNpcTemplate(npc.id);
          const marker = questMarkerForNpc(state, npc.id);
          cells.push({
            glyph: template?.glyph ?? "@",
            tone: "visible",
            kind: "npc",
            color: npc.color,
            ...(marker ? { marker } : {}),
          });
        } else if (groundItem) {
          const definition = getItemDefinition(groundItem.stack.id);
          cells.push({
            glyph: itemGlyph(definition),
            tone: "visible",
            kind: "item",
            color: ITEM_COLOR,
            itemId: groundItem.stack.id,
          });
        } else {
          const dormant = tile === "portal" && !state.portalActive;
          cells.push({
            glyph: dormant ? "o" : tileGlyph(tile),
            tone: "visible",
            kind: tile,
            color: dormant ? INACTIVE_PORTAL_COLOR : TILE_COLORS[tile],
          });
        }
      } else if (area.remembered[index]) {
        const dormant = tile === "portal" && !state.portalActive;
        cells.push({
          glyph: dormant ? "o" : tileGlyph(tile),
          tone: "remembered",
          kind: tile,
          color: dormant ? INACTIVE_PORTAL_COLOR : TILE_COLORS[tile],
        });
      } else {
        cells.push({ glyph: " ", tone: "hidden", kind: "void", color: VOID_COLOR });
      }
    }

    grid.push(cells);
  }

  return grid;
}
