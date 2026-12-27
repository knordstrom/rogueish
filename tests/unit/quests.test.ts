import { describe, expect, it } from "vitest";
import { getItemDefinition } from "../../src/content/items";
import { getNpcTemplate } from "../../src/content/npcs";
import { MAIN_QUESTS } from "../../src/content/quests";
import type { QuestDefinition } from "../../src/content/quests";
import { CALLINGS } from "../../src/content/callings";
import { LOOT_TABLES } from "../../src/content/loot";
import { VENDORS } from "../../src/content/vendors";
import { CRAFTING_RECIPES } from "../../src/content/recipes";
import { createGame } from "../../src/engine/game";
import {
  advanceQuests,
  acceptQuest,
  completeQuest,
  deliverQuestItems,
  getQuestDefinition,
  inventoryCount,
  progressFor,
  questCatalog,
  questMarkerForNpc,
  questStatus,
  startAutoQuests,
  trackQuest,
} from "../../src/engine/quests";
import {
  chooseDialogueGame,
  closeDialogueGame,
  interactGame,
  moveGame,
  pickupItems,
} from "../../src/engine/game";
import { visibleDialogueChoices } from "../../src/engine/dialogue";
import type { GameState } from "../../src/engine/game";
import { moveMany, newHeroGame } from "./i9Helpers";

function actOneToCave(): GameState {
  let state = newHeroGame();
  state = moveMany(state, 0, -1, 4);
  state = pickupItems(state);
  state = moveGame(state, 0, 1);
  return moveMany(state, 0, 1, 7);
}

function atCaveScout(state: GameState): GameState {
  return moveGame(
    {
      ...state,
      monsters: { ...state.monsters, "cave-1": [] },
    },
    1,
    0,
  );
}

function atTownNeighbor(): GameState {
  let state = newHeroGame();
  state = moveGame(state, 0, -1);
  return moveGame(state, 1, 0);
}

