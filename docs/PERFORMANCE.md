# Performance budgets

Status: automated budgets for the measurable Section 6.7 items are covered. The overall I16
release-validation checklist remains open for full-act timing, natural recipe-tier progression,
and full-act class-XP measurements, which require bot soak and human playtests and are **not**
measured here. See the [I16 release validation checklist](PLAN.md#i16-release-validation-checklist).

The Section 6.7 targets and the CI ceilings are different numbers. The tests assert the generous
CI ceilings; the tighter Section 6.7 targets are local targets and are recorded below as measured
results rather than asserted as flaky wall-clock limits.

## Results and thresholds

Local measurements were taken on 2026-12-27 on macOS 15.7.4 (Darwin x86_64), an Intel Core
i9-8950HK at 2.90 GHz, 32 GB RAM, Node v26.13.1, pnpm 10.34.10, Vitest 5.1.2, and Playwright 1.66.1.
They are a single-machine sample, not a CI distribution. Percentiles are nearest-rank over the
samples listed.

| Metric | Section 6.7 target | Local measurement | CI threshold asserted | Test |
|---|---|---|---|---|
| Large town generation (`generateWorld`: 192×96 town, 14 house interiors, home, and cave plan; cave maps are not generated here) | Area generation under 100 ms | median 2.36 ms, p95 3.69 ms, max 3.69 ms (5 seeds, warmed up) | median below 3000 ms | [performanceBudgets.test.ts](../tests/unit/performanceBudgets.test.ts) |
| Cave level generation (one 80×80 level) | Area generation under 100 ms | median 0.52 ms, p95 0.67 ms, max 0.67 ms (11 levels, warmed up) | median below 3000 ms | [performanceBudgets.test.ts](../tests/unit/performanceBudgets.test.ts) |
| Full cave network generation (plan plus all 11 levels) | No separate Section 6.7 per-area target; existing coverage used a 3000 ms CI ceiling | median 4.21 ms, p95 4.44 ms, max 4.44 ms (3 seeds) | median and p95 below 3000 ms | [cave.test.ts](../tests/unit/cave.test.ts) |
| Typical engine action resolution (direct `dispatch`; fresh town game; wait, left/right move, and sneak-toggle sequence) | Typical action resolution under 10 ms | median 1.54 ms, p95 3.39 ms, max 4.35 ms (120 samples, warmed up) | median and p95 below 100 ms | [performanceBudgets.test.ts](../tests/unit/performanceBudgets.test.ts) |
| First load from the local built client (Chromium 1024×768, Vite preview of `dist/`, navigation timing) | First load under 2 s | load event 67.60 ms; DOMContentLoaded 67.50 ms (one load) | load event below 5000 ms | [performance.spec.ts](../tests/e2e/performance.spec.ts) |
| Server save acknowledgement (real HTTP to a loopback Fastify server, SQLite file, 125,013-byte Act 4 snapshot, 20 measured saves) | Typical server acknowledgement under 500 ms | median 4.48 ms, p95 6.26 ms, max 9.41 ms | median and p95 below 2000 ms | [performance.test.ts](../server/test/performance.test.ts) |
| Slot list load (real HTTP, eight slots each holding the same ~125 kB snapshot, 20 measured lists) | Slot list under 500 ms on a local server | median 5.48 ms, p95 7.29 ms, max 7.67 ms | median and p95 below 2000 ms | [performance.test.ts](../server/test/performance.test.ts) |
| Client interactivity while a save is in flight | Client stays interactive while a save is in flight | deterministic pass; no wall-clock threshold | not a wall-clock budget | [appSync.test.tsx](../tests/unit/appSync.test.tsx), [remoteSave.test.ts](../tests/unit/remoteSave.test.ts) |

The CI ceilings are intentionally much looser than the local targets. A passing CI run does not
prove the local target on slower hardware; the local results above are the evidence for the tighter
targets on the measured machine. The timing rows come from isolated targeted runs. A full unit suite
with concurrent workers produced higher short-tail values on the same machine (for example town
generation p95 about 19 ms, cave-level p95 about 11 ms, action p95 about 17 ms, and server save
median about 22 ms, still far below the CI ceilings). That variance is why the assertions use
generous ceilings and medians/p95 rather than tight single-sample limits.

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

## Not measured

- **Full-act human elapsed time.** No human playtest or full-act timing run was performed. The
  Section 8.1 act-time targets are not claimed measured.
- **Natural recipe-tier progression.** No playtest measured how naturally recipe tiers are reached
  during a full act.
- **Full-act class-XP.** No full-act class-XP measurement was taken; the Section 8.1 class targets
  remain tuning goals verified by later validation.
- **Any target requiring a human playtest.** Feel, pacing, encounter difficulty, tutorial length,
  economy, and act length are not measured by these tests.
- **Map redraw and eased camera scroll within one 60 fps frame.** Existing tests cover camera math,
  visible-only rendering, and scroll behaviour, but this pass does not assert real browser frame
  time. That remains a remaining Section 6.7 budget item.
- **Lease heartbeats and conflicts never blocking input.** Existing tests cover heartbeat failure
  and lease refusal behaviour, but there is no dedicated latency budget for those paths. That
  remains a remaining Section 6.7 budget item.
- **Worst-case payloads.** Save and slot-list numbers use one real ~125 kB Act 4 snapshot, including
  the eight-slot list. The largest allowed snapshot and the largest allowed total bytes are not
  measured.
- **Production network and deployment.** Server timings are loopback HTTP with a local SQLite file.
  TLS termination, reverse proxies, and real network latency are not included. The server is a
  single instance; no horizontal-scaling target is claimed.
- **Cross-browser first load.** The first-load budget runs in Chromium only. Firefox and WebKit run
  the focused release smoke, not this loading budget.

## Defects found

No product performance defect was found by these budgets on the measured machine, and no production
code was changed. The new tests are coverage, not a fix.

## Running the checks

```bash
pnpm exec vitest run tests/unit/performanceBudgets.test.ts tests/unit/cave.test.ts tests/unit/appSync.test.tsx
pnpm --filter @rogueish/server exec vitest run test/performance.test.ts
pnpm build:all
pnpm exec playwright test tests/e2e/performance.spec.ts
```

The full checks remain `pnpm test` (which includes the unit and server tests) and `pnpm test:e2e`
(which builds and includes the first-load budget in the Chromium suite).
