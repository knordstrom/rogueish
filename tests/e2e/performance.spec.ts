import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  computeFrameBudgetMetrics,
  installFrameBudgetProbe,
  readInputPaintEntries,
  runFramePacedMovement,
  startFrameMeasurement,
  startInputPaintMeasurement,
  stopFrameMeasurement,
  summarizeMs,
} from "./frameBudget";

// The local build target is two seconds. This CI ceiling is deliberately much
// more generous so a slow CI browser does not turn a regression check into a
// flaky timing test. The recorded local measurement is in docs/PERFORMANCE.md.
const FIRST_LOAD_CI_LIMIT_MS = 5000;

// Section 6.7's local target is one 60 fps frame (about 16.7 ms). The CI
// ceilings below are intentionally much looser: headless Chromium scheduling,
// garbage collection, and CI load vary widely, and asserting a strict frame
// deadline would be flaky. The recorded local measurements in
// docs/PERFORMANCE.md are the evidence for the tighter target; these
// assertions only catch large regressions.
const FRAME_TARGET_MS = 1000 / 60;
const FRAME_INTERVAL_P95_CI_MS = 250;
const FRAME_INTERVAL_MAX_CI_MS = 1000;
const REDRAW_P95_CI_MS = 100;
const REDRAW_MAX_CI_MS = 500;
const INPUT_DISPATCH_P95_CI_MS = 100;
const INPUT_TO_PAINT_MEDIAN_CI_MS = 250;
const INPUT_TO_PAINT_P95_CI_MS = 1000;
const INPUT_TO_PAINT_MAX_CI_MS = 2000;

const FRAME_PROBE_SEED = "12345";
const FRAME_PROBE_WARM_UP = {
  right: 16,
  up: 16,
};
const FRAME_PROBE_KEYS = [
  ...Array<string>(64).fill("ArrowRight"),
  ...Array<string>(24).fill("ArrowDown"),
  ...Array<string>(32).fill("ArrowLeft"),
];
const FRAME_PROBE_REAL_INPUT = 24;

async function startFrameProbeRun(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();
  await page.getByRole("button", { name: "New game" }).click();
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByRole("textbox", { name: "Character name" }).fill("Frame Probe");
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Hearth Cook" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("button", { name: "Spend remaining" }).click();
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByRole("textbox", { name: "World seed (optional)" }).fill(FRAME_PROBE_SEED);
  await dialog.getByRole("button", { name: "Start run" }).click();
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect(page.getByTestId("games-button")).toBeEnabled();
}

test("the local build first load stays within the CI budget", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "rogueish" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeEnabled();

  const load = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;

    return navigation
      ? {
          loadMs: navigation.loadEventEnd - navigation.startTime,
          domContentLoadedMs: navigation.domContentLoadedEventEnd - navigation.startTime,
        }
      : null;
  });

  expect(load).not.toBeNull();
  expect(load!.loadMs).toBeGreaterThan(0);
  console.info(
    `[performance] first load from the local build: load ${load!.loadMs.toFixed(2)} ms, ` +
      `DOMContentLoaded ${load!.domContentLoadedMs.toFixed(2)} ms`,
  );
  expect(load!.loadMs).toBeLessThan(FIRST_LOAD_CI_LIMIT_MS);
});

