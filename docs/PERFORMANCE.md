# Performance budgets

Status: automated budgets for the measurable Section 6.7 items are covered, including browser
frame/redraw/camera measurements and lease heartbeat/conflict input tests. The strict one-frame
(60 fps) target is a local measurement, not a CI assertion; the browser test asserts generous CI
ceilings and records the tighter local measurements below. The I16 manual release-validation items
for full-act timing, natural recipe-tier progression, full-act class-XP measurements, the full
browser run, the cross-browser/manual matrix, and final sign-off were waived by the product owner on
2026-12-27 and were not executed. Those checks require bot soak and human playtests and are **not**
measured here. See the historical [I16 release validation checklist](PLAN.md#i16-release-validation-checklist)
and the [waiver record](RELEASE_VALIDATION.md).

The Section 6.7 targets and the CI ceilings are different numbers. The tests assert the generous
CI ceilings; the tighter Section 6.7 targets are local targets and are recorded below as measured
results rather than asserted as flaky wall-clock limits.

## Results and thresholds

Local measurements were taken on 2026-12-27 on macOS 15.7.4 (Darwin x86_64), an Intel Core
i9-8950HK at 2.90 GHz, 32 GB RAM, Node v26.13.1, pnpm 10.34.10, Vitest 5.1.2, and Playwright 1.66.1.
They are a single-machine sample, not a CI distribution. Percentiles are nearest-rank over the
samples listed. The browser frame/redraw measurements use the built client in headless Chromium at
both 1024×768 and 1440×900; the two viewports are reported separately.

| Metric | Section 6.7 target | Local measurement | CI threshold asserted | Test |
|---|---|---|---|---|
| Large town generation (`generateWorld`: 192×96 town, 14 house interiors, home, and cave plan; cave maps are not generated here) | Area generation under 100 ms | median 2.36 ms, p95 3.69 ms, max 3.69 ms (5 seeds, warmed up) | median below 3000 ms | [performanceBudgets.test.ts](../tests/unit/performanceBudgets.test.ts) |
| Cave level generation (one 80×80 level) | Area generation under 100 ms | median 0.52 ms, p95 0.67 ms, max 0.67 ms (11 levels, warmed up) | median below 3000 ms | [performanceBudgets.test.ts](../tests/unit/performanceBudgets.test.ts) |
| Full cave network generation (plan plus all 11 levels) | No separate Section 6.7 per-area target; existing coverage used a 3000 ms CI ceiling | median 4.21 ms, p95 4.44 ms, max 4.44 ms (3 seeds) | median and p95 below 3000 ms | [cave.test.ts](../tests/unit/cave.test.ts) |
| Typical engine action resolution (direct `dispatch`; fresh town game; wait, left/right move, and sneak-toggle sequence) | Typical action resolution under 10 ms | median 1.54 ms, p95 3.39 ms, max 4.35 ms (120 samples, warmed up) | median and p95 below 100 ms | [performanceBudgets.test.ts](../tests/unit/performanceBudgets.test.ts) |
| First load from the local built client (Chromium 1024×768, Vite preview of `dist/`, navigation timing) | First load under 2 s | load event 67.60 ms; DOMContentLoaded 67.50 ms (one load) | load event below 5000 ms | [performance.spec.ts](../tests/e2e/performance.spec.ts) |
| Large-town movement and eased camera scroll (120 frame-paced moves over the 192×96 town's roads; rAF frame cadence at Chromium 1024×768 and 1440×900) | Map redraw and eased camera scroll within one 60 fps frame (16.67 ms) | 1024×768: median 16.70 ms, p95 16.70 ms, max 16.80 ms (121 frames). 1440×900: median 16.70 ms, p95 16.70 ms, max 16.80 ms (121 frames). | frame interval p95 below 250 ms and max below 1000 ms | [performance.spec.ts](../tests/e2e/performance.spec.ts), [frameBudget.ts](../tests/e2e/frameBudget.ts) |
| Canvas redraw work per animation frame during the same large-town movement | Same one-frame target | 1024×768: median 2.10 ms, p95 2.90 ms, max 3.70 ms. 1440×900: median 2.70 ms, p95 4.20 ms, max 5.00 ms. | redraw p95 below 100 ms and max below 500 ms | [performance.spec.ts](../tests/e2e/performance.spec.ts), [frameBudget.ts](../tests/e2e/frameBudget.ts) |
| Movement input dispatch handled in those frames (the frame-paced driver callback; excluded from canvas redraw) | Accepted input must not stall the frame | 1024×768: median 2.80 ms, p95 3.10 ms, max 3.30 ms. 1440×900: median 2.70 ms, p95 3.00 ms, max 3.00 ms. | input-dispatch p95 below 100 ms | [performance.spec.ts](../tests/e2e/performance.spec.ts), [frameBudget.ts](../tests/e2e/frameBudget.ts) |
| Trusted keyboard input to next paint during camera scrolling (Chromium Event Timing; 24 keydowns) | Recorded as a CI guard, not as the strict 16.67 ms frame evidence: Event Timing coarsens durations and includes input queueing | 1024×768: median 24 ms, p95 32 ms, max 40 ms. 1440×900: median 24 ms, p95 40 ms, max 40 ms. | median below 250 ms, p95 below 1000 ms, max below 2000 ms | [performance.spec.ts](../tests/e2e/performance.spec.ts), [frameBudget.ts](../tests/e2e/frameBudget.ts) |
| Lease heartbeats and lease conflicts while input is accepted | Lease heartbeats and conflicts never block accepted input; a known lease conflict pauses play and stays paused | deterministic pass; no wall-clock threshold | not a wall-clock budget | [remoteSave.test.ts](../tests/unit/remoteSave.test.ts) |
| Server save acknowledgement (real HTTP to a loopback Fastify server, SQLite file, 125,013-byte Act 4 snapshot, 20 measured saves) | Typical server acknowledgement under 500 ms | median 4.48 ms, p95 6.26 ms, max 9.41 ms | median and p95 below 2000 ms | [performance.test.ts](../server/test/performance.test.ts) |
| Slot list load (real HTTP, eight slots each holding the same ~125 kB snapshot, 20 measured lists) | Slot list under 500 ms on a local server | median 5.48 ms, p95 7.29 ms, max 7.67 ms | median and p95 below 2000 ms | [performance.test.ts](../server/test/performance.test.ts) |
| Client interactivity while a save is in flight | Client stays interactive while a save is in flight | deterministic pass; no wall-clock threshold | not a wall-clock budget | [appSync.test.tsx](../tests/unit/appSync.test.tsx), [remoteSave.test.ts](../tests/unit/remoteSave.test.ts) |

The CI ceilings are intentionally much looser than the local targets. A passing CI run does not
prove the local target on slower hardware; the local results above are the evidence for the tighter
targets on the measured machine. The timing rows come from isolated targeted runs. A full unit suite
with concurrent workers produced higher short-tail values on the same machine (for example town
generation p95 about 19 ms, cave-level p95 about 11 ms, action p95 about 17 ms, and server save
median about 22 ms, still far below the CI ceilings). A full e2e run with six workers similarly
raised the frame-budget sample on the same machine (1024×768 frame interval median 33.3 ms and p95
83.3 ms; 1440×900 interval p95 100.1 ms; canvas redraw p95 18.2–25.6 ms; trusted input-to-paint
median 72–88 ms and p95 144–160 ms), still below the CI ceilings. That variance is why the
assertions use generous ceilings and medians/p95 rather than tight single-sample limits.

## Method

- **Generation.** The client budget tests use `performance.now()` around the public generation
  entry points after a warm-up call. Town generation calls `generateWorld`, the same path a new run
  uses for the town and its interiors. Cave coverage measures each generated level and the existing
  full-network test measures the plan plus all eleven levels. Assertions use the median, with the
  full-network test also asserting p95, which is the maximum for its three samples. The CI limits
  are 3000 ms because generation previously had a 3000 ms CI ceiling.
- **Engine actions.** The benchmark dispatches a fixed sequence of typical actions directly through
  the engine on three fresh seeds: ten warm-up waits, then forty measured commands per seed mixing
  wait, movement, and sneak toggles. Each command is timed individually with `performance.now()`.
  This measures engine resolution only.
- **First load.** Playwright opens the built client from the local preview server in Chromium at
  1024×768, waits for the built shell to be visible and the New game button to be enabled, then
  reads the browser navigation entry. `loadEventEnd - startTime` is the recorded load time. No
  emulated network or CPU throttling was applied.
- **Server save acknowledgement.** Vitest starts the real server (`buildApp`) on an ephemeral
  loopback port with a temporary SQLite file. A registered player creates one slot, acquires its
  lease, and sends twenty saves through real `fetch` requests. The timer starts before `fetch` and
  stops after the response body has been read, so it includes HTTP round-trip, body parsing,
  validation, SQLite write, idempotency recording, and response serialization. Client-side
  `JSON.stringify`, response JSON parsing, and SQLite database creation are outside the timed
  region. Two saves warm the path before the twenty measured samples.
- **Slot list load.** The same real-server setup creates eight slots (the default maximum), each
  with the representative ~125 kB snapshot, then times twenty authenticated `GET /v1/games`
  requests. Response parsing and the slot count assertion happen after the timer stops. Two lists
  warm the path.
- **In-flight save interactivity.** No wall-clock assertion is used. A deferred save API holds the
  first save request open; the browser-level test presses a movement key while the request is in
  flight and asserts that the turn advances and the save status remains Saving before the request
  is released and the save completes. The controller test separately proves that a second action
  during an in-flight save is coalesced into a later server write without blocking input.
- **Large-town frame, redraw, and camera measurements.** The Playwright test seeds a run on the
  192×96 town, moves along roads for a warm-up, confirms it is still in Millbrook, then records 120
  frame-paced moves across the town (right, down, then left on roads) and 24 trusted keyboard moves.
  A probe installed before the app loads wraps `requestAnimationFrame` without changing callbacks
  and records each frame timestamp, the time spent in the app's animation callback (the canvas
  redraw), and the camera position and target read from the canvas data attributes. The movement
  driver dispatches one DOM `keydown` per animation frame through the App's window handler; this
  exercises real movement and eased camera follow without Playwright's per-key protocol round trip,
  which inserts frame gaps unrelated to map work. The driver callback is tagged and excluded from
  the redraw measurement. The test asserts the turn count advanced, the camera target crossed a
  large part of the town in both axes, and during the 120 moving frames the eased camera lagged its
  target on 121 sampled frames rather than snapping. It then asserts the CI ceilings above.
  Chromium Event Timing with `durationThreshold: 0` separately measures trusted keyboard input to
  next paint for the 24-key phase. The local target is one 16.67 ms frame; no strict 16.7 ms
  assertion is made in CI. The recorded rAF cadence (p95 16.70 ms) and canvas redraw work (p95
  2.90–4.20 ms) support the local target. Event Timing's medians (24 ms) and p95s (32–40 ms) are
  reported as measured; they are coarsened and include input queueing, so they do not by themselves
  prove a 16.67 ms input-to-paint. The test does not measure compositor/GPU paint time, hardware
  vsync, or Firefox/WebKit.
- **Lease heartbeat and conflict input handling.** The controller tests use deferred API promises,
  not wall-clock timing. A deferred heartbeat holds the heartbeat open while two moves are applied
  and autosaved; the test asserts the turns advance, the save reaches the server, and the lease is
  still confirmed after the heartbeat settles. A second test holds a heartbeat and a save response
  open, accepts a move, lets another browser take the lease and commit the takeover, then releases
  the heartbeat so the first client receives a lease conflict. It asserts the accepted turn is on
  the server and the controller pauses; when the late save response arrives it must keep the pause
  and keep rejecting input. That second test exposed a product defect, fixed test-first: the
  successful late save used to set the saved state and clear `pauseReason`, reopening play without
  a confirmed lease.

## Not measured

- **Full-act human elapsed time.** No human playtest or full-act timing run was performed. The
  Section 8.1 act-time targets are not claimed measured.
- **Natural recipe-tier progression.** No playtest measured how naturally recipe tiers are reached
  during a full act.
- **Full-act class-XP.** No full-act class-XP measurement was taken; the Section 8.1 class targets
  remain unverified tuning goals. The I16 release-validation checks were waived by the product owner
  on 2026-12-27 and were not executed.
- **Any target requiring a human playtest.** Feel, pacing, encounter difficulty, tutorial length,
  economy, and act length are not measured by these tests.
- **Strict 60 fps enforcement in headless CI.** The browser test asserts generous CI ceilings and
  records the local frame/redraw measurements. It does not prove a 16.67 ms frame on slower CI
  hardware. It measures main-thread rAF cadence and canvas redraw callback work, not compositor or
  GPU paint time, hardware vsync, or a strict input-to-paint deadline. Chromium Event Timing
  coarsens durations, and its recorded median/p95 values are above 16.67 ms.
- **Frame budgets outside Chromium.** The frame/redraw test runs in Chromium at both release
  viewports. Firefox and WebKit run only the focused release smoke, not the frame budget.
- **Human input pacing and auto-repeat.** The frame cadence phase uses a frame-paced DOM
  `keydown` driver; the input-to-paint phase uses trusted Playwright keyboard events. Neither
  measures a human's key auto-repeat, touch input, or GPU behavior on physical devices.
- **Worst-case payloads.** Save and slot-list numbers use one real ~125 kB Act 4 snapshot, including
  the eight-slot list. The largest allowed snapshot and the largest allowed total bytes are not
  measured.
- **Production network and deployment.** Server timings are loopback HTTP with a local SQLite file.
  TLS termination, reverse proxies, and real network latency are not included. The server is a
  single instance; no horizontal-scaling target is claimed.
- **Cross-browser first load.** The first-load budget runs in Chromium only. Firefox and WebKit run
  the focused release smoke, not this loading budget.

## Defects found

One product defect was found and fixed test-first. A save response arriving after a lease heartbeat
conflict had paused play still set the controller to `saved` and cleared `pauseReason`, so input
reopened without a confirmed lease. The controller now records the confirmed revision and local
snapshot while preserving the pause; `remoteSave.test.ts` reproduces the race with deferred
heartbeat and save responses. No performance defect was found by the frame, redraw, and camera
measurements; no production performance code was changed.

## Running the checks

```bash
pnpm exec vitest run tests/unit/performanceBudgets.test.ts tests/unit/cave.test.ts tests/unit/appSync.test.tsx tests/unit/remoteSave.test.ts
pnpm --filter @rogueish/server exec vitest run test/performance.test.ts
pnpm build:all
pnpm exec playwright test tests/e2e/performance.spec.ts
```

The full checks remain `pnpm test` (which includes the unit and server tests) and `pnpm test:e2e`
(which builds and includes the first-load and frame-budget tests in the Chromium suite).
