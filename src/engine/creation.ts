import { ADVANCEMENT } from "../content/advancement";
import { ABILITY_IDS } from "../content/abilities";
import type { AbilityId } from "../content/abilities";
import { CALLING_IDS, CALLINGS } from "../content/callings";
import type { CallingId } from "../content/callings";

export interface CharacterCreationInput {
  name: string;
  calling: CallingId;
  abilities: Record<AbilityId, number>;
}

export type NameValidation = { ok: true; value: string } | { ok: false; error: string };

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '._-]{0,31}$/u;

export function validateCharacterName(value: unknown): NameValidation {
  if (typeof value !== "string") {
    return { ok: false, error: "Enter a character name." };
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return { ok: false, error: "Enter a character name." };
  }

  if (!NAME_PATTERN.test(trimmed)) {
    return {
      ok: false,
      error: "Use 1-32 letters, numbers, spaces, apostrophes, periods, underscores, or hyphens.",
    };
  }

  return { ok: true, value: trimmed };
}

export function isCallingId(value: unknown): value is CallingId {
  return typeof value === "string" && (CALLING_IDS as readonly string[]).includes(value);
}

export function validateAbilityAllocation(
  calling: CallingId,
  abilities: Record<AbilityId, number>,
): string[] {
  const config = ADVANCEMENT.classes.callings[calling];

  if (!config) {
    return ["Choose a calling."];
  }

  const errors: string[] = [];
  let spent = 0;

  for (const ability of ABILITY_IDS) {
    const value = abilities[ability];
    const baseline = config.baseline[ability];

    if (!Number.isInteger(value)) {
      errors.push(`${ability} must be a whole number.`);
      continue;
    }

    if (value < baseline) {
      errors.push(`${ability} cannot go below its calling baseline.`);
    }

    if (value > ADVANCEMENT.abilities.creationCap) {
      errors.push(`${ability} cannot exceed the creation cap.`);
    }

    spent += value - baseline;
  }

  if (spent !== config.creationPool) {
    errors.push(`Spend exactly ${config.creationPool} creation points.`);
  }

  return errors;
}

export function validateCreation(input: CharacterCreationInput): string[] {
  const errors: string[] = [];
  const name = validateCharacterName(input.name);

  if (!name.ok) {
    errors.push(name.error);
  }

  if (!isCallingId(input.calling)) {
    errors.push("Choose a calling.");
  } else {
    errors.push(...validateAbilityAllocation(input.calling, input.abilities));
  }

  return errors;
}

export function creationBaseline(calling: CallingId): Record<AbilityId, number> {
  const baseline = ADVANCEMENT.classes.callings[calling];

  if (!baseline) {
    return { ...ADVANCEMENT.abilities.baseline };
  }

  return { ...baseline.baseline };
}

export function callingPool(calling: CallingId): number {
  return ADVANCEMENT.classes.callings[calling]?.creationPool ?? 0;
}

export function creationStartValues(calling: CallingId): Record<AbilityId, number> {
  return creationBaseline(calling);
}

export function autoSpendRemaining(
  calling: CallingId,
  abilities: Record<AbilityId, number>,
): Record<AbilityId, number> {
  const config = ADVANCEMENT.classes.callings[calling];

  if (!config) {
    return { ...abilities };
  }

  const next = { ...abilities };
  let remaining = config.creationPool;

  for (const ability of ABILITY_IDS) {
    remaining -= next[ability] - config.baseline[ability];
  }

  let index = 0;

  while (remaining > 0) {
    const ability = ABILITY_IDS[index % ABILITY_IDS.length]!;

    if (next[ability] < ADVANCEMENT.abilities.creationCap) {
      next[ability] += 1;
      remaining -= 1;
    }

    index += 1;

    if (index > ABILITY_IDS.length * 40) {
      break;
    }
  }

  return next;
}

export function callingName(calling: CallingId): string {
  return CALLINGS[calling]?.name ?? calling;
}
