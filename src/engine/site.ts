import { QUALITY_NAMES, getItemDefinition } from "../content/items";
import { portalLabel, tileName } from "../content/tileNames";
import type { GameState } from "./game";

function itemLabel(item: GameState["groundItems"][string][number]): string {
  const definition = getItemDefinition(item.stack.id);
  const name = definition?.name ?? item.stack.id;
  const quality = item.stack.quality === "plain" ? "" : `${QUALITY_NAMES[item.stack.quality]} `;
  const count = item.stack.count > 1 ? ` ×${item.stack.count}` : "";
  return `${quality}${name}${count}`;
}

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
    .map(itemLabel)
    .sort();

  if (underfoot.length > 0) {
    const shown = underfoot.slice(0, 5);
    const remaining = underfoot.length - shown.length;
    message += ` Underfoot: ${shown.join(", ")}${remaining > 0 ? `, and ${remaining} more` : ""}.`;
  }

  return message;
}
