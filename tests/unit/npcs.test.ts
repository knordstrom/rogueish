import { describe, expect, it } from "vitest";
import { INACTIVE_PORTAL_COLOR, PERSON_COLORS } from "../../src/content/colors";
import { buildDisplayGrid } from "../../src/engine/display";
import { getNpcTemplate } from "../../src/content/npcs";
import { moveGame, interactGame } from "../../src/engine/game";
import { adjacentNpc, createNpcsForArea, npcAt, npcNameFor } from "../../src/engine/npcs";
import { createAreaMap } from "../../src/engine/world";
import { generateCaveLevel } from "../../src/engine/cave";
import type { NpcId } from "../../src/content/npcs";
import { makeArena } from "./combatUtils";
import { newHeroGame } from "./i9Helpers";

describe("I9 NPCs and map markers", () => {
  it("spawns named, colored townspeople deterministically and blocks movement", () => {
    const first = newHeroGame();
    const second = newHeroGame();
    const town = first.npcs.town ?? [];

    expect(town.map((npc) => npc.name)).toEqual(second.npcs.town?.map((npc) => npc.name));
    expect(town.map((npc) => npc.id).sort()).toEqual(["town_neighbor", "town_vendor"]);
    expect(new Set(town.map((npc) => npc.color)).size).toBeGreaterThan(1);
    expect(
      town.every((npc) => PERSON_COLORS.includes(npc.color as (typeof PERSON_COLORS)[number])),
    ).toBe(true);
    expect(town.every((npc) => getNpcTemplate(npc.id))).toBe(true);
    expect(npcAt(first, town[0]!)).toEqual(town[0]);

    let state = newHeroGame();
    state = moveGame(state, 0, -1);
    state = moveGame(state, 1, 0);
    const blocked = moveGame(state, 1, -1);
    expect(blocked).toBe(state);
    expect(interactGame(state).dialogue?.npcId).toBe("town_neighbor");
  });

  it("shows an NPC with its color and an available-quest marker", () => {
    const state = newHeroGame();
    const view = buildDisplayGrid(state, { x: 24, y: 46, cols: 6, rows: 3 });
    const neighbor = state.npcs.town!.find((npc) => npc.id === "town_neighbor")!;
    const cell = view[neighbor.y - 46]![neighbor.x - 24]!;

    expect(cell.kind).toBe("npc");
    expect(cell.glyph).toBe(getNpcTemplate("town_neighbor")!.glyph);
    expect(cell.color).toBe(neighbor.color);
    expect(cell.marker).toBe("available");
  });

  it("finds nearby free tiles when the scout's preferred spot is blocked or out of bounds", () => {
    const blocked = createAreaMap("cave-1", "Shallows", "cave", 11, 11, "floor", 6, { x: 5, y: 5 });
    blocked.tiles[5 * blocked.width + 7] = "wall";
    const scout = createNpcsForArea(12345, "cave-1", blocked);
    expect(scout).toHaveLength(1);
    expect(scout[0]!.x).toBeGreaterThanOrEqual(0);
    expect(scout[0]!.y).toBeGreaterThanOrEqual(0);

    const edge = createAreaMap("cave-1", "Edge", "cave", 3, 3, "floor", 6, {
      x: 2,
      y: 0,
    });
    const edgeScout = createNpcsForArea(12345, "cave-1", edge);
    expect(edgeScout).toHaveLength(1);
    expect(edgeScout[0]!.x).toBeLessThan(3);

    const far = createAreaMap("cave-1", "Far", "cave", 11, 11, "wall", 6, {
      x: 0,
      y: 0,
    });
    far.tiles.fill("wall");
    far.tiles[10 * far.width + 10] = "floor";
    const farScout = createNpcsForArea(12345, "cave-1", far);
    expect(farScout[0]).toMatchObject({ x: 10, y: 10 });

    const open = createAreaMap("cave-1", "Open", "cave", 11, 11, "floor", 6, {
      x: 5,
      y: 5,
    });
    const avoiding = createNpcsForArea(12345, "cave-1", open, ["7,5"]);
    expect(avoiding[0]).not.toMatchObject({ x: 7, y: 5 });
  });

  it("places the Hollow Warden at the Resonator", () => {
    const plan = newHeroGame().cavePlan;
    const spec = Object.values(plan.levels).find((level) => level.site === "resonator")!;
    const map = generateCaveLevel(spec);
    const npcs = createNpcsForArea(12345, spec.id, map, ["40,36"]);

    expect(npcs).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "hollow_warden" })]),
    );
  });

  it("handles missing NPC maps and unknown template names", () => {
    const state = { ...makeArena(), npcs: {} };
    expect(npcAt(state, { x: 4, y: 4 })).toBeUndefined();
    expect(adjacentNpc(state)).toBeUndefined();
    expect(npcNameFor("nope" as NpcId)).toBe("nope");
    expect(npcNameFor("town_neighbor")).toBe(getNpcTemplate("town_neighbor")!.names[0]);
  });

  it("draws a dormant portal differently until Act 1 wakes it", () => {
    const gated = newHeroGame();
    const dormant = buildDisplayGrid(gated, { x: 23, y: 48, cols: 3, rows: 5 })[4]![1]!;
    expect(dormant.glyph).toBe("o");
    expect(dormant.color).toBe(INACTIVE_PORTAL_COLOR);

    const active = newHeroGame();
    const woken = buildDisplayGrid(
      { ...active, portalActive: true },
      { x: 23, y: 48, cols: 3, rows: 5 },
    )[4]![1]!;
    expect(woken.glyph).not.toBe("o");
    expect(woken.color).not.toBe(INACTIVE_PORTAL_COLOR);
  });
});
