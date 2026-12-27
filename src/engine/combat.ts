import { ADVANCEMENT, killXp } from "../content/advancement";
import { KILL_COINS } from "../content/economy";
import { getItemDefinition } from "../content/items";
import type { ItemQuality } from "../content/items";
import { abilityCheck, derivedStats, monsterChallenge, rollCheck } from "./abilities";
import { getMonsterDefinition, MONSTERS } from "../content/monsters";
import type { SpawnedMonster } from "../content/monsters";
import type { GameState } from "./game";
import type { LogTone } from "./character";
import { appendLog, gainExperience } from "./character";
import { encumbranceEvasionPenalty } from "./encumbrance";
import { wellFedBonus } from "./hunger";
import { effectiveSkillCheckBonus } from "./classes";
import type { SkillId } from "../content/skills";
import { Rng, deriveSeed } from "./rng";
import { isWalkable } from "./tiles";
import type { Position } from "./tiles";
import { removeOne } from "./items";
import { awardAbilityPractice, awardCheckLuck, awardSkillPractice } from "./training";
import { advanceQuests } from "./quests";
import { npcAt } from "./npcs";

export type RestBlocker = "dead" | "not-resting" | "hostile" | "rested";

export interface PursuitContext {
  fleeingFrom?: ReadonlySet<string>;
  chasing?: ReadonlySet<string>;
}

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

