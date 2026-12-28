/**
 * CI performance ceilings and measurement helpers for the Section 6.7
 * automated budgets. These are deliberately generous ceilings: they exist to
 * catch large regressions without failing on a slow CI machine. The tighter
 * local target and the recorded local measurements live in docs/PERFORMANCE.md
 * and must not be confused with these CI thresholds.
 */

export interface TimingSummary {
  samples: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
}

// Existing cave-network ceiling, kept at 3000 ms for CI.
export const CAVE_NETWORK_CI_LIMIT_MS = 3000;
export const TOWN_GENERATION_CI_LIMIT_MS = 3000;
export const CAVE_LEVEL_CI_LIMIT_MS = 3000;
export const ACTION_RESOLUTION_CI_LIMIT_MS = 100;

function percentile(sorted: readonly number[], fraction: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index]!;
}

export function summarizeTimings(samples: readonly number[]): TimingSummary {
  if (samples.length === 0) {
    throw new Error("A timing summary needs at least one sample.");
  }

  const sorted = [...samples].sort((left, right) => left - right);

  return {
    samples: sorted.length,
    medianMs: percentile(sorted, 0.5),
    p95Ms: percentile(sorted, 0.95),
    maxMs: sorted[sorted.length - 1]!,
  };
}

export function measureMs(run: () => void): number {
  const started = performance.now();
  run();
  return performance.now() - started;
}

export function formatSummary(label: string, summary: TimingSummary): string {
  return (
    `[performance] ${label}: median ${summary.medianMs.toFixed(2)} ms, ` +
    `p95 ${summary.p95Ms.toFixed(2)} ms, max ${summary.maxMs.toFixed(2)} ms ` +
    `(${summary.samples} samples)`
  );
}
