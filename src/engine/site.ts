import { portalLabel, tileName } from "../content/tileNames";
import type { GameState } from "./game";
import { itemStackLabel } from "./items";

/**
 * One line describing the surface the player is standing on and anything
 * lying underfoot. The area's special site is named so the line also explains
 * the player's place in the Under.
 */
export function describeStandingSite(state: GameState): string {
  const area = state.areas[state.currentArea]!;
  const tile = area.map.tiles[state.player.y * area.map.width + state.player.x]!;
  const place =
    tile === "portal"
      ? portalLabel(area.map.kind, state.portalActive).toLowerCase()
      : tileName(tile).toLowerCase();
  const site = state.cavePlan.levels[state.currentArea]?.site;
  const where = site ? `${area.map.name}, a ${site} site` : area.map.name;
  let message = `You stand on the ${place} in ${where}.`;
  const underfoot = (state.groundItems[state.currentArea] ?? [])
    .filter((item) => item.x === state.player.x && item.y === state.player.y)
    .map((item) => itemStackLabel(item.stack))
    .sort();

  if (underfoot.length > 0) {
    const shown = underfoot.slice(0, 5);
    const remaining = underfoot.length - shown.length;
    message += ` Underfoot: ${shown.join(", ")}${remaining > 0 ? `, and ${remaining} more` : ""}.`;
  }

  return message;
}
