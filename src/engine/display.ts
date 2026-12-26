import { tileGlyph } from "./tiles";
import type { GameState } from "./game";
import type { Tile } from "./tiles";

export type Tone = "visible" | "remembered" | "hidden";

export interface DisplayCell {
  glyph: string;
  tone: Tone;
  kind: Tile | "player" | "item" | "void";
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
  const grid: DisplayCell[][] = [];

  for (let row = 0; row < view.rows; row += 1) {
    const cells: DisplayCell[] = [];

    for (let column = 0; column < view.cols; column += 1) {
      const x = view.x + column;
      const y = view.y + row;

      if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
        cells.push({ glyph: " ", tone: "hidden", kind: "void" });
        continue;
      }

      if (state.player.x === x && state.player.y === y) {
        cells.push({ glyph: "@", tone: "visible", kind: "player" });
        continue;
      }

      const index = y * area.map.width + x;
      const tile = area.map.tiles[index]!;

      if (state.visible[index]) {
        const hasItem = ground.some((item) => item.x === x && item.y === y);

        if (hasItem) {
          cells.push({ glyph: "!", tone: "visible", kind: "item" });
        } else {
          cells.push({ glyph: tileGlyph(tile), tone: "visible", kind: tile });
        }
      } else if (area.remembered[index]) {
        cells.push({ glyph: tileGlyph(tile), tone: "remembered", kind: tile });
      } else {
        cells.push({ glyph: " ", tone: "hidden", kind: "void" });
      }
    }

    grid.push(cells);
  }

  return grid;
}
