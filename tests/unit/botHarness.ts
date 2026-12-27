import { ADVANCEMENT } from "../../src/content/advancement";
import { getItemDefinition } from "../../src/content/items";
import type { EquipSlot, ItemQuality } from "../../src/content/items";
import { currentStageIndex, stageCosts } from "../../src/engine/classes";
import { playerWeaponDamage, visibleMonsters } from "../../src/engine/combat";
import { dispatch } from "../../src/engine/commands";
import type { LogEntry } from "../../src/engine/character";
import { computeFov } from "../../src/engine/fov";
import { isPlayerAlive } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { lightRadiusOf } from "../../src/engine/items";
import type { ItemStack } from "../../src/engine/items";
import { isWalkable } from "../../src/engine/tiles";
import type { Position } from "../../src/engine/tiles";
import type { AreaMap } from "../../src/engine/world";

export type BotOutcome = "win" | "loss" | "timeout" | "stuck";

export type BotActionKind = "attack" | "approach" | "heal" | "explore" | "patrol";

export interface BotOptions {
  /** Maximum player turns spent by the bot, including gear changes. */
  maxTurns?: number;
  /** Heal when HP is at or below this fraction of max HP. */
  healThreshold?: number;
  /** Equip the best available weapon, body armor, and light first. */
  equip?: boolean;
}

export interface BotMetrics {
  outcome: BotOutcome;
  turns: number;
  hpRemaining: number;
  maxHp: number;
  kills: number;
  startingMonsters: number;
  monstersRemaining: number;
  damageTaken: number;
  healingUsed: number;
  healingItemIds: string[];
  attacks: number;
  explorationMoves: number;
  gearActions: number;
  xpGained: number;
  levelsGained: number;
  classStagesGained: number;
  classXpGained: number;
  equippedWeapon: string | null;
  equippedBody: string | null;
  equippedLight: string | null;
  stuckReason: string | null;
}

export interface BotRunResult {
  report: BotMetrics;
  state: GameState;
}

export interface GearSummary {
  weapon: string | null;
  body: string | null;
  light: string | null;
}

export interface GearResult {
  state: GameState;
  actions: number;
  equipped: GearSummary;
}

const EQUIP_SLOTS: readonly EquipSlot[] = ["weapon", "body", "light"];

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function positionKey(x: number, y: number): string {
  return `${x},${y}`;
}

function chebyshev(left: Position, right: Position): number {
  return Math.max(Math.abs(left.x - right.x), Math.abs(left.y - right.y));
}

function qualityFactor(quality: ItemQuality): number {
  return quality === "fine" ? 1.25 : quality === "masterwork" ? 1.5 : 1;
}

function qualityDamageBonus(quality: ItemQuality): number {
  if (quality === "fine") {
    return ADVANCEMENT.combat.fineDamageBonus;
  }

  if (quality === "masterwork") {
    return ADVANCEMENT.combat.masterworkDamageBonus;
  }

  return 0;
}

function gearScore(slot: EquipSlot, stack: ItemStack): number {
  const definition = getItemDefinition(stack.id);

  if (!definition) {
    return Number.NEGATIVE_INFINITY;
  }

  if (slot === "weapon") {
    return (definition.damage ?? 0) + qualityDamageBonus(stack.quality);
  }

  if (slot === "body") {
    return definition.defense ?? 0;
  }

  return definition.lightRadius ?? 0;
}

export function equippedSummary(state: GameState): GearSummary {
  return {
    weapon: state.equipment.weapon?.id ?? null,
    body: state.equipment.body?.id ?? null,
    light: state.equipment.light?.id ?? null,
  };
}

/**
 * Equips better gear through the real equip command. A slot keeps its current
 * item on a tie, so the bot never churns equipment for no gain.
 */
export function equipBestGear(input: GameState): GearResult {
  let state = input;
  let actions = 0;

  if (!isPlayerAlive(state)) {
    return { state, actions, equipped: equippedSummary(state) };
  }

  for (const slot of EQUIP_SLOTS) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const current = state.equipment[slot];
      const currentScore = current ? gearScore(slot, current) : Number.NEGATIVE_INFINITY;
      let bestIndex = -1;
      let bestScore = currentScore;

      state.inventory.forEach((stack, index) => {
        const definition = getItemDefinition(stack.id);

        if (definition?.slot !== slot) {
          return;
        }

        const score = gearScore(slot, stack);

        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      });

      if (bestIndex < 0) {
        break;
      }

      const next = dispatch(state, { type: "equip", index: bestIndex });

      if (next === state) {
        break;
      }

      state = next;
      actions += 1;

      if (!isPlayerAlive(state)) {
        break;
      }
    }
  }

  return { state, actions, equipped: equippedSummary(state) };
}

