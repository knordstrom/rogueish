import { getItemDefinition } from "../content/items";
import { getMonsterDefinition } from "../content/monsters";
import { getNpcTemplate, npcRoleName } from "../content/npcs";
import { portalLabel, tileName } from "../content/tileNames";
import { QUEST_MARKERS } from "../content/questMarkers";
import { buildDisplayGrid } from "./display";
import type { View } from "./display";
import type { GameState } from "./game";
import type { Tile } from "./tiles";

export type LegendCategory = "player" | "npc" | "monster" | "item" | "marker" | "tile";

export interface LegendEntry {
  key: string;
  glyph: string;
  label: string;
  color: string;
  category: LegendCategory;
  count: number;
}

const CATEGORY_ORDER: LegendCategory[] = ["player", "npc", "monster", "item", "marker", "tile"];

/**
 * Build a key for the glyphs in the map viewport. Entries carry their color so
 * the legend matches the tone the player sees. Remembered terrain is shown
 * dimmed on the canvas, so it is included; unseen entities are not.
 */
export function buildScreenLegend(state: GameState, view: View): LegendEntry[] {
  const area = state.areas[state.currentArea]!;
  const grid = buildDisplayGrid(state, view);
  const npcs = state.npcs[state.currentArea] ?? [];
  const monsters = state.monsters[state.currentArea] ?? [];
  const entries = new Map<string, LegendEntry>();

  const add = (
    key: string,
    glyph: string,
    label: string,
    color: string,
    category: LegendCategory,
  ) => {
    const existing = entries.get(key);

    if (existing) {
      existing.count += 1;
      return;
    }

    entries.set(key, { key, glyph, label, color, category, count: 1 });
  };

  for (let row = 0; row < grid.length; row += 1) {
    const cells = grid[row]!;

    for (let column = 0; column < cells.length; column += 1) {
      const cell = cells[column]!;

      if (cell.tone === "hidden") {
        continue;
      }

      const x = view.x + column;
      const y = view.y + row;

      if (cell.kind === "player") {
        add("player", cell.glyph, `You (${state.character.name})`, cell.color, "player");
      } else if (cell.kind === "npc") {
        const npc = npcs.find((candidate) => candidate.x === x && candidate.y === y);

        if (npc) {
          const template = getNpcTemplate(npc.id);
          add(
            `npc:${npc.id}:${npc.name}`,
            cell.glyph,
            `${npc.name} — ${npcRoleName(template?.role)}`,
            cell.color,
            "npc",
          );
        }
      } else if (cell.kind === "monster") {
        const monster = monsters.find(
          (candidate) => candidate.hp > 0 && candidate.x === x && candidate.y === y,
        );
        const species = monster?.species ?? "unknown";
        const definition = getMonsterDefinition(species);
        add(`monster:${species}`, cell.glyph, definition?.name ?? species, cell.color, "monster");
      } else if (cell.kind === "item") {
        const definition = cell.itemId ? getItemDefinition(cell.itemId) : undefined;
        add(
          `item:${cell.itemId ?? "unknown"}`,
          cell.glyph,
          definition?.name ?? "Ground item",
          cell.color,
          "item",
        );
      } else if (cell.kind !== "void") {
        const tile = cell.kind as Tile;
        const label =
          tile === "portal" ? portalLabel(area.map.kind, state.portalActive) : tileName(tile);
        add(`tile:${tile}:${label}`, cell.glyph, label, cell.color, "tile");
      }

      if (cell.marker) {
        const marker = QUEST_MARKERS[cell.marker];
        add(`marker:${cell.marker}`, marker.glyph, marker.label, marker.color, "marker");
      }
    }
  }

  return [...entries.values()].sort((left, right) => {
    const category = CATEGORY_ORDER.indexOf(left.category) - CATEGORY_ORDER.indexOf(right.category);

    if (category !== 0) {
      return category;
    }

    return left.label < right.label ? -1 : left.label > right.label ? 1 : 0;
  });
}
