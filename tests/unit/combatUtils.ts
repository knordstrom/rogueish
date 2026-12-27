import { ADVANCEMENT_VERSION } from "../../src/content/advancement";
import { getMonsterDefinition } from "../../src/content/monsters";
import type { MonsterId, SpawnedMonster } from "../../src/content/monsters";
import { createCharacter, createClock } from "../../src/engine/character";
import type { CharacterState, ClockState } from "../../src/engine/character";
import { computeFov } from "../../src/engine/fov";
import type { GameState } from "../../src/engine/game";
import type { Equipment, ItemStack } from "../../src/engine/items";
import { createAreaMap } from "../../src/engine/world";
import type { AreaMap } from "../../src/engine/world";
import type { Tile } from "../../src/engine/tiles";

export interface ArenaOptions {
  player?: { x: number; y: number };
  monster?: SpawnedMonster;
  monsters?: SpawnedMonster[];
  visible?: boolean[];
  turns?: number;
  character?: CharacterState;
  inventory?: ItemStack[];
  equipment?: Equipment;
  clock?: ClockState;
  restLocked?: boolean;
  deathCause?: string | null;
  sneaking?: boolean;
  sprintRecovery?: boolean;
  satiety?: number;
  seed?: number;
  tiles?: Array<{ x: number; y: number; tile: Tile }>;
}

export function makeMonster(
  species: MonsterId,
  x: number,
  y: number,
  overrides: Partial<SpawnedMonster> = {},
): SpawnedMonster {
  const definition = getMonsterDefinition(species)!;

  return {
    id: "monster-1",
    species,
    x,
    y,
    hp: definition.maxHp,
    maxHp: definition.maxHp,
    mode: "wander",
    ...overrides,
  };
}

export function makeArena(overrides: ArenaOptions = {}): GameState {
  const map: AreaMap = createAreaMap("arena", "Arena", "town", 9, 9, "floor", 20, { x: 4, y: 4 });
  const player = overrides.player ?? { x: 4, y: 4 };

  for (const change of overrides.tiles ?? []) {
    map.tiles[change.y * map.width + change.x] = change.tile;
  }

  const visible = overrides.visible ?? computeFov(map, player, 20);
  const weapon = { id: "walking_staff", count: 1, quality: "plain" as const };
  const body = { id: "canvas_coat", count: 1, quality: "plain" as const };
  const equipment: Equipment = overrides.equipment ?? {
    weapon,
    body,
    light: { id: "storm_lantern", count: 1, quality: "plain" },
    charm: null,
  };
  const monsters = overrides.monsters ?? (overrides.monster ? [overrides.monster] : []);

  return {
    seed: overrides.seed ?? 12345,
    areas: {
      arena: {
        map,
        remembered: Array.from({ length: map.width * map.height }, () => true),
      },
    },
    currentArea: "arena",
    player,
    visible,
    turns: overrides.turns ?? 0,
    visited: ["arena"],
    cavePlan: { entry: "cave-1", mainCount: 5, levels: {} },
    inventory: overrides.inventory ?? [],
    equipment,
    groundItems: { arena: [] },
    advancementVersion: ADVANCEMENT_VERSION,
    character: overrides.character ?? createCharacter(),
    clock: overrides.clock ?? createClock(),
    monsters: { arena: monsters },
    restLocked: overrides.restLocked ?? false,
    deathCause: overrides.deathCause ?? null,
    log: [],
    playLog: [],
    sneaking: overrides.sneaking ?? false,
    sprintRecovery: overrides.sprintRecovery ?? false,
    portalActive: true,
    coins: 0,
    flags: {},
    act: 1,
    ending: null,
    npcs: { arena: [] },
    quests: { accepted: {}, completed: [], tracked: null },
    dialogue: null,
    vendorOpen: null,
    vendorSales: {},
    satiety: overrides.satiety ?? 100,
    wellFedTurns: 0,
    resistanceTurns: 0,
    knownRecipes: [
      "warm_ration",
      "mushroom_skillet",
      "ash_club",
      "iron_knife",
      "healing_tonic",
      "steadying_tonic",
      "short_bow",
      "wooden_arrows",
      "signal_lantern",
      "power_cell",
      "rune_shard",
      "ward_charm",
    ],
    nodeHarvests: {},
  };
}