/**
 * The best real healing item carried right now, or null when HP is above the
 * threshold. Items that heal without backlash are preferred, then the smallest
 * item that restores the missing HP, then the largest heal.
 */
export function bestHealingItem(state: GameState, threshold: number): number | null {
  if (state.character.hp > state.character.maxHp * threshold) {
    return null;
  }

  const missing = state.character.maxHp - state.character.hp;
  let bestIndex: number | null = null;
  let bestBacklash = true;
  let bestAdequate = false;
  let bestHeal = -1;

  state.inventory.forEach((stack, index) => {
    const definition = getItemDefinition(stack.id);

    if (
      !definition ||
      definition.heal === undefined ||
      definition.heal <= 0 ||
      definition.use === undefined ||
      (definition.use !== "eat" && definition.use !== "drink" && definition.use !== "invoke")
    ) {
      return;
    }

    if (definition.use === "invoke") {
      const charges = stack.charges ?? definition.charges ?? 0;

      if (charges <= 0) {
        return;
      }
    }

    const heal = Math.round(definition.heal * qualityFactor(stack.quality));
    const backlash = (definition.backlashChance ?? 0) > 0;
    const adequate = heal >= missing;

    if (bestIndex === null) {
      bestIndex = index;
      bestBacklash = backlash;
      bestAdequate = adequate;
      bestHeal = heal;
      return;
    }

    const better =
      (bestBacklash && !backlash) ||
      (backlash === bestBacklash && !bestAdequate && adequate) ||
      (backlash === bestBacklash &&
        adequate === bestAdequate &&
        (adequate ? heal < bestHeal : heal > bestHeal));

    if (better) {
      bestIndex = index;
      bestBacklash = backlash;
      bestAdequate = adequate;
      bestHeal = heal;
    }
  });

  return bestIndex;
}

/**
 * Recomputes the visible mask from the current player position and light. The
 * engine ends a turn with the monster phase, which can move a monster into or
 * out of the player's view without refreshing `visible`; a player sees the new
 * screen before their next choice.
 */
export function refreshVision(input: GameState): GameState {
  const area = input.areas[input.currentArea];

  if (!area) {
    return input;
  }

  const lightRadius = lightRadiusOf(input.equipment.light);
  const radius =
    area.map.kind === "cave" ? (lightRadius > 0 ? lightRadius : 1) : area.map.fovRadius;
  const visible = computeFov(area.map, input.player, radius);
  const remembered = area.remembered.map((seen, index) => seen || visible[index] === true);

  return {
    ...input,
    visible,
    areas: {
      ...input.areas,
      [input.currentArea]: { ...area, remembered },
    },
  };
}

export function hostilesInArea(state: GameState): number {
  return (state.monsters[state.currentArea] ?? []).filter((monster) => monster.hp > 0).length;
}

function npcPositions(state: GameState): Set<string> {
  return new Set((state.npcs[state.currentArea] ?? []).map((npc) => positionKey(npc.x, npc.y)));
}

function visibleMonsterPositions(state: GameState): Set<string> {
  return new Set(visibleMonsters(state).map((monster) => positionKey(monster.x, monster.y)));
}

function canEnter(
  map: AreaMap,
  x: number,
  y: number,
  blocked: Set<string>,
  npcs: Set<string>,
): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) {
    return false;
  }

  const index = y * map.width + x;

  if (!isWalkable(map.tiles[index]!) || map.transitions[index] !== undefined) {
    return false;
  }

  const key = positionKey(x, y);

  return !blocked.has(key) && !npcs.has(key);
}

function reconstructPath(
  parent: Map<number, number>,
  startIndex: number,
  goalIndex: number,
  width: number,
): Position[] {
  const path: Position[] = [];
  let current = goalIndex;

  while (current !== startIndex) {
    path.push({ x: current % width, y: Math.floor(current / width) });
    const previous = parent.get(current);

    if (previous === undefined) {
      return [];
    }

    current = previous;
  }

  return path.reverse();
}

/**
 * BFS to a tile beside the target. Monsters and NPCs block the route; the
 * target itself is reachable by attacking from an adjacent tile.
 */
