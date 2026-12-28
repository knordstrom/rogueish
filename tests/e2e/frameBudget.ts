import type { Page } from "@playwright/test";

export interface FrameBudgetFrame {
  time: number;
  startedAt: number;
  endedAt: number;
  cameraX: number | null;
  cameraY: number | null;
  cameraTargetX: number | null;
  cameraTargetY: number | null;
  driver: boolean;
}

export interface InputPaintEntry {
  startTime: number;
  duration: number;
  processingStart: number;
  processingEnd: number;
}

interface FrameBudgetProbe {
  active: boolean;
  measurementStart: number;
  frames: FrameBudgetFrame[];
}

declare global {
  interface Window {
    __frameBudgetProbe?: FrameBudgetProbe;
    __inputPaintProbe?: InputPaintEntry[];
    __inputPaintProbeSupported?: boolean;
    __inputPaintMeasurementStart?: number;
  }
}

export interface MetricSummary {
  count: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
}

export interface FrameBudgetMetrics {
  uniqueFrames: number;
  interval: MetricSummary;
  redraw: MetricSummary;
  inputDispatch: MetricSummary;
  scrollingFrames: number;
  easedFrames: number;
  cameraTargetX: { min: number; max: number };
  cameraTargetY: { min: number; max: number };
}

type DriverCallback = FrameRequestCallback & { __frameBudgetDriver?: boolean };

/**
 * Wraps requestAnimationFrame before the app loads so every scheduled callback is timed without
 * changing what it does. A callback tagged as the test's movement driver is recorded separately
 * from the app's own animation work, which is the canvas redraw. The probe also collects Chromium
 * Event Timing entries (trusted keyboard input to next paint).
 */
export async function installFrameBudgetProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const numberOrNull = (value: string | undefined): number | null => {
      if (value === undefined) {
        return null;
      }

      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    };

    const probe: FrameBudgetProbe = { active: false, measurementStart: 0, frames: [] };
    window.__frameBudgetProbe = probe;

    const requestFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback): number =>
      requestFrame((time: number) => {
        const startedAt = performance.now();

        try {
          callback(time);
        } finally {
          if (probe.active) {
            const dataset = document.querySelector("canvas")?.dataset;

            probe.frames.push({
              time,
              startedAt,
              endedAt: performance.now(),
              cameraX: numberOrNull(dataset?.cameraX),
              cameraY: numberOrNull(dataset?.cameraY),
              cameraTargetX: numberOrNull(dataset?.cameraTargetX),
              cameraTargetY: numberOrNull(dataset?.cameraTargetY),
              driver: Boolean((callback as DriverCallback).__frameBudgetDriver),
            });
          }
        }
      });

    const paintEntries: InputPaintEntry[] = [];
    window.__inputPaintProbe = paintEntries;
    window.__inputPaintMeasurementStart = 0;
    window.__inputPaintProbeSupported = PerformanceObserver.supportedEntryTypes.includes("event");

    if (window.__inputPaintProbeSupported) {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.entryType !== "event" || entry.name !== "keydown") {
            continue;
          }

          const timing = entry as unknown as InputPaintEntry;
          paintEntries.push({
            startTime: timing.startTime,
            duration: timing.duration,
            processingStart: timing.processingStart,
            processingEnd: timing.processingEnd,
          });
        }
      });

      observer.observe({
        type: "event",
        buffered: true,
        durationThreshold: 0,
      } as PerformanceObserverInit);
    }
  });
}

export async function startFrameMeasurement(page: Page): Promise<void> {
  await page.evaluate(() => {
    const probe = window.__frameBudgetProbe;

    if (!probe) {
      throw new Error("The frame budget probe is not installed.");
    }

    probe.frames.length = 0;
    probe.measurementStart = performance.now();
    probe.active = true;
  });
}

export async function stopFrameMeasurement(page: Page): Promise<FrameBudgetFrame[]> {
  return page.evaluate(() => {
    const probe = window.__frameBudgetProbe;

    if (!probe) {
      throw new Error("The frame budget probe is not installed.");
    }

    probe.active = false;
    return probe.frames;
  });
}

/**
 * Dispatches one keyboard event per animation frame. This drives real movement through the App's
 * window keydown handler and the game's camera, but does not involve Playwright's per-key protocol
 * round trip, which itself inserts stalls between frames in headless Chromium.
 */
