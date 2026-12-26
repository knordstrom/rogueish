import { describe, expect, it } from "vitest";
import { deriveSeed, Rng } from "../../src/engine/rng";

describe("seeded RNG", () => {
  it("replays the same sequence for the same seed", () => {
    const first = new Rng(12345);
    const second = new Rng(12345);

    for (let index = 0; index < 8; index += 1) {
      expect(first.nextUint32()).toBe(second.nextUint32());
    }

    expect(first.next()).toBeGreaterThanOrEqual(0);
    expect(first.next()).toBeLessThan(1);
    expect(first.nextInt(10)).toBeGreaterThanOrEqual(0);
    expect(first.nextInt(10)).toBeLessThan(10);
    expect(first.getState()).toBeGreaterThanOrEqual(0);
  });

  it("produces a different sequence for a different seed", () => {
    const first = new Rng(1);
    const second = new Rng(2);

    expect(first.nextUint32()).not.toBe(second.nextUint32());
  });

  it("derives stable area seeds", () => {
    expect(deriveSeed(99, "yard")).toBe(deriveSeed(99, "yard"));
    expect(deriveSeed(99, "yard")).not.toBe(deriveSeed(99, "cave"));
    expect(deriveSeed(99, "yard")).not.toBe(deriveSeed(100, "yard"));
  });
});