function chebyshev(a: Position, b: Position): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function addLog(state: GameState, message: string, tone: LogTone, turn = state.turns): GameState {
  return {
    ...state,
    log: appendLog(state.log, { turn, message, tone }),
  };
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

export function playerWeaponDamage(state: GameState): number {
  const weapon = state.equipment.weapon;
  const definition = weapon ? getItemDefinition(weapon.id) : undefined;
  const base = definition?.damage ?? ADVANCEMENT.combat.unarmedDamage;
  const quality = weapon ? qualityDamageBonus(weapon.quality) : 0;
  const strength = derivedStats(state.character.abilities).damage;
  return Math.max(1, base + quality + strength);
}

export function playerDefense(state: GameState): number {
  const body = state.equipment.body;
  const definition = body ? getItemDefinition(body.id) : undefined;
  const evasion = derivedStats(state.character.abilities).evasion;
  return Math.max(
    0,
    evasion +
      (definition?.defense ?? 0) -
      encumbranceEvasionPenalty(state) +
      effectiveSkillCheckBonus(state.character, "defense") +
      wellFedBonus(state),
  );
}

export function playerAttackBonus(state: GameState, skill?: SkillId): number {
  return (
    derivedStats(state.character.abilities).accuracy +
    (skill ? effectiveSkillCheckBonus(state.character, skill) : 0) +
    wellFedBonus(state)
  );
}

export function visibleMonsters(state: GameState): SpawnedMonster[] {
  const area = state.areas[state.currentArea]!;
  const monsters = state.monsters[state.currentArea] ?? [];

  return monsters.filter(
    (monster) => monster.hp > 0 && state.visible[monster.y * area.map.width + monster.x] === true,
  );
}

export function nearestVisibleMonster(state: GameState): SpawnedMonster | null {
  const monsters = visibleMonsters(state);

  if (monsters.length === 0) {
    return null;
  }

  return [...monsters].sort((left, right) => {
    const leftDistance = chebyshev(left, state.player);
    const rightDistance = chebyshev(right, state.player);

    if (leftDistance !== rightDistance) {
      return leftDistance - rightDistance;
    }

    return left.id.localeCompare(right.id);
  })[0]!;
}

export function monsterAt(state: GameState, position: Position): SpawnedMonster | null {
  return (
    (state.monsters[state.currentArea] ?? []).find(
      (monster) => monster.hp > 0 && monster.x === position.x && monster.y === position.y,
    ) ?? null
  );
}

export function hostileInSight(state: GameState): boolean {
  return (state.monsters[state.currentArea] ?? []).some(
    (monster) =>
      monster.hp > 0 &&
      (state.visible[monster.y * state.areas[state.currentArea]!.map.width + monster.x] === true ||
        chebyshev(monster, state.player) <= 1),
  );
}

function replaceMonsters(state: GameState, monsters: SpawnedMonster[]): GameState {
  return {
    ...state,
    monsters: {
      ...state.monsters,
      [state.currentArea]: monsters,
    },
  };
}

function attackMessage(state: GameState, message: string, tone: LogTone): GameState {
  return addLog({ ...state, restLocked: false, sneaking: false }, message, tone, state.turns + 1);
}

/**
 * The player strikes a monster with the equipped weapon. This does not advance
 * time; the caller ends the player's turn and runs the monster phase.
 */
export function attackMonster(state: GameState, targetId: string): GameState {
  const monsters = state.monsters[state.currentArea] ?? [];
  const index = monsters.findIndex((monster) => monster.id === targetId && monster.hp > 0);

  if (index < 0) {
    return state;
  }

  const target = monsters[index]!;
  const definition = getMonsterDefinition(target.species);

  if (!definition) {
    return state;
  }

  const turn = state.turns + 1;
  const challenge = monsterChallenge(definition);
  const checkedValue = state.character.abilities.dexterity.value;
  const check = rollCheck(
    state.seed,
    `combat:${state.currentArea}:${state.turns}:melee:${target.id}`,
    playerAttackBonus(state, "melee"),
    definition.defense,
  );
  const damage = playerWeaponDamage(state);

  if (!check.success) {
    let missed = attackMessage(state, `You miss the ${definition.name.toLowerCase()}.`, "combat");
    missed = replaceMonsters(missed, monsters);
    missed = awardSkillPractice(missed, "melee", challenge, { turn });
    return awardCheckLuck(missed, check, checkedValue, { turn });
  }

  const nextHp = target.hp - damage;
  let next = attackMessage(
    state,
    `You hit the ${definition.name.toLowerCase()} for ${damage}.`,
    "combat",
  );

  if (nextHp <= 0) {
    const remaining = monsters.filter((monster) => monster.id !== target.id);
    next = replaceMonsters(next, remaining);
    next = addLog(next, `You kill the ${definition.name.toLowerCase()}.`, "combat", turn);
    next = grantKillXp(next, definition.xpTier, definition.name, definition.id, turn);
  } else {
    const updated = monsters.slice();
    updated[index] = {
      ...target,
      hp: nextHp,
      mode: nextHp / target.maxHp <= ADVANCEMENT.combat.fleeThreshold ? "flee" : target.mode,
    };
    next = replaceMonsters(next, updated);
  }

  next = awardSkillPractice(next, "melee", challenge, { turn });
  next = awardAbilityPractice(next, "dexterity", challenge, { turn });
  return awardCheckLuck(next, check, checkedValue, { turn });
}

function grantKillXp(
  state: GameState,
  tier: "vermin" | "beast" | "brute" | "horror",
  monsterName: string,
  species: string,
  turn: number,
): GameState {
  const amount = killXp(tier);
  const coins = KILL_COINS[tier];
  const result = gainExperience({ ...state.character, kills: state.character.kills + 1 }, amount);
  let next = {
    ...state,
    character: result.character,
    coins: state.coins + coins,
  };

  next = addLog(
    next,
    `You gain ${amount} XP for the ${monsterName.toLowerCase()}.`,
    "reward",
    turn,
  );
  next = addLog(next, `You collect ${coins} coin${coins === 1 ? "" : "s"}.`, "reward", turn);
  next = advanceQuests(next, { type: "kill", species, count: 1 });

  for (const message of result.messages) {
    next = addLog(next, message, "reward", turn);
  }

  return next;
}

/**
 * Basic thrown attack: consumes the thrown stack and hits a visible target. If
 * no target id is supplied, the nearest visible hostile is used.
 */
export function throwInventoryItem(
  state: GameState,
  inventoryIndex: number,
  targetId?: string,
): GameState {
  const stack = state.inventory[inventoryIndex];
  const definition = stack ? getItemDefinition(stack.id) : undefined;

  if (!stack || !definition || definition.thrownDamage === undefined) {
    return state;
  }

  const target = targetId
    ? (state.monsters[state.currentArea] ?? []).find(
        (monster) => monster.id === targetId && monster.hp > 0,
      )
    : nearestVisibleMonster(state);
  const area = state.areas[state.currentArea]!;

  if (!target || state.visible[target.y * area.map.width + target.x] !== true) {
    return state;
  }

  const monsterDefinition = getMonsterDefinition(target.species);

  if (!monsterDefinition) {
    return state;
  }

  const inventory = removeOne(state.inventory, inventoryIndex);
  const turn = state.turns + 1;
  const challenge = monsterChallenge(monsterDefinition);
  const checkedValue = state.character.abilities.dexterity.value;
  const check = rollCheck(
    state.seed,
    `combat:${state.currentArea}:${state.turns}:throw:${target.id}`,
    playerAttackBonus(state, "ranged"),
    monsterDefinition.defense,
  );
  const damage = definition.thrownDamage + qualityDamageBonus(stack.quality);
  let next = {
    ...state,
    inventory,
    restLocked: false,
    sneaking: false,
  };
  const label = definition.name;

  if (!check.success) {
    let missed = addLog(
      next,
      `You throw the ${label} at the ${monsterDefinition.name.toLowerCase()} and miss.`,
      "combat",
      turn,
    );
    missed = awardSkillPractice(missed, "ranged", challenge, { turn });
    return awardCheckLuck(missed, check, checkedValue, { turn });
  }

  next = addLog(
    next,
    `You throw the ${label} at the ${monsterDefinition.name.toLowerCase()} for ${damage}.`,
    "combat",
    turn,
  );

  const monsters = state.monsters[state.currentArea] ?? [];
  const targetIndex = monsters.findIndex((monster) => monster.id === target.id);

  if (targetIndex < 0) {
    return next;
  }

  const nextHp = target.hp - damage;

  if (nextHp <= 0) {
    next = replaceMonsters(
      next,
      monsters.filter((monster) => monster.id !== target.id),
    );
    next = addLog(next, `You kill the ${monsterDefinition.name.toLowerCase()}.`, "combat", turn);
    next = grantKillXp(
      next,
      monsterDefinition.xpTier,
      monsterDefinition.name,
      monsterDefinition.id,
      turn,
    );
  } else {
    const updated = monsters.slice();
    updated[targetIndex] = {
      ...target,
      hp: nextHp,
      mode: nextHp / target.maxHp <= ADVANCEMENT.combat.fleeThreshold ? "flee" : target.mode,
    };
    next = replaceMonsters(next, updated);
  }

  next = awardSkillPractice(next, "ranged", challenge, { turn });
  next = awardAbilityPractice(next, "dexterity", challenge, { turn });
  return awardCheckLuck(next, check, checkedValue, { turn });
}

export function canFireRangedWeapon(state: GameState): boolean {
  const weapon = state.equipment.weapon;
  const definition = weapon ? getItemDefinition(weapon.id) : undefined;

  if (!definition?.ranged || !definition.ammoTag) {
    return false;
  }

  return state.inventory.some((stack) => {
    const ammo = getItemDefinition(stack.id);
    return ammo?.tags.includes(definition.ammoTag!) === true;
  });
}

export function fireRangedWeapon(state: GameState, targetId?: string): GameState {
  const weapon = state.equipment.weapon;
  const weaponDefinition = weapon ? getItemDefinition(weapon.id) : undefined;

  if (!weapon || !weaponDefinition?.ranged || !weaponDefinition.ammoTag) {
    return state;
  }

  const target = targetId
    ? (state.monsters[state.currentArea] ?? []).find(
        (monster) => monster.id === targetId && monster.hp > 0,
      )
    : nearestVisibleMonster(state);
  const area = state.areas[state.currentArea]!;

  if (!target || state.visible[target.y * area.map.width + target.x] !== true) {
    return state;
  }

  const qualityRank = { plain: 0, fine: 1, masterwork: 2 } as const;
  const ammoIndex =
    state.inventory
      .map((stack, index) => ({ stack, index }))
      .filter(({ stack }) => {
        const ammo = getItemDefinition(stack.id);
        return ammo?.tags.includes(weaponDefinition.ammoTag!) === true;
      })
      .sort(
        (left, right) =>
          qualityRank[left.stack.quality] - qualityRank[right.stack.quality] ||
          left.index - right.index,
      )[0]?.index ?? -1;

  if (ammoIndex < 0) {
    return state;
  }

  const ammo = state.inventory[ammoIndex]!;
  const ammoDefinition = getItemDefinition(ammo.id);
  const monsterDefinition = getMonsterDefinition(target.species);

  if (!ammoDefinition || !monsterDefinition) {
    return state;
  }

  const turn = state.turns + 1;
  const challenge = monsterChallenge(monsterDefinition);
  const checkedValue = state.character.abilities.dexterity.value;
  const check = rollCheck(
    state.seed,
    `combat:${state.currentArea}:${state.turns}:fire:${target.id}:${weapon.id}`,
    playerAttackBonus(state, "ranged"),
    monsterDefinition.defense,
  );
  const damage = Math.max(
    1,
    (weaponDefinition.damage ?? ADVANCEMENT.combat.unarmedDamage) +
      (ammoDefinition.thrownDamage ?? 0) +
      qualityDamageBonus(weapon.quality) +
      qualityDamageBonus(ammo.quality),
  );
  let next = {
    ...state,
    inventory: removeOne(state.inventory, ammoIndex),
    restLocked: false,
    sneaking: false,
  };
  const weaponName = weaponDefinition.name.toLowerCase();
  const ammoName = ammoDefinition.name.toLowerCase();

  if (!check.success) {
    let missed = addLog(
      next,
      `You fire the ${weaponName} and the ${ammoName} goes wide.`,
      "combat",
      turn,
    );
    missed = awardSkillPractice(missed, "ranged", challenge, { turn });
    missed = awardAbilityPractice(missed, "dexterity", challenge, { turn });
    return awardCheckLuck(missed, check, checkedValue, { turn });
  }

  next = addLog(
    next,
    `You hit the ${monsterDefinition.name.toLowerCase()} with the ${weaponName} for ${damage}.`,
    "combat",
    turn,
  );

  const monsters = state.monsters[state.currentArea] ?? [];
  const targetIndex = monsters.findIndex((monster) => monster.id === target.id);

  if (targetIndex < 0) {
    return next;
  }

  const nextHp = target.hp - damage;

  if (nextHp <= 0) {
    next = replaceMonsters(
      next,
      monsters.filter((monster) => monster.id !== target.id),
    );
    next = addLog(next, `You kill the ${monsterDefinition.name.toLowerCase()}.`, "combat", turn);
    next = grantKillXp(
      next,
      monsterDefinition.xpTier,
      monsterDefinition.name,
      monsterDefinition.id,
      turn,
    );
  } else {
    const updated = monsters.slice();
    updated[targetIndex] = {
      ...target,
      hp: nextHp,
      mode: nextHp / target.maxHp <= ADVANCEMENT.combat.fleeThreshold ? "flee" : target.mode,
    };
    next = replaceMonsters(next, updated);
  }

  next = awardSkillPractice(next, "ranged", challenge, { turn });
  next = awardAbilityPractice(next, "dexterity", challenge, { turn });
  return awardCheckLuck(next, check, checkedValue, { turn });
}

function monsterStep(
  state: GameState,
  monster: SpawnedMonster,
  occupied: Set<string>,
  mode: "chase" | "flee" | "wander",
): Position | null {
  const map = state.areas[state.currentArea]!.map;
  const rng = new Rng(
    deriveSeed(
      state.seed,
      `monster-move:${state.currentArea}:${state.turns}:${monster.id}:${mode}`,
    ),
  );
  const options: Array<{ position: Position; score: number }> = [];

  for (const [dx, dy] of DIRECTIONS) {
    const x = monster.x + dx;
    const y = monster.y + dy;
    const index = y * map.width + x;

    if (
      x < 0 ||
      y < 0 ||
      x >= map.width ||
      y >= map.height ||
      !isWalkable(map.tiles[index]!) ||
      map.transitions[index] ||
      (x === state.player.x && y === state.player.y) ||
      npcAt(state, { x, y }) ||
      occupied.has(`${x},${y}`)
    ) {
      continue;
    }

    const distance = chebyshev({ x, y }, state.player);

    if (mode === "chase" && distance >= chebyshev(monster, state.player)) {
      continue;
    }

    if (mode === "flee" && distance <= chebyshev(monster, state.player)) {
      continue;
    }

    options.push({ position: { x, y }, score: distance });
  }

  if (options.length === 0) {
    return null;
  }

  if (mode === "wander") {
    return options[rng.nextInt(options.length)]!.position;
  }

  const bestScore =
    mode === "flee"
      ? Math.max(...options.map((option) => option.score))
      : Math.min(...options.map((option) => option.score));
  const best = options.filter((option) => option.score === bestScore);
  return best[rng.nextInt(best.length)]!.position;
}

function monsterAttack(state: GameState, monster: SpawnedMonster): GameState {
  const definition = getMonsterDefinition(monster.species);

  if (!definition) {
    return state;
  }

  const rng = new Rng(
    deriveSeed(state.seed, `monster-attack:${state.currentArea}:${state.turns}:${monster.id}`),
  );
  const roll = rng.nextInt(20) + 1;
  const challenge = monsterChallenge(definition);
  let next = { ...state, restLocked: false, sneaking: false };

  if (roll + definition.attackBonus < playerDefense(state)) {
    next = addLog(next, `The ${definition.name.toLowerCase()} misses you.`, "combat", state.turns);
    next = awardSkillPractice(next, "defense", challenge, { turn: state.turns });
    return awardAbilityPractice(next, "agility", challenge, { turn: state.turns });
  }

  const rolled =
    definition.damageMin + rng.nextInt(definition.damageMax - definition.damageMin + 1);
  const damage = Math.max(1, rolled - (state.resistanceTurns > 0 ? 1 : 0));
  const hp = Math.max(0, state.character.hp - damage);
  next = {
    ...next,
    character: { ...state.character, hp },
  };
  next = addLog(
    next,
    `The ${definition.name.toLowerCase()} hits you for ${damage}.`,
    "danger",
    state.turns,
  );

  if (hp <= 0) {
    next = {
      ...next,
      deathCause: `Slain by a ${definition.name.toLowerCase()}.`,
    };
    return addLog(next, "You die.", "danger", state.turns);
  }

  next = awardSkillPractice(next, "defense", challenge, { turn: state.turns });
  next = awardAbilityPractice(next, "healthiness", challenge, { turn: state.turns });

  if (hp <= 1) {
    next = awardAbilityPractice(next, "luck", challenge, { turn: state.turns });
  }

  return next;
}

/**
 * Runs every living monster in the current area once. Monsters warn, chase,
 * attack, and flee according to their health and whether the player is in sight
 * (or adjacent). The player's death stops the rest of the phase.
 */
export function runMonsterTurn(state: GameState, pursuit: PursuitContext = {}): GameState {
  if (state.character.hp <= 0) {
    return state;
  }

  let next = state;
  const map = next.areas[next.currentArea]!.map;
  const original = next.monsters[next.currentArea] ?? [];
  const monsters = original.map((monster) => ({ ...monster }));
  const occupied = new Set(monsters.filter((m) => m.hp > 0).map((m) => `${m.x},${m.y}`));

  for (let index = 0; index < monsters.length; index += 1) {
    const monster = monsters[index]!;

    if (monster.hp <= 0 || next.character.hp <= 0) {
      continue;
    }

    const definition = getMonsterDefinition(monster.species);

    if (!definition) {
      continue;
    }

    const adjacent = chebyshev(monster, next.player) <= 1;
    const visible = next.visible[monster.y * map.width + monster.x] === true;
    let aware = adjacent;

    if (!aware && visible) {
      if (next.sneaking) {
        const stealth = abilityCheck(
          next.seed,
          `combat:${next.currentArea}:${next.turns}:stealth:${monster.id}`,
          next.character.abilities.agility.value,
          monsterChallenge(definition),
          effectiveSkillCheckBonus(next.character, "stealth"),
        );
        aware = !stealth.success;
      } else {
        aware = true;
      }
    }
    const lowHealth = monster.hp / monster.maxHp <= ADVANCEMENT.combat.fleeThreshold;
    let mode: SpawnedMonster["mode"];

    if (aware && lowHealth) {
      mode = "flee";
    } else if (adjacent) {
      mode = "attack";
    } else if (aware) {
      mode = "chase";
    } else {
      mode = "wander";
    }

    const fleeing = mode === "chase" && pursuit.fleeingFrom?.has(monster.id) === true;
    const chasing = mode === "flee" && pursuit.chasing?.has(monster.id) === true;

    if (fleeing || chasing) {
      const challenge = monsterChallenge(definition);
      const speedValue = next.character.abilities.speed.value;
      const check = abilityCheck(
        next.seed,
        `combat:${next.currentArea}:${next.turns}:speed:${monster.id}:${mode}`,
        speedValue,
        challenge,
      );
      next = awardAbilityPractice(next, "speed", challenge, { turn: next.turns });
      next = awardCheckLuck(next, check, speedValue, { turn: next.turns });

      if (check.success) {
        monsters[index] = { ...monster, mode };
        next = replaceMonsters(next, monsters);
        continue;
      }
    }

    if (mode === "attack") {
      occupied.delete(`${monster.x},${monster.y}`);
      next = monsterAttack(next, monster);
      monsters[index] = { ...monster, mode };
      occupied.add(`${monster.x},${monster.y}`);
      next = replaceMonsters(next, monsters);
      continue;
    }

    if (mode === "flee") {
      occupied.delete(`${monster.x},${monster.y}`);
      const step = monsterStep(next, monster, occupied, "flee");

      if (step) {
        monster.x = step.x;
        monster.y = step.y;
        monster.mode = "flee";
      } else if (adjacent) {
        monster.mode = "attack";
        next = monsterAttack(next, monster);
      } else {
        monster.mode = "flee";
      }

      monsters[index] = monster;
      occupied.add(`${monster.x},${monster.y}`);
      next = replaceMonsters(next, monsters);
      continue;
    }

    if (mode === "chase") {
      occupied.delete(`${monster.x},${monster.y}`);
      const step = monsterStep(next, monster, occupied, "chase");
      monster.mode = "chase";

      if (step) {
        monster.x = step.x;
        monster.y = step.y;
      }

      monsters[index] = monster;
      occupied.add(`${monster.x},${monster.y}`);
      next = replaceMonsters(next, monsters);
      continue;
    }

    occupied.delete(`${monster.x},${monster.y}`);
    const step = monsterStep(next, monster, occupied, "wander");

    if (step) {
      monster.x = step.x;
      monster.y = step.y;
    }

    monster.mode = "wander";
    monsters[index] = monster;
    occupied.add(`${monster.x},${monster.y}`);
    next = replaceMonsters(next, monsters);
  }

  return next;
}

export function monsterName(species: string): string {
  return getMonsterDefinition(species)?.name ?? species;
}

export { MONSTERS };
