import { describe, expect, it } from "vitest";
import { MAX_SEED, parseSeedInput, randomSeed } from "../../src/ui/seed";

describe("random seed", () => {
  it("returns an unsigned 32-bit seed", () => {
    const seed = randomSeed();

    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(2 ** 32);
  });
});

describe("seed entry", () => {
  it("treats blank and whitespace-only input as a random seed", () => {
    expect(parseSeedInput("")).toEqual({ ok: true, seed: null });
    expect(parseSeedInput("   ")).toEqual({ ok: true, seed: null });
  });

  it("accepts decimal whole numbers in the unsigned 32-bit range", () => {
    expect(parseSeedInput("0")).toEqual({ ok: true, seed: 0 });
    expect(parseSeedInput(" 42 ")).toEqual({ ok: true, seed: 42 });
    expect(parseSeedInput("00042")).toEqual({ ok: true, seed: 42 });
    expect(parseSeedInput(String(MAX_SEED))).toEqual({ ok: true, seed: 4294967295 });
    expect(parseSeedInput(" 4294967295 ")).toEqual({ ok: true, seed: 4294967295 });
  });

  it("rejects signs, decimals, text, internal spaces, bases, and separators", () => {
    for (const value of [
      "-1",
      "+1",
      "1.5",
      "1e3",
      "0x10",
      "12abc",
      "1 2",
      "4,294,967,295",
      "abc",
    ]) {
      const parsed = parseSeedInput(value);

      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error).toContain("whole digits");
      }
    }
  });

  it("rejects values above 4294967295", () => {
    for (const value of ["4294967296", "999999999999999999999999", "9".repeat(400)]) {
      const parsed = parseSeedInput(value);

      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error).toContain("between 0 and 4294967295");
      }
    }
  });
});
