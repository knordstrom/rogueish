import { ADVANCEMENT, ADVANCEMENT_VERSION } from "../content/advancement";
import { getSkillNode } from "../content/skills";
import { QUALITY_NAMES, getItemDefinition } from "../content/items";
import { STARTING_RECIPE_IDS, getRecipeDefinition } from "../content/recipes";
import { tileName } from "../content/tileNames";
import { STARTING_COINS } from "../content/economy";
import { CALLINGS } from "../content/callings";
import type { CharacterCreationInput } from "./creation";
import { getMonsterDefinition, spawnMonsters } from "../content/monsters";
import type { SpawnedMonster } from "../content/monsters";
import { computeFov } from "./fov";
import { isClimbable, isWalkable } from "./tiles";
import { generateWorld } from "./town";
import { generateCaveLevel } from "./cave";
import type { CavePlan } from "./cave";
import type { AreaId, Position, Tile } from "./tiles";
import type { AreaMap, Transition } from "./world";
import {
  addStack,
  createGroundItems,
  createStarterKit,
  itemStackLabel,
  lightRadiusOf,
  removeOne,
} from "./items";
import type { Equipment, GroundItem, ItemStack } from "./items";
import {
  advanceClock,
  appendLog,
  createCharacter,
  createClock,
  nextDayClock,
  startTimestampForSeed,
} from "./character";
import type { CharacterState, ClockState, LogEntry, LogTone, PlayLogEntry } from "./character";
import {
  attackMonster,
  hostileInSight,
  canFireRangedWeapon,
  fireRangedWeapon as fireItem,
  monsterAt,
  nearestVisibleMonster,
  runMonsterTurn,
  visibleMonsters,
  throwInventoryItem as throwItem,
} from "./combat";
import type { PursuitContext, RestBlocker } from "./combat";
import { abilityCheck, baseChallenge, monsterChallenge } from "./abilities";
import type { AbilityId } from "../content/abilities";
import type { SkillId } from "../content/skills";
import { selectSkillNode } from "./skills";
import { awardAbilityPractice, awardCheckLuck, awardSkillPractice } from "./training";
import { chooseSpecialization, effectiveSkillCheckBonus } from "./classes";
import { adjacentNpc, createNpcsForArea, createNpcsForWorld, npcAt } from "./npcs";
import type { NpcStates } from "./npcs";
import { advanceQuests, createQuestLog } from "./quests";
import type { QuestLog } from "./quests";
import {
  encumbranceChallenge,
  isOverCapacity,
  moveSecondsFor,
  movementAllowanceFor,
} from "./encumbrance";
import {
  chooseDialogue as chooseDialogueState,
  closeDialogue as closeDialogueState,
  openDialogue as openDialogueState,
} from "./dialogue";
import { buyVendorItem, buyVendorService, sellInventoryItem } from "./vendors";
import { applyHunger, hungerStage, restHealsAfter, wellFedBonus } from "./hunger";
import { consumeRecipeInputs, craftQuality, recipeStatus } from "./crafting";
import type { Command } from "./commands";
import { Rng, deriveSeed } from "./rng";

export type { PlayLogEntry };
export { appendPlayLog } from "./character";

export interface AreaState {
  map: AreaMap;
  remembered: boolean[];
}

export interface GameState {
  seed: number;
  areas: Record<AreaId, AreaState>;
  currentArea: AreaId;
  player: Position;
  visible: boolean[];
  turns: number;
  visited: AreaId[];
  cavePlan: CavePlan;
  inventory: ItemStack[];
  equipment: Equipment;
  groundItems: Record<AreaId, GroundItem[]>;
  advancementVersion: number;
  character: CharacterState;
  clock: ClockState;
  monsters: Record<AreaId, SpawnedMonster[]>;
  restLocked: boolean;
  deathCause: string | null;
  log: LogEntry[];
  playLog: PlayLogEntry[];
  sneaking: boolean;
  sprintRecovery: boolean;
  portalActive: boolean;
  coins: number;
  flags: Record<string, boolean>;
  act: number;
  ending: "bind" | "seal" | null;
  satiety: number;
  wellFedTurns: number;
  resistanceTurns: number;
  knownRecipes: string[];
  nodeHarvests: Record<string, number>;
  npcs: NpcStates;
  quests: QuestLog;
  dialogue: { npcId: string; nodeId: string } | null;
  vendorOpen: string | null;
  vendorSales: Record<string, { day: number; sold: Record<string, number> }>;
}

const DARKNESS_SIGHT = 1;

function visionRadius(state: GameState, map: AreaMap): number {
  if (map.kind === "cave") {
    const lightRadius = lightRadiusOf(state.equipment.light);
    return lightRadius > 0 ? lightRadius : DARKNESS_SIGHT;
  }

  return map.fovRadius;
}

function withVision(state: GameState, areaId: AreaId, player: Position): GameState {
  const area = state.areas[areaId]!;
  const visible = computeFov(area.map, player, visionRadius(state, area.map));
  const remembered = area.remembered.slice();

  for (let index = 0; index < visible.length; index += 1) {
    if (visible[index]) {
      remembered[index] = true;
    }
  }

  return {
    ...state,
    currentArea: areaId,
    player,
    visible,
    areas: {
      ...state.areas,
      [areaId]: {
        ...area,
        remembered,
      },
    },
  };
}

function spawnForArea(
  map: AreaMap,
  seed: number,
  areaId: AreaId,
  depth: number,
  site: string | null,
): SpawnedMonster[] {
  return spawnMonsters(map, seed, areaId, depth, site);
}

export interface GameCreateOptions {
  /** Explicit calendar year for the run's randomized start timestamp. */
  startYear?: number;
  /** Explicit start timestamp; tests use this to pin the calendar. */
  startTimestamp?: number;
}

export function createGame(
  seed: number,
  creation?: CharacterCreationInput,
  options: GameCreateOptions = {},
): GameState {
  const normalizedSeed = seed >>> 0;
  const startTimestamp =
    options.startTimestamp ??
    startTimestampForSeed(normalizedSeed, options.startYear ?? new Date().getFullYear());
  const world = generateWorld(normalizedSeed);
  const areas: Record<AreaId, AreaState> = {};
  const groundItems: Record<AreaId, GroundItem[]> = {};
  const monsters: Record<AreaId, SpawnedMonster[]> = {};
  const starterKit = createStarterKit();
  let inventory = starterKit.inventory;

  if (creation) {
    for (const extra of CALLINGS[creation.calling]?.startingItems ?? []) {
      inventory = addStack(inventory, {
        id: extra.itemId,
        count: extra.count,
        quality: "plain",
      });
    }
  }

  for (const [id, map] of Object.entries(world.areas)) {
    areas[id] = {
      map,
      remembered: Array.from({ length: map.width * map.height }, () => false),
    };
    groundItems[id] = createGroundItems(
      map,
      normalizedSeed,
      id,
      world.cavePlan.levels[id]?.site ?? null,
    );
    const level = world.cavePlan.levels[id];
    monsters[id] = level ? spawnForArea(map, normalizedSeed, id, level.depth, level.site) : [];
  }

  const homeMap = world.areas.home;

  if (homeMap) {
    const note = {
      x: homeMap.width - 5,
      y: homeMap.height - 2,
    };
    groundItems.home = [
      ...(groundItems.home ?? []).filter((item) => item.x !== note.x || item.y !== note.y),
      {
        x: note.x,
        y: note.y,
        stack: { id: "grandmothers_notes", count: 1, quality: "plain" },
      },
    ];
  }

  const portalActive = creation ? false : true;
  const state: GameState = {
    seed: normalizedSeed,
    areas,
    currentArea: world.startArea,
    player: world.startPlayer,
    visible: [],
    turns: 0,
    visited: [world.startArea],
    cavePlan: world.cavePlan,
    inventory,
    equipment: starterKit.equipment,
    groundItems,
    advancementVersion: ADVANCEMENT_VERSION,
    character: createCharacter(creation),
    clock: createClock(startTimestamp),
    monsters,
    restLocked: false,
    deathCause: null,
    log: [
      {
        turn: 0,
        message: portalActive
          ? "You stand in the backyard. The portal to the Under hums quietly."
          : "You stand in the backyard. The ring in the yard is silent under the storm clouds.",
        tone: "info",
      },
    ],
    playLog: [],
    sneaking: false,
    sprintRecovery: false,
    portalActive,
    coins: STARTING_COINS,
    flags: {},
    act: 1,
    ending: null,
    satiety: ADVANCEMENT.hunger.startingSatiety,
    wellFedTurns: 0,
    resistanceTurns: 0,
    knownRecipes: [...STARTING_RECIPE_IDS],
    nodeHarvests: {},
    npcs: createNpcsForWorld(normalizedSeed, world.areas, {
      town: [`${world.startPlayer.x},${world.startPlayer.y}`],
    }),
    quests: createQuestLog(normalizedSeed),
    dialogue: null,
    vendorOpen: null,
    vendorSales: {},
  };

  return withVision(state, world.startArea, world.startPlayer);
}

