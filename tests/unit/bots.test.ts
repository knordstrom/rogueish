import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CALLING_IDS } from "../../src/content/callings";
import type { CallingId } from "../../src/content/callings";
import type { GameState } from "../../src/engine/game";
import type { BotMetrics, BotOutcome } from "./botHarness";
import { runBot } from "./botHarness";
import {
  BOT_ACT_PROFILES,
  BOT_COHORTS,
  botScenarios,
  botScenariosForCohort,
  buildBotEncounter,
  encounterSpecies,
  spawnBandSpecies,
  specializationFor,
} from "./botScenarios";
import type { BotActProfile, BotCohort, BotCohortId, BotScenario } from "./botScenarios";

const FIXTURE_PATH = resolve(process.cwd(), "tests/unit/botMetrics.json");

interface RunRecord {
  cohort: BotCohortId;
  scenario: BotScenario;
  report: BotMetrics;
  fingerprint: string;
}

interface BotRunSet {
  first: RunRecord[];
  second: Array<{ report: BotMetrics; fingerprint: string }>;
}

interface SummaryMetrics {
  cohort: BotCohortId;
  calling: CallingId;
  act: number;
  specialization: string | null;
  equipped: { weapon: string | null; body: string | null; light: string | null };
  seeds: number[];
  outcomes: BotOutcome[];
  turns: number[];
  hpRemaining: number[];
  maxHp: number[];
  kills: number[];
  damageTaken: number[];
  healingUsed: number[];
  xpGained: number[];
  classStagesGained: number[];
  classXpGained: number[];
  summary: {
    runs: number;
    wins: number;
    losses: number;
    timeouts: number;
    stuck: number;
    averageTurns: number;
    averageHpRemaining: number;
    averageHpPercent: number;
    averageKills: number;
    averageDamageTaken: number;
    averageHealingUsed: number;
    averageXpGained: number;
    averageClassStagesGained: number;
    averageClassXpGained: number;
    averageAttacks: number;
    averageExplorationMoves: number;
    averageGearActions: number;
    totalHealingUsed: number;
  };
}

interface ActFixture {
  cohort: BotCohortId;
  act: number;
  title: string;
  areaId: string;
  depth: number;
  band: string;
  level: number;
  classRank: number;
  classStage: number;
  meleeLevel: number;
  defenseLevel: number;
  combatAbilityIncrements: number;
  seeds: number[];
  bandSpecies: string[];
  encounters: Array<{ seed: number; species: string[] }>;
  loadout: BotActProfile["loadout"];
}

interface CohortFixture {
  id: BotCohortId;
  label: string;
  description: string;
}

interface BotMetricsFixture {
  schemaVersion: number;
  generator: string;
  assumptions: Record<string, string>;
  cohorts: CohortFixture[];
  acts: ActFixture[];
  results: SummaryMetrics[];
}

function stateFingerprint(state: GameState): string {
  const areaId = state.currentArea;

  return JSON.stringify({
    areaId,
    player: state.player,
    turns: state.turns,
    character: state.character,
    inventory: state.inventory,
    equipment: state.equipment,
    monsters: state.monsters[areaId] ?? [],
    groundItems: state.groundItems[areaId] ?? [],
    log: state.log.slice(-5).map((entry) => entry.message),
  });
}

const cachedRuns = new Map<BotCohortId, BotRunSet>();