function pathToAdjacent(state: GameState, target: Position): Position[] | null {
  const area = state.areas[state.currentArea]!;
  const map = area.map;
  const blocked = visibleMonsterPositions(state);
  const npcs = npcPositions(state);
  const start = state.player;

  if (chebyshev(start, target) <= 1) {
    return [];
  }

  const startIndex = start.y * map.width + start.x;
  const parent = new Map<number, number>([[startIndex, -1]]);
  const queue: Position[] = [start];

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor]!;

    for (const [dx, dy] of DIRECTIONS) {
      const x = current.x + dx;
      const y = current.y + dy;

      if (!canEnter(map, x, y, blocked, npcs)) {
        continue;
      }

      const index = y * map.width + x;

      if (parent.has(index)) {
        continue;
      }

      parent.set(index, current.y * map.width + current.x);

      if (chebyshev({ x, y }, target) <= 1) {
        return reconstructPath(parent, startIndex, index, map.width);
      }

      queue.push({ x, y });
    }
  }

  return null;
}

function pathToPosition(state: GameState, target: Position): Position[] | null {
  const area = state.areas[state.currentArea]!;
  const map = area.map;
  const blocked = visibleMonsterPositions(state);
  const npcs = npcPositions(state);
  const start = state.player;

  if (start.x === target.x && start.y === target.y) {
    return [];
  }

  const startIndex = start.y * map.width + start.x;
  const goalIndex = target.y * map.width + target.x;
  const parent = new Map<number, number>([[startIndex, -1]]);
  const queue: Position[] = [start];

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor]!;

    for (const [dx, dy] of DIRECTIONS) {
      const x = current.x + dx;
      const y = current.y + dy;

      if (!canEnter(map, x, y, blocked, npcs)) {
        continue;
      }

      const index = y * map.width + x;

      if (parent.has(index)) {
        continue;
      }

      parent.set(index, current.y * map.width + current.x);

      if (index === goalIndex) {
        return reconstructPath(parent, startIndex, index, map.width);
      }

      queue.push({ x, y });
    }
  }

  return null;
}

/**
 * Walk to the nearest unexplored tile that borders remembered ground. When the
 * map is fully remembered, sweep toward the nearest remembered tile outside the
 * current field of view so hidden hostiles can be found.
 */
function explorationStep(state: GameState): { path: Position[]; patrol: boolean } | null {
  const area = state.areas[state.currentArea]!;
  const map = area.map;
  const remembered = area.remembered;
  const npcs = npcPositions(state);
  const start = state.player;
  const startIndex = start.y * map.width + start.x;
  const parent = new Map<number, number>([[startIndex, -1]]);
  const queue: Position[] = [start];

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor]!;

    for (const [dx, dy] of DIRECTIONS) {
      const x = current.x + dx;
      const y = current.y + dy;

      if (!canEnter(map, x, y, new Set(), npcs)) {
        continue;
      }

      const index = y * map.width + x;

      if (!remembered[index]) {
        parent.set(index, current.y * map.width + current.x);
        return {
          path: reconstructPath(parent, startIndex, index, map.width),
          patrol: false,
        };
      }

      if (parent.has(index)) {
        continue;
      }

      parent.set(index, current.y * map.width + current.x);
      queue.push({ x, y });
    }
  }

  const patrolParent = new Map<number, number>([[startIndex, -1]]);
  const patrolQueue: Position[] = [start];

  for (let cursor = 0; cursor < patrolQueue.length; cursor += 1) {
    const current = patrolQueue[cursor]!;

    for (const [dx, dy] of DIRECTIONS) {
      const x = current.x + dx;
      const y = current.y + dy;

      if (!canEnter(map, x, y, new Set(), npcs)) {
        continue;
      }

      const index = y * map.width + x;

      if (!remembered[index] || patrolParent.has(index)) {
        continue;
      }

      patrolParent.set(index, current.y * map.width + current.x);

      if (state.visible[index] !== true) {
        return {
          path: reconstructPath(patrolParent, startIndex, index, map.width),
          patrol: true,
        };
      }

      patrolQueue.push({ x, y });
    }
  }

  return null;
}

function chooseTarget(state: GameState, monsters: ReturnType<typeof visibleMonsters>) {
  return (
    [...monsters].sort((left, right) => {
      const distance = chebyshev(left, state.player) - chebyshev(right, state.player);

      if (distance !== 0) {
        return distance;
      }

      if (left.hp !== right.hp) {
        return left.hp - right.hp;
      }

      return left.id.localeCompare(right.id);
    })[0] ?? null
  );
}

function appendedEntries(previous: LogEntry[], next: LogEntry[]): LogEntry[] {
  if (previous.length === 0) {
    return next.slice();
  }

  const lastPrevious = previous[previous.length - 1]!;
  const index = next.lastIndexOf(lastPrevious);

  return index >= 0 ? next.slice(index + 1) : [];
}