function tileAt(area: AreaState, x: number, y: number): Tile {
  return area.map.tiles[y * area.map.width + x]!;
}

export function isPlayerAlive(state: GameState): boolean {
  return state.character.hp > 0 && state.ending === null;
}

interface TurnOptions {
  rest?: boolean;
  skipMonsters?: boolean;
  pursuit?: PursuitContext;
  seconds?: number;
}

function endPlayerTurn(state: GameState, options: TurnOptions = {}): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const turns = state.turns + 1;
  const seconds = options.seconds ?? ADVANCEMENT.time.baseActionSeconds;
  const clock = options.rest ? nextDayClock(state.clock) : advanceClock(state.clock, seconds);
  const elapsed = clock.timestamp - state.clock.timestamp;
  const visible = withVision({ ...state, turns, clock }, state.currentArea, state.player);

  const ended =
    options.rest || options.skipMonsters ? visible : runMonsterTurn(visible, options.pursuit);

  return applyHunger(ended, elapsed);
}

function addCombatLog(
  state: GameState,
  message: string,
  tone: LogTone,
  turn = state.turns,
): GameState {
  return {
    ...state,
    log: appendLog(state.log, { turn, message, tone }),
  };
}

function chebyshev(a: Position, b: Position): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function findAdjacentTile(
  state: GameState,
  predicate: (tile: Tile) => boolean,
): { position: Position; tile: Tile; dx: number; dy: number } | null {
  const area = state.areas[state.currentArea]!;

  for (const [dx, dy] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const position = { x: state.player.x + dx, y: state.player.y + dy };

    if (
      position.x < 0 ||
      position.y < 0 ||
      position.x >= area.map.width ||
      position.y >= area.map.height
    ) {
      continue;
    }

    const tile = tileAt(area, position.x, position.y);

    if (predicate(tile)) {
      return { position, tile, dx, dy };
    }
  }

  return null;
}

function isStudyTile(tile: Tile): boolean {
  return tile === "desk" || tile === "books" || tile === "notes";
}

function studyChallenge(tile: Tile): number {
  if (tile === "desk" || tile === "books" || tile === "notes") {
    return baseChallenge(ADVANCEMENT.abilities.challenges.study[tile]);
  }

  return baseChallenge(0);
}

function reflectSpot(state: GameState): Position | null {
  const area = state.areas[state.currentArea]!;

  if (tileAt(area, state.player.x, state.player.y) === "reflect") {
    return state.player;
  }

  const adjacent = findAdjacentTile(state, (tile) => tile === "reflect");
  return adjacent ? adjacent.position : null;
}

function highestNoticeChallenge(state: GameState): number | null {
  const area = state.areas[state.currentArea]!;
  let highest: number | null = null;

  for (const monster of state.monsters[state.currentArea] ?? []) {
    if (monster.hp <= 0) {
      continue;
    }

    const visible = state.visible[monster.y * area.map.width + monster.x] === true;
    const adjacent = chebyshev(monster, state.player) <= 1;

    if (!visible && !adjacent) {
      continue;
    }

    const definition = getMonsterDefinition(monster.species);

    if (!definition) {
      continue;
    }

    const challenge = monsterChallenge(definition);
    highest = highest === null ? challenge : Math.max(highest, challenge);
  }

  return highest;
}

function buildPursuit(previous: GameState, current: GameState): PursuitContext {
  if (previous.currentArea !== current.currentArea) {
    return {};
  }

  const map = current.areas[current.currentArea]!.map;
  const fleeingFrom = new Set<string>();
  const chasing = new Set<string>();

  for (const monster of current.monsters[current.currentArea] ?? []) {
    if (monster.hp <= 0) {
      continue;
    }

    const visible = current.visible[monster.y * map.width + monster.x] === true;
    const adjacent = chebyshev(monster, current.player) <= 1;
    const aware = adjacent || (!current.sneaking && visible);

    if (!aware) {
      continue;
    }

    const before = chebyshev(monster, previous.player);
    const after = chebyshev(monster, current.player);

    if (after > before) {
      fleeingFrom.add(monster.id);
    } else if (after < before) {
      chasing.add(monster.id);
    }
  }

  return { fleeingFrom, chasing };
}

function climbChallenge(tile: Tile): number {
  if (tile === "fence" || tile === "ledge" || tile === "rubble") {
    return baseChallenge(ADVANCEMENT.abilities.challenges.climb[tile]);
  }

  return baseChallenge(0);
}

function climbLanding(state: GameState, target: Position, dx: number, dy: number): Position | null {
  const area = state.areas[state.currentArea]!;
  const landing = { x: target.x + dx, y: target.y + dy };

  if (
    landing.x < 0 ||
    landing.y < 0 ||
    landing.x >= area.map.width ||
    landing.y >= area.map.height ||
    !isWalkable(tileAt(area, landing.x, landing.y)) ||
    area.map.transitions[landing.y * area.map.width + landing.x]
  ) {
    return null;
  }

  if (monsterAt(state, landing) || npcAt(state, landing)) {
    return null;
  }

  return landing;
}

const CLIMB_DIRECTIONS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
] as const;

function climbableSpot(state: GameState): { tile: Tile; dx: number; dy: number } | null {
  const area = state.areas[state.currentArea]!;

  for (const [dx, dy] of CLIMB_DIRECTIONS) {
    const target = { x: state.player.x + dx, y: state.player.y + dy };

    if (target.x < 0 || target.y < 0 || target.x >= area.map.width || target.y >= area.map.height) {
      continue;
    }

    const tile = tileAt(area, target.x, target.y);

    if (isClimbable(tile) && climbLanding(state, target, dx, dy)) {
      return { tile, dx, dy };
    }
  }

  return null;
}

