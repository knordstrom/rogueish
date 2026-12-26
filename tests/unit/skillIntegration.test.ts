import { describe, expect, it } from "vitest";
import { playerAttackBonus, playerDefense } from "../../src/engine/combat";
import { dispatch } from "../../src/engine/commands";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { chooseSkillNodeGame, chooseSpecializationGame } from "../../src/engine/game";
import type { SkillId } from "../../src/content/skills";

function withSkillLevel(game: GameState, skill: SkillId, level: number): GameState {
  return {
    ...game,
    character: {
      ...game.character,
      skills: {
        ...game.character.skills,
        [skill]: { ...game.character.skills[skill], level },
      },
    },
  };
}

describe("skill integration", () => {
  it("applies Melee and Defense skill bonuses to combat calculations", () => {
    const game = createGame(12345);
    const armed = withSkillLevel(game, "melee", 2);
    const guarded = withSkillLevel(game, "defense", 2);

    expect(playerAttackBonus(armed, "melee")).toBe(playerAttackBonus(armed) + 1);
    expect(playerDefense(guarded)).toBe(playerDefense(game) + 1);
  });

  it("dispatches skill node picks with regular picks and insight", () => {
    const base = withSkillLevel(createGame(12345), "melee", 2);
    const regular = dispatch(base, {
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1a",
      mode: "regular",
    });

    expect(regular.character.skills.melee.picks.regular["1"]).toBe("melee-t1a");
    expect(regular.character.insight).toBe(base.character.insight);

    const insight = dispatch(regular, {
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1b",
      mode: "insight",
    });

    expect(insight.character.skills.melee.picks.insight).toEqual(["melee-t1b"]);
    expect(insight.character.insight).toBe(base.character.insight - 1);
    expect(insight.character.classXp).toBe(base.character.classXp);
    expect(insight.character.classRank).toBe(base.character.classRank);

    const invalid = dispatch(regular, {
      type: "chooseSkillNode",
      skillId: "melee",
      nodeId: "melee-t1b",
      mode: "regular",
    });
    expect(invalid).toEqual(regular);

    expect(
      chooseSkillNodeGame(base, "melee", "melee-t1a", "regular").character.skills.melee.picks
        .regular["1"],
    ).toBe("melee-t1a");
  });

  it("dispatches the Adept specialization choice", () => {
    const base = createGame(12345);
    const adept: GameState = {
      ...base,
      character: { ...base.character, classRank: 3, classStage: 1 },
    };
    const chosen = dispatch(adept, {
      type: "chooseSpecialization",
      specializationId: "scholar_naturalist",
    });

    expect(chosen.character.specialization).toBe("scholar_naturalist");
    expect(chosen.character.maxHp).toBeGreaterThan(adept.character.maxHp);

    const invalid = chooseSpecializationGame(adept, "scholar_theorist");
    expect(invalid.character.specialization).toBe("scholar_theorist");
  });
});
