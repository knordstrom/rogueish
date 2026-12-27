import { FINAL_PART_IDS } from "../../src/content/endings";
import { generateCaveLevel } from "../../src/engine/cave";
import { computeFov } from "../../src/engine/fov";
import { createGame } from "../../src/engine/game";
import { createNpcsForArea } from "../../src/engine/npcs";
import { startAutoQuests } from "../../src/engine/quests";
import { createSave } from "../../src/platform/saveFormat";
import { createAreaMap } from "../../src/engine/world";
import type { SaveEnvelope } from "@rogueish/shared";
import type { GameState } from "../../src/engine/game";

const PRIOR_QUESTS = [
  "ring_in_the_yard",
  "first_crossing",
  "emberfall",
  "emberfall_kitchen",
  "emberfall_forge",
  "current_falters",
  "hold_the_line",
];

export function actFourSnapshot(): SaveEnvelope {
  const base = createGame(54321);
  const spec = Object.values(base.cavePlan.levels).find((level) => level.site === "resonator")!;
  const map = generateCaveLevel(spec);
  const player = { x: 40, y: 36 };
  const npcs = createNpcsForArea(54321, spec.id, map, [`${player.x},${player.y}`]);
  let state: GameState = {
    ...base,
    areas: {
      town: {
        map: createAreaMap("town", "Millbrook", "town", 3, 3, "floor", 6, { x: 1, y: 1 }),
        remembered: Array.from({ length: 9 }, () => true),
      },
      [spec.id]: { map, remembered: Array.from({ length: map.width * map.height }, () => true) },
    },
    currentArea: spec.id,
    player,
    visible: computeFov(map, player, 11),
    visited: [spec.id],
    npcs: { [spec.id]: npcs },
    monsters: { [spec.id]: [] },
    groundItems: { [spec.id]: [] },
    inventory: [
      ...base.inventory,
      ...FINAL_PART_IDS.map((itemId) => ({
        id: itemId,
        count: 1,
        quality: "plain" as const,
      })),
    ],
    quests: { accepted: {}, completed: [...PRIOR_QUESTS], tracked: null },
    act: 4,
    ending: null,
  };

  state = startAutoQuests(state);
  return createSave(state) as SaveEnvelope;
}