function climbAttempt(
  state: GameState,
  target: Position,
  dx: number,
  dy: number,
): GameState | null {
  const area = state.areas[state.currentArea]!;
  const landing = climbLanding(state, target, dx, dy);

  if (!landing) {
    return null;
  }

  const tile = tileAt(area, target.x, target.y);
  const challenge = climbChallenge(tile);
  const abilityValue = state.character.abilities.agility.value;
  const turn = state.turns + 1;
  const check = abilityCheck(
    state.seed,
    `interaction:${state.currentArea}:${state.turns}:climb:${target.x},${target.y}`,
    abilityValue,
    challenge,
    effectiveSkillCheckBonus(state.character, "athletics") + wellFedBonus(state),
  );
  const name = tile === "fence" ? "fence" : tile === "ledge" ? "ledge" : "rubble";
  let next = addCombatLog(
    state,
    check.success ? `You climb over the ${name}.` : `You fail to climb the ${name}.`,
    "info",
    turn,
  );
  next = awardAbilityPractice(next, "agility", challenge, { turn });
  next = awardSkillPractice(next, "athletics", challenge, { turn });
  next = awardCheckLuck(next, check, abilityValue, { turn });

  if (check.success) {
    next = { ...next, player: landing };
  }

  return next;
}

function enterTransition(state: GameState, transition: Transition): GameState {
  const isNewArea = !state.visited.includes(transition.to);
  const visited = isNewArea ? [...state.visited, transition.to] : state.visited;
  let areas = state.areas;
  let groundItems = state.groundItems;
  let monsters = state.monsters;
  let npcs = state.npcs;
  let enteredName: string;

  if (!areas[transition.to]) {
    const spec = state.cavePlan.levels[transition.to]!;
    const map = generateCaveLevel(spec);
    enteredName = map.name;
    areas = {
      ...areas,
      [transition.to]: {
        map,
        remembered: Array.from({ length: map.width * map.height }, () => false),
      },
    };
    groundItems = {
      ...groundItems,
      [transition.to]: createGroundItems(map, state.seed, transition.to, spec.site),
    };
    const spawnedMonsters = spawnForArea(map, state.seed, transition.to, spec.depth, spec.site);
    monsters = {
      ...monsters,
      [transition.to]: spawnedMonsters,
    };
    const occupied = new Set(
      spawnedMonsters
        .filter((monster) => monster.hp > 0)
        .map((monster) => `${monster.x},${monster.y}`),
    );
    occupied.add(`${transition.arrival.x},${transition.arrival.y}`);
    npcs = {
      ...npcs,
      [transition.to]: createNpcsForArea(state.seed, transition.to, map, occupied),
    };
  } else {
    enteredName = areas[transition.to]!.map.name;
  }

  let next: GameState = {
    ...state,
    areas,
    groundItems,
    monsters,
    npcs,
    visited,
    currentArea: transition.to,
    player: transition.arrival,
    restLocked: isNewArea ? false : state.restLocked,
  };

  if (isNewArea) {
    next = addCombatLog(next, `You enter ${enteredName}.`, "info", state.turns + 1);
    const depth = state.cavePlan.levels[transition.to]?.depth ?? 0;
    const challenge = baseChallenge(depth * ADVANCEMENT.abilities.challenges.explore.perDepth);
    next = awardAbilityPractice(next, "wisdom", challenge, {
      turn: state.turns + 1,
    });
  }

  const site = state.cavePlan.levels[transition.to]?.site ?? undefined;
  next = advanceQuests(next, {
    type: "visit",
    areaId: transition.to,
    site,
  });

  return next;
}

type MoveMode = "walk" | "sprint";

function moveAction(state: GameState, deltaX: number, deltaY: number, mode: MoveMode): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  if (state.sprintRecovery) {
    const recovering = addCombatLog(
      { ...state, sprintRecovery: false },
      "You catch your breath.",
      "info",
      state.turns + 1,
    );
    return endPlayerTurn(recovering);
  }

  const dx = Math.sign(deltaX);
  const dy = Math.sign(deltaY);

  if (dx === 0 && dy === 0) {
    return state;
  }

  const diagonal = dx !== 0 && dy !== 0;
  const moveMode = mode === "sprint" ? "sprint" : state.sneaking ? "sneak" : "walk";
  const allowance = movementAllowanceFor(state, moveMode);
  let next = state;
  let steps = 0;
  let special = false;
  let specialSeconds = 0;

  for (let stepIndex = 0; stepIndex < allowance; stepIndex += 1) {
    const area = next.areas[next.currentArea]!;
    const x = next.player.x + dx;
    const y = next.player.y + dy;

    if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
      break;
    }

    const target = monsterAt(next, { x, y });

    if (target) {
      if (stepIndex === 0) {
        next = attackMonster(next, target.id);
        special = true;
        specialSeconds = ADVANCEMENT.time.baseActionSeconds;
      }
      break;
    }

    if (npcAt(next, { x, y })) {
      break;
    }

    const tile = tileAt(area, x, y);

    if (isClimbable(tile)) {
      if (stepIndex === 0) {
        const climbed = climbAttempt(next, { x, y }, dx, dy);

        if (climbed) {
          next = climbed;
          special = true;
          specialSeconds = ADVANCEMENT.time.baseActionSeconds;
        }
      }
      break;
    }

    if (!isWalkable(tile)) {
      break;
    }

    const transition = area.map.transitions[y * area.map.width + x];

    if (transition) {
      if (stepIndex === 0) {
        if (tile === "portal") {
          next = advanceQuests(next, { type: "visit", tile: "portal" });
        }

        if (tile === "portal" && !next.portalActive) {
          next = {
            ...next,
            log: appendLog(next.log, {
              turn: next.turns,
              message: "The ring in the yard is dark. Grandmother's notes might explain it.",
              tone: "info",
            }),
          };
          special = true;
          specialSeconds = moveSecondsFor(state, 1, diagonal);
          break;
        }

        next = enterTransition(next, transition);
        special = true;
        specialSeconds = moveSecondsFor(state, 1, diagonal);
      }
      break;
    }

    next = { ...next, player: { x, y } };
    steps += 1;
  }

  if (steps === 0 && !special) {
    return state;
  }

  const turn = state.turns + 1;
  const sprinted = mode === "sprint" && steps > 0;

  if (state.sneaking && mode !== "sprint" && steps > 0) {
    const challenge = highestNoticeChallenge(state);

    if (challenge !== null) {
      next = awardAbilityPractice(next, "agility", challenge, { turn });
      next = awardSkillPractice(next, "stealth", challenge, { turn });
    }
  }

  if (sprinted) {
    const sprintChallenge =
      state.character.abilities.speed.value + ADVANCEMENT.abilities.challenges.sprint.abilityOffset;
    next = awardAbilityPractice(next, "speed", sprintChallenge, { turn });
    next = awardSkillPractice(next, "athletics", sprintChallenge, { turn });
    next = { ...next, sprintRecovery: true, sneaking: false };
  } else if (mode === "sprint") {
    next = { ...next, sneaking: false };
  }

  if (isOverCapacity(state)) {
    const challenge = encumbranceChallenge(state);
    next = awardAbilityPractice(next, "strength", challenge, { turn });
    next = awardSkillPractice(next, "athletics", challenge, { turn });
  }

  const awareness = withVision(next, next.currentArea, next.player);
  const pursuit = buildPursuit(state, awareness);
  const seconds =
    steps > 0
      ? moveSecondsFor(state, steps, diagonal)
      : specialSeconds > 0
        ? specialSeconds
        : ADVANCEMENT.time.baseActionSeconds;

  return endPlayerTurn(next, { pursuit, seconds });
}

export function moveGame(state: GameState, deltaX: number, deltaY: number): GameState {
  return moveAction(state, deltaX, deltaY, "walk");
}

export function sprintGame(state: GameState, deltaX: number, deltaY: number): GameState {
  return moveAction(state, deltaX, deltaY, "sprint");
}

function finishItemAction(state: GameState): GameState {
  return endPlayerTurn(state);
}

