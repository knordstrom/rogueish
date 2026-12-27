import { afterEach, describe, expect, it, vi } from "vitest";
import {
  advanceClock,
  clockDisplay,
  createClock,
  isDaytime,
  startTimestampForSeed,
} from "../../src/engine/character";
import { moveSecondsFor } from "../../src/engine/encumbrance";
import { createGame, moveGame } from "../../src/engine/game";
import { makeArena } from "./combatUtils";

const timestamp = (year: number, month: number, day: number, hour: number, minute = 0) =>
  Date.UTC(year, month - 1, day, hour, minute) / 1000;

describe("game clock", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("generates a random start timestamp inside the real current year", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2031-07-04T12:00:00.000Z"));

    const game = createGame(12345);
    const other = createGame(54321);
    const started = new Date(game.clock.timestamp * 1000);

    expect(started.getUTCFullYear()).toBe(2031);
    expect(game.clock.day).toBe(1);
    expect(game.clock.timestamp).toBe(startTimestampForSeed(12345, 2031));
    expect(other.clock.timestamp).not.toBe(game.clock.timestamp);
  });

  it("picks a reproducible timestamp inside the requested year", () => {
    const start = Date.UTC(2026, 0, 1) / 1000;
    const end = Date.UTC(2027, 0, 1) / 1000;
    const first = startTimestampForSeed(12345, 2026);

    expect(startTimestampForSeed(12345, 2026)).toBe(first);
    expect(first).toBeGreaterThanOrEqual(start);
    expect(first).toBeLessThan(end);
    expect(startTimestampForSeed(54321, 2026)).not.toBe(first);
    expect(startTimestampForSeed(12345, 2024)).toBeLessThan(Date.UTC(2025, 0, 1) / 1000);
  });

  it("displays the in-game day, date, time, and day or night symbol", () => {
    expect(clockDisplay({ day: 5, timestamp: timestamp(2026, 3, 4, 14, 5) })).toEqual({
      day: 5,
      timeLabel: "14:05",
      dateLabel: "Mar 4, 2026",
      phase: "day",
      phaseLabel: "Daytime",
      symbol: "☀",
    });

    expect(clockDisplay({ day: 5, timestamp: timestamp(2026, 3, 4, 22, 30) })).toMatchObject({
      timeLabel: "22:30",
      dateLabel: "Mar 4, 2026",
      phase: "night",
      phaseLabel: "Nighttime",
      symbol: "☾",
    });

    expect(isDaytime(timestamp(2026, 3, 4, 5, 59))).toBe(false);
    expect(isDaytime(timestamp(2026, 3, 4, 6, 0))).toBe(true);
    expect(isDaytime(timestamp(2026, 3, 4, 17, 59))).toBe(true);
    expect(isDaytime(timestamp(2026, 3, 4, 18, 0))).toBe(false);
  });

  it("rolls the day counter at midnight", () => {
    const start = timestamp(2026, 1, 1, 23, 59);
    expect(advanceClock(createClock(start), 60)).toEqual({ day: 2, timestamp: start + 60 });
  });
});

describe("movement time", () => {
  const morning = timestamp(2026, 1, 1, 8, 0);

  function arenaAtSpeed(speed: number) {
    const base = makeArena({ clock: { day: 1, timestamp: morning } });

    return {
      ...base,
      character: {
        ...base.character,
        abilities: {
          ...base.character.abilities,
          speed: { value: speed, practice: 0 },
        },
      },
    };
  }

  it("crosses a 10-foot square in 10 seconds at average speed", () => {
    const moved = moveGame(arenaAtSpeed(10), 1, 0);

    expect(moved.player).toEqual({ x: 5, y: 4 });
    expect(moved.clock.timestamp).toBe(morning + 10);
  });

  it("uses 1.4 times the time for a diagonal square", () => {
    const moved = moveGame(arenaAtSpeed(10), 1, 1);

    expect(moved.player).toEqual({ x: 5, y: 5 });
    expect(moved.clock.timestamp).toBe(morning + 14);
  });

  it("halves the time per square at speed 20", () => {
    const fast = arenaAtSpeed(20);
    const moved = moveGame(fast, 1, 0);

    expect(moveSecondsFor(fast, 1, false)).toBe(5);
    expect(moveSecondsFor(fast, 1, true)).toBe(7);
    expect(moved.player).toEqual({ x: 6, y: 4 });
    expect(moved.clock.timestamp).toBe(morning + 10);
  });

  it("keeps the diagonal multiplier at speed 20", () => {
    const moved = moveGame(arenaAtSpeed(20), 1, 1);

    expect(moved.player).toEqual({ x: 6, y: 6 });
    expect(moved.clock.timestamp).toBe(morning + 14);
  });
});
