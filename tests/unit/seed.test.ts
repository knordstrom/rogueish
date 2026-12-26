import { describe, expect, it } from "vitest";
import { randomSeed } from "../../src/ui/seed";

describe("random seed", () => {
  it("returns an unsigned 32-bit seed", () => {
    const seed = randomSeed();

    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(2 ** 32);
  });
});
