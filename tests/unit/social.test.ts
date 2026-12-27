import { describe, expect, it } from "vitest";
import { CALLINGS } from "../../src/content/callings";
import type { SkillId } from "../../src/content/skills";
import { activateInventoryItem, interactGame } from "../../src/engine/game";
import {
  chooseSpecialization,
  effectiveSkillCheckBonus,
  signatureSkillBonus,
} from "../../src/engine/classes";
import { skillBonus } from "../../src/engine/skills";
import { createCharacter } from "../../src/engine/character";
import { newHeroGame } from "./i9Helpers";
import { makeArena } from "./combatUtils";

const SIGNATURES: Array<{
  calling: keyof typeof CALLINGS;
  specialization: string;
  skill: SkillId;
}> = [
  { calling: "street_musician", specialization: "street_musician_busker", skill: "performance" },
  {
    calling: "street_musician",
    specialization: "street_musician_battle_bard",
    skill: "performance",
  },
  { calling: "scholar", specialization: "scholar_naturalist", skill: "lore" },
  { calling: "scholar", specialization: "scholar_theorist", skill: "lore" },
  { calling: "athlete", specialization: "athlete_brawler", skill: "athletics" },
  { calling: "athlete", specialization: "athlete_runner", skill: "athletics" },
  { calling: "scrounger", specialization: "scrounger_cutpurse", skill: "stealth" },
  { calling: "scrounger", specialization: "scrounger_trader", skill: "persuasion" },
];

describe("I9 social and musical actions", () => {
  it("performs for a visible audience and trains Musicality and Performance", () => {
    const start = newHeroGame(12345, "street_musician");
    const drumIndex = start.inventory.findIndex((stack) => stack.id === "hand_drum");

    const performed = activateInventoryItem(start, drumIndex);

    expect(performed.turns).toBe(start.turns + 1);
    expect(performed.character.abilities.musicality.practice).toBeGreaterThan(
      start.character.abilities.musicality.practice,
    );
    expect(performed.character.skills.performance.practice).toBeGreaterThan(
      start.character.skills.performance.practice,
    );
    expect(performed.character.classXp).toBeGreaterThan(start.character.classXp);
    expect(performed.inventory.some((stack) => stack.id === "hand_drum")).toBe(true);
  });

  it("does not train when no one is listening", () => {
    const base = makeArena();
    const state = {
      ...base,
      inventory: [{ id: "hand_drum", count: 1, quality: "plain" as const }],
    };

    const performed = activateInventoryItem(state, 0);
    expect(performed.character.abilities.musicality.practice).toBe(
      state.character.abilities.musicality.practice,
    );
    expect(performed.log.at(-1)?.message).toContain("no one is listening");
  });

  it("grooms at an adjacent mirror and trains Looks", () => {
    const state = makeArena({
      tiles: [{ x: 5, y: 4, tile: "mirror" }],
    });

    const groomed = interactGame(state);
    expect(groomed.turns).toBe(state.turns + 1);
    expect(groomed.character.abilities.looks.practice).toBeGreaterThan(
      state.character.abilities.looks.practice,
    );
    expect(groomed.log.at(-1)?.message).toContain("mirror");
  });

  it("applies each specialization signature to its named skill check", () => {
    for (const entry of SIGNATURES) {
      const base = {
        ...createCharacter(),
        calling: entry.calling,
        classRank: 3,
      };
      const chosen = chooseSpecialization(base, entry.specialization);

      expect(chosen.error).toBeUndefined();
      expect(signatureSkillBonus(chosen.character, entry.skill)).toBeGreaterThan(0);
      expect(effectiveSkillCheckBonus(chosen.character, entry.skill)).toBe(
        skillBonus(chosen.character.skills[entry.skill]) +
          signatureSkillBonus(chosen.character, entry.skill),
      );
    }
  });

  it("gives no signature bonus without the matching specialization", () => {
    const base = createCharacter();
    expect(effectiveSkillCheckBonus(base, "athletics")).toBe(skillBonus(base.skills.athletics));
  });
});
