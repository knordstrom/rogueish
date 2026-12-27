import { describe, expect, it } from "vitest";
import { ADVANCEMENT } from "../../src/content/advancement";
import { ABILITY_IDS } from "../../src/content/abilities";
import { CALLING_IDS, CALLINGS } from "../../src/content/callings";
import {
  autoSpendRemaining,
  callingPool,
  creationStartValues,
  validateAbilityAllocation,
  validateCharacterName,
  validateCreation,
} from "../../src/engine/creation";
import type { CharacterCreationInput } from "../../src/engine/creation";
import { createCharacter } from "../../src/engine/character";
import { createGame } from "../../src/engine/game";
import { createStarterKit } from "../../src/engine/items";

function validCreation(calling: (typeof CALLING_IDS)[number]): CharacterCreationInput {
  const baseline = creationStartValues(calling);

  return {
    name: "Tester",
    calling,
    abilities: autoSpendRemaining(calling, baseline),
  };
}

describe("character creation validation", () => {
  it("accepts trimmed display-safe names and rejects unsafe ones", () => {
    expect(validateCharacterName("  Mira  ")).toEqual({ ok: true, value: "Mira" });
    expect(validateCharacterName("O'Neil-Ada 2")).toEqual({
      ok: true,
      value: "O'Neil-Ada 2",
    });

    for (const bad of [
      "",
      "   ",
      "<script>",
      "<>",
      "A".repeat(33),
      "Mira\nLight",
      "Mira\u0000",
      "😀",
    ]) {
      expect(validateCharacterName(bad).ok).toBe(false);
    }

    expect(validateCharacterName(undefined).ok).toBe(false);
  });

  it("requires every word of the configured pool and respects baselines and caps", () => {
    for (const calling of CALLING_IDS) {
      const baseline = creationStartValues(calling);
      const config = ADVANCEMENT.classes.callings[calling]!;

      expect(baseline).toEqual(config.baseline);
      expect(validateAbilityAllocation(calling, baseline)).toContain(
        `Spend exactly ${callingPool(calling)} creation points.`,
      );

      const spent = autoSpendRemaining(calling, baseline);
      expect(validateAbilityAllocation(calling, spent)).toEqual([]);
      expect(
        ABILITY_IDS.reduce((sum, ability) => sum + spent[ability] - baseline[ability], 0),
      ).toBe(config.creationPool);
      expect(
        ABILITY_IDS.every((ability) => spent[ability] <= ADVANCEMENT.abilities.creationCap),
      ).toBe(true);

      const below = { ...spent, [ABILITY_IDS[0]!]: baseline[ABILITY_IDS[0]!] - 1 };
      expect(validateAbilityAllocation(calling, below).length).toBeGreaterThan(0);

      const above = { ...spent, [ABILITY_IDS[0]!]: ADVANCEMENT.abilities.creationCap + 1 };
      expect(validateAbilityAllocation(calling, above).length).toBeGreaterThan(0);

      const fractional = { ...spent, [ABILITY_IDS[0]!]: baseline[ABILITY_IDS[0]!] + 0.5 };
      expect(validateAbilityAllocation(calling, fractional).length).toBeGreaterThan(0);
    }
  });

  it("validates the full creation input", () => {
    const valid = validCreation("athlete");

    expect(validateCreation(valid)).toEqual([]);
    expect(validateCreation({ ...valid, name: "" }).length).toBeGreaterThan(0);
    expect(
      validateCreation({ ...valid, calling: "unknown" as typeof valid.calling }).length,
    ).toBeGreaterThan(0);
    expect(
      validateCreation({ ...valid, abilities: creationStartValues("athlete") }).length,
    ).toBeGreaterThan(0);
  });

  it("builds a named character with the chosen calling, scores, and skill trees", () => {
    const creation = validCreation("tinkerer");
    const character = createCharacter(creation);

    expect(character).toMatchObject({
      name: "Tester",
      calling: "tinkerer",
      classRank: 1,
      classStage: 1,
      classXp: 0,
      specialization: null,
    });
    expect(character.abilities.strength).toEqual({
      value: creation.abilities.strength,
      practice: 0,
    });
    expect(character.skills.electronics).toMatchObject({
      level: 1,
      practice: 0,
      picks: { regular: {}, insight: [] },
    });
  });

  it("adds the calling's starting kit only for confirmed creation", () => {
    const base = createStarterKit();
    const tinkerer = createGame(12345, validCreation("tinkerer"));
    const noCreation = createGame(12345);
    const items = (game: ReturnType<typeof createGame>) =>
      game.inventory.map((stack) => `${stack.id}:${stack.count}`);

    expect(items(noCreation)).toEqual(base.inventory.map((stack) => `${stack.id}:${stack.count}`));
    expect(items(tinkerer)).toContain("scrap_metal:2");
    expect(items(tinkerer)).toContain("copper_wire:2");
    expect(items(tinkerer)).toContain("electronics_kit:1");
    expect(CALLINGS.tinkerer.startingItems).toHaveLength(3);
  });
});