function itemActionLabel(stack: ItemStack): string {
  const name = getItemDefinition(stack.id)?.name ?? stack.id;
  const quality = stack.quality === "plain" ? "" : `${QUALITY_NAMES[stack.quality]} `;
  return `${quality}${name}`;
}

function actionCheck(
  state: GameState,
  ability: AbilityId,
  challenge: number,
  label: string,
  turn: number,
  skill?: SkillId,
): { state: GameState; success: boolean } {
  const value = state.character.abilities[ability].value;
  const bonus =
    (skill ? effectiveSkillCheckBonus(state.character, skill) : 0) + wellFedBonus(state);
  const check = abilityCheck(state.seed, label, value, challenge, bonus);
  let next = awardAbilityPractice(state, ability, challenge, { turn });

  if (skill) {
    next = awardSkillPractice(next, skill, challenge, { turn });
  }

  next = awardCheckLuck(next, check, value, { turn });
  return { state: next, success: check.success };
}

function replaceTile(state: GameState, position: Position, replacement: Tile): GameState {
  const area = state.areas[state.currentArea]!;
  const tiles = area.map.tiles.slice();
  tiles[position.y * area.map.width + position.x] = replacement;

  return {
    ...state,
    areas: {
      ...state.areas,
      [state.currentArea]: {
        ...area,
        map: { ...area.map, tiles },
      },
    },
  };
}

export function studyGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const target = findAdjacentTile(state, isStudyTile);

  if (!target) {
    return state;
  }

  const challenge = studyChallenge(target.tile);
  const turn = state.turns + 1;
  const result = actionCheck(
    state,
    "intelligence",
    challenge,
    `interaction:${state.currentArea}:${state.turns}:study:${target.position.x},${target.position.y}`,
    turn,
    "lore",
  );
  const next = addCombatLog(
    result.state,
    result.success ? `You study the ${target.tile}.` : `You struggle to study the ${target.tile}.`,
    "info",
    turn,
  );

  return endPlayerTurn(next);
}

export function reflectGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const spot = reflectSpot(state);

  if (!spot) {
    return state;
  }

  const challenge = baseChallenge(ADVANCEMENT.abilities.challenges.reflect);
  const turn = state.turns + 1;
  const result = actionCheck(
    state,
    "wisdom",
    challenge,
    `interaction:${state.currentArea}:${state.turns}:reflect:${spot.x},${spot.y}`,
    turn,
  );
  const next = addCombatLog(
    result.state,
    result.success
      ? "You reflect quietly on what you have learned."
      : "Your thoughts drift before you can settle them.",
    "info",
    turn,
  );

  return endPlayerTurn(next);
}

export function liftGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const target = findAdjacentTile(state, (tile) => tile === "furniture");

  if (!target) {
    return state;
  }

  const challenge = baseChallenge(ADVANCEMENT.abilities.challenges.lift);
  const turn = state.turns + 1;
  const result = actionCheck(
    state,
    "strength",
    challenge,
    `interaction:${state.currentArea}:${state.turns}:lift:${target.position.x},${target.position.y}`,
    turn,
    "athletics",
  );
  let next = addCombatLog(
    result.state,
    result.success ? "You heave the furniture aside." : "The furniture will not budge.",
    "info",
    turn,
  );

  if (result.success) {
    next = replaceTile(next, target.position, "floor");
  }

  return endPlayerTurn(next);
}

export function forceGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const target = findAdjacentTile(state, (tile) => tile === "forceDoor");

  if (!target) {
    return state;
  }

  const challenge = baseChallenge(ADVANCEMENT.abilities.challenges.force);
  const turn = state.turns + 1;
  const result = actionCheck(
    state,
    "strength",
    challenge,
    `interaction:${state.currentArea}:${state.turns}:force:${target.position.x},${target.position.y}`,
    turn,
    "athletics",
  );
  let next = addCombatLog(
    result.state,
    result.success ? "You force the door open." : "The door holds against you.",
    "info",
    turn,
  );

  if (result.success) {
    next = replaceTile(next, target.position, "floor");
  }

  return endPlayerTurn(next);
}

export function chooseSkillNodeGame(
  state: GameState,
  skillId: SkillId,
  nodeId: string,
  mode: "regular" | "insight",
): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const skill = state.character.skills[skillId];

  if (!skill) {
    return state;
  }

  const choice = selectSkillNode(skill, skillId, nodeId, mode, state.character.insight);

  if (!choice) {
    return state;
  }

  let next: GameState = {
    ...state,
    character: {
      ...state.character,
      insight: state.character.insight - choice.insightSpent,
      skills: {
        ...state.character.skills,
        [skillId]: choice.skill,
      },
    },
  };

  for (const message of choice.messages) {
    next = {
      ...next,
      log: appendLog(next.log, {
        turn: state.turns,
        message,
        tone: "training",
      }),
    };
  }

  const node = getSkillNode(nodeId);
  const learned = (node?.recipes ?? []).filter((recipeId) => !next.knownRecipes.includes(recipeId));

  if (learned.length > 0) {
    next = {
      ...next,
      knownRecipes: [...next.knownRecipes, ...learned],
    };

    for (const recipeId of learned) {
      const recipe = getRecipeDefinition(recipeId);

      next = {
        ...next,
        log: appendLog(next.log, {
          turn: state.turns,
          message: `Recipe learned: ${recipe?.name ?? recipeId}.`,
          tone: "training",
        }),
      };
    }
  }

  return next;
}

export function chooseSpecializationGame(state: GameState, specializationId: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const result = chooseSpecialization(state.character, specializationId);

  if (result.error) {
    return state;
  }

  let next: GameState = { ...state, character: result.character };

  for (const message of result.messages) {
    next = {
      ...next,
      log: appendLog(next.log, {
        turn: state.turns,
        message,
        tone: "training",
      }),
    };
  }

  return next;
}

export function toggleSneakGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const sneaking = !state.sneaking;

  return {
    ...state,
    sneaking,
    log: appendLog(state.log, {
      turn: state.turns,
      message: sneaking ? "You begin sneaking." : "You stop sneaking.",
      tone: "info",
    }),
  };
}

function mirrorSpot(state: GameState): { position: Position } | null {
  return findAdjacentTile(state, (tile) => tile === "mirror");
}

export function groomGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null || !mirrorSpot(state)) {
    return state;
  }

  const challenge = baseChallenge(ADVANCEMENT.social.groom);
  const turn = state.turns + 1;
  let next = {
    ...state,
    log: appendLog(state.log, {
      turn,
      message: "You tidy yourself at the mirror.",
      tone: "info",
    }),
  };
  next = awardAbilityPractice(next, "looks", challenge, { turn });
  return finishItemAction(next);
}

export function openDialogueGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null || state.dialogue || state.vendorOpen) {
    return state;
  }

  const npc = adjacentNpc(state);

  if (!npc) {
    return state;
  }

  const opened = openDialogueState(state, npc.id);

  if (opened === state) {
    return state;
  }

  const ended = finishItemAction(opened);
  return ended.character.hp > 0 ? ended : { ...ended, dialogue: null };
}

export function chooseDialogueGame(state: GameState, choiceId: string): GameState {
  return chooseDialogueState(state, choiceId);
}

export function closeDialogueGame(state: GameState): GameState {
  return closeDialogueState(state);
}

export function buyVendorItemGame(state: GameState, vendorId: string, itemId: string): GameState {
  return buyVendorItem(state, vendorId, itemId);
}

export function sellVendorItemGame(
  state: GameState,
  vendorId: string,
  inventoryIndex: number,
): GameState {
  return sellInventoryItem(state, vendorId, inventoryIndex);
}

