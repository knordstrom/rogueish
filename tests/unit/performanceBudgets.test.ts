import { describe, expect, it } from "vitest";
import { generateCaveLevel, generateCavePlan } from "../../src/engine/cave";
import { dispatch } from "../../src/engine/commands";
import type { Command } from "../../src/engine/commands";
import { createGame } from "../../src/engine/game";
import { generateWorld, TOWN_HEIGHT, TOWN_WIDTH } from "../../src/engine/town";
import {
  ACTION_RESOLUTION_CI_LIMIT_MS,
  CAVE_LEVEL_CI_LIMIT_MS,
  TOWN_GENERATION_CI_LIMIT_MS,
  formatSummary,
  measureMs,
  summarizeTimings,
} from "./performanceBudgets";

const TOWN_ARRIVAL = { x: 24, y: 48 };

describe("performance budgets", () => {
  it("generates the large town within the CI generation budget", () => {
    // Warm up module and JIT work outside the recorded samples.
    generateWorld(0);

    const samples = Array.from({ length: 5 }, (_, index) => {
      const seed = index + 1;
      const elapsed = measureMs(() => {
        const world = generateWorld(seed);

        expect(world.areas.town?.width).toBe(TOWN_WIDTH);
        expect(world.areas.town?.height).toBe(TOWN_HEIGHT);
        expect(world.areas.town?.tiles).toHaveLength(TOWN_WIDTH * TOWN_HEIGHT);
      });
      return elapsed;
    });
    const summary = summarizeTimings(samples);

    console.info(formatSummary("large town generation", summary));
    expect(summary.medianMs).toBeLessThan(TOWN_GENERATION_CI_LIMIT_MS);
  });

  it("generates every cave level within the CI area budget", () => {
    const plan = generateCavePlan(12345, TOWN_ARRIVAL);
    const levels = Object.values(plan.levels);

    generateCaveLevel(levels[0]!);

    const summary = summarizeTimings(
      levels.map((level) =>
        measureMs(() => {
          generateCaveLevel(level);
        }),
      ),
    );

    console.info(formatSummary("cave level generation", summary));
    expect(summary.medianMs).toBeLessThan(CAVE_LEVEL_CI_LIMIT_MS);
  });

  it("resolves typical engine actions within the CI budget", () => {
    const commands: Command[] = [
      { type: "wait" },
      { type: "move", dx: 1, dy: 0 },
      { type: "move", dx: -1, dy: 0 },
      { type: "toggleSneak" },
      { type: "toggleSneak" },
      { type: "wait" },
    ];
    const samples: number[] = [];

    for (let seed = 1; seed <= 3; seed += 1) {
      let game = createGame(seed);

      for (let warmup = 0; warmup < 10; warmup += 1) {
        game = dispatch(game, { type: "wait" });
      }

      for (let index = 0; index < 40; index += 1) {
        const command = commands[index % commands.length]!;
        samples.push(
          measureMs(() => {
            game = dispatch(game, command);
          }),
        );
      }
    }

    const summary = summarizeTimings(samples);

    console.info(formatSummary("typical engine action resolution", summary));
    expect(summary.medianMs).toBeLessThan(ACTION_RESOLUTION_CI_LIMIT_MS);
    expect(summary.p95Ms).toBeLessThan(ACTION_RESOLUTION_CI_LIMIT_MS);
  });
});