describe("I9 quests and Act 1", () => {
  it("starts the ring quest and gates the portal until the notes are found", () => {
    const start = newHeroGame();
    expect(start.portalActive).toBe(false);
    expect(start.quests.completed).toEqual([]);
    expect(questStatus(start, "ring_in_the_yard")).toBe("active");
    expect(visibleDialogueChoices(start)).toEqual([]);

    const blocked = moveMany(start, 0, 1, 4);
    expect(blocked.currentArea).toBe("town");
    expect(blocked.portalActive).toBe(false);
    expect(blocked.log.at(-1)?.message).toContain("ring in the yard is dark");
    expect(progressFor(blocked.quests, "ring_in_the_yard", "wake_ring")).toBe(0);

    let notes = moveMany(blocked, 0, -1, 7);
    expect(notes.currentArea).toBe("home");
    notes = pickupItems(notes);
    expect(progressFor(notes.quests, "ring_in_the_yard", "find_notes")).toBe(1);
    expect(progressFor(notes.quests, "ring_in_the_yard", "wake_ring")).toBe(0);
    expect(notes.portalActive).toBe(false);
    expect(questStatus(notes, "ring_in_the_yard")).toBe("active");
  });

  it("lets an already-open portal state still finish the ring quest", () => {
    let state = createGame(12345);
    state = moveMany(state, 0, -1, 4);
    state = pickupItems(state);
    state = moveGame(state, 0, 1);
    state = moveMany(state, 0, 1, 7);

    expect(state.currentArea).toBe("cave-1");
    expect(state.quests.completed).toContain("ring_in_the_yard");
  });

  it("collects the notes, wakes the ring, enters the cave, and meets the scout", () => {
    let state = newHeroGame();
    expect(state.npcs.town?.map((npc) => npc.id).sort()).toEqual(["town_neighbor", "town_vendor"]);

    state = moveMany(state, 0, -1, 4);
    expect(state.currentArea).toBe("home");
    expect(state.inventory.some((stack) => stack.id === "grandmothers_notes")).toBe(false);

    state = pickupItems(state);
    expect(state.inventory.some((stack) => stack.id === "grandmothers_notes")).toBe(true);
    expect(progressFor(state.quests, "ring_in_the_yard", "find_notes")).toBe(1);

    state = moveGame(state, 0, 1);
    state = moveMany(state, 0, 1, 7);
    expect(state.currentArea).toBe("cave-1");
    expect(state.portalActive).toBe(true);
    expect(state.quests.completed).toEqual(["ring_in_the_yard"]);
    expect(questStatus(state, "first_crossing")).toBe("active");
    expect(progressFor(state.quests, "first_crossing", "enter_the_under")).toBe(1);
    expect(state.npcs["cave-1"]?.map((npc) => npc.id)).toEqual(["cave_scout"]);
    expect(questMarkerForNpc(state, "cave_scout")).toBe("turnin");

    state = atCaveScout(state);
    state = interactGame(state);
    expect(state.dialogue).toEqual({ npcId: "cave_scout", nodeId: "start" });
    expect(state.quests.completed).toEqual(["ring_in_the_yard", "first_crossing"]);
    expect(state.quests.accepted["first_crossing"]).toBeUndefined();
    expect(questStatus(state, "side_hunt")).toBe("available");
    expect(questStatus(state, "side_visit")).toBe("available");
    expect(questStatus(state, "side_deliver")).toBe("available");
    expect(questMarkerForNpc(state, "cave_scout")).toBe("available");
    expect(visibleDialogueChoices(state).map((choice) => choice.id)).toEqual(
      expect.arrayContaining(["hunt_offer", "visit_offer", "chat", "leave"]),
    );
  });

  it("completes an auto-started Emberfall quest whose visit is already seen", () => {
    let state = atCaveScout(actOneToCave());
    state = { ...state, visited: [...state.visited, "cave-settlement"] };
    state = interactGame(state);
    state = { ...state, dialogue: null };

    expect(questStatus(state, "emberfall")).toBe("completed");
    expect(questStatus(state, "emberfall_kitchen")).toBe("active");
    expect(questStatus(state, "emberfall_forge")).toBe("active");
  });

  it("opens Emberfall and starts its food and forge quests", () => {
    let state = atCaveScout(actOneToCave());
    state = interactGame(state);
    state = { ...state, dialogue: null };

    expect(questStatus(state, "emberfall")).toBe("active");
    expect(questStatus(state, "emberfall_kitchen")).toBe("locked");
    expect(questStatus(state, "emberfall_forge")).toBe("locked");

    state = advanceQuests(state, { type: "visit", site: "settlement" });
    expect(questStatus(state, "emberfall")).toBe("completed");
    expect(state.act).toBe(2);
    expect(questStatus(state, "emberfall_kitchen")).toBe("active");
    expect(questStatus(state, "emberfall_forge")).toBe("active");

    state = advanceQuests(state, {
      type: "craft",
      skillId: "cooking",
      recipeId: "herbal_tea",
      site: "settlement",
      itemTags: ["food", "supply"],
    });
    expect(questStatus(state, "emberfall_kitchen")).toBe("active");

    state = advanceQuests(state, {
      type: "craft",
      skillId: "cooking",
      recipeId: "warm_ration",
      site: "settlement",
      itemTags: ["food", "meal"],
    });
    expect(questStatus(state, "emberfall_kitchen")).toBe("completed");

    state = advanceQuests(state, {
      type: "craft",
      skillId: "weaponsmithing",
      recipeId: "tempered_ingot",
      site: "settlement",
      itemTags: ["material", "metal", "finale"],
    });
    expect(questStatus(state, "emberfall_forge")).toBe("active");

    state = advanceQuests(state, {
      type: "craft",
      skillId: "weaponsmithing",
      recipeId: "iron_knife",
      site: "settlement",
      itemTags: ["weapon", "tool", "metal"],
    });
    expect(questStatus(state, "emberfall_forge")).toBe("completed");
    expect(questStatus(state, "current_falters")).toBe("active");

    state = advanceQuests(state, { type: "talk", npcId: "town_neighbor" });
    state = advanceQuests(state, { type: "talk", npcId: "cave_scout" });
    expect(questStatus(state, "current_falters")).toBe("completed");
    expect(state.act).toBe(3);
    expect(state.log.some((entry) => entry.message === "Act 3 begins.")).toBe(true);
    expect(questStatus(state, "hold_the_line")).toBe("active");

    state = advanceQuests(state, {
      type: "craft",
      skillId: "electronics",
      recipeId: "signal_lantern",
      itemTags: ["light", "device", "metal"],
    });
    state = advanceQuests(state, {
      type: "craft",
      skillId: "enchanting",
      recipeId: "ward_charm",
      itemTags: ["charm", "ward", "rune"],
    });
    expect(questStatus(state, "hold_the_line")).toBe("completed");
    expect(state.act).toBe(4);
    expect(questStatus(state, "the_unmaking")).toBe("active");
    expect(state.log.some((entry) => entry.message.includes("Hollow Warden"))).toBe(true);
  });

  it("accepts and delivers a fetch quest exactly once and trains dialogue skills", () => {
    let state = atTownNeighbor();
    expect(questMarkerForNpc(state, "town_neighbor")).toBe("available");
    expect(questMarkerForNpc(state, "town_vendor")).toBeNull();
    expect(questStatus(state, "side_fetch")).toBe("available");

    state = interactGame(state);
    expect(visibleDialogueChoices(state).map((choice) => choice.id)).toContain("fetch_offer");
    state = chooseDialogueGame(state, "fetch_offer");
    state = chooseDialogueGame(state, "accept_fetch");
    expect(questStatus(state, "side_fetch")).toBe("deliverable");

    const tracked = trackQuest(state, "side_fetch");
    expect(tracked.quests.tracked).toBe("side_fetch");
    expect(trackQuest(tracked, "nope")).toBe(tracked);
    state = tracked;

    const target = getQuestDefinition(state.seed, "side_fetch")!.objectives[0]!.itemId!;
    const before = inventoryCount(state.inventory, target);
    const coinsBefore = state.coins;
    const xpBefore = state.character.xp;

    state = closeDialogueGame(state);
    state = interactGame(state);
    expect(visibleDialogueChoices(state).map((choice) => choice.id)).toContain("fetch_deliver");
    expect(visibleDialogueChoices(state).map((choice) => choice.id)).not.toContain(
      "fetch_progress",
    );
    state = chooseDialogueGame(state, "fetch_deliver");

    expect(questStatus(state, "side_fetch")).toBe("completed");
    expect(state.quests.completed).toContain("side_fetch");
    expect(inventoryCount(state.inventory, target)).toBe(before - 2);
    expect(inventoryCount(state.inventory, "linen_bandage")).toBeGreaterThanOrEqual(2);
    expect(state.coins).toBe(coinsBefore + 8);
    expect(state.character.xp).toBe(xpBefore + 40);

    const after = deliverQuestItems(state, "side_fetch", "town_neighbor");
    expect(after).toBe(state);
    expect(after.coins).toBe(state.coins);
    expect(after.character.xp).toBe(state.character.xp);
    expect(questMarkerForNpc(after, "town_neighbor")).toBeNull();
  });

  it("a social chat check trains Charisma and Persuasion", () => {
    let state = atTownNeighbor();
    const charismaBefore = state.character.abilities.charisma.practice;
    const persuasionBefore = state.character.skills.persuasion.practice;

    state = interactGame(state);
    state = chooseDialogueGame(state, "chat");

    expect(state.character.abilities.charisma.practice).toBeGreaterThan(charismaBefore);
    expect(state.character.skills.persuasion.practice).toBeGreaterThan(persuasionBefore);
    expect(["chat_good", "chat_awkward"]).toContain(state.dialogue?.nodeId);
  });

  it("completes hunt, visit, and deliver side quests from their objectives", () => {
    const base = atCaveScout(actOneToCave());
    const afterTalk = interactGame(base);
    const talkState = { ...afterTalk, dialogue: null };

    const hunted = advanceQuests(acceptQuest(talkState, "side_hunt"), {
      type: "kill",
      species: "cave_rat",
    });
    expect(questStatus(hunted, "side_hunt")).toBe("completed");

    const visited = advanceQuests(acceptQuest(talkState, "side_visit"), {
      type: "visit",
      site: "settlement",
    });
    expect(questStatus(visited, "side_visit")).toBe("completed");

    const deliverState = acceptQuest(talkState, "side_deliver");
    expect(questStatus(deliverState, "side_deliver")).toBe("deliverable");
    expect(questMarkerForNpc(deliverState, "cave_scout")).toBe("turnin");
    const delivered = deliverQuestItems(deliverState, "side_deliver", "cave_scout");
    expect(questStatus(delivered, "side_deliver")).toBe("completed");
    expect(delivered.coins).toBe(deliverState.coins + 12);
  });

  it("delivers only to the targeted quest, not another quest with the same target", () => {
    const talked = interactGame(atCaveScout(actOneToCave()));
    const base = { ...talked, dialogue: null };
    const target = getQuestDefinition(base.seed, "side_deliver")!.objectives[0]!.itemId!;
    const tempQuest = {
      id: "test_deliver",
      name: "Test Delivery",
      summary: "A test quest.",
      hint: "Deliver the item.",
      prerequisites: [],
      objectives: [
        {
          id: "deliver",
          text: "Deliver the test item.",
          type: "deliver",
          count: 1,
          npcId: "cave_scout",
          itemId: target,
        },
      ],
      reward: { xpBand: "minor", itemId: "linen_bandage", itemCount: 1, coins: 0 },
    } satisfies QuestDefinition;
    MAIN_QUESTS.test_deliver = tempQuest;

    try {
      let state = acceptQuest(base, "side_deliver");
      state = acceptQuest(state, "test_deliver");
      state = {
        ...state,
        inventory: [
          ...state.inventory.filter((stack) => stack.id !== target),
          { id: target, count: 1, quality: "plain" },
        ],
      };

      const delivered = deliverQuestItems(state, "side_deliver", "cave_scout");
      expect(questStatus(delivered, "side_deliver")).toBe("completed");
      expect(questStatus(delivered, "test_deliver")).toBe("active");
      expect(delivered.quests.completed).not.toContain("test_deliver");
      expect(questCatalog(base.seed).test_deliver).toBeDefined();
    } finally {
      delete MAIN_QUESTS.test_deliver;
    }
  });

  it("syncs seen collect and visit objectives and rejects unavailable accepts", () => {
    let state = newHeroGame();
    state = moveMany(state, 0, -1, 4);
    state = pickupItems(state);
    const ringAvailable = {
      ...state,
      currentArea: "town" as const,
      player: { x: 24, y: 52 },
      quests: { ...state.quests, accepted: {}, tracked: null },
    };
    const completed = acceptQuest(ringAvailable, "ring_in_the_yard");
    expect(completed.portalActive).toBe(true);
    expect(completed.quests.completed).toContain("ring_in_the_yard");
    expect(completed.quests.accepted["first_crossing"]).toBeDefined();

    const caveState = actOneToCave();
    const missingCrossing = {
      ...caveState,
      quests: {
        ...caveState.quests,
        accepted: Object.fromEntries(
          Object.entries(caveState.quests.accepted).filter(([id]) => id !== "first_crossing"),
        ),
      },
    };
    const restarted = startAutoQuests(missingCrossing);
    expect(progressFor(restarted.quests, "first_crossing", "enter_the_under")).toBe(1);

    const talked = interactGame(atCaveScout(caveState));
    const talkState = { ...talked, dialogue: null };
    const settlement = Object.values(caveState.cavePlan.levels).find(
      (level) => level.site === "settlement",
    )!;
    const visited = acceptQuest(
      { ...talkState, visited: [...talkState.visited, settlement.id] },
      "side_visit",
    );
    expect(questStatus(visited, "side_visit")).toBe("completed");

    const start = newHeroGame();
    expect(acceptQuest(start, "side_deliver")).toBe(start);
    expect(acceptQuest(start, "ring_in_the_yard")).toBe(start);
    expect(acceptQuest(start, "nope")).toBe(start);
    expect(questStatus(start, "nope")).toBe("locked");
    expect(progressFor(start.quests, "nope", "x")).toBe(0);
    expect(getQuestDefinition(12345, "nope")).toBeUndefined();
  });

  it("rejects unavailable deliveries and leaves inventory untouched", () => {
    const start = newHeroGame();
    expect(deliverQuestItems(start, "side_fetch", "town_neighbor")).toBe(start);

    const accepted = acceptQuest(start, "side_fetch");
    const target = getQuestDefinition(start.seed, "side_fetch")!.objectives[0]!.itemId!;
    expect(deliverQuestItems(accepted, "side_fetch", "town_vendor")).toBe(accepted);

    const empty = {
      ...accepted,
      inventory: accepted.inventory.filter((stack) => stack.id !== target),
    };
    expect(deliverQuestItems(empty, "side_fetch", "town_neighbor")).toBe(empty);

    expect(questMarkerForNpc(accepted, "town_neighbor")).toBe("turnin");
    expect(questMarkerForNpc(empty, "town_neighbor")).toBeNull();
  });

  it("does not grant a quest reward without an active quest", () => {
    const state = newHeroGame();
    expect(completeQuest(state, "side_hunt")).toBe(state);
    expect(state.quests.completed).not.toContain("side_hunt");
  });

  it("keeps generated side quests valid across seeds", () => {
    for (const seed of [0, 7, 12345, 99999]) {
      const state = createGame(seed);
      const catalog = questCatalog(seed);
      const obtainable = new Set<string>([
        ...state.inventory.map((stack) => stack.id),
        ...Object.values(state.equipment).flatMap((stack) => (stack ? [stack.id] : [])),
        ...Object.values(CALLINGS).flatMap((calling) =>
          calling.startingItems.map((item) => item.itemId),
        ),
        ...Object.values(LOOT_TABLES).flatMap((table) =>
          table.entries.map((entry) => entry.itemId),
        ),
        ...Object.values(VENDORS).flatMap((vendor) => vendor.stock.map((entry) => entry.itemId)),
        ...Object.values(CRAFTING_RECIPES).map((recipe) => recipe.output),
        "iron_ore",
        "wild_herbs",
        "alchemy_sludge",
        "grandmothers_notes",
      ]);

      for (const id of [
        "ring_in_the_yard",
        "first_crossing",
        "side_fetch",
        "side_deliver",
        "side_hunt",
        "side_visit",
      ]) {
        expect(catalog[id]).toBeDefined();
      }

      for (const definition of Object.values(catalog)) {
        expect(getItemDefinition(definition.reward.itemId)).toBeDefined();
        expect(definition.reward.coins).toBeGreaterThanOrEqual(0);
        expect(definition.objectives.length).toBeGreaterThan(0);

        if (definition.giverNpcId) {
          expect(getNpcTemplate(definition.giverNpcId)).toBeDefined();
        }

        for (const objective of definition.objectives) {
          if (objective.type === "deliver") {
            expect(objective.itemId).toBeDefined();
            expect(obtainable.has(objective.itemId!)).toBe(true);
            expect(objective.npcId).toBeDefined();
            expect(getNpcTemplate(objective.npcId!)).toBeDefined();
          }

          if (objective.type === "visit" && objective.site) {
            expect(
              Object.values(state.cavePlan.levels).some((level) => level.site === objective.site),
            ).toBe(true);
          }
        }
      }
    }
  });
});