export function buyVendorServiceGame(
  state: GameState,
  vendorId: string,
  serviceId: string,
): GameState {
  return buyVendorService(state, vendorId, serviceId);
}

export function closeVendorGame(state: GameState): GameState {
  return state.vendorOpen ? { ...state, vendorOpen: null } : state;
}

export function interactGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null || state.dialogue || state.vendorOpen) {
    return state;
  }

  if (adjacentNpc(state)) {
    return openDialogueGame(state);
  }

  const area = state.areas[state.currentArea]!;

  if (tileAt(area, state.player.x, state.player.y) === "reflect") {
    return reflectGame(state);
  }

  if (findAdjacentTile(state, isStudyTile)) {
    return studyGame(state);
  }

  if (reflectSpot(state)) {
    return reflectGame(state);
  }

  if (mirrorSpot(state)) {
    return groomGame(state);
  }

  if (findAdjacentTile(state, (tile) => tile === "forceDoor")) {
    return forceGame(state);
  }

  if (findAdjacentTile(state, (tile) => tile === "furniture")) {
    return liftGame(state);
  }

  if (findHarvestNode(state)) {
    return harvestGame(state);
  }

  for (const [dx, dy] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const target = {
      x: state.player.x + dx,
      y: state.player.y + dy,
    };

    if (target.x < 0 || target.y < 0 || target.x >= area.map.width || target.y >= area.map.height) {
      continue;
    }

    if (isClimbable(tileAt(area, target.x, target.y))) {
      const climbed = moveGame(state, dx, dy);

      if (climbed !== state) {
        return climbed;
      }
    }
  }

  return state;
}

export function pickupItems(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const area = state.groundItems[state.currentArea] ?? [];
  const here = area.filter((item) => item.x === state.player.x && item.y === state.player.y);

  if (here.length === 0) {
    return state;
  }

  const turn = state.turns + 1;
  const labels = here.map((item) => {
    const label = itemActionLabel(item.stack);
    return item.stack.count > 1 ? `${item.stack.count}× ${label}` : label;
  });
  const message =
    here.length === 1 && here[0]!.stack.count === 1
      ? `You pick up the ${labels[0]}.`
      : `You pick up ${labels.join(", ")}.`;
  let inventory = state.inventory;

  for (const item of here) {
    inventory = addStack(inventory, item.stack);
  }

  let next: GameState = {
    ...state,
    inventory,
    groundItems: {
      ...state.groundItems,
      [state.currentArea]: area.filter(
        (item) => !(item.x === state.player.x && item.y === state.player.y),
      ),
    },
    log: appendLog(state.log, {
      turn,
      message,
      tone: "info",
    }),
  };

  for (const item of here) {
    next = advanceQuests(next, {
      type: "collect",
      itemId: item.stack.id,
      count: item.stack.count,
    });
  }

  return finishItemAction(next);
}

function addGroundStack(ground: GroundItem[], position: Position, stack: ItemStack): GroundItem[] {
  const definition = getItemDefinition(stack.id);

  if (definition?.stackable) {
    const index = ground.findIndex(
      (item) =>
        item.x === position.x &&
        item.y === position.y &&
        item.stack.id === stack.id &&
        item.stack.quality === stack.quality,
    );

    if (index >= 0) {
      const next = ground.slice();
      const existing = next[index]!;
      next[index] = {
        ...existing,
        stack: { ...existing.stack, count: existing.stack.count + stack.count },
      };
      return next;
    }
  }

  return [...ground, { x: position.x, y: position.y, stack }];
}

export function dropInventoryItem(state: GameState, index: number): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const ground = state.groundItems[state.currentArea] ?? [];
  const dropped = { ...stack, count: 1 };
  const turn = state.turns + 1;

  return finishItemAction({
    ...state,
    inventory: removeOne(state.inventory, index),
    groundItems: {
      ...state.groundItems,
      [state.currentArea]: addGroundStack(ground, state.player, dropped),
    },
    log: appendLog(state.log, {
      turn,
      message: `You drop the ${itemActionLabel(stack)}.`,
      tone: "info",
    }),
  });
}

export function equipInventoryItem(state: GameState, index: number): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const definition = getItemDefinition(stack.id);

  if (!definition?.slot) {
    return state;
  }

  const previous = state.equipment[definition.slot];
  const turn = state.turns + 1;
  let inventory = removeOne(state.inventory, index);

  if (previous) {
    inventory = addStack(inventory, previous);
  }

  return finishItemAction({
    ...state,
    inventory,
    equipment: {
      ...state.equipment,
      [definition.slot]: { ...stack, count: 1 },
    },
    log: appendLog(state.log, {
      turn,
      message: `You equip the ${itemActionLabel(stack)}.`,
      tone: "info",
    }),
  });
}

export function activateInventoryItem(state: GameState, index: number): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const definition = getItemDefinition(stack.id);

  if (definition?.use === "equip") {
    return equipInventoryItem(state, index);
  }

  if (definition?.use === "eat") {
    return eatInventoryItem(state, index, definition.name);
  }

  if (definition?.use === "drink") {
    return drinkInventoryItem(state, index, definition.name);
  }

  if (definition?.use === "invoke") {
    return invokeInventoryItem(state, index, definition.name);
  }

  if (definition?.use === "perform") {
    return performInventoryItem(state, index);
  }

  return state;
}

/**
 * Eat the first carried item whose definition marks it as food. This uses the
 * same turn and effect path as activating that item from the pack, without a
 * prompt.
 */
export function quickEatGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const index = state.inventory.findIndex((stack) => getItemDefinition(stack.id)?.use === "eat");

  if (index < 0) {
    return state;
  }

  return activateInventoryItem(state, index);
}

export function drinkInventoryItem(state: GameState, index: number, name: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const definition = getItemDefinition(stack.id);

  if (definition?.use !== "drink") {
    return state;
  }

  const turn = state.turns + 1;
  const quality = stack.quality === "fine" ? 1.25 : stack.quality === "masterwork" ? 1.5 : 1;
  const restored = Math.round((definition.satiety ?? 0) * quality);
  const healed = Math.round((definition.heal ?? 0) * quality);
  const satiety = Math.min(ADVANCEMENT.hunger.maxSatiety, state.satiety + restored);
  const wellFedTurns =
    definition.wellFedTurns !== undefined
      ? Math.max(state.wellFedTurns, Math.round(definition.wellFedTurns * quality))
      : state.wellFedTurns;
  const resistanceTurns =
    definition.resistanceTurns !== undefined
      ? Math.max(state.resistanceTurns, Math.round(definition.resistanceTurns * quality))
      : state.resistanceTurns;
  const nextHp = Math.min(state.character.maxHp, state.character.hp + healed);
  const restoredHealth = nextHp - state.character.hp;
  const parts: string[] = [];

  if (restoredHealth > 0) {
    parts.push(`You recover ${restoredHealth} health`);
  }

  if (restored > 0) {
    parts.push(`satiety rises to ${hungerStage(satiety).toLowerCase()}`);
  }

  if (definition.wellFedTurns !== undefined) {
    parts.push("you feel well fed");
  }

  if (definition.resistanceTurns !== undefined) {
    parts.push("the air around you feels warded");
  }

  const next: GameState = {
    ...state,
    satiety,
    wellFedTurns,
    resistanceTurns,
    inventory: removeOne(state.inventory, index),
    character: restoredHealth > 0 ? { ...state.character, hp: nextHp } : state.character,
    log: appendLog(state.log, {
      turn,
      message: `You drink the ${name}.${parts.length > 0 ? ` ${parts.join("; ")}.` : ""}`,
      tone: "info",
    }),
  };
  return finishItemAction(next);
}

