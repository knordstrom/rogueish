import { describe, expect, it } from "vitest";
import { appendPlayLog } from "../../src/engine/character";
import type { PlayLogEntry } from "../../src/engine/character";
import { dispatch } from "../../src/engine/commands";
import {
  activateInventoryItem,
  availableActions,
  craftRecipeGame,
  createGame,
  moveGame,
  pickupItems,
  waitGame,
} from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { acceptQuest } from "../../src/engine/quests";
import { makeArena, makeMonster } from "./combatUtils";
import { newHeroGame } from "./i9Helpers";

function withoutPlayLog(state: GameState): Omit<GameState, "playLog"> {
  const copy: Partial<GameState> = { ...state };
  delete copy.playLog;
  return copy as Omit<GameState, "playLog">;
}

function talkToNeighbor(): GameState {
  let state = newHeroGame();
  state = dispatch(state, { type: "move", dx: 0, dy: -1 });
  state = dispatch(state, { type: "move", dx: 1, dy: 0 });
  return dispatch(state, { type: "interact" });
}

describe("player action log", () => {
  it("starts empty for a new game while the event log keeps its opening entry", () => {
    const game = createGame(12345);

    expect(game.playLog).toEqual([]);
    expect(game.log).toHaveLength(1);
    expect(game.log[0]?.message).toContain("You stand in the backyard");
  });

  it("logs movement and sprint with a compass direction and the resulting turn", () => {
    const directions = [
      [0, -1, "north"],
      [1, -1, "northeast"],
      [1, 0, "east"],
      [1, 1, "southeast"],
      [0, 1, "south"],
      [-1, 1, "southwest"],
      [-1, 0, "west"],
      [-1, -1, "northwest"],
    ] as const;

    for (const [dx, dy, label] of directions) {
      const moved = dispatch(makeArena(), { type: "move", dx, dy });

      expect(moved.playLog).toEqual([{ turn: 1, message: `Move ${label}` }]);
    }

    const sprinted = dispatch(makeArena(), { type: "sprint", dx: 1, dy: -1 });

    expect(sprinted.playLog).toEqual([{ turn: 1, message: "Sprint northeast" }]);
  });

  it("uses attack wording when moving or sprinting into a monster", () => {
    const state = makeArena({ monster: makeMonster("cave_rat", 5, 4) });
    const attacked = dispatch(state, { type: "move", dx: 1, dy: 0 });
    const sprinted = dispatch(state, { type: "sprint", dx: 1, dy: 0 });

    expect(attacked.playLog).toEqual([{ turn: 1, message: "Attack Cave rat (east)" }]);
    expect(sprinted.playLog).toEqual([{ turn: 1, message: "Attack Cave rat (east)" }]);
  });

  it("logs waiting, resting, and sneak toggles with the resulting turn", () => {
    const waited = dispatch(makeArena(), { type: "wait" });
    expect(waited.playLog).toEqual([{ turn: 1, message: "Wait" }]);

    const catchBreath = dispatch(makeArena({ sprintRecovery: true }), { type: "wait" });
    expect(catchBreath.playLog).toEqual([{ turn: 1, message: "Catch breath" }]);

    const rested = dispatch(makeArena({ tiles: [{ x: 5, y: 4, tile: "campfire" }] }), {
      type: "rest",
    });
    expect(rested.playLog).toEqual([{ turn: 1, message: "Rest" }]);

    const sneaking = dispatch(makeArena(), { type: "toggleSneak" });
    expect(sneaking.playLog).toEqual([{ turn: 0, message: "Begin sneaking" }]);

    const standing = dispatch(sneaking, { type: "toggleSneak" });
    expect(standing.playLog).toEqual([
      { turn: 0, message: "Begin sneaking" },
      { turn: 0, message: "Stop sneaking" },
    ]);
  });

  it("logs item actions with item names", () => {
    const inventory = [
      { id: "candle", count: 1, quality: "plain" as const },
      { id: "scrap_metal", count: 1, quality: "plain" as const },
      { id: "field_ration", count: 1, quality: "plain" as const },
      { id: "throwing_stone", count: 1, quality: "plain" as const },
    ];
    const base = makeArena({ inventory });

    const equipped = dispatch(base, { type: "equip", index: 0 });
    expect(equipped.playLog.at(-1)).toEqual({ turn: 1, message: "Equip Candle" });

    const used = dispatch(base, { type: "use", index: 0 });
    expect(used.playLog.at(-1)).toEqual({ turn: 1, message: "Use Candle" });

    const dropped = dispatch(base, { type: "drop", index: 1 });
    expect(dropped.playLog.at(-1)).toEqual({ turn: 1, message: "Drop Scrap metal" });

    const unequipped = dispatch(base, { type: "unequip", slot: "light" });
    expect(unequipped.playLog.at(-1)).toEqual({ turn: 1, message: "Unequip Storm lantern" });

    const quickAte = dispatch(base, { type: "quickEat" });
    expect(quickAte.playLog.at(-1)).toEqual({ turn: 1, message: "Quick-eat Field ration" });
  });

  it("logs throws and ranged fire with the item and target names", () => {
    const monster = makeMonster("cave_rat", 5, 4);
    const throwState = makeArena({
      monster,
      inventory: [{ id: "throwing_stone", count: 1, quality: "plain" }],
    });

    const thrown = dispatch(throwState, { type: "throw", index: 0 });
    expect(thrown.playLog.at(-1)).toEqual({
      turn: 1,
      message: "Throw Throwing stone at Cave rat",
    });

    const nearest = dispatch(throwState, { type: "throwNearest" });
    expect(nearest.playLog.at(-1)).toEqual({
      turn: 1,
      message: "Throw Throwing stone at Cave rat",
    });

    const base = makeArena({
      monster,
      inventory: [{ id: "wooden_arrows", count: 1, quality: "plain" }],
    });
    const armed: GameState = {
      ...base,
      equipment: {
        ...base.equipment,
        weapon: { id: "short_bow", count: 1, quality: "plain" },
      },
    };
    const fired = dispatch(armed, { type: "fire" });
    expect(fired.playLog.at(-1)).toEqual({
      turn: 1,
      message: "Fire Short bow at Cave rat",
    });
  });

  it("logs pickups with names and stack counts", () => {
    const base = makeArena();
    const withGround: GameState = {
      ...base,
      groundItems: {
        arena: [
          { x: 4, y: 4, stack: { id: "field_ration", count: 3, quality: "plain" } },
          { x: 4, y: 4, stack: { id: "scrap_metal", count: 1, quality: "plain" } },
        ],
      },
    };
    const picked = dispatch(withGround, { type: "pickup" });

    expect(picked.playLog).toEqual([{ turn: 1, message: "Pick up 3× Field ration, Scrap metal" }]);
  });

  it("logs contextual interact actions with the same labels the Actions panel offers", () => {
    const cases = [
      ["desk", "Study the desk"],
      ["reflect", "Reflect"],
      ["mirror", "Groom at the mirror"],
      ["forceDoor", "Force the door"],
      ["furniture", "Lift the furniture"],
      ["oreVein", "Mine the ore vein"],
      ["herbPatch", "Forage the herb patch"],
      ["fence", "Climb the fence"],
      ["books", "Study the books"],
      ["notes", "Study the notes"],
    ] as const;

    for (const [tile, label] of cases) {
      const state = makeArena({ tiles: [{ x: 5, y: 4, tile }] });
      const offered = availableActions(state).find((action) => action.command.type === "interact");
      expect(offered?.label).toBe(label);

      const interacted = dispatch(state, { type: "interact" });
      expect(interacted.playLog.at(-1)).toEqual({ turn: 1, message: label });
    }
  });

  it("logs direct study, reflect, lift, and force commands and craft actions", () => {
    const studied = dispatch(makeArena({ tiles: [{ x: 5, y: 4, tile: "books" }] }), {
      type: "study",
    });
    expect(studied.playLog.at(-1)).toEqual({ turn: 1, message: "Study" });

    const reflected = dispatch(makeArena({ tiles: [{ x: 4, y: 4, tile: "reflect" }] }), {
      type: "reflect",
    });
    expect(reflected.playLog.at(-1)).toEqual({ turn: 1, message: "Reflect" });

    const lifted = dispatch(makeArena({ tiles: [{ x: 5, y: 4, tile: "furniture" }] }), {
      type: "lift",
    });
    expect(lifted.playLog.at(-1)).toEqual({ turn: 1, message: "Lift furniture" });

    const forced = dispatch(makeArena({ tiles: [{ x: 5, y: 4, tile: "forceDoor" }] }), {
      type: "force",
    });
    expect(forced.playLog.at(-1)).toEqual({ turn: 1, message: "Force the door" });

    const crafted = dispatch(
      makeArena({
        seed: 1,
        tiles: [{ x: 5, y: 4, tile: "campfire" }],
        inventory: [
          { id: "cave_mushroom", count: 2, quality: "plain" },
          { id: "wild_herbs", count: 1, quality: "plain" },
        ],
      }),
      { type: "craft", recipeId: "mushroom_skillet" },
    );
    expect(crafted.turns).toBe(2);
    expect(crafted.playLog.at(-1)).toEqual({ turn: 2, message: "Craft Mushroom skillet" });
  });

  it("logs failed skill-check attempts that consume a turn as actions", () => {
    const state = makeArena({ seed: 1, tiles: [{ x: 5, y: 4, tile: "desk" }] });
    const attempted = dispatch(state, { type: "interact" });

    expect(attempted.log.some((entry) => entry.message === "You struggle to study the desk.")).toBe(
      true,
    );
    expect(attempted.turns).toBe(1);
    expect(attempted.playLog).toEqual([{ turn: 1, message: "Study the desk" }]);
  });

  it("logs skill and specialization choices with their names and without advancing the turn", () => {
    const base = makeArena();
    const ready: GameState = {
      ...base,
      character: {
        ...base.character,
        skills: {
          ...base.character.skills,
          cooking: { ...base.character.skills.cooking, level: 4 },
        },
      },
    };
    const skilled = dispatch(ready, {
      type: "chooseSkillNode",
      skillId: "cooking",
      nodeId: "cooking-t1a",
      mode: "regular",
    });
    expect(skilled.playLog.at(-1)).toEqual({
      turn: 0,
      message: "Choose skill node Cooking: Campfire",
    });

    const scholar = createGame(12345);
    const adept: GameState = {
      ...scholar,
      character: { ...scholar.character, classRank: 3, classStage: 1 },
    };
    const specialized = dispatch(adept, {
      type: "chooseSpecialization",
      specializationId: "scholar_naturalist",
    });
    expect(specialized.playLog.at(-1)).toEqual({
      turn: 0,
      message: "Choose specialization Naturalist",
    });
  });

  it("logs dialogue choices and talking to an NPC", () => {
    const talking = talkToNeighbor();
    const npc = talking.npcs[talking.currentArea]?.find(
      (entry) => entry.id === talking.dialogue?.npcId,
    );

    expect(talking.playLog.at(-1)).toEqual({
      turn: 3,
      message: `Talk to ${npc?.name}`,
    });

    const offered = dispatch(talking, { type: "dialogueChoice", choiceId: "fetch_offer" });
    expect(offered.playLog.at(-1)).toEqual({ turn: 3, message: "Dialogue: Do you need a hand?" });
  });

  it("logs purchases, sales, and services with item, service, and vendor names", () => {
    const vendorState: GameState = { ...newHeroGame(), vendorOpen: "town_vendor" };

    const bought = dispatch(vendorState, {
      type: "buyVendorItem",
      vendorId: "town_vendor",
      itemId: "field_ration",
    });
    expect(bought.playLog.at(-1)).toEqual({
      turn: 0,
      message: "Buy Field ration from Millbrook Supply",
    });

    const drumIndex = vendorState.inventory.findIndex((item) => item.id === "hand_drum");
    const sold = dispatch(vendorState, {
      type: "sellVendorItem",
      vendorId: "town_vendor",
      index: drumIndex,
    });
    expect(sold.playLog.at(-1)).toEqual({
      turn: 0,
      message: "Sell Hand drum to Millbrook Supply",
    });

    const hurt: GameState = {
      ...vendorState,
      character: { ...vendorState.character, hp: vendorState.character.maxHp - 10 },
    };
    const served = dispatch(hurt, {
      type: "buyVendorService",
      vendorId: "town_vendor",
      serviceId: "hot_meal",
    });
    expect(served.playLog.at(-1)).toEqual({
      turn: 0,
      message: "Buy Hot meal from Millbrook Supply",
    });
  });

  it("excludes look, closeDialogue, closeVendor, and trackQuest", () => {
    const open = makeArena();

    expect(dispatch(open, { type: "look" }).playLog).toEqual([]);

    const talking = talkToNeighbor();
    const closedDialogue = dispatch(talking, { type: "closeDialogue" });
    expect(closedDialogue.dialogue).toBeNull();
    expect(closedDialogue.playLog).toEqual(talking.playLog);

    const vendor: GameState = { ...newHeroGame(), vendorOpen: "town_vendor" };
    const closedVendor = dispatch(vendor, { type: "closeVendor" });
    expect(closedVendor.vendorOpen).toBeNull();
    expect(closedVendor.playLog).toEqual(vendor.playLog);

    const tracking = acceptQuest(newHeroGame(), "side_fetch");
    const tracked = dispatch(tracking, { type: "trackQuest", questId: "side_fetch" });
    expect(tracked.quests.tracked).toBe("side_fetch");
    expect(tracked.playLog).toEqual(tracking.playLog);
  });

  it("does not log failed or no-op commands", () => {
    const wall = makeArena({ tiles: [{ x: 5, y: 4, tile: "wall" }] });
    expect(dispatch(wall, { type: "move", dx: 1, dy: 0 })).toBe(wall);
    expect(wall.playLog).toEqual([]);

    const emptyArena = makeArena();
    expect(dispatch(emptyArena, { type: "pickup" })).toBe(emptyArena);
    expect(dispatch(emptyArena, { type: "rest" })).toBe(emptyArena);
    expect(dispatch(emptyArena, { type: "drop", index: 99 })).toBe(emptyArena);
    expect(dispatch(emptyArena, { type: "use", index: 99 })).toBe(emptyArena);
    expect(dispatch(emptyArena, { type: "quickEat" })).toBe(emptyArena);
    expect(dispatch(emptyArena, { type: "craft", recipeId: "warm_ration" })).toBe(emptyArena);
    expect(dispatch(emptyArena, { type: "closeVendor" })).toBe(emptyArena);
    expect(emptyArena.playLog).toEqual([]);

    const dead: GameState = {
      ...makeArena(),
      character: { ...makeArena().character, hp: 0 },
    };
    expect(dispatch(dead, { type: "wait" })).toBe(dead);
    expect(dead.playLog).toEqual([]);
  });

  it("does not log failures whose only state change is an event-log entry", () => {
    const vendor: GameState = { ...newHeroGame(), vendorOpen: "town_vendor", coins: 0 };
    const unaffordable = dispatch(vendor, {
      type: "buyVendorItem",
      vendorId: "town_vendor",
      itemId: "field_ration",
    });
    expect(unaffordable).not.toBe(vendor);
    expect(unaffordable.log.length).toBeGreaterThan(vendor.log.length);
    expect(unaffordable.playLog).toEqual([]);

    const harvestedToday: GameState = {
      ...makeArena({ tiles: [{ x: 5, y: 4, tile: "oreVein" }] }),
      nodeHarvests: { "arena:5,4": 1 },
    };
    const retried = dispatch(harvestedToday, { type: "interact" });
    expect(retried).not.toBe(harvestedToday);
    expect(retried.log.length).toBeGreaterThan(harvestedToday.log.length);
    expect(retried.playLog).toEqual([]);

    const emptyCharm = makeArena({
      seed: 1,
      inventory: [{ id: "ward_charm", count: 1, quality: "plain", charges: 0 }],
    });
    const spent = dispatch(emptyCharm, { type: "use", index: 0 });
    expect(spent).not.toBe(emptyCharm);
    expect(spent.log.at(-1)?.message).toContain("no charges left");
    expect(spent.playLog).toEqual([]);
  });

  it("caps the log at 500 entries and keeps the newest in order", () => {
    let log: PlayLogEntry[] = [];

    for (let turn = 1; turn <= 500; turn += 1) {
      log = appendPlayLog(log, { turn, message: `entry ${turn}` });
    }

    expect(log).toHaveLength(500);
    expect(log[0]).toEqual({ turn: 1, message: "entry 1" });
    expect(log.at(-1)).toEqual({ turn: 500, message: "entry 500" });

    const capped = appendPlayLog(log, { turn: 501, message: "entry 501" });
    expect(capped).toHaveLength(500);
    expect(capped[0]).toEqual({ turn: 2, message: "entry 2" });
    expect(capped.at(-1)).toEqual({ turn: 501, message: "entry 501" });

    const state: GameState = {
      ...makeArena(),
      playLog: Array.from({ length: 500 }, (_, index) => ({
        turn: index + 1,
        message: `earlier ${index + 1}`,
      })),
    };
    const waited = dispatch(state, { type: "wait" });
    expect(waited.playLog).toHaveLength(500);
    expect(waited.playLog[0]).toEqual({ turn: 2, message: "earlier 2" });
    expect(waited.playLog.at(-1)).toEqual({ turn: 1, message: "Wait" });
  });

  it("does not change gameplay outcomes or RNG compared with direct engine calls", () => {
    const moveBase = makeArena();
    const directMove = moveGame(moveBase, 1, 0);
    expect(withoutPlayLog(dispatch(moveBase, { type: "move", dx: 1, dy: 0 }))).toEqual(
      withoutPlayLog(directMove),
    );
    expect(dispatch(moveBase, { type: "move", dx: 1, dy: 0 }).playLog).toHaveLength(1);

    const waitBase = makeArena({
      monster: makeMonster("cave_rat", 5, 4),
      seed: 7,
    });
    expect(withoutPlayLog(dispatch(waitBase, { type: "wait" }))).toEqual(
      withoutPlayLog(waitGame(waitBase)),
    );

    const pickupBase: GameState = {
      ...makeArena(),
      groundItems: {
        arena: [{ x: 4, y: 4, stack: { id: "scrap_metal", count: 1, quality: "plain" } }],
      },
    };
    expect(withoutPlayLog(dispatch(pickupBase, { type: "pickup" }))).toEqual(
      withoutPlayLog(pickupItems(pickupBase)),
    );

    const craftBase = makeArena({
      seed: 35,
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      inventory: [{ id: "field_ration", count: 1, quality: "plain" }],
    });
    expect(withoutPlayLog(dispatch(craftBase, { type: "craft", recipeId: "warm_ration" }))).toEqual(
      withoutPlayLog(craftRecipeGame(craftBase, "warm_ration")),
    );

    const useBase = makeArena({
      seed: 3,
      inventory: [{ id: "ward_charm", count: 1, quality: "plain", charges: 3 }],
    });
    expect(withoutPlayLog(dispatch(useBase, { type: "use", index: 0 }))).toEqual(
      withoutPlayLog(activateInventoryItem(useBase, 0)),
    );
  });

  it("does not let a prefilled action log influence gameplay or RNG", () => {
    const prefilled: GameState = {
      ...makeArena({ monster: makeMonster("cave_rat", 5, 4), seed: 7 }),
      playLog: Array.from({ length: 500 }, (_, index) => ({
        turn: index + 1,
        message: `earlier ${index + 1}`,
      })),
    };
    const clean: GameState = { ...prefilled, playLog: [] };

    const withLog = dispatch(prefilled, { type: "wait" });
    const withoutLog = dispatch(clean, { type: "wait" });

    expect(withoutPlayLog(withLog)).toEqual(withoutPlayLog(withoutLog));
    expect(withLog.playLog).toHaveLength(500);
  });
});
