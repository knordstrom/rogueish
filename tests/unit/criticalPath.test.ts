import { describe, expect, it } from "vitest";
import { CALLING_IDS } from "../../src/content/callings";
import { ENDING_IDS, FINAL_PART_IDS } from "../../src/content/endings";
import { isPlayerAlive } from "../../src/engine/game";
import { progressFor, questStatus } from "../../src/engine/quests";
import {
  createCriticalPathGame,
  finishCriticalPath,
  playCriticalPathToWarden,
  type CriticalPathRun,
} from "./criticalPathHarness";

const MAIN_CHAIN = [
  "ring_in_the_yard",
  "first_crossing",
  "emberfall",
  "emberfall_kitchen",
  "emberfall_forge",
  "current_falters",
  "hold_the_line",
  "the_unmaking",
  "face_the_warden",
] as const;

function expectMilestones(run: CriticalPathRun): void {
  const { phases } = run;

  expect(questStatus(phases.ring, "ring_in_the_yard")).toBe("completed");
  expect(phases.ring.portalActive).toBe(true);
  expect(phases.ring.visited).toContain("cave-1");
  expect(questStatus(phases.firstCrossing, "first_crossing")).toBe("completed");
  expect(questStatus(phases.firstCrossing, "emberfall")).toBe("active");
  expect(phases.emberfall.currentArea).toBe("cave-settlement");
  expect(questStatus(phases.emberfall, "emberfall")).toBe("completed");
  expect(questStatus(phases.emberfall, "emberfall_kitchen")).toBe("active");
  expect(questStatus(phases.emberfall, "emberfall_forge")).toBe("active");
  expect(questStatus(phases.emberfallQuests, "emberfall_kitchen")).toBe("completed");
  expect(questStatus(phases.emberfallQuests, "emberfall_forge")).toBe("completed");
  expect(questStatus(phases.emberfallQuests, "current_falters")).toBe("active");
  expect(questStatus(phases.currentFalters, "current_falters")).toBe("completed");
  expect(questStatus(phases.currentFalters, "hold_the_line")).toBe("active");
  expect(questStatus(phases.holdTheLine, "hold_the_line")).toBe("completed");
  expect(questStatus(phases.holdTheLine, "the_unmaking")).toBe("active");

  for (const part of FINAL_PART_IDS) {
    expect(progressFor(phases.finaleParts.quests, "the_unmaking", part)).toBe(1);
  }

  expect(phases.finaleParts.inventory.map((stack) => stack.id)).toEqual(
    expect.arrayContaining([...FINAL_PART_IDS]),
  );
  expect(questStatus(phases.finaleParts, "the_unmaking")).toBe("active");
  expect(questStatus(phases.resonator, "the_unmaking")).toBe("completed");
  expect(questStatus(phases.resonator, "face_the_warden")).toBe("active");
  expect(phases.warden.dialogue?.npcId).toBe("hollow_warden");
  expect(questStatus(phases.warden, "face_the_warden")).toBe("completed");
}

function expectEnding(run: CriticalPathRun, ending: (typeof ENDING_IDS)[number]): void {
  const finished = finishCriticalPath(run, ending);

  expect(finished.ending).toBe(ending);
  expect(finished.flags[`ending_${ending}`]).toBe(true);
  expect(isPlayerAlive(finished)).toBe(false);
  expect(finished.quests.completed).toEqual(expect.arrayContaining([...MAIN_CHAIN]));
  expect(finished.visited).toContain("town");
  expect(finished.visited).toContain("home");
  expect(finished.visited).toContain("cave-1");
  expect(finished.visited).toContain("cave-settlement");
  expect(finished.visited).toContain("cave-resonator");
  expect(
    finished.inventory.some((stack) => (FINAL_PART_IDS as readonly string[]).includes(stack.id)),
  ).toBe(false);
}

describe("I15 new-game-to-ending critical path", () => {
  it("keeps harness setup to progression and resources for every calling", () => {
    for (const [index, calling] of CALLING_IDS.entries()) {
      const state = createCriticalPathGame(15150 + index, calling);

      expect(state.currentArea).toBe("town");
      expect(state.visited).toEqual(["town"]);
      expect(state.quests.accepted).toHaveProperty("ring_in_the_yard");
      expect(Object.keys(state.quests.accepted)).toEqual(["ring_in_the_yard"]);
      expect(state.quests.completed).toEqual([]);
      expect(state.portalActive).toBe(false);
      expect(state.ending).toBeNull();
      expect(state.turns).toBe(0);
      expect(
        state.inventory.some((stack) => (FINAL_PART_IDS as readonly string[]).includes(stack.id)),
      ).toBe(false);
    }
  });

  it.each(CALLING_IDS.map((calling, index) => [calling, 15150 + index] as const))(
    "plays from a new game to both endings for the %s calling",
    (calling, seed) => {
      const run = playCriticalPathToWarden(seed, calling);

      expect(run.calling).toBe(calling);
      expect(run.phases.ring.character.calling).toBe(calling);
      expectMilestones(run);

      for (const ending of ENDING_IDS) {
        expectEnding(run, ending);
      }
    },
  );
});