export function invokeInventoryItem(state: GameState, index: number, name: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];
  const definition = stack ? getItemDefinition(stack.id) : undefined;

  if (!stack || definition?.use !== "invoke") {
    return state;
  }

  const charges = stack.charges ?? definition.charges ?? 0;

  if (charges <= 0) {
    return {
      ...state,
      log: appendLog(state.log, {
        turn: state.turns,
        message: `The ${name.toLowerCase()} has no charges left.`,
        tone: "info",
      }),
    };
  }

  const turn = state.turns + 1;
  const quality = stack.quality === "fine" ? 1.25 : stack.quality === "masterwork" ? 1.5 : 1;
  const nextHp = Math.min(
    state.character.maxHp,
    state.character.hp + Math.round((definition.heal ?? 0) * quality),
  );
  const restoredHealth = nextHp - state.character.hp;
  const satiety = Math.min(
    ADVANCEMENT.hunger.maxSatiety,
    state.satiety + Math.round((definition.satiety ?? 0) * quality),
  );
  const wellFedTurns =
    definition.wellFedTurns !== undefined
      ? Math.max(state.wellFedTurns, Math.round(definition.wellFedTurns * quality))
      : state.wellFedTurns;
  const resistanceTurns =
    definition.resistanceTurns !== undefined
      ? Math.max(state.resistanceTurns, Math.round(definition.resistanceTurns * quality))
      : state.resistanceTurns;
  let inventory = state.inventory.slice();
  inventory[index] = { ...stack, charges: charges - 1 };

  if (definition.recharge) {
    inventory = inventory.map((entry, entryIndex) => {
      if (entryIndex === index) {
        return entry;
      }

      const itemDefinition = getItemDefinition(entry.id);
      const chargesForItem = itemDefinition?.charges;
      return chargesForItem !== undefined && !itemDefinition?.recharge
        ? { ...entry, charges: chargesForItem }
        : entry;
    });
  }

  const equipment = definition.recharge
    ? (Object.fromEntries(
        Object.entries(state.equipment).map(([slot, entry]) => {
          const itemDefinition = entry ? getItemDefinition(entry.id) : undefined;
          const chargesForItem = itemDefinition?.charges;
          return [
            slot,
            chargesForItem !== undefined && entry && !itemDefinition?.recharge
              ? { ...entry, charges: chargesForItem }
              : entry,
          ];
        }),
      ) as Equipment)
    : state.equipment;
  const parts: string[] = [];

  if (restoredHealth > 0) {
    parts.push(`you recover ${restoredHealth} health`);
  }

  if (definition.wellFedTurns !== undefined) {
    parts.push("steadying light settles on you");
  }

  if (definition.resistanceTurns !== undefined) {
    parts.push("a ward settles over you");
  }

  if (definition.recharge) {
    parts.push("the charged gear is whole again");
  }

  let next: GameState = {
    ...state,
    inventory,
    equipment,
    satiety,
    wellFedTurns,
    resistanceTurns,
    character: restoredHealth > 0 ? { ...state.character, hp: nextHp } : state.character,
    log: appendLog(state.log, {
      turn,
      message: `You invoke the ${name}.${parts.length > 0 ? ` ${parts.join("; ")}.` : ""} ${charges - 1} charge${charges - 1 === 1 ? "" : "s"} remain.`,
      tone: "info",
    }),
  };

  if (
    definition.backlashChance !== undefined &&
    definition.backlashChance > 0 &&
    new Rng(deriveSeed(state.seed, `invoke:${stack.id}:${state.turns}:${charges}`)).next() <
      definition.backlashChance
  ) {
    const damage = definition.backlashDamage ?? 2;
    const hp = Math.max(0, next.character.hp - damage);
    next = {
      ...next,
      character: { ...next.character, hp },
      deathCause: hp <= 0 ? "Killed by an enchantment backlash." : next.deathCause,
      log: appendLog(next.log, {
        turn,
        message: `The ${name.toLowerCase()} backlashes. You lose ${damage} health.`,
        tone: "danger",
      }),
    };
  }

  return finishItemAction(next);
}

export function performInventoryItem(state: GameState, index: number): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];
  const definition = stack ? getItemDefinition(stack.id) : undefined;

  if (!stack || definition?.use !== "perform") {
    return state;
  }

  const area = state.areas[state.currentArea]!;
  const audience = (state.npcs[state.currentArea] ?? []).some(
    (npc) => state.visible[npc.y * area.map.width + npc.x] === true,
  );
  const turn = state.turns + 1;

  if (!audience) {
    return finishItemAction({
      ...state,
      log: appendLog(state.log, {
        turn,
        message: `You tap the ${definition.name}, but no one is listening.`,
        tone: "info",
      }),
    });
  }

  const challenge = baseChallenge(ADVANCEMENT.social.perform);
  const value = state.character.abilities.musicality.value;
  const check = abilityCheck(
    state.seed,
    `social:${state.currentArea}:${state.turns}:perform:${stack.id}`,
    value,
    challenge,
    effectiveSkillCheckBonus(state.character, "performance") + wellFedBonus(state),
  );
  let next = {
    ...state,
    log: appendLog(state.log, {
      turn,
      message: check.success
        ? `You play the ${definition.name}. A few heads turn.`
        : `You play the ${definition.name}, but the tune slips.`,
      tone: "info",
    }),
  };
  next = awardAbilityPractice(next, "musicality", challenge, { turn });
  next = awardSkillPractice(next, "performance", challenge, { turn });
  next = awardCheckLuck(next, check, value, { turn });
  return finishItemAction(next);
}

export function eatInventoryItem(state: GameState, index: number, name: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const stack = state.inventory[index];

  if (!stack) {
    return state;
  }

  const turn = state.turns + 1;
  const definition = getItemDefinition(stack.id);
  const offset = ADVANCEMENT.abilities.challenges.eat[stack.id] ?? 0;
  const quality = stack.quality === "fine" ? 1.25 : stack.quality === "masterwork" ? 1.5 : 1;
  const restored = Math.round((definition?.satiety ?? 0) * quality);
  const healed = Math.round((definition?.heal ?? 0) * quality);
  const satiety = Math.min(ADVANCEMENT.hunger.maxSatiety, state.satiety + restored);
  const meal = definition?.tags.includes("meal") === true;
  let next: GameState = {
    ...state,
    satiety,
    wellFedTurns: meal ? ADVANCEMENT.hunger.mealBuffTurns : state.wellFedTurns,
    inventory: removeOne(state.inventory, index),
    character:
      healed > 0
        ? { ...state.character, hp: Math.min(state.character.maxHp, state.character.hp + healed) }
        : state.character,
    log: appendLog(state.log, {
      turn,
      message: `You eat the ${name}.${restored > 0 ? ` Satiety: ${hungerStage(satiety).toLowerCase()}.` : ""}${meal ? " You feel well fed." : ""}`,
      tone: "info",
    }),
  };
  if (definition?.risk && definition.risk > 0) {
    const rng = new Rng(deriveSeed(state.seed, `raw-food:${stack.id}:${turn}`));

    if (rng.next() < definition.risk) {
      const hp = Math.max(0, next.character.hp - 2);
      next = {
        ...next,
        character: { ...next.character, hp },
        deathCause: hp <= 0 ? "Sickened by raw cave food." : next.deathCause,
        log: appendLog(next.log, {
          turn,
          message: "The raw food turns your stomach. You lose 2 health.",
          tone: "danger",
        }),
      };
    }
  }

  next = awardAbilityPractice(next, "healthiness", baseChallenge(offset), { turn });
  return finishItemAction(next);
}

