import { describe, expect, it } from "vitest";
import { CALLINGS, CALLING_IDS, validateCallings } from "../../src/content/callings";

describe("calling content", () => {
  it("defines ten callings with favored fields, kits, and two specializations", () => {
    expect(CALLING_IDS).toHaveLength(10);
    expect(Object.keys(CALLINGS).sort()).toEqual([...CALLING_IDS].sort());
    expect(validateCallings()).toEqual([]);

    for (const calling of CALLING_IDS) {
      const info = CALLINGS[calling];
      expect(info.favoredSkills.length).toBeGreaterThan(0);
      expect(info.favoredAbilities.length).toBeGreaterThan(0);
      expect(info.startingItems.length).toBeGreaterThan(0);
      expect(info.specializations).toHaveLength(2);
      expect(new Set(info.specializations.map((entry) => entry.name)).size).toBe(2);
    }
  });

  it("defines signature nodes for the four I9 social and field callings", () => {
    const signatures = ["street_musician", "scholar", "athlete", "scrounger"].flatMap((calling) =>
      CALLINGS[calling as keyof typeof CALLINGS].specializations.map(
        (specialization) => specialization.signature,
      ),
    );

    expect(signatures).toHaveLength(8);
    expect(signatures.every((signature) => signature?.effect.type === "skillCheck")).toBe(true);
    expect(new Set(signatures.map((signature) => signature?.id)).size).toBe(8);
  });

  it("defines signatures for the two I10 crafting callings", () => {
    const signatures = ["hearth_cook", "garage_smith"].flatMap((calling) =>
      CALLINGS[calling as keyof typeof CALLINGS].specializations.map(
        (specialization) => specialization.signature,
      ),
    );

    expect(signatures).toHaveLength(4);
    expect(signatures.every((signature) => signature?.effect.type === "skillCheck")).toBe(true);
    expect(new Set(signatures.map((signature) => signature?.id)).size).toBe(4);
    expect(signatures.map((signature) => signature?.effect.skill)).toEqual([
      "cooking",
      "cooking",
      "weaponsmithing",
      "weaponsmithing",
    ]);
  });

  it("defines signatures for the Alchemy and Projectile Crafting callings", () => {
    const signatures = ["hobby_alchemist", "basement_fletcher"].flatMap((calling) =>
      CALLINGS[calling as keyof typeof CALLINGS].specializations.map(
        (specialization) => specialization.signature,
      ),
    );

    expect(signatures).toHaveLength(4);
    expect(signatures.every((signature) => signature?.effect.type === "skillCheck")).toBe(true);
    expect(new Set(signatures.map((signature) => signature?.id)).size).toBe(4);
    expect(signatures.map((signature) => signature?.effect.skill)).toEqual([
      "alchemy",
      "alchemy",
      "projectile_crafting",
      "projectile_crafting",
    ]);
  });

  it("defines signatures for the Electronics and Enchanting callings", () => {
    const signatures = ["tinkerer", "curio_keeper"].flatMap((calling) =>
      CALLINGS[calling as keyof typeof CALLINGS].specializations.map(
        (specialization) => specialization.signature,
      ),
    );

    expect(signatures).toHaveLength(4);
    expect(signatures.every((signature) => signature?.effect.type === "skillCheck")).toBe(true);
    expect(new Set(signatures.map((signature) => signature?.id)).size).toBe(4);
    expect(signatures.map((signature) => signature?.effect.skill)).toEqual([
      "electronics",
      "electronics",
      "enchanting",
      "enchanting",
    ]);
  });

  it("detects invalid favored skills, kits, and specialization counts", () => {
    const broken = {
      ...CALLINGS,
      scholar: {
        ...CALLINGS.scholar,
        favoredSkills: ["not-a-skill" as never],
        startingItems: [{ itemId: "not-an-item", count: 1 }],
        specializations: [CALLINGS.scholar.specializations[0]],
      },
    };

    const errors = validateCallings(broken as unknown as typeof CALLINGS);

    expect(errors.some((error) => error.includes("unknown skill"))).toBe(true);
    expect(errors.some((error) => error.includes("invalid starting item"))).toBe(true);
    expect(errors.some((error) => error.includes("two specializations"))).toBe(true);
  });
});
