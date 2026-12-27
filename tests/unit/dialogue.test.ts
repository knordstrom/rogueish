import { describe, expect, it } from "vitest";
import { DIALOGUE_TREES } from "../../src/content/dialogue";
import type { DialogueTree } from "../../src/content/dialogue";
import {
  chooseDialogue,
  closeDialogue,
  dialogueNode,
  openDialogue,
  visibleDialogueChoices,
} from "../../src/engine/dialogue";
import {
  chooseDialogueGame,
  closeDialogueGame,
  closeVendorGame,
  interactGame,
  moveGame,
  openDialogueGame,
} from "../../src/engine/game";
import { dispatch } from "../../src/engine/commands";
import type { GameState } from "../../src/engine/game";
import { newHeroGame } from "./i9Helpers";

function dialogueAtStart(state: GameState = newHeroGame()): GameState {
  return {
    ...state,
    dialogue: { npcId: "town_neighbor", nodeId: "start" },
  };
}

function atTownVendor() {
  let state = newHeroGame();
  state = moveGame(state, 0, -1);
  for (let step = 0; step < 3; step += 1) {
    state = moveGame(state, 1, 0);
  }
  state = moveGame(state, 0, -1);
  return moveGame(state, 1, 0);
}

describe("I9 dialogue", () => {
  it("filters locked choices and opens the vendor from a dialogue effect", () => {
    let state = atTownVendor();
    state = interactGame(state);

    expect(state.dialogue?.npcId).toBe("town_vendor");
    const choices = visibleDialogueChoices(state).map((choice) => choice.id);
    expect(choices).toContain("shop");
    expect(choices).not.toContain("deliver_offer");

    const blocked = chooseDialogueGame(state, "deliver_offer");
    expect(blocked).toBe(state);

    state = chooseDialogueGame(state, "shop");
    expect(state.dialogue).toBeNull();
    expect(state.vendorOpen).toBe("town_vendor");

    const bought = dispatch(state, {
      type: "buyVendorItem",
      vendorId: "town_vendor",
      itemId: "field_ration",
    });
    expect(bought.coins).toBeLessThan(state.coins);
    expect(closeVendorGame(bought).vendorOpen).toBeNull();
  });

  it("does not open a vendor outside a dialogue or when the vendor is unknown", () => {
    const state = newHeroGame();
    expect(closeVendorGame(state)).toBe(state);
  });

  it("evaluates portal, item, and flag conditions and applies setFlag", () => {
    const original = DIALOGUE_TREES.town_neighbor!;
    const tree = {
      id: "town_neighbor",
      start: "start",
      nodes: {
        start: {
          id: "start",
          text: "Conditions.",
          choices: [
            {
              id: "flag_true",
              text: "Flag.",
              conditions: [{ kind: "flag", flag: "met" }],
              next: null,
            },
            {
              id: "portal_true",
              text: "Portal.",
              conditions: [{ kind: "portalActive" }],
              next: null,
            },
            {
              id: "has_item",
              text: "Item.",
              conditions: [{ kind: "hasItem", itemId: "candle", count: 1 }],
              next: null,
            },
            {
              id: "set_flag",
              text: "Set flag.",
              effects: [{ kind: "setFlag", flag: "met" }],
              next: "after",
            },
          ],
        },
        after: { id: "after", text: "After.", choices: [] },
      },
    } satisfies DialogueTree;
    DIALOGUE_TREES.town_neighbor = tree;

    try {
      let state = dialogueAtStart();
      expect(visibleDialogueChoices(state).map((choice) => choice.id)).toEqual([
        "has_item",
        "set_flag",
      ]);
      state = chooseDialogueGame(state, "set_flag");
      expect(state.flags.met).toBe(true);
      expect(state.dialogue?.nodeId).toBe("after");
      expect(dialogueNode(state)?.choices).toEqual([]);

      state = dialogueAtStart({ ...newHeroGame(), portalActive: true, flags: { met: true } });
      expect(visibleDialogueChoices(state).map((choice) => choice.id)).toEqual([
        "flag_true",
        "portal_true",
        "has_item",
        "set_flag",
      ]);

      const emptyPack = dialogueAtStart({ ...newHeroGame(), inventory: [] });
      expect(visibleDialogueChoices(emptyPack).map((choice) => choice.id)).toEqual(["set_flag"]);
    } finally {
      DIALOGUE_TREES.town_neighbor = original;
    }
  });

  it("handles unknown vendors, missing next nodes, and no-skill checks", () => {
    const original = DIALOGUE_TREES.town_neighbor!;
    const tree = {
      id: "town_neighbor",
      start: "start",
      nodes: {
        start: {
          id: "start",
          text: "Checks.",
          choices: [
            {
              id: "bad_vendor",
              text: "Bad vendor.",
              effects: [{ kind: "openVendor", vendorId: "nope" }],
              next: null,
            },
            { id: "bad_next", text: "Bad next.", next: "missing" },
            {
              id: "check_no_skill",
              text: "Check.",
              check: {
                ability: "charisma",
                challenge: "persuade",
                successNext: "ok",
                failureNext: "fail",
              },
            },
            {
              id: "check_with_skill",
              text: "Skill check.",
              check: {
                ability: "charisma",
                skill: "persuasion",
                challenge: "persuade",
                successNext: "ok",
                failureNext: "fail",
              },
            },
          ],
        },
        ok: { id: "ok", text: "Good.", choices: [] },
        fail: { id: "fail", text: "Bad.", choices: [] },
      },
    } satisfies DialogueTree;
    DIALOGUE_TREES.town_neighbor = tree;

    try {
      let state = dialogueAtStart();
      state = chooseDialogueGame(state, "bad_vendor");
      expect(state.dialogue).toBeNull();
      expect(state.vendorOpen).toBeNull();

      state = dialogueAtStart();
      state = chooseDialogueGame(state, "bad_next");
      expect(state.dialogue).toBeNull();

      const outcomes = new Set<string>();

      for (let turns = 0; turns < 40; turns += 1) {
        const trial = { ...dialogueAtStart(), turns };
        const result = chooseDialogueGame(trial, "check_no_skill");
        outcomes.add(result.dialogue?.nodeId ?? "none");
      }

      expect(outcomes).toEqual(new Set(["ok", "fail"]));

      const skillCheck = chooseDialogueGame(dialogueAtStart(), "check_with_skill");
      expect(["ok", "fail"]).toContain(skillCheck.dialogue?.nodeId);

      const noDialogue = { ...newHeroGame() };
      expect(visibleDialogueChoices(noDialogue)).toEqual([]);
      expect(dialogueNode(noDialogue)).toBeNull();
      expect(closeDialogue(noDialogue)).toBe(noDialogue);
      expect(chooseDialogue(noDialogue, "chat")).toBe(noDialogue);
      expect(openDialogue(noDialogue, "nope")).toBe(noDialogue);
      expect(openDialogue(noDialogue, "town_neighbor").dialogue?.npcId).toBe("town_neighbor");
    } finally {
      DIALOGUE_TREES.town_neighbor = original;
    }
  });

  it("ignores interaction when a dialogue or vendor is already open or nobody is near", () => {
    const start = newHeroGame();
    expect(openDialogueGame(start)).toBe(start);

    const talking = dialogueAtStart(start);
    expect(openDialogueGame(talking)).toBe(talking);
    const shopping = { ...start, vendorOpen: "town_vendor" };
    expect(openDialogueGame(shopping)).toBe(shopping);
    expect(interactGame(shopping)).toBe(shopping);

    const unknownNpc = {
      ...start,
      dialogue: { npcId: "nobody", nodeId: "start" },
    };
    expect(dialogueNode(unknownNpc)).toBeNull();
    expect(visibleDialogueChoices(unknownNpc)).toEqual([]);
    expect(closeDialogueGame(start)).toBe(start);
  });
});
