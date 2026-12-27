import { describe, expect, it } from "vitest";
import { CALLING_IDS } from "../../src/content/callings";
import { ENDING_IDS, FINAL_PART_IDS, endingEpilogue } from "../../src/content/endings";
import { MONSTERS } from "../../src/content/monsters";
import { getSkillNode } from "../../src/content/skills";
import { getRecipeDefinition } from "../../src/content/recipes";
import { dispatch } from "../../src/engine/commands";
import { computeFov } from "../../src/engine/fov";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createGame, isPlayerAlive, moveGame } from "../../src/engine/game";
import { actFourSnapshot } from "../e2e/act4Fixture";
import { createNpcsForArea } from "../../src/engine/npcs";
import { isWalkable } from "../../src/engine/tiles";
import { getQuestDefinition, startAutoQuests, questStatus } from "../../src/engine/quests";
import { createRunSummary } from "../../src/engine/runSummary";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import { createSave, parseSave } from "../../src/platform/saveFormat";
import { craftRecipeGame } from "../../src/engine/game";
import { makeArena } from "./combatUtils";
import { newHeroGame } from "./i9Helpers";
import type { CallingId } from "../../src/content/callings";
import type { EndingId } from "../../src/content/endings";
import type { GameState } from "../../src/engine/game";

const ACT_THREE_COMPLETE = [
  "ring_in_the_yard",
  "first_crossing",
  "emberfall",
  "emberfall_kitchen",
  "emberfall_forge",
  "current_falters",
  "hold_the_line",
] as const;

function atResonator(seed: number, calling: CallingId): GameState {
  const base = newHeroGame(seed, calling);
  const spec = Object.values(base.cavePlan.levels).find((level) => level.site === "resonator")!;
  const id = spec.id;
  const map = generateCaveLevel(spec);
  const player = { x: 40, y: 36 };
  const npcs = createNpcsForArea(seed, id, map, [`${player.x},${player.y}`]);
  const state: GameState = {
    ...base,
    areas: {
      ...base.areas,
      [id]: { map, remembered: Array.from({ length: map.width * map.height }, () => true) },
    },
    currentArea: id,
    player,
    visible: computeFov(map, player, 11),
    visited: [...new Set([...base.visited, id])],
    npcs: { ...base.npcs, [id]: npcs },
    monsters: { ...base.monsters, [id]: [] },
    groundItems: { ...base.groundItems, [id]: [] },
    inventory: [
      ...base.inventory,
      ...FINAL_PART_IDS.map((itemId) => ({
        id: itemId,
        count: 1,
        quality: "plain" as const,
      })),
    ],
    quests: { accepted: {}, completed: [...ACT_THREE_COMPLETE], tracked: null },
    act: 4,
    ending: null,
  };

  return startAutoQuests(state);
}

function finishAtWarden(state: GameState, ending: EndingId): GameState {
  const opened = dispatch(state, { type: "interact" });
  expect(opened.dialogue?.npcId).toBe("hollow_warden");
  expect(opened.quests.completed).toContain("the_unmaking");
  expect(opened.quests.completed).toContain("face_the_warden");

  return dispatch(opened, {
    type: "dialogueChoice",
    choiceId: ending === "bind" ? "bind_current" : "seal_resonator",
  });
}

function findPath(state: GameState, target: { x: number; y: number }) {
  const area = state.areas[state.currentArea]!;
  const start = state.player.y * area.map.width + state.player.x;
  const goal = target.y * area.map.width + target.x;
  const parent = new Map<number, number>([[start, -1]]);
  const queue = [start];

  while (queue.length > 0) {
    const current = queue.shift()!;

    if (current === goal) {
      break;
    }

    const x = current % area.map.width;
    const y = Math.floor(current / area.map.width);

    for (const [offsetX, offsetY] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;
      const next = nextY * area.map.width + nextX;

      if (
        nextX < 0 ||
        nextY < 0 ||
        nextX >= area.map.width ||
        nextY >= area.map.height ||
        parent.has(next) ||
        !isWalkable(area.map.tiles[next]!) ||
        (area.map.transitions[next] !== undefined && next !== goal)
      ) {
        continue;
      }

      parent.set(next, current);
      queue.push(next);
    }
  }

  if (!parent.has(goal)) {
    return null;
  }

  const path: Array<{ x: number; y: number }> = [];
  let current = goal;

  while (current !== start) {
    path.push({ x: current % area.map.width, y: Math.floor(current / area.map.width) });
    current = parent.get(current)!;
  }

  return path.reverse();
}

