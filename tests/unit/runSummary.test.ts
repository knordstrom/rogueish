import { describe, expect, it } from "vitest";
import { ENDING_TITLES } from "../../src/content/endings";
import { createGame } from "../../src/engine/game";
import type { GameState } from "../../src/engine/game";
import { createRunSummary } from "../../src/engine/runSummary";

describe("run summary reason", () => {
  it("explains that the player chose to bind the Current", () => {
    const summary = createRunSummary({ ...createGame(12345), ending: "bind" as const }, "Finale");

    expect(summary.reason).toBe("You chose to bind the Current.");
    expect(summary.ending).toBe("bind");
    expect(summary.epilogue).toContain("Hollow Warden");
    expect(summary.cause).toBe(`${ENDING_TITLES.bind}. ${summary.epilogue}`);
  });

  it("explains that the player chose to seal the Resonator", () => {
    const summary = createRunSummary({ ...createGame(12345), ending: "seal" as const }, "Finale");

    expect(summary.reason).toBe("You chose to seal the Resonator.");
    expect(summary.ending).toBe("seal");
    expect(summary.epilogue).toContain("Resonator");
    expect(summary.cause).toBe(`${ENDING_TITLES.seal}. ${summary.epilogue}`);
  });

  it("uses the death cause for a run that ends in death", () => {
    const deathCause = "Slain by a cave rat.";
    const summary = createRunSummary({ ...createGame(12345), deathCause }, "Run");

    expect(summary.reason).toBe(deathCause);
    expect(summary.cause).toBe(deathCause);
    expect(summary.ending).toBeNull();
    expect(summary.epilogue).toBeNull();
  });

  it("falls back when neither an ending nor a death cause is recorded", () => {
    const summary = createRunSummary(createGame(12345), "Run");

    expect(summary.reason).toBe("The run ended.");
    expect(summary.cause).toBe("The run ended.");
  });

  it("prefers the ending choice over a death cause", () => {
    const summary = createRunSummary(
      { ...createGame(12345), ending: "bind" as const, deathCause: "Slain by a cave rat." },
      "Finale",
    );

    expect(summary.reason).toBe("You chose to bind the Current.");
  });
});

describe("run summary recent actions", () => {
  const playLog = Array.from({ length: 12 }, (_, index) => ({
    turn: index + 1,
    message: `Action ${index + 1}`,
  }));

  it("keeps exactly the last 10 actions in chronological order with turn and message", () => {
    const game: GameState = { ...createGame(12345), playLog };
    const summary = createRunSummary(game, "Run");

    expect(summary.recentActions).toHaveLength(10);
    expect(summary.recentActions).toEqual(playLog.slice(-10));
    expect(summary.recentActions.map((entry) => entry.turn)).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(summary.recentActions[0]).toEqual({ turn: 3, message: "Action 3" });
    expect(summary.recentActions.at(-1)).toEqual({ turn: 12, message: "Action 12" });
  });

  it("keeps every action when fewer than 10 were recorded", () => {
    const shortLog = playLog.slice(0, 3);
    const game: GameState = { ...createGame(12345), playLog: shortLog };
    const summary = createRunSummary(game, "Run");

    expect(summary.recentActions).toEqual(shortLog);
    expect(summary.recentActions.map((entry) => entry.turn)).toEqual([1, 2, 3]);
  });

  it("returns no recent actions when the game has no play log", () => {
    const legacy = { ...createGame(12345) } as Partial<GameState>;
    delete legacy.playLog;

    const summary = createRunSummary(legacy as GameState, "Legacy run");

    expect(summary.recentActions).toEqual([]);
  });

  it("projects the log without mutating the game or sharing its array", () => {
    const original = playLog.map((entry) => ({ ...entry }));
    const game: GameState = { ...createGame(12345), playLog };
    const summary = createRunSummary(game, "Run");

    expect(summary.recentActions).not.toBe(game.playLog);
    summary.recentActions.push({ turn: 99, message: "After the summary" });

    expect(game.playLog).toEqual(original);
  });
});
