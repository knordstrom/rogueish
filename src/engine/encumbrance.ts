import { ADVANCEMENT } from "../content/advancement";
import { abilityValue, derivedStats, effectiveAbility } from "./abilities";
import type { GameState } from "./game";
import { getItemDefinition } from "../content/items";
import { hungerMovementPenalty, hungerStageFor } from "./hunger";
import { totalWeight } from "./items";

export type MoveMode = "walk" | "sprint" | "sneak";

export function carriedWeight(state: GameState): number {
  const inventoryWeight = totalWeight(state.inventory);
  const equipmentWeight = Object.values(state.equipment).reduce(
    (sum, stack) => sum + (stack ? totalWeight([stack]) : 0),
    0,
  );

  return Number((inventoryWeight + equipmentWeight).toFixed(3));
}

export function carryCapacity(state: GameState): number {
  const bonus = Object.values(state.equipment).reduce((sum, stack) => {
    const definition = stack ? getItemDefinition(stack.id) : undefined;
    return sum + (definition?.carryBonus ?? 0);
  }, 0);

  return derivedStats(state.character.abilities).carryingCapacity + bonus;
}

export function isOverCapacity(state: GameState): boolean {
  return carriedWeight(state) > carryCapacity(state);
}

export function movementAllowanceFor(state: GameState, mode: MoveMode): number {
  const stats = derivedStats(state.character.abilities);
  const config = ADVANCEMENT.abilities.encumbrance;
  let allowance = mode === "sprint" ? stats.sprintAllowance : stats.movementAllowance;

  if (isOverCapacity(state)) {
    allowance = Math.max(1, allowance - config.movementPenalty);
  }

  if (mode === "sneak") {
    allowance = Math.min(allowance, stats.sneakAllowance);
  }

  allowance = Math.max(1, allowance - hungerMovementPenalty(hungerStageFor(state)));

  return Math.max(1, allowance);
}

export function effectiveSpeedFor(state: GameState): number {
  return Math.max(1, effectiveAbility(abilityValue(state.character.abilities, "speed")));
}

export function moveSecondsFor(state: GameState, steps: number, diagonal: boolean): number {
  const config = ADVANCEMENT.time;
  const feetPerSecond =
    (config.squareFeet / config.secondsToCrossSquare) *
    (effectiveSpeedFor(state) / config.referenceSpeed);
  const secondsPerSquare = config.squareFeet / feetPerSecond;

  return Math.max(0, steps) * secondsPerSquare * (diagonal ? config.diagonalMultiplier : 1);
}

export function encumbranceChallenge(state: GameState): number {
  return (
    state.character.abilities.strength.value + ADVANCEMENT.abilities.encumbrance.challengeOffset
  );
}

export function encumbranceEvasionPenalty(state: GameState): number {
  return isOverCapacity(state) ? ADVANCEMENT.abilities.encumbrance.evasionPenalty : 0;
}