function walkToTransition(state: GameState, target: { x: number; y: number }): GameState {
  let current: GameState = {
    ...state,
    satiety: 100,
    monsters: { ...state.monsters, [state.currentArea]: [] },
    npcs: { ...state.npcs, [state.currentArea]: [] },
  };

  if (current.player.x === target.x && current.player.y === target.y) {
    const area = current.areas[current.currentArea]!;
    const stepOff = [
      { x: target.x + 1, y: target.y },
      { x: target.x - 1, y: target.y },
      { x: target.x, y: target.y + 1 },
      { x: target.x, y: target.y - 1 },
    ].find((position) => {
      const index = position.y * area.map.width + position.x;

      return (
        position.x >= 0 &&
        position.y >= 0 &&
        position.x < area.map.width &&
        position.y < area.map.height &&
        isWalkable(area.map.tiles[index]!) &&
        area.map.transitions[index] === undefined
      );
    });

    if (!stepOff) {
      throw new Error("No step-off tile beside a transition");
    }

    current = moveGame(current, stepOff.x - current.player.x, stepOff.y - current.player.y);
  }

  const path = findPath(current, target);

  if (!path) {
    throw new Error(`No path to ${target.x},${target.y}`);
  }

  for (const step of path) {
    current = moveGame(current, step.x - current.player.x, step.y - current.player.y);
    current = { ...current, satiety: 100 };
  }

  return current;
}