export async function runFramePacedMovement(page: Page, keys: string[]): Promise<void> {
  await page.evaluate(async (movementKeys: string[]) => {
    await new Promise<void>((resolve) => {
      let index = 0;

      const step: DriverCallback = () => {
        if (index >= movementKeys.length) {
          resolve();
          return;
        }

        const key = movementKeys[index];
        index += 1;

        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: key!, bubbles: true, cancelable: true }),
        );
        window.requestAnimationFrame(step);
      };

      step.__frameBudgetDriver = true;
      window.requestAnimationFrame(step);
    });
  }, keys);
}

export async function startInputPaintMeasurement(page: Page): Promise<void> {
  await page.evaluate(() => {
    const entries = window.__inputPaintProbe;

    if (!entries) {
      throw new Error("The input-to-paint probe is not installed.");
    }

    entries.length = 0;
    window.__inputPaintMeasurementStart = performance.now();
  });
}

export async function readInputPaintEntries(page: Page): Promise<InputPaintEntry[]> {
  return page.evaluate(() => {
    const entries = window.__inputPaintProbe ?? [];
    const measurementStart = window.__inputPaintMeasurementStart ?? 0;

    return entries.filter((entry) => entry.startTime >= measurementStart);
  });
}

function nearestRank(sorted: number[], percentile: number): number {
  const rank = Math.ceil(percentile * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))]!;
}

export function summarizeMs(values: number[]): MetricSummary {
  const sorted = [...values].sort((left, right) => left - right);

  if (sorted.length === 0) {
    return { count: 0, medianMs: 0, p95Ms: 0, maxMs: 0 };
  }

  return {
    count: sorted.length,
    medianMs: nearestRank(sorted, 0.5),
    p95Ms: nearestRank(sorted, 0.95),
    maxMs: sorted[sorted.length - 1]!,
  };
}

interface GroupedFrame {
  time: number;
  redrawMs: number;
  inputDispatchMs: number;
  cameraX: number | null;
  cameraY: number | null;
  cameraTargetX: number | null;
  cameraTargetY: number | null;
}

function cameraRange(frames: GroupedFrame[], key: "cameraTargetX" | "cameraTargetY") {
  const values = frames
    .map((frame) => frame[key])
    .filter((value): value is number => value !== null);

  if (values.length === 0) {
    return { min: 0, max: 0 };
  }

  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

export function computeFrameBudgetMetrics(frames: FrameBudgetFrame[]): FrameBudgetMetrics {
  const byFrame = new Map<number, GroupedFrame>();

  for (const frame of frames) {
    const duration = frame.endedAt - frame.startedAt;
    const existing = byFrame.get(frame.time);

    if (existing) {
      if (frame.driver) {
        existing.inputDispatchMs += duration;
      } else {
        existing.redrawMs += duration;
      }

      existing.cameraX = frame.cameraX;
      existing.cameraY = frame.cameraY;
      existing.cameraTargetX = frame.cameraTargetX;
      existing.cameraTargetY = frame.cameraTargetY;
      continue;
    }

    byFrame.set(frame.time, {
      time: frame.time,
      redrawMs: frame.driver ? 0 : duration,
      inputDispatchMs: frame.driver ? duration : 0,
      cameraX: frame.cameraX,
      cameraY: frame.cameraY,
      cameraTargetX: frame.cameraTargetX,
      cameraTargetY: frame.cameraTargetY,
    });
  }

  const grouped = [...byFrame.values()].sort((left, right) => left.time - right.time);
  const intervals = grouped.slice(1).map((frame, index) => frame.time - grouped[index]!.time);
  const scrollingFrames = grouped.filter((frame, index) => {
    const previous = grouped[index - 1];
    return (
      previous !== undefined &&
      (frame.cameraX !== previous.cameraX || frame.cameraY !== previous.cameraY)
    );
  });
  const easedFrames = grouped.filter(
    (frame) =>
      frame.cameraTargetX !== null &&
      frame.cameraTargetY !== null &&
      (frame.cameraX !== frame.cameraTargetX || frame.cameraY !== frame.cameraTargetY),
  );

  return {
    uniqueFrames: grouped.length,
    interval: summarizeMs(intervals),
    redraw: summarizeMs(grouped.map((frame) => frame.redrawMs).filter((value) => value > 0)),
    inputDispatch: summarizeMs(
      grouped.map((frame) => frame.inputDispatchMs).filter((value) => value > 0),
    ),
    scrollingFrames: scrollingFrames.length,
    easedFrames: easedFrames.length,
    cameraTargetX: cameraRange(grouped, "cameraTargetX"),
    cameraTargetY: cameraRange(grouped, "cameraTargetY"),
  };
}
