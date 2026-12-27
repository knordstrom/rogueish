import { describe, expect, it } from "vitest";
import { dispatch } from "../../src/engine/commands";
import { availableActions, createGame, moveGame, pickupItems } from "../../src/engine/game";
import { makeArena, makeMonster } from "./combatUtils";
import { moveMany, newHeroGame } from "./i9Helpers";

function labels(state: ReturnType<typeof createGame>): string[] {
  return availableActions(state).map((action) => action.label);
}

describe("available actions", () => {
  it("lists a performance, sneak, and look at the start of a run", () => {
    expect(labels(newHeroGame())).toEqual(["Perform with the hand drum", "Sneak", "Look"]);
  });

  it("offers the current context action and hides perform when there is no audience", () => {
    let state = newHeroGame();
    state = moveMany(state, 0, -1, 4);
    expect(labels(state)).toEqual(["Pick up Grandmother's notes", "Sneak", "Look"]);

    state = pickupItems(state);
    expect(labels(state)).toEqual(["Sneak", "Look"]);
  });

  it("offers talk, study, reflection, grooming, forcing, lifting, and climbing by context", () => {
    let neighbor = newHeroGame();
    neighbor = moveGame(neighbor, 0, -1);
    neighbor = moveGame(neighbor, 1, 0);
    const npc = neighbor.npcs.town!.find((candidate) => candidate.id === "town_neighbor")!;
    expect(labels(neighbor)).toEqual([
      `Talk to ${npc.name}`,
      "Perform with the hand drum",
      "Sneak",
      "Look",
    ]);

    expect(labels(makeArena({ tiles: [{ x: 5, y: 4, tile: "books" }] }))).toContain(
      "Study the books",
    );
    expect(labels(makeArena({ tiles: [{ x: 4, y: 4, tile: "reflect" }] }))).toContain("Reflect");
    expect(labels(makeArena({ tiles: [{ x: 5, y: 4, tile: "reflect" }] }))).toContain("Reflect");
    expect(labels(makeArena({ tiles: [{ x: 5, y: 4, tile: "mirror" }] }))).toContain(
      "Groom at the mirror",
    );
    expect(labels(makeArena({ tiles: [{ x: 5, y: 4, tile: "forceDoor" }] }))).toContain(
      "Force the door",
    );
    expect(labels(makeArena({ tiles: [{ x: 5, y: 4, tile: "furniture" }] }))).toContain(
      "Lift the furniture",
    );
    expect(labels(makeArena({ tiles: [{ x: 5, y: 4, tile: "fence" }] }))).toContain(
      "Climb the fence",
    );
  });

  it("offers rest at a campfire and throw against a visible hostile", () => {
    const campfire = moveMany(createGame(12345), 1, 0, 3);
    expect(labels(campfire)).toContain("Rest at the campfire");

    const combat = makeArena({
      monster: makeMonster("cave_rat", 7, 4),
      inventory: [{ id: "throwing_stone", count: 2, quality: "plain" }],
    });
    expect(labels(combat)).toEqual(
      expect.arrayContaining(["Throw at the nearest visible hostile", "Sneak", "Look"]),
    );

    const dark = makeArena({
      monster: makeMonster("cave_rat", 5, 4),
      inventory: [{ id: "throwing_stone", count: 2, quality: "plain" }],
      visible: Array.from({ length: 81 }, () => false),
    });
    expect(labels(dark)).not.toContain("Throw at the nearest visible hostile");
  });

  it("validates the climb landing and uses the same priority as interact", () => {
    const blockedLanding = makeArena({
      tiles: [
        { x: 4, y: 3, tile: "fence" },
        { x: 4, y: 2, tile: "wall" },
        { x: 5, y: 4, tile: "ledge" },
      ],
    });
    expect(labels(blockedLanding)).toContain("Climb the ledge");
    expect(labels(blockedLanding)).not.toContain("Climb the fence");
    expect(labels({ ...blockedLanding, sprintRecovery: true })).not.toContain("Climb the ledge");

    const mixed = makeArena({
      tiles: [{ x: 5, y: 4, tile: "books" }],
    });
    const npcAtBooks = {
      ...mixed,
      npcs: {
        arena: [{ id: "town_neighbor" as const, name: "Mara", color: "#d19a66", x: 5, y: 4 }],
      },
    };
    expect(labels(npcAtBooks)[0]).toBe("Talk to Mara");
  });

  it("hides rest when blocked and hides all actions during a modal", () => {
    const blockedRest = makeArena({
      tiles: [{ x: 5, y: 4, tile: "campfire" }],
      monster: makeMonster("cave_rat", 7, 4),
    });
    expect(labels(blockedRest)).not.toContain("Rest at the campfire");
    expect(labels({ ...blockedRest, restLocked: true })).not.toContain("Rest at the campfire");

    const start = newHeroGame();
    expect(
      availableActions({ ...start, dialogue: { npcId: "town_neighbor", nodeId: "start" } }),
    ).toEqual([]);
    expect(availableActions({ ...start, vendorOpen: "town_vendor" })).toEqual([]);
  });

  it("executes the command attached to an action", () => {
    let state = newHeroGame();
    const sneak = availableActions(state).find((action) => action.id === "sneak")!;
    state = dispatch(state, sneak.command);
    expect(state.sneaking).toBe(true);

    state = moveMany(state, 0, -1, 4);
    const pickup = availableActions(state).find((action) => action.id === "pickup")!;
    state = dispatch(state, pickup.command);
    expect(state.inventory.some((stack) => stack.id === "grandmothers_notes")).toBe(true);
  });

  it("always offers an identity Look action in live states, even without context", () => {
    let state = newHeroGame();
    state = moveMany(state, 0, -1, 4);
    state = pickupItems(state);

    expect(availableActions(state).map((action) => action.id)).toEqual(["sneak", "look"]);
    const look = availableActions(state).find((action) => action.id === "look");
    expect(look).toEqual({
      id: "look",
      label: "Look",
      shortcut: "X",
      command: { type: "look" },
    });
    expect(dispatch(state, look!.command)).toBe(state);
  });

  it("labels sneak as a toggle and returns no actions when dead", () => {
    let state = newHeroGame();
    const sneaking = { ...state, sneaking: true };
    expect(labels(sneaking)).toContain("Stop sneaking");

    state = {
      ...state,
      character: { ...state.character, hp: 0 },
      deathCause: "Slain by a cave rat.",
    };
    expect(availableActions(state)).toEqual([]);
  });
});