function getRunSet(cohort: BotCohort): BotRunSet {
  const cached = cachedRuns.get(cohort.id);

  if (cached) {
    return cached;
  }

  const first: RunRecord[] = [];
  const second: BotRunSet["second"] = [];

  for (const scenario of botScenariosForCohort(cohort)) {
    const firstResult = runBot(
      buildBotEncounter(scenario.calling, scenario.profile, scenario.seed),
    );
    const secondResult = runBot(
      buildBotEncounter(scenario.calling, scenario.profile, scenario.seed),
    );

    first.push({
      cohort: cohort.id,
      scenario,
      report: firstResult.report,
      fingerprint: stateFingerprint(firstResult.state),
    });
    second.push({
      report: secondResult.report,
      fingerprint: stateFingerprint(secondResult.state),
    });
  }

  const runSet = { first, second };
  cachedRuns.set(cohort.id, runSet);
  return runSet;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function mean(values: readonly number[]): number {
  return values.length === 0
    ? 0
    : round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function reportsFor(
  records: readonly RunRecord[],
  cohort: BotCohortId,
  calling: CallingId,
  profile: BotActProfile,
): BotMetrics[] {
  return profile.seeds.map((seed) => {
    const record = records.find(
      (entry) =>
        entry.cohort === cohort &&
        entry.scenario.calling === calling &&
        entry.scenario.profile.act === profile.act &&
        entry.scenario.seed === seed,
    );

    if (!record) {
      throw new Error(`Missing bot run for ${calling}, act ${profile.act}, seed ${seed}`);
    }

    return record.report;
  });
}

function buildSummary(
  records: readonly RunRecord[],
  cohort: BotCohortId,
  calling: CallingId,
  profile: BotActProfile,
): SummaryMetrics {
  const reports = reportsFor(records, cohort, calling, profile);
  const first = reports[0]!;

  return {
    cohort,
    calling,
    act: profile.act,
    specialization: profile.classRank >= 3 ? specializationFor(calling) : null,
    equipped: {
      weapon: first.equippedWeapon,
      body: first.equippedBody,
      light: first.equippedLight,
    },
    seeds: reports.map((_, index) => profile.seeds[index]!),
    outcomes: reports.map((report) => report.outcome),
    turns: reports.map((report) => report.turns),
    hpRemaining: reports.map((report) => report.hpRemaining),
    maxHp: reports.map((report) => report.maxHp),
    kills: reports.map((report) => report.kills),
    damageTaken: reports.map((report) => report.damageTaken),
    healingUsed: reports.map((report) => report.healingUsed),
    xpGained: reports.map((report) => report.xpGained),
    classStagesGained: reports.map((report) => report.classStagesGained),
    classXpGained: reports.map((report) => report.classXpGained),
    summary: {
      runs: reports.length,
      wins: reports.filter((report) => report.outcome === "win").length,
      losses: reports.filter((report) => report.outcome === "loss").length,
      timeouts: reports.filter((report) => report.outcome === "timeout").length,
      stuck: reports.filter((report) => report.outcome === "stuck").length,
      averageTurns: mean(reports.map((report) => report.turns)),
      averageHpRemaining: mean(reports.map((report) => report.hpRemaining)),
      averageHpPercent: mean(reports.map((report) => (report.hpRemaining / report.maxHp) * 100)),
      averageKills: mean(reports.map((report) => report.kills)),
      averageDamageTaken: mean(reports.map((report) => report.damageTaken)),
      averageHealingUsed: mean(reports.map((report) => report.healingUsed)),
      averageXpGained: mean(reports.map((report) => report.xpGained)),
      averageClassStagesGained: mean(reports.map((report) => report.classStagesGained)),
      averageClassXpGained: mean(reports.map((report) => report.classXpGained)),
      averageAttacks: mean(reports.map((report) => report.attacks)),
      averageExplorationMoves: mean(reports.map((report) => report.explorationMoves)),
      averageGearActions: mean(reports.map((report) => report.gearActions)),
      totalHealingUsed: reports.reduce((sum, report) => sum + report.healingUsed, 0),
    },
  };
}

function buildMetricsFixture(): BotMetricsFixture {
  return {
    schemaVersion: 2,
    generator: "tests/unit/bots.test.ts",
    assumptions: {
      creation:
        "autoSpendRemaining from the calling baseline, matching the wizard's Spend remaining.",
      progression:
        "Real gainExperience, gainClassXp, chooseSpecialization, ability training, skill training, and chooseSkillNode commands. Optimized and casual-gear use combat-ability increments +0/+1/+2/+3 by act; casual uses +0/+0/+1/+1.",
      gear: "All cohorts carry the starter kit plus the calling kit; optimized also carries the act loadout. The bot equips the best weapon/body/light through real equip commands.",
      healing:
        "The bot drinks/eats/invokes healing items through the real use command at or below 40% HP.",
      encounter:
        "Real cave generator and real spawn-band species per seed; hostiles are staged within the opening field of view to isolate combat from cross-map search.",
      cohorts:
        "Optimized runs all act seeds. Casual-gear and casual run the first seed of each act. Casual uses melee/defense 1/2/3/4; casual-gear keeps the optimized 2/4/6/8 build.",
      npcs: "Ambient NPCs are omitted from combat encounters to keep them focused; the cave-1 scout dead end was fixed in PR #24 (see docs/PLAYTESTS.md).",
    },
    cohorts: BOT_COHORTS.map((cohort) => ({
      id: cohort.id,
      label: cohort.label,
      description: cohort.description,
    })),
    acts: BOT_COHORTS.flatMap((cohort) =>
      cohort.profiles.map((profile) => ({
        cohort: cohort.id,
        act: profile.act,
        title: profile.title,
        areaId: profile.areaId,
        depth: profile.depth,
        band: profile.band,
        level: profile.level,
        classRank: profile.classRank,
        classStage: profile.classStage,
        meleeLevel: profile.meleeLevel,
        defenseLevel: profile.defenseLevel,
        combatAbilityIncrements: profile.combatAbilityIncrements,
        seeds: [...profile.seeds],
        bandSpecies: spawnBandSpecies(profile),
        encounters: profile.seeds.map((seed) => ({
          seed,
          species: encounterSpecies(profile, seed),
        })),
        loadout: profile.loadout.map((item) => ({ ...item })),
      })),
    ),
    results: BOT_COHORTS.flatMap((cohort) => {
      const records = getRunSet(cohort).first;

      return cohort.profiles.flatMap((profile) =>
        CALLING_IDS.map((calling) => buildSummary(records, cohort.id, calling, profile)),
      );
    }),
  };
}

const STARTER_EQUIPMENT: [string, string, string] = [
  "walking_staff",
  "canvas_coat",
  "storm_lantern",
];

const EXPECTED_EQUIPMENT: Record<BotCohortId, Record<number, [string, string, string]>> = {
  optimized: {
    1: ["walking_staff", "canvas_coat", "storm_lantern"],
    2: ["iron_sword", "leather_armor", "storm_lantern"],
    3: ["iron_sword", "iron_ringmail", "signal_lantern"],
    4: ["rune_blade", "iron_ringmail", "signal_lantern"],
  },
  "casual-gear": {
    1: STARTER_EQUIPMENT,
    2: STARTER_EQUIPMENT,
    3: STARTER_EQUIPMENT,
    4: STARTER_EQUIPMENT,
  },
  casual: {
    1: STARTER_EQUIPMENT,
    2: STARTER_EQUIPMENT,
    3: STARTER_EQUIPMENT,
    4: STARTER_EQUIPMENT,
  },
};

const EXPECTED_GEAR_ACTIONS: Record<BotCohortId, Record<number, number>> = {
  optimized: { 1: 2, 2: 2, 3: 3, 4: 3 },
  "casual-gear": { 1: 2, 2: 2, 3: 2, 4: 2 },
  casual: { 1: 2, 2: 2, 3: 2, 4: 2 },
};

describe("I15 bot playthroughs", () => {
  it("covers every calling and act with real spawn-band encounters", () => {
    expect(BOT_ACT_PROFILES.map((profile) => profile.act)).toEqual([1, 2, 3, 4]);
    expect(BOT_ACT_PROFILES.map((profile) => profile.level)).toEqual([3, 7, 12, 18]);
    expect(BOT_ACT_PROFILES.map((profile) => profile.areaId)).toEqual([
      "cave-1",
      "cave-3",
      "cave-5",
      "cave-resonator",
    ]);
    expect(botScenarios()).toHaveLength(
      BOT_ACT_PROFILES.reduce((sum, profile) => sum + profile.seeds.length * CALLING_IDS.length, 0),
    );

    for (const profile of BOT_ACT_PROFILES) {
      const bandSpecies = new Set(spawnBandSpecies(profile));
      const seen = new Set<string>();

      for (const seed of profile.seeds) {
        const species = encounterSpecies(profile, seed);

        expect(species.length).toBeGreaterThan(0);
        for (const entry of species) {
          expect(bandSpecies.has(entry)).toBe(true);
          seen.add(entry);
        }
      }

      expect([...seen].sort()).toEqual([...bandSpecies].sort());
    }
  });

  it("covers every calling and act in every cohort", () => {
    expect(BOT_COHORTS.map((cohort) => cohort.id)).toEqual(["optimized", "casual-gear", "casual"]);

    for (const cohort of BOT_COHORTS) {
      const scenarios = botScenariosForCohort(cohort);

      expect(scenarios).toHaveLength(
        cohort.profiles.reduce(
          (sum, profile) => sum + profile.seeds.length * CALLING_IDS.length,
          0,
        ),
      );

      for (const profile of cohort.profiles) {
        const callings = new Set(
          scenarios
            .filter((scenario) => scenario.profile.act === profile.act)
            .map((scenario) => scenario.calling),
        );

        expect(callings.size).toBe(CALLING_IDS.length);
      }
    }
  });

  it("reproduces every scenario exactly and never sticks or crashes", () => {
    for (const cohort of BOT_COHORTS) {
      const runs = getRunSet(cohort);

      expect(runs.first).toHaveLength(botScenariosForCohort(cohort).length);
      expect(runs.first).toHaveLength(runs.second.length);

      for (let index = 0; index < runs.first.length; index += 1) {
        const first = runs.first[index]!;
        const second = runs.second[index]!;

        expect(second.report).toEqual(first.report);
        expect(second.fingerprint).toBe(first.fingerprint);
        expect(first.report.outcome).not.toBe("stuck");
        expect(first.report.outcome).not.toBe("timeout");
        expect(first.report.stuckReason).toBeNull();
        expect(first.report.turns).toBeGreaterThan(0);
        expect(first.report.startingMonsters).toBeGreaterThan(0);
        expect(first.report.kills).toBeLessThanOrEqual(first.report.startingMonsters);

        if (first.report.outcome === "win") {
          expect(first.report.monstersRemaining).toBe(0);
          expect(first.report.kills).toBe(first.report.startingMonsters);
          expect(first.report.hpRemaining).toBeGreaterThan(0);
        } else {
          expect(first.report.hpRemaining).toBe(0);
        }
      }
    }
  }, 120_000);

  it("equips each cohort's best available weapon, body, and light with real equip commands", () => {
    for (const cohort of BOT_COHORTS) {
      const runs = getRunSet(cohort).first;

      for (const record of runs) {
        const expected = EXPECTED_EQUIPMENT[cohort.id][record.scenario.profile.act]!;

        expect(record.report.equippedWeapon).toBe(expected[0]);
        expect(record.report.equippedBody).toBe(expected[1]);
        expect(record.report.equippedLight).toBe(expected[2]);
        expect(record.report.gearActions).toBe(
          EXPECTED_GEAR_ACTIONS[cohort.id][record.scenario.profile.act]!,
        );
      }
    }
  });

  it("heals with real carried items when wounded in every act", () => {
    for (const profile of BOT_ACT_PROFILES) {
      for (const calling of CALLING_IDS) {
        const state = buildBotEncounter(calling, profile, profile.seeds[0]!, {
          stage: false,
        });
        const wounded = {
          ...state,
          character: {
            ...state.character,
            hp: Math.max(1, Math.floor(state.character.maxHp * 0.4)),
          },
        };
        const result = runBot(wounded, { maxTurns: 15 });

        expect(result.report.outcome).not.toBe("stuck");
        expect(result.report.healingUsed).toBeGreaterThan(0);
        expect(result.report.healingItemIds.length).toBe(result.report.healingUsed);
        expect(result.report.hpRemaining).toBeGreaterThan(0);
      }
    }
  });

  it("prints the measured per-act summary when BOT_REPORT=1", () => {
    if (process.env.BOT_REPORT !== "1") {
      return;
    }

    const fixture = buildMetricsFixture();

    for (const cohort of BOT_COHORTS) {
      for (const profile of cohort.profiles) {
        const rows = fixture.results.filter(
          (row) => row.cohort === cohort.id && row.act === profile.act,
        );
        console.log(
          `\n${cohort.label} — Act ${profile.act} — ${profile.title} (level ${profile.level}, ${profile.areaId}, depth ${profile.depth})`,
        );
        console.log(
          "| Calling | Runs | Wins | Avg turns | Avg HP% | Avg kills | Avg dmg | Avg heals |",
        );
        console.log("|---|---:|---:|---:|---:|---:|---:|---:|");

        for (const row of rows) {
          console.log(
            `| ${row.calling} | ${row.summary.runs} | ${row.summary.wins} | ${row.summary.averageTurns} | ${row.summary.averageHpPercent} | ${row.summary.averageKills} | ${row.summary.averageDamageTaken} | ${row.summary.averageHealingUsed} |`,
          );
        }
      }
    }
  });

  it("keeps the checked-in bot metrics fixture in step with fresh runs", () => {
    const generated = buildMetricsFixture();
    const serialized = `${JSON.stringify(generated, null, 2)}\n`;

    if (process.env.UPDATE_BOT_METRICS === "1") {
      writeFileSync(FIXTURE_PATH, serialized, "utf8");
    }

    const onDisk = JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as BotMetricsFixture;

    expect(onDisk).toEqual(generated);
  });
});