export function unequipInventorySlot(state: GameState, slot: keyof Equipment): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const equipped = state.equipment[slot];

  if (!equipped) {
    return state;
  }

  const turn = state.turns + 1;

  return finishItemAction({
    ...state,
    inventory: addStack(state.inventory, equipped),
    equipment: { ...state.equipment, [slot]: null },
    log: appendLog(state.log, {
      turn,
      message: `You unequip the ${itemActionLabel(equipped)}.`,
      tone: "info",
    }),
  });
}

export function throwInventoryItem(state: GameState, index: number, targetId?: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const next = throwItem(state, index, targetId);

  if (next === state) {
    return state;
  }

  return endPlayerTurn(next);
}

export function fireRangedWeaponGame(state: GameState, targetId?: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const next = fireItem(state, targetId);

  if (next === state) {
    return state;
  }

  return endPlayerTurn(next);
}

export function throwNearestInventoryItem(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  let bestIndex = -1;
  let bestDamage = -1;

  for (let index = 0; index < state.inventory.length; index += 1) {
    const stack = state.inventory[index]!;
    const damage = getItemDefinition(stack.id)?.thrownDamage;

    if (damage !== undefined && damage > bestDamage) {
      bestIndex = index;
      bestDamage = damage;
    }
  }

  if (bestIndex < 0) {
    return state;
  }

  return throwInventoryItem(state, bestIndex);
}

function harvestNodeKey(areaId: string, position: Position): string {
  return `${areaId}:${position.x},${position.y}`;
}

function findHarvestNode(
  state: GameState,
): { position: Position; tile: "oreVein" | "herbPatch" } | null {
  const found = findAdjacentTile(state, (tile) => tile === "oreVein" || tile === "herbPatch");

  return found ? { position: found.position, tile: found.tile as "oreVein" | "herbPatch" } : null;
}

function nodeHarvestedToday(state: GameState, position: Position): boolean {
  return state.nodeHarvests[harvestNodeKey(state.currentArea, position)] === state.clock.day;
}

export function harvestGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  const node = findHarvestNode(state);

  if (!node) {
    return state;
  }

  if (nodeHarvestedToday(state, node.position)) {
    return {
      ...state,
      log: appendLog(state.log, {
        turn: state.turns,
        message:
          node.tile === "oreVein"
            ? "This ore vein has already been worked today."
            : "This herb patch has already been picked today.",
        tone: "info",
      }),
    };
  }

  const turn = state.turns + 1;
  const mining = node.tile === "oreVein";
  const ability = mining ? "strength" : "wisdom";
  const challenge = baseChallenge(1);
  const result = actionCheck(
    state,
    ability,
    challenge,
    `harvest:${state.currentArea}:${node.position.x},${node.position.y}:${turn}`,
    turn,
    mining ? undefined : "survival",
  );
  let next = result.state;
  const area = state.areas[state.currentArea]!;
  const tile = tileAt(area, node.position.x, node.position.y);

  if (result.success) {
    const itemId = mining ? "iron_ore" : "wild_herbs";
    next = {
      ...next,
      inventory: addStack(next.inventory, { id: itemId, count: 1, quality: "plain" }),
      nodeHarvests: {
        ...next.nodeHarvests,
        [harvestNodeKey(state.currentArea, node.position)]: state.clock.day,
      },
      log: appendLog(next.log, {
        turn,
        message: mining
          ? "You break the ore free and pocket a piece of iron ore."
          : "You gather a careful bundle of wild herbs.",
        tone: "info",
      }),
    };
    next = advanceQuests(next, { type: "collect", itemId, count: 1 });
  } else {
    next = {
      ...next,
      log: appendLog(next.log, {
        turn,
        message: mining
          ? `You work the ${tileName(tile).toLowerCase()} but fail to break anything free.`
          : `You search the ${tileName(tile).toLowerCase()} but find nothing usable.`,
        tone: "info",
      }),
    };
  }

  return finishItemAction(next);
}

export function craftRecipeGame(state: GameState, recipeId: string): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null || state.dialogue || state.vendorOpen) {
    return state;
  }

  const recipe = getRecipeDefinition(recipeId);

  if (!recipe) {
    return state;
  }

  const status = recipeStatus(state, recipe);

  if (!status.canCraft) {
    return state;
  }

  const turn = state.turns + 1;
  const challenge = baseChallenge(recipe.difficulty);
  const abilityValue = state.character.abilities[recipe.ability].value;
  const check = abilityCheck(
    state.seed,
    `craft:${recipe.id}:${turn}`,
    abilityValue,
    challenge,
    effectiveSkillCheckBonus(state.character, recipe.skill) + wellFedBonus(state),
  );
  let next: GameState = {
    ...state,
    restLocked: false,
    inventory: consumeRecipeInputs(state.inventory, recipe),
  };
  next = awardAbilityPractice(next, recipe.ability, challenge, { turn });
  next = awardSkillPractice(next, recipe.skill, challenge, { turn });
  next = awardCheckLuck(next, check, abilityValue, { turn });

  if (check.success) {
    const quality = craftQuality(check);
    const definition = getItemDefinition(recipe.output);
    next = {
      ...next,
      inventory: addStack(next.inventory, {
        id: recipe.output,
        count: recipe.outputCount,
        quality,
        ...(definition?.charges !== undefined ? { charges: definition.charges } : {}),
      }),
      log: appendLog(next.log, {
        turn,
        message: `You craft ${recipe.outputCount}× ${definition?.name ?? recipe.output}${
          quality === "plain" ? "" : ` (${QUALITY_NAMES[quality].toLowerCase()})`
        }.`,
        tone: "reward",
      }),
    };
    next = advanceQuests(next, {
      type: "craft",
      skillId: recipe.skill,
      recipeId: recipe.id,
      site: state.cavePlan.levels[state.currentArea]?.site ?? undefined,
      itemTags: definition?.tags ?? [],
    });
    next = advanceQuests(next, {
      type: "collect",
      itemId: recipe.output,
      count: recipe.outputCount,
    });
  } else {
    if (recipe.skill === "alchemy") {
      next = {
        ...next,
        inventory: addStack(next.inventory, {
          id: "alchemy_sludge",
          count: 1,
          quality: "plain",
        }),
      };
    }

    if (check.criticalFailure) {
      const hp = Math.max(0, next.character.hp - ADVANCEMENT.crafting.mishapDamage);
      next = {
        ...next,
        character: { ...next.character, hp },
        deathCause: hp <= 0 ? "Killed in a crafting mishap." : next.deathCause,
        log: appendLog(next.log, {
          turn,
          message:
            recipe.skill === "cooking"
              ? `The ${recipe.name.toLowerCase()} spoils and the pan spits. You lose ${ADVANCEMENT.crafting.mishapDamage} health.`
              : recipe.skill === "alchemy"
                ? `The mixture backlashes and the glass spits. You lose ${ADVANCEMENT.crafting.mishapDamage} health.`
                : `The ${recipe.name.toLowerCase()} cracks in the heat. You lose ${ADVANCEMENT.crafting.mishapDamage} health.`,
          tone: "danger",
        }),
      };
    } else {
      next = {
        ...next,
        log: appendLog(next.log, {
          turn,
          message:
            recipe.skill === "alchemy"
              ? `You fail to make ${recipe.name.toLowerCase()}. The mixture turns to sludge.`
              : `You fail to make ${recipe.name.toLowerCase()}. The ingredients are spent.`,
          tone: "info",
        }),
      };
    }
  }

  if (!isPlayerAlive(next) || next.deathCause !== null) {
    return next;
  }

  let ended = next;

  for (let turnIndex = 0; turnIndex < recipe.turns; turnIndex += 1) {
    ended = endPlayerTurn(ended);

    if (!isPlayerAlive(ended) || ended.deathCause !== null) {
      break;
    }
  }

  return ended;
}