function damageFromEntries(entries: readonly LogEntry[]): number {
  let damage = 0;

  for (const entry of entries) {
    const hit = /hits you for (\d+)/.exec(entry.message);

    if (hit) {
      damage += Number(hit[1]);
    }

    const loss = /You lose (\d+) health/.exec(entry.message);

    if (loss) {
      damage += Number(loss[1]);
    }
  }

  return damage;
}

function attackCountFromEntries(entries: readonly LogEntry[]): number {
  return entries.filter(
    (entry) =>
      /^You (hit|miss) the /.test(entry.message) || /^You (fire|throw) the /.test(entry.message),
  ).length;
}

interface Decision {
  state: GameState;
  kind: BotActionKind;
  itemId?: string;
}

function decide(
  state: GameState,
  lastSeen: Map<string, Position>,
  healThreshold: number,
): Decision | { reason: string } {
  const visible = visibleMonsters(state);
  const target = chooseTarget(state, visible);

  for (const monster of visible) {
    lastSeen.set(monster.id, { x: monster.x, y: monster.y });
  }

  for (const id of [...lastSeen.keys()]) {
    if (!(state.monsters[state.currentArea] ?? []).some((monster) => monster.id === id)) {
      lastSeen.delete(id);
    }
  }

  const adjacent = target ? chebyshev(state.player, target) <= 1 : false;
  const killNow = adjacent && target !== null && target.hp <= playerWeaponDamage(state);
  const healingIndex = killNow ? null : bestHealingItem(state, healThreshold);

  if (healingIndex !== null) {
    const used = state.inventory[healingIndex]!;
    const next = dispatch(state, { type: "use", index: healingIndex });

    if (next !== state) {
      return { state: next, kind: "heal", itemId: used.id };
    }
  }

  if (target) {
    if (adjacent) {
      const next = dispatch(state, {
        type: "move",
        dx: Math.sign(target.x - state.player.x),
        dy: Math.sign(target.y - state.player.y),
      });

      if (next !== state) {
        return { state: next, kind: "attack" };
      }
    } else {
      const path = pathToAdjacent(state, target);

      if (path && path.length > 0) {
        const step = path[0]!;
        const next = dispatch(state, {
          type: "move",
          dx: step.x - state.player.x,
          dy: step.y - state.player.y,
        });

        if (next !== state) {
          return { state: next, kind: "approach" };
        }
      }
    }
  }

  if (healingIndex !== null) {
    const used = state.inventory[healingIndex]!;
    const next = dispatch(state, { type: "use", index: healingIndex });

    if (next !== state) {
      return { state: next, kind: "heal", itemId: used.id };
    }
  }

  if (!target) {
    for (const [id, position] of lastSeen) {
      if (chebyshev(state.player, position) <= 1) {
        lastSeen.delete(id);
        continue;
      }

      const path = pathToPosition(state, position);

      if (!path || path.length === 0) {
        lastSeen.delete(id);
        continue;
      }

      const step = path[0]!;
      const next = dispatch(state, {
        type: "move",
        dx: step.x - state.player.x,
        dy: step.y - state.player.y,
      });

      if (next !== state) {
        return { state: next, kind: "approach" };
      }
    }

    const exploration = explorationStep(state);

    if (exploration && exploration.path.length > 0) {
      const step = exploration.path[0]!;
      const next = dispatch(state, {
        type: "move",
        dx: step.x - state.player.x,
        dy: step.y - state.player.y,
      });

      if (next !== state) {
        return { state: next, kind: exploration.patrol ? "patrol" : "explore" };
      }
    }
  }

  return {
    reason: target
      ? "hostile in view but no legal route to an adjacent tile"
      : "no visible hostile and no reachable unexplored or remembered tile",
  };
}

function cumulativeStageCost(
  calling: GameState["character"]["calling"],
  stageIndex: number,
): number {
  return stageCosts(calling)
    .slice(0, Math.max(0, stageIndex - 1))
    .reduce((sum, cost) => sum + cost, 0);
}

function classXpGained(start: GameState, state: GameState): number {
  const before =
    cumulativeStageCost(start.character.calling, currentStageIndex(start.character)) +
    start.character.classXp;
  const after =
    cumulativeStageCost(state.character.calling, currentStageIndex(state.character)) +
    state.character.classXp;

  return after - before;
}