test("map redraw and eased camera scrolling during movement stay within the CI frame budget", async ({
  page,
}) => {
  await installFrameBudgetProbe(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await startFrameProbeRun(page);

  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full");

  for (let step = 0; step < FRAME_PROBE_WARM_UP.right; step += 1) {
    await page.keyboard.press("ArrowRight");
  }
  for (let step = 0; step < FRAME_PROBE_WARM_UP.up; step += 1) {
    await page.keyboard.press("ArrowUp");
  }

  const warmUpMoves = FRAME_PROBE_WARM_UP.right + FRAME_PROBE_WARM_UP.up;
  await expect(page.getByTestId("turn-label")).toHaveText(`Turn ${warmUpMoves}`);
  await expect(page.getByTestId("area-label")).toHaveText("Millbrook");
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-camera-x")))
    .toBeGreaterThan(0);

  const baselineTargetX = Number(await canvas.getAttribute("data-camera-target-x"));
  const baselineTargetY = Number(await canvas.getAttribute("data-camera-target-y"));

  await startFrameMeasurement(page);
  await runFramePacedMovement(page, FRAME_PROBE_KEYS);
  const frameSamples = await stopFrameMeasurement(page);
  const metrics = computeFrameBudgetMetrics(frameSamples);
  const expectedMoves = warmUpMoves + FRAME_PROBE_KEYS.length;
  await expect(page.getByTestId("turn-label")).toHaveText(`Turn ${expectedMoves}`);

  console.info(
    `[performance] frame budget during ${FRAME_PROBE_KEYS.length} frame-paced town moves ` +
      `(local target ${FRAME_TARGET_MS.toFixed(2)} ms): ` +
      `frames ${metrics.uniqueFrames}; frame interval median ${metrics.interval.medianMs.toFixed(2)} ms, ` +
      `p95 ${metrics.interval.p95Ms.toFixed(2)} ms, max ${metrics.interval.maxMs.toFixed(2)} ms; ` +
      `canvas redraw median ${metrics.redraw.medianMs.toFixed(2)} ms, ` +
      `p95 ${metrics.redraw.p95Ms.toFixed(2)} ms, max ${metrics.redraw.maxMs.toFixed(2)} ms; ` +
      `input dispatch median ${metrics.inputDispatch.medianMs.toFixed(2)} ms, ` +
      `p95 ${metrics.inputDispatch.p95Ms.toFixed(2)} ms, max ${metrics.inputDispatch.maxMs.toFixed(2)} ms; ` +
      `scrolling frames ${metrics.scrollingFrames}, eased frames ${metrics.easedFrames}; ` +
      `camera target x ${metrics.cameraTargetX.min}..${metrics.cameraTargetX.max}, ` +
      `y ${metrics.cameraTargetY.min}..${metrics.cameraTargetY.max}`,
  );

  // The probe must have observed real movement through the app: the turn advanced, the town
  // camera followed across a large part of the map, and the eased camera lagged the target on
  // many frames instead of snapping to it.
  expect(metrics.uniqueFrames).toBeGreaterThanOrEqual(FRAME_PROBE_KEYS.length);
  expect(metrics.redraw.count).toBeGreaterThanOrEqual(100);
  expect(metrics.inputDispatch.count).toBeGreaterThanOrEqual(100);
  expect(metrics.scrollingFrames).toBeGreaterThanOrEqual(60);
  expect(metrics.easedFrames).toBeGreaterThanOrEqual(60);
  expect(metrics.cameraTargetX.max).toBeGreaterThan(baselineTargetX + 300);
  expect(metrics.cameraTargetY.max).toBeGreaterThan(baselineTargetY + 100);

  expect(metrics.interval.p95Ms).toBeLessThan(FRAME_INTERVAL_P95_CI_MS);
  expect(metrics.interval.maxMs).toBeLessThan(FRAME_INTERVAL_MAX_CI_MS);
  expect(metrics.redraw.p95Ms).toBeLessThan(REDRAW_P95_CI_MS);
  expect(metrics.redraw.maxMs).toBeLessThan(REDRAW_MAX_CI_MS);
  expect(metrics.inputDispatch.p95Ms).toBeLessThan(INPUT_DISPATCH_P95_CI_MS);

  // Use real keyboard input for the browser's trusted-input-to-paint timing. The frame-paced
  // movement above avoids Playwright's per-key round trip (which itself creates frame gaps);
  // this phase measures the frame that follows each trusted keydown while the camera scrolls.
  const beforeInputTargetY = Number(await canvas.getAttribute("data-camera-target-y"));
  await startInputPaintMeasurement(page);
  for (let step = 0; step < FRAME_PROBE_REAL_INPUT; step += 1) {
    await page.keyboard.press("ArrowUp");
  }
  const expectedFinalMoves = expectedMoves + FRAME_PROBE_REAL_INPUT;
  await expect(page.getByTestId("turn-label")).toHaveText(`Turn ${expectedFinalMoves}`);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-camera-target-y")))
    .toBeLessThan(beforeInputTargetY - 100);
  await page.waitForFunction(() => {
    const element = document.querySelector("canvas");
    if (!element) {
      return false;
    }

    return (
      Math.abs(Number(element.dataset.cameraX) - Number(element.dataset.cameraTargetX)) <= 1 &&
      Math.abs(Number(element.dataset.cameraY) - Number(element.dataset.cameraTargetY)) <= 1
    );
  });

  const paintEntries = await readInputPaintEntries(page);
  const inputToPaint = summarizeMs(paintEntries.map((entry) => entry.duration));
  console.info(
    `[performance] trusted keyboard input to next paint during camera scrolling ` +
      `(${paintEntries.length} keydowns): median ${inputToPaint.medianMs.toFixed(2)} ms, ` +
      `p95 ${inputToPaint.p95Ms.toFixed(2)} ms, max ${inputToPaint.maxMs.toFixed(2)} ms`,
  );

  expect(paintEntries.length).toBeGreaterThanOrEqual(FRAME_PROBE_REAL_INPUT - 4);
  expect(inputToPaint.medianMs).toBeLessThan(INPUT_TO_PAINT_MEDIAN_CI_MS);
  expect(inputToPaint.p95Ms).toBeLessThan(INPUT_TO_PAINT_P95_CI_MS);
  expect(inputToPaint.maxMs).toBeLessThan(INPUT_TO_PAINT_MAX_CI_MS);
});
