import { describe, expect, it } from "vitest";
import { createGame } from "../../src/engine/game";
import { dispatch } from "../../src/engine/commands";
import { acceptQuest } from "../../src/engine/quests";
import { makeArena, makeMonster } from "./combatUtils";
import { newHeroGame } from "./i9Helpers";

describe("command dispatch", () => {
  it("routes movement through the engine", () => {
    const state = createGame(12345);
    const moved = dispatch(state, { type: "move", dx: 1, dy: 0 });

    expect(moved.player).toEqual({ x: 25, y: 48 });
    expect(moved.turns).toBe(1);
  });

  it("routes pickup, drop, equip, use, and unequip commands", () => {
    const base = createGame(12345);
    const withGround = {
      ...base,
      groundItems: {
        ...base.groundItems,
        town: [
          ...(base.groundItems.town ?? []),
          {
            x: base.player.x,
            y: base.player.y,
            stack: { id: "scrap_metal", count: 1, quality: "plain" as const },
          },
        ],
      },
    };
    let state = dispatch(withGround, { type: "pickup" });
    expect(state.inventory.some((item) => item.id === "scrap_metal")).toBe(true);

    const staffIndex = state.inventory.findIndex((item) => item.id === "walking_staff");
    state = dispatch(state, { type: "equip", index: staffIndex });
    expect(state.equipment.weapon?.id).toBe("walking_staff");

    const candleIndex = state.inventory.findIndex((item) => item.id === "candle");
    state = dispatch(state, { type: "use", index: candleIndex });
    expect(state.equipment.light?.id).toBe("candle");

    state = dispatch(state, { type: "unequip", slot: "light" });
    expect(state.equipment.light).toBeNull();

    const scrapIndex = state.inventory.findIndex((item) => item.id === "scrap_metal");
    state = dispatch(state, { type: "drop", index: scrapIndex });
    expect(
      state.groundItems.town?.some(
        (item) => item.stack.id === "scrap_metal" && item.x === base.player.x,
      ),
    ).toBe(true);
  });

  it("routes thrown attacks and rest through the engine", () => {
    const arena = makeArena({
      monster: makeMonster("cave_rat", 7, 4),
      inventory: [{ id: "throwing_stone", count: 2, quality: "plain" }],
    });
    const thrown = dispatch(arena, { type: "throw", index: 0 });
    expect(thrown.inventory).toHaveLength(1);
    expect(thrown.inventory[0]?.count).toBe(1);

    const start = createGame(12345);
    expect(dispatch(start, { type: "rest" })).toBe(start);
  });

  it("routes I9 dialogue and vendor commands", () => {
    let dialogueState = newHeroGame();
    dialogueState = dispatch(dialogueState, { type: "move", dx: 0, dy: -1 });
    dialogueState = dispatch(dialogueState, { type: "move", dx: 1, dy: 0 });
    dialogueState = dispatch(dialogueState, { type: "interact" });
    expect(dialogueState.dialogue?.npcId).toBe("town_neighbor");
    expect(dispatch(dialogueState, { type: "move", dx: 1, dy: 0 })).toBe(dialogueState);
    expect(dispatch(dialogueState, { type: "rest" })).toBe(dialogueState);
    dialogueState = dispatch(dialogueState, { type: "dialogueChoice", choiceId: "fetch_offer" });
    expect(dialogueState.dialogue?.nodeId).toBe("offer_fetch");
    expect(dispatch(dialogueState, { type: "closeDialogue" }).dialogue).toBeNull();

    const vendorState = { ...newHeroGame(), vendorOpen: "town_vendor" };
    const drumIndex = vendorState.inventory.findIndex((item) => item.id === "hand_drum");
    const sold = dispatch(vendorState, {
      type: "sellVendorItem",
      vendorId: "town_vendor",
      index: drumIndex,
    });
    expect(sold.inventory.some((item) => item.id === "hand_drum")).toBe(false);

    const hurt = {
      ...vendorState,
      character: { ...vendorState.character, hp: vendorState.character.maxHp - 10 },
    };
    const served = dispatch(hurt, {
      type: "buyVendorService",
      vendorId: "town_vendor",
      serviceId: "hot_meal",
    });
    expect(served.character.hp).toBe(hurt.character.hp + 10);
    expect(dispatch(vendorState, { type: "closeVendor" }).vendorOpen).toBeNull();

    const tracking = acceptQuest(newHeroGame(), "side_fetch");
    expect(dispatch(tracking, { type: "trackQuest", questId: "side_fetch" }).quests.tracked).toBe(
      "side_fetch",
    );
  });

  it("routes I7 interaction, sprint, and sneak commands", () => {
    const study = makeArena({ tiles: [{ x: 4, y: 3, tile: "books" }] });
    expect(dispatch(study, { type: "interact" }).turns).toBe(1);
    expect(dispatch(study, { type: "study" }).turns).toBe(1);

    const reflect = makeArena({ tiles: [{ x: 4, y: 4, tile: "reflect" }] });
    expect(dispatch(reflect, { type: "reflect" }).turns).toBe(1);

    const furniture = makeArena({ tiles: [{ x: 5, y: 4, tile: "furniture" }] });
    expect(dispatch(furniture, { type: "lift" }).turns).toBe(1);

    const door = makeArena({ tiles: [{ x: 5, y: 4, tile: "forceDoor" }] });
    expect(dispatch(door, { type: "force" }).turns).toBe(1);

    const sprint = dispatch(makeArena(), { type: "sprint", dx: 1, dy: 0 });
    expect(sprint.player).toEqual({ x: 6, y: 4 });

    const sneak = dispatch(makeArena(), { type: "toggleSneak" });
    expect(sneak.sneaking).toBe(true);
  });
});