function report(
  start: GameState,
  state: GameState,
  outcome: BotOutcome,
  metric: {
    damageTaken: number;
    attacks: number;
    explorationMoves: number;
    gearActions: number;
    healingItemIds: string[];
    startingMonsters: number;
    stuckReason: string | null;
  },
): BotMetrics {
  return {
    outcome,
    turns: state.turns - start.turns,
    hpRemaining: state.character.hp,
    maxHp: state.character.maxHp,
    kills: state.character.kills - start.character.kills,
    startingMonsters: metric.startingMonsters,
    monstersRemaining: hostilesInArea(state),
    damageTaken: metric.damageTaken,
    healingUsed: metric.healingItemIds.length,
    healingItemIds: [...metric.healingItemIds],
    attacks: metric.attacks,
    explorationMoves: metric.explorationMoves,
    gearActions: metric.gearActions,
    xpGained: state.character.xp - start.character.xp,
    levelsGained: state.character.level - start.character.level,
    classStagesGained: currentStageIndex(state.character) - currentStageIndex(start.character),
    classXpGained: classXpGained(start, state),
    equippedWeapon: state.equipment.weapon?.id ?? null,
    equippedBody: state.equipment.body?.id ?? null,
    equippedLight: state.equipment.light?.id ?? null,
    stuckReason: metric.stuckReason,
  };
}

/**
 * Runs a real, deterministic combat/playthrough bot:
 * 1. equip the best available weapon, body armor, and light;
 * 2. heal with carried items when HP is low, unless a full-health kill is available;
 * 3. approach the nearest visible hostile and attack;
 * 4. explore remembered and unexplored ground to find the remaining hostiles.
 *
 * Every action goes through the real command dispatcher. The bot never edits
 * monster health, character outcomes, or inventory directly after setup.
 */
export function runBot(input: GameState, options: BotOptions = {}): BotRunResult {
  const maxTurns = options.maxTurns ?? 400;
  const healThreshold = options.healThreshold ?? 0.4;
  const start = input;
  const startingMonsters = hostilesInArea(start);
  let state = input;
  let damageTaken = 0;
  let attacks = 0;
  let explorationMoves = 0;
  let gearActions = 0;
  const healingItemIds: string[] = [];
  const lastSeen = new Map<string, Position>();
  let stuckReason: string | null = null;
  let outcome: BotOutcome | null = null;

  if (!isPlayerAlive(state)) {
    return {
      state,
      report: report(start, state, "loss", {
        damageTaken: 0,
        attacks: 0,
        explorationMoves: 0,
        gearActions: 0,
        healingItemIds: [],
        startingMonsters,
        stuckReason: null,
      }),
    };
  }

  if (options.equip !== false) {
    const gear = equipBestGear(state);
    const entries = appendedEntries(state.log, gear.state.log);
    damageTaken += damageFromEntries(entries);
    attacks += attackCountFromEntries(entries);
    gearActions = gear.actions;
    state = gear.state;
  }

  state = refreshVision(state);

  if (!isPlayerAlive(state)) {
    return {
      state,
      report: report(start, state, "loss", {
        damageTaken,
        attacks,
        explorationMoves,
        gearActions,
        healingItemIds,
        startingMonsters,
        stuckReason: null,
      }),
    };
  }

  while (state.turns - start.turns < maxTurns) {
    const previous = state;

    if (hostilesInArea(state) === 0) {
      outcome = "win";
      break;
    }

    const decision = decide(state, lastSeen, healThreshold);

    if ("reason" in decision) {
      stuckReason = decision.reason;
      break;
    }

    const next = decision.state;

    if (next === previous) {
      stuckReason = "the bot command produced no state change";
      break;
    }

    if (next.turns <= previous.turns) {
      // Equipment, healing, and movement must all advance the turn. Treat a
      // non-advancing command as no progress instead of spinning forever.
      stuckReason = "the bot command did not advance the turn";
      break;
    }

    const entries = appendedEntries(previous.log, next.log);
    damageTaken += damageFromEntries(entries);
    attacks += attackCountFromEntries(entries);

    if (decision.kind === "explore" || decision.kind === "patrol" || decision.kind === "approach") {
      explorationMoves += 1;
    }

    if (decision.kind === "heal" && decision.itemId) {
      healingItemIds.push(decision.itemId);
    }

    state = refreshVision(next);

    if (!isPlayerAlive(state)) {
      outcome = "loss";
      break;
    }
  }

  if (outcome === null) {
    if (!isPlayerAlive(state)) {
      outcome = "loss";
    } else if (hostilesInArea(state) === 0) {
      outcome = "win";
    } else if (state.turns - start.turns >= maxTurns) {
      outcome = "timeout";
    } else {
      outcome = "stuck";
    }
  }

  return {
    state,
    report: report(start, state, outcome, {
      damageTaken,
      attacks,
      explorationMoves,
      gearActions,
      healingItemIds,
      startingMonsters,
      stuckReason,
    }),
  };
}