describe("Act 4 finale", () => {
  it.each(CALLING_IDS.map((calling, index) => [calling, index] as const))(
    "reaches an ending for the %s calling",
    (calling, index) => {
      const state = atResonator(400 + index, calling);
      expect(questStatus(state, "the_unmaking")).toBe("completed");
      expect(questStatus(state, "face_the_warden")).toBe("active");

      const ending: EndingId = index % 2 === 0 ? "bind" : "seal";
      const finished = finishAtWarden(state, ending);

      expect(finished.ending).toBe(ending);
      expect(finished.flags[`ending_${ending}`]).toBe(true);
      expect(isPlayerAlive(finished)).toBe(false);
      expect(moveGame(finished, 0, 1)).toBe(finished);
      expect(finished.inventory.some((stack) => FINAL_PART_IDS.includes(stack.id as never))).toBe(
        false,
      );

      const summary = createRunSummary(finished, "Finale");
      expect(summary.ending).toBe(ending);
      expect(summary.epilogue).toContain(ending === "bind" ? "Hollow Warden" : "Resonator");
    },
  );

  it("records a crafted finale part against The Unmaking", () => {
    const base = makeArena({
      seed: 2,
      tiles: [{ x: 5, y: 4, tile: "poweredWorkbench" }],
      inventory: [
        { id: "crystal_shard", count: 2, quality: "plain" },
        { id: "scrap_metal", count: 2, quality: "plain" },
        { id: "copper_wire", count: 2, quality: "plain" },
      ],
    });
    const unmaking = getQuestDefinition(12345, "the_unmaking")!;
    const state: GameState = {
      ...base,
      knownRecipes: [...base.knownRecipes, "spark_core"],
      character: {
        ...base.character,
        skills: {
          ...base.character.skills,
          electronics: { ...base.character.skills.electronics, level: 4 },
        },
      },
      quests: {
        accepted: {
          the_unmaking: {
            progress: Object.fromEntries(unmaking.objectives.map((objective) => [objective.id, 0])),
          },
        },
        completed: [...ACT_THREE_COMPLETE],
        tracked: "the_unmaking",
      },
      act: 4,
    };
    const crafted = craftRecipeGame(state, "spark_core");

    expect(crafted.quests.accepted.the_unmaking?.progress.spark_core).toBe(1);
  });

  it("crafts all six finale parts from their real recipes and stations", () => {
    const base = makeArena({
      seed: 0,
      tiles: [
        { x: 3, y: 3, tile: "kitchen" },
        { x: 4, y: 3, tile: "forge" },
        { x: 5, y: 3, tile: "alchemyBench" },
        { x: 3, y: 4, tile: "fletchingBench" },
        { x: 5, y: 4, tile: "poweredWorkbench" },
        { x: 3, y: 5, tile: "leySite" },
      ],
      inventory: [
        { id: "cave_mushroom", count: 4, quality: "plain" },
        { id: "wild_herbs", count: 4, quality: "plain" },
        { id: "field_ration", count: 1, quality: "plain" },
        { id: "iron_ore", count: 2, quality: "plain" },
        { id: "scrap_metal", count: 4, quality: "plain" },
        { id: "empty_bottle", count: 1, quality: "plain" },
        { id: "sinew", count: 2, quality: "plain" },
        { id: "linen_bandage", count: 1, quality: "plain" },
        { id: "crystal_shard", count: 4, quality: "plain" },
        { id: "copper_wire", count: 4, quality: "plain" },
        { id: "rune_shard", count: 2, quality: "plain" },
      ],
    });
    const skills = { ...base.character.skills };

    for (const skill of [
      "cooking",
      "weaponsmithing",
      "alchemy",
      "projectile_crafting",
      "electronics",
      "enchanting",
    ] as const) {
      skills[skill] = { ...skills[skill], level: 4 };
    }

    const abilities = { ...base.character.abilities };

    for (const ability of Object.keys(abilities) as Array<keyof typeof abilities>) {
      abilities[ability] = { value: 20, practice: 0 };
    }

    const unmaking = getQuestDefinition(12345, "the_unmaking")!;
    let state: GameState = {
      ...base,
      knownRecipes: [...base.knownRecipes, ...FINAL_PART_IDS],
      character: { ...base.character, skills, abilities },
      quests: {
        accepted: {
          the_unmaking: {
            progress: Object.fromEntries(unmaking.objectives.map((objective) => [objective.id, 0])),
          },
        },
        completed: [...ACT_THREE_COMPLETE],
        tracked: "the_unmaking",
      },
      act: 4,
    };

    for (const part of FINAL_PART_IDS) {
      state = craftRecipeGame(state, part);
    }

    expect(state.inventory.map((stack) => stack.id)).toEqual(
      expect.arrayContaining([...FINAL_PART_IDS]),
    );

    for (const part of FINAL_PART_IDS) {
      expect(state.quests.accepted.the_unmaking?.progress[part]).toBe(1);
    }
  });

  it("offers both endings at the Warden and consumes each finale part", () => {
    for (const ending of ENDING_IDS) {
      const state = atResonator(777, "tinkerer");
      const finished = finishAtWarden(state, ending);

      expect(finished.ending).toBe(ending);
      expect(
        finished.inventory.filter((stack) => FINAL_PART_IDS.includes(stack.id as never)),
      ).toHaveLength(0);
    }
  });

  it("varies the epilogue by ending, calling, and completed side quests", () => {
    const state = atResonator(900, "tinkerer");
    const bind = endingEpilogue(state, "bind");
    const seal = endingEpilogue(state, "seal");
    const withSide = endingEpilogue(
      {
        ...state,
        quests: {
          ...state.quests,
          completed: [...state.quests.completed, "side_hunt", "side_fetch"],
        },
      },
      "bind",
    );
    const otherCalling = endingEpilogue(
      { ...state, character: { ...state.character, calling: "street_musician" } },
      "bind",
    );

    expect(bind).not.toBe(seal);
    expect(withSide).not.toBe(bind);
    expect(withSide).toContain("Shallows");
    expect(otherCalling).not.toBe(bind);
  });

  it("reaches every finale part through both tier-2 tree branches", () => {
    const expected = {
      cooking: "hearth_feast",
      weaponsmithing: "tempered_ingot",
      alchemy: "stabilized_essence",
      projectile_crafting: "taut_bowstring",
      electronics: "spark_core",
      enchanting: "rune_ward",
    } as const;

    for (const [skill, part] of Object.entries(expected)) {
      const recipe = getRecipeDefinition(part);

      expect(recipe).toMatchObject({ skill, recipeTier: 2, finalePart: true });
      for (const branch of ["a", "b"] as const) {
        expect(getSkillNode(`${skill}-t2${branch}`)?.recipes).toContain(part);
      }
      expect(FINAL_PART_IDS).toContain(part);
    }
  });

  it("keeps every seed's Resonator reachable and supplied with the Warden and Act 4 hostiles", () => {
    for (let seed = 0; seed < 12; seed += 1) {
      const plan = generateCavePlan(seed, { x: 24, y: 48 });
      const spec = Object.values(plan.levels).find((level) => level.site === "resonator")!;
      const map = generateCaveLevel(spec);
      const warden = createNpcsForArea(seed, spec.id, map, ["40,36"]);

      expect(spec.depth).toBe(9);
      expect(spec.band).toBe("The Root");
      expect(map.tiles).toContain("resonator");
      expect(warden.some((npc) => npc.id === "hollow_warden")).toBe(true);
      expect(MONSTERS.resonator_shade).toBeDefined();
    }
  });

  it("publishes each Act 4 requirement in the quest text", () => {
    const unmaking = getQuestDefinition(12345, "the_unmaking")!;
    const warden = getQuestDefinition(12345, "face_the_warden")!;
    const texts = unmaking.objectives.map((objective) => objective.text).join(" ");

    for (const phrase of [
      "Cooking tier 2",
      "Kitchen",
      "Cooking tree tier 2",
      "Weaponsmithing tier 2",
      "Forge",
      "Alchemy tier 2",
      "Alchemy bench",
      "Projectile Crafting tier 2",
      "Fletching bench",
      "Electronics tier 2",
      "Powered workbench",
      "Enchanting tier 2",
      "Ley site",
    ]) {
      expect(texts).toContain(phrase);
    }

    expect(warden.objectives.map((objective) => objective.text)).toContain(
      "Speak with the Hollow Warden",
    );
    expect(unmaking.prerequisites).toEqual(["hold_the_line"]);
    expect(warden.prerequisites).toEqual(["the_unmaking"]);
  });

  it("saves and loads the Act 4 boundary and a completed ending", () => {
    const state = atResonator(901, "curio_keeper");
    const loaded = parseSave(createSave(state));

    expect(loaded.ok).toBe(true);
    if (!loaded.ok) {
      return;
    }

    expect(loaded.save.game.ending).toBeNull();
    expect(loaded.save.game.act).toBe(4);

    const finished = finishAtWarden(loaded.save.game, "seal");
    const ended = parseSave(createSave(finished));

    expect(ended.ok).toBe(true);
    if (ended.ok) {
      expect(ended.save.game.ending).toBe("seal");
      expect(ended.save.game.flags.ending_seal).toBe(true);
    }
  });

  it("makes both worlds essential and pays final rewards", () => {
    const unmaking = getQuestDefinition(12345, "the_unmaking")!;
    const warden = getQuestDefinition(12345, "face_the_warden")!;
    const reach = unmaking.objectives.find((objective) => objective.id === "reach_resonator");

    expect(reach).toMatchObject({ type: "visit", site: "resonator" });
    expect(
      getRecipeDefinition("hearth_feast")?.inputs.map((input) => input.itemId ?? input.tag),
    ).toEqual(expect.arrayContaining(["mushroom", "field_ration"]));
    expect(getRecipeDefinition("spark_core")?.inputs.map((input) => input.itemId)).toEqual(
      expect.arrayContaining(["crystal_shard", "scrap_metal"]),
    );
    expect(unmaking.reward.coins).toBeGreaterThan(0);
    expect(warden.reward.coins).toBeGreaterThan(0);
  });

  it("keeps the checked-in Playwright Act 4 snapshot in step with the engine", () => {
    const onDisk = JSON.parse(
      readFileSync(resolve(process.cwd(), "tests/e2e/act4-snapshot.json"), "utf8"),
    ) as { game: GameState; schemaVersion: number; contentVersion: number };
    const generated = actFourSnapshot();

    expect(onDisk.game).toEqual(generated.game);
    expect(onDisk.schemaVersion).toBe(generated.schemaVersion);
    expect(onDisk.contentVersion).toBe(generated.contentVersion);
  });

  it("walks from Millbrook through the main stairs into the Resonator", () => {
    let state = createGame(12345);

    for (let step = 0; step < 4; step += 1) {
      state = moveGame(state, 0, 1);
    }

    expect(state.currentArea).toBe("cave-1");

    for (let depth = 1; depth < 6; depth += 1) {
      const edge = state.cavePlan.levels[`cave-${depth}`]!.edges.find(
        (candidate) => candidate.to === `cave-${depth + 1}`,
      )!;
      state = walkToTransition(state, edge.from);
      expect(state.currentArea).toBe(`cave-${depth + 1}`);
    }

    const finalEdge = state.cavePlan.levels["cave-6"]!.edges.find(
      (candidate) => candidate.to === "cave-resonator",
    )!;
    state = walkToTransition(state, finalEdge.from);

    expect(state.currentArea).toBe("cave-resonator");
    expect(state.cavePlan.levels["cave-resonator"]?.depth).toBe(9);
    expect(state.npcs["cave-resonator"]?.some((npc) => npc.id === "hollow_warden")).toBe(true);

    state = { ...state, monsters: { ...state.monsters, "cave-resonator": [] } };
    const path = findPath(state, { x: 40, y: 34 });

    expect(path).not.toBeNull();
    for (const step of path ?? []) {
      state = moveGame(state, step.x - state.player.x, step.y - state.player.y);
      state = { ...state, satiety: 100 };
    }
    expect(state.player).toEqual({ x: 40, y: 34 });
  });

  it("includes the Resonator in a fresh run's cave plan before Act 4", () => {
    const fresh = createGame(12345);

    expect(fresh.act).toBe(1);
    expect(fresh.ending).toBeNull();
    expect(fresh.cavePlan.levels["cave-resonator"]?.site).toBe("resonator");
  });
});