export function restSpotNear(state: GameState): "bed" | "campfire" | null {
  const area = state.areas[state.currentArea]!;

  for (let y = state.player.y - 1; y <= state.player.y + 1; y += 1) {
    for (let x = state.player.x - 1; x <= state.player.x + 1; x += 1) {
      if (x < 0 || y < 0 || x >= area.map.width || y >= area.map.height) {
        continue;
      }

      const tile = area.map.tiles[y * area.map.width + x]!;

      if (tile === "bed" || tile === "campfire") {
        return tile;
      }
    }
  }

  return null;
}

export function restBlockReason(state: GameState): RestBlocker | null {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return "dead";
  }

  if (!restSpotNear(state)) {
    return "not-resting";
  }

  if (hostileInSight(state)) {
    return "hostile";
  }

  if (state.restLocked) {
    return "rested";
  }

  return null;
}

export function restGame(state: GameState): GameState {
  if (restBlockReason(state) !== null) {
    return state;
  }

  const spot = restSpotNear(state) ?? "bed";
  const restSeconds = nextDayClock(state.clock).timestamp - state.clock.timestamp;
  const heals = restHealsAfter(state, restSeconds);
  const rested: GameState = {
    ...state,
    character: { ...state.character, hp: heals ? state.character.maxHp : state.character.hp },
    restLocked: true,
    sprintRecovery: false,
    log: appendLog(state.log, {
      turn: state.turns + 1,
      message: heals
        ? spot === "bed"
          ? "You sleep in the bed until the next day."
          : "You rest by the campfire until the next day."
        : "You rest until the next day, but hunger keeps you from recovering.",
      tone: "rest",
    }),
  };

  return endPlayerTurn(rested, { rest: true, skipMonsters: true });
}

/**
 * Spend one turn waiting. This runs the normal turn pipeline (clock, monster
 * phase, and hunger) without any campfire rest benefits. Waiting during sprint
 * recovery consumes the recovery turn just like a move does.
 */
export function waitGame(state: GameState): GameState {
  if (!isPlayerAlive(state) || state.deathCause !== null) {
    return state;
  }

  if (state.sprintRecovery) {
    const recovering = addCombatLog(
      { ...state, sprintRecovery: false },
      "You catch your breath.",
      "info",
      state.turns + 1,
    );
    return endPlayerTurn(recovering);
  }

  return endPlayerTurn(state);
}

export interface AvailableAction {
  id: string;
  label: string;
  command: Command;
}

function visibleAudience(state: GameState): boolean {
  const area = state.areas[state.currentArea]!;

  return (state.npcs[state.currentArea] ?? []).some(
    (npc) => state.visible[npc.y * area.map.width + npc.x] === true,
  );
}

/**
 * Actions the player can meaningfully take right now. This is the source for
 * the map's Actions panel, so it follows the same priority order as interact.
 */
export function availableActions(state: GameState): AvailableAction[] {
  if (!isPlayerAlive(state) || state.deathCause !== null || state.dialogue || state.vendorOpen) {
    return [];
  }

  const area = state.areas[state.currentArea]!;
  const actions: AvailableAction[] = [];
  const npc = adjacentNpc(state);
  const study = npc ? null : findAdjacentTile(state, isStudyTile);
  const harvest = npc || study ? null : findHarvestNode(state);
  const climb = npc || study || state.sprintRecovery ? null : climbableSpot(state);

  if (npc) {
    actions.push({
      id: "talk",
      label: `Talk to ${npc.name}`,
      command: { type: "interact" },
    });
  } else if (tileAt(area, state.player.x, state.player.y) === "reflect") {
    actions.push({
      id: "reflect",
      label: "Reflect",
      command: { type: "interact" },
    });
  } else if (study) {
    actions.push({
      id: "study",
      label: `Study the ${tileName(study.tile).toLowerCase()}`,
      command: { type: "interact" },
    });
  } else if (reflectSpot(state)) {
    actions.push({
      id: "reflect",
      label: "Reflect",
      command: { type: "interact" },
    });
  } else if (mirrorSpot(state)) {
    actions.push({
      id: "groom",
      label: "Groom at the mirror",
      command: { type: "interact" },
    });
  } else if (findAdjacentTile(state, (tile) => tile === "forceDoor")) {
    actions.push({
      id: "force",
      label: "Force the door",
      command: { type: "interact" },
    });
  } else if (findAdjacentTile(state, (tile) => tile === "furniture")) {
    actions.push({
      id: "lift",
      label: "Lift the furniture",
      command: { type: "interact" },
    });
  } else if (harvest && !nodeHarvestedToday(state, harvest.position)) {
    actions.push({
      id: harvest.tile === "oreVein" ? "mine" : "forage",
      label: harvest.tile === "oreVein" ? "Mine the ore vein" : "Forage the herb patch",
      command: { type: "interact" },
    });
  } else if (climb) {
    actions.push({
      id: "climb",
      label: `Climb the ${tileName(climb.tile).toLowerCase()}`,
      command: { type: "interact" },
    });
  }

  const here = (state.groundItems[state.currentArea] ?? []).filter(
    (item) => item.x === state.player.x && item.y === state.player.y,
  );

  if (here.length === 1) {
    actions.push({
      id: "pickup",
      label: `Pick up ${itemStackLabel(here[0]!.stack)}`,
      command: { type: "pickup" },
    });
  } else if (here.length > 1) {
    actions.push({
      id: "pickup",
      label: `Pick up ${here.length} items`,
      command: { type: "pickup" },
    });
  }

  const restSpot = restSpotNear(state);

  if (restSpot && restBlockReason(state) === null) {
    actions.push({
      id: "rest",
      label: restSpot === "bed" ? "Rest in the bed" : "Rest at the campfire",
      command: { type: "rest" },
    });
  }

  const instrumentIndex = state.inventory.findIndex(
    (stack) => getItemDefinition(stack.id)?.use === "perform",
  );

  if (instrumentIndex >= 0 && visibleAudience(state)) {
    const name = getItemDefinition(state.inventory[instrumentIndex]!.id)?.name ?? "instrument";
    actions.push({
      id: "perform",
      label: `Perform with the ${name.toLowerCase()}`,
      command: { type: "use", index: instrumentIndex },
    });
  }

  const throwable = state.inventory.some(
    (stack) => getItemDefinition(stack.id)?.thrownDamage !== undefined,
  );

  if (nearestVisibleMonster(state) && throwable) {
    actions.push({
      id: "throw",
      label: "Throw at the nearest visible hostile",
      command: { type: "throwNearest" },
    });
  }

  if (canFireRangedWeapon(state)) {
    const targets = visibleMonsters(state);

    for (const target of targets) {
      const name = getMonsterDefinition(target.species)?.name ?? target.species;
      actions.push({
        id: `fire:${target.id}`,
        label: `Fire at the ${name.toLowerCase()}`,
        command: { type: "fire", targetId: target.id },
      });
    }
  }

  actions.push({
    id: "sneak",
    label: state.sneaking ? "Stop sneaking" : "Sneak",
    command: { type: "toggleSneak" },
  });

  actions.push({
    id: "look",
    label: "Look",
    command: { type: "look" },
  });

  return actions;
}
