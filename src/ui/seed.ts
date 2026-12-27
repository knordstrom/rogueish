export const MAX_SEED = 0xffffffff;

export type SeedParseResult = { ok: true; seed: number | null } | { ok: false; error: string };

export function randomSeed(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0]!;
}

/**
 * Parses the optional new-game seed field. Blank input means "use a random seed" and returns
 * null. Leading and trailing whitespace is ignored; everything else must be decimal digits in
 * the unsigned 32-bit range. Signs, decimals, exponents, hex, and internal spaces are rejected.
 */
export function parseSeedInput(value: string): SeedParseResult {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return { ok: true, seed: null };
  }

  if (!/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: "Use whole digits only, from 0 to 4294967295, or leave blank for a random seed.",
    };
  }

  const seed = Number(trimmed);

  if (!Number.isSafeInteger(seed) || seed > MAX_SEED) {
    return { ok: false, error: `Seed must be between 0 and ${MAX_SEED}.` };
  }

  return { ok: true, seed };
}
