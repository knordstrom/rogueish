# I16 release validation

**Status: WAIVED — I16 released under explicit product-owner waiver.** The product owner waived the
four remaining manual release-validation items on 2026-12-27 and directed merge and deploy. Those
items were not executed; their sign-off tables remain empty. Automated evidence is recorded below.
The historical release gate is the [I16 release validation checklist](PLAN.md#i16-release-validation-checklist);
this document remains a procedure for future use and does not claim the waived checks passed.

Waiver: explicit product-owner decision, 2026-12-27.

Release candidate SHA: ____________________

Manual validation owner: ____________________

## Waived sign-off items

The four manual items were waived by the product owner on 2026-12-27 and were not executed; they are
left unchecked and marked WAIVED, not passed. The sign-off tables remain empty.

- [ ] Item 1: Full new-game-to-ending browser run — **WAIVED by the product owner on 2026-12-27; not executed.**
- [ ] Item 2: Full-act timing, natural recipe-tier progression, and class-XP measurements — **WAIVED by the product owner on 2026-12-27; not executed.**
- [ ] Item 3: Manual browser matrix and production deployment drill outside Chromium — **WAIVED by the product owner on 2026-12-27; not executed.**
- [ ] Item 4: Final clean-CI and no-critical-bugs sign-off — **WAIVED by the product owner on 2026-12-27; not executed.**

This document remains a procedure for future validation. Any future execution records the release
SHA on every result; a commit after a sign-off makes that evidence stale and requires the affected
items and Item 4 to be rerun. Keep evidence as durable links (CI run, screenshots/recordings, command
output, logs).

## Automated evidence summary

This section records the automated evidence that exists; it is not a sign-off for the four items.
The plan's revision rows v17–v20 record the automated cross-browser, contrast, performance, and
frame/lease work; v21 records the post-I15 time/space/hunger rescale; v23 records the product-owner
waiver. The current rules for measurement are in [PLAN.md](PLAN.md) Section 4.7.

| Evidence area | What is automated | Exact references | Limit / related manual item (waived; not executed) |
|---|---|---|---|
| CI, unit, server, coverage, build, e2e | CI runs the loop-preset tests and the web job: lint, format check, typecheck, unit tests with coverage for client/shared/server, and `pnpm test:e2e` (which runs `pnpm build:all` then Playwright). Coverage thresholds are 85.01 for branches, functions, lines, and statements. | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml); [`package.json`](../package.json); [`vitest.config.ts`](../vitest.config.ts); [`shared/vitest.config.ts`](../shared/vitest.config.ts); [`server/vitest.config.ts`](../server/vitest.config.ts) | The final clean-CI run at the release SHA and its sign-off were Item 4, waived by the product owner on 2026-12-27 and not executed. CI does not replace the manual items. |
| Chromium full browser suite | Full Playwright e2e suite at 1024×768 and 1440×900. | [`playwright.config.ts`](../playwright.config.ts) projects `1024x768` and `1440x900`; [`tests/e2e/`](../tests/e2e/) | Chromium only; does not prove real Safari, Firefox, Windows browsers, or a full natural run. |
| Firefox/WebKit release smoke | Focused release smoke at 1024×768 and 1440×900: load/no overflow, seeded new game, keyboard movement, Help/Display/Admin dialogs, save/reload, and an Act 4 Bind ending with the run-end summary from the prepared [`act4-snapshot.json`](../tests/e2e/act4-snapshot.json). | [`playwright.config.ts`](../playwright.config.ts) (`testMatch: releaseSmoke`); [`tests/e2e/releaseSmoke.spec.ts`](../tests/e2e/releaseSmoke.spec.ts) | Focused smoke only, not the full suite or real browsers. It uses the keyboard dialog path because WebKit does not focus a button on a pointer click, so pointer-opened focus return was manual. The full natural run was Item 1; those manual checks were waived by the product owner on 2026-12-27 and not executed. |
| Cross-browser matrix limitation | Automated cross-browser coverage is the above focused release smoke in Firefox/WebKit engines; Chromium keeps the full e2e suite. | `docs/PLAN.md` I16 checklist; [`playwright.config.ts`](../playwright.config.ts); [`tests/e2e/releaseSmoke.spec.ts`](../tests/e2e/releaseSmoke.spec.ts) | Real Safari on macOS/iOS, Windows browsers, pointer-opened dialog focus return, and the production deployment drill outside Chromium were manual Item 3 checks; waived by the product owner on 2026-12-27 and not executed. |
| UI contrast audit | Computed-style audit at 1024×768 and 1440×900 plus static token and text-entry-boundary tests. | [`ACCESSIBILITY.md`](ACCESSIBILITY.md); [`tests/e2e/contrastAudit.spec.ts`](../tests/e2e/contrastAudit.spec.ts); [`tests/e2e/contrastAudit.ts`](../tests/e2e/contrastAudit.ts); [`tests/unit/uiContrast.test.ts`](../tests/unit/uiContrast.test.ts); [`tests/helpers/contrast.ts`](../tests/helpers/contrast.ts) | Chromium only; map overlays are approximated; canvas and native browser chrome are not sampled; hover states are not exhaustively audited; box-shadow-only focus is not measured; text-size preferences are not re-scanned. See the limits in [`ACCESSIBILITY.md`](ACCESSIBILITY.md). |
| Performance budgets, frame/input, lease handling | Generation, typical action, first-load, save/slot-list, and in-flight-input budgets; Chromium frame/redraw/camera measurements; deferred-promise heartbeat and lease-conflict tests. | [`PERFORMANCE.md`](PERFORMANCE.md); [`tests/unit/performanceBudgets.test.ts`](../tests/unit/performanceBudgets.test.ts); [`tests/unit/performanceBudgets.ts`](../tests/unit/performanceBudgets.ts); [`tests/unit/cave.test.ts`](../tests/unit/cave.test.ts); [`tests/e2e/performance.spec.ts`](../tests/e2e/performance.spec.ts); [`tests/e2e/frameBudget.ts`](../tests/e2e/frameBudget.ts); [`tests/unit/remoteSave.test.ts`](../tests/unit/remoteSave.test.ts); [`server/test/performance.test.ts`](../server/test/performance.test.ts) | Full-act human elapsed time, natural recipe-tier progression, and full-act class-XP are not measured. CI asserts generous ceilings; the one-frame target is a local measurement. Frame tests are Chromium-only, and production network/TLS timings are not covered. |
| Persistence, backup, restore, deletion | Production restart/restore drill and production HTTPS browser drill with player recovery, backup, delete, refusal, restore, and restart. | [`DEPLOYMENT.md`](DEPLOYMENT.md); [`scripts/restore-drill.mjs`](../scripts/restore-drill.mjs); `pnpm drill:restore` in [`package.json`](../package.json); [`tests/e2e/deploymentDrill.spec.ts`](../tests/e2e/deploymentDrill.spec.ts); [`server/test/backup.test.ts`](../server/test/backup.test.ts) | The browser deployment drill is Chromium at both release viewports; the drill outside Chromium was Item 3, waived by the product owner on 2026-12-27 and not executed. |
| Security | Production security configuration, TLS, trusted origins, cookies, rate limits, headers, proxy trust, and fail-closed deployment combinations. | [`SECURITY.md`](SECURITY.md); [`DEPLOYMENT.md`](DEPLOYMENT.md); [`server/test/security.test.ts`](../server/test/security.test.ts); [`server/test/tls.test.ts`](../server/test/tls.test.ts); [`server/test/config.test.ts`](../server/test/config.test.ts); [`server/test/static.test.ts`](../server/test/static.test.ts) | Automated tests do not replace a real production deployment check; the manual matrix check was waived by the product owner on 2026-12-27 and not executed. |
| Migration versions | Current save schema **12** and advancement config version **6**. Client migrations include the I16→calendar clock conversion; server tests cover schema migrations and migration-aware backups. | [`shared/src/save.ts`](../shared/src/save.ts); [`config/advancement.json`](../config/advancement.json); [`src/content/advancement.ts`](../src/content/advancement.ts); [`src/platform/saveFormat.ts`](../src/platform/saveFormat.ts); [`tests/unit/saveFormat.test.ts`](../tests/unit/saveFormat.test.ts); [`server/test/saveService.test.ts`](../server/test/saveService.test.ts); [`server/test/backup.test.ts`](../server/test/backup.test.ts) | Automated migration tests are recorded; the final clean-CI and real-deployment-drill checks were waived by the product owner on 2026-12-27 and were not executed. |
| Post-I15 atoms | Four merged player-experience atoms; see the table below. | See below | Merged features are not a substitute for the four manual items (waived, not executed). |

### Post-I15 atoms in `main`

| Atom | Merged | Evidence |
|---|---|---|
| ADOM-style default controls | PR #39 | [`src/ui/keymap.ts`](../src/ui/keymap.ts); [`docs/INSTRUCTIONS.md`](INSTRUCTIONS.md) Controls; [`tests/unit/keymap.test.ts`](../tests/unit/keymap.test.ts); [`tests/e2e/releaseSmoke.spec.ts`](../tests/e2e/releaseSmoke.spec.ts) keyboard path |
| Admin keymapping | PR #41 | [`src/components/AdminDialog.tsx`](../src/components/AdminDialog.tsx); [`src/ui/keymapEditing.ts`](../src/ui/keymapEditing.ts); [`src/platform/keyBindings.ts`](../src/platform/keyBindings.ts); [`tests/unit/adminDialog.test.tsx`](../tests/unit/adminDialog.test.tsx); [`tests/unit/keymapEditing.test.ts`](../tests/unit/keymapEditing.test.ts); [`tests/unit/keyBindings.test.ts`](../tests/unit/keyBindings.test.ts); [`tests/e2e/adminKeymap.spec.ts`](../tests/e2e/adminKeymap.spec.ts); [`tests/unit/appKeymap.test.tsx`](../tests/unit/appKeymap.test.tsx) |
| Server-persisted player action log | PR #42 | [`src/engine/commands.ts`](../src/engine/commands.ts); [`shared/src/save.ts`](../shared/src/save.ts); [`src/platform/saveFormat.ts`](../src/platform/saveFormat.ts); [`tests/unit/playerLog.test.ts`](../tests/unit/playerLog.test.ts); [`tests/unit/saveFormat.test.ts`](../tests/unit/saveFormat.test.ts) |
| Run-end reason and last-10 Play log summary | PR #43 | [`src/engine/runSummary.ts`](../src/engine/runSummary.ts); [`src/components/RunEndSummary.tsx`](../src/components/RunEndSummary.tsx); [`tests/unit/runSummary.test.ts`](../tests/unit/runSummary.test.ts); [`tests/e2e/releaseSmoke.spec.ts`](../tests/e2e/releaseSmoke.spec.ts) |

Separately, current `main` includes the post-I15 time/space/hunger rescale merged in PR #46
([PLAN.md](PLAN.md) v21 and Section 4.7). It replaces the 200-turn day with a calendar clock and
rescaled movement, actions, and hunger; the manual timing and class-XP measurements below must use
those current rules. It is not one of the four post-I15 atoms.

### Limits of automation

- Chromium runs the full e2e suite; Firefox and WebKit run only the focused release smoke. Real
  Safari on macOS/iOS, Windows browsers, pointer-opened dialog focus return, and the production
  deployment drill outside Chromium were manual checks in Item 3; waived by the product owner on
  2026-12-27 and not executed.
- The contrast and frame/redraw audits are Chromium-only and carry the limitations recorded in
  [`ACCESSIBILITY.md`](ACCESSIBILITY.md) and [`PERFORMANCE.md`](PERFORMANCE.md).
- The per-calling critical-path regression in [`tests/unit/criticalPath.test.ts`](../tests/unit/criticalPath.test.ts)
  reaches both endings but grants crafting skills, abilities, and inventory and clears hostiles for
  navigation. It is not a natural new-game-to-ending run.
- Full-act human elapsed time, natural recipe-tier progression, and full-act class-XP are explicitly
  unmeasured by the automated suites; see [`BALANCE.md`](BALANCE.md), [`PLAYTESTS.md`](PLAYTESTS.md),
  and [`PERFORMANCE.md`](PERFORMANCE.md). Section 8.1 targets are tuning goals; the Section 8.2
  content floor is the gate.
- The final clean-CI run at the release SHA and the no-critical-bugs decision were Item 4 checks;
  the product owner waived them on 2026-12-27 and they were not executed. This document records the
  product-owner waiver; it does not claim those manual checks were executed.

## Item 1: Full new-game-to-ending browser run

**Status: WAIVED — waived by the product owner on 2026-12-27; not executed.**

### Setup

- Check out the release candidate SHA, confirm a clean working tree, and record the SHA. Do not run
  from a different commit.
- Start a fresh save service and client from that SHA. Use the README Quick start for a local run
  (`pnpm install --frozen-lockfile`, `pnpm server:dev`, `pnpm dev`, then `http://localhost:5173`), or
  record that the run used the production deployment from Item 3.
- Use a fresh player/slot and a fresh save state. Do not import a save, use a prepared snapshot, edit
  game state, run the critical-path harness, or clear hostiles. Use the New game wizard to enter the
  seed and choose the calling.
- Record the browser/version, OS, viewport (1024×768 or 1440×900), date/time in UTC, seed, calling,
  and ending.
- Play naturally from New game through all four acts to the Resonator, then choose Bind or Seal.
  Capture screenshots of the run-end summary and record any console/network errors. A death is a
  failed attempt, not a pass; record it and retry.
- Evidence to keep: run identity, screenshots of what happened, Why it ended, stats, and the last-10
  Play log list, the ending choice, and any console/network notes.

### What counts as pass

- The run reaches the chosen ending from a new game in the recorded browser and viewport without a
  blocking or critical defect.
- The run-end summary shows what happened, the matching **Why it ended** reason, level, XP, insight,
  kills, turns, day, and the last 10 Play log entries in chronological order with turns (fewer for a
  shorter run; an empty state if none).
- The ending clears the active slot and leaves other slots untouched.
- Evidence identifies the release SHA, seed, calling, ending, browser/version, OS, viewport, and date.
- Record non-blocking findings separately; no critical bug may remain for Item 1 to pass.

### Fill-in sign-off

| Run | Release SHA | Seed | Calling | Ending | Browser / version | OS | Viewport | Date/time (UTC) | Result | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 |  |  |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |  |  |

| Sign-off | Name / role | Date | Decision | Notes |
|---|---|---|---|---|
| Manual validator |  |  |  |  |
| I16 release owner / reviewer |  |  |  |  |

### Limits of automation

[`tests/unit/criticalPath.test.ts`](../tests/unit/criticalPath.test.ts) (with
[`criticalPathHarness.ts`](../tests/unit/criticalPathHarness.ts)) checks every calling and both
endings, but it grants crafting skills, abilities, and inventory and clears hostiles. The browser
release smoke checks load, a seeded new game, keyboard movement, dialogs, save/reload, and a prepared
Act 4 Bind ending in Chromium, Firefox, and WebKit engines. Neither is a natural human full run.

## Item 2: Full-act timing, natural recipe-tier progression, and class-XP measurements

**Status: WAIVED — waived by the product owner on 2026-12-27; not executed.**

The Section 8.1 targets are tuning goals, not the Section 8.2 content-floor gate. Record observed
values honestly; do not tune content or config during the measured run, and do not reclassify a miss
to make a target pass.

### Setup

- Use the release SHA and a natural new-game run. This may reuse the Item 1 run only if it was played
  naturally and the act boundaries and timings were recorded; otherwise run a separate natural full
  run. No harness grants, imported saves, skill/ability/inventory grants, cleared hostiles, or state
  edits.
- Use the current rules in [`PLAN.md`](PLAN.md) Section 4.7 (calendar clock, movement/action time,
  hunger). A natural run with the ADOM defaults is preferred; record any rebinding.
- Record the run identity: release SHA, seed, calling, browser/version, OS, viewport, date/time in
  UTC, and evidence.
- Start a wall-clock timer at the first action after **Start run**. Record the transition into each
  next act and the ending at the run-end summary. Record the in-game calendar day/time at the same
  boundaries as a cross-check.
- At each act boundary, open the **Character** tab and record level, class rank/stage, and the visible
  `classXp / nextClassCost class XP to next stage` value. Open the **Craft** tab and record, per craft
  line, the highest recipe tier shown and the highest tier actually crafted by that boundary. Take
  screenshots of both panels.

### What counts as pass

- At least one complete natural full run recorded all four acts, with start/end wall-clock times for
  each act, level, class rank/stage, class XP shown, and recipe tiers known/crafted for every craft
  line.
- The observed values are compared with the Section 8.1 table (time, level, class rank/stage, and
  recipe tiers expected), with deviations recorded. The targets are tuning goals, not the content
  floor; record each deviation for the release decision.
- No harness, imported save, cheat, or state edit was used. A death, crash, or blocked run is a failed
  attempt, not a pass.
- The run identity and evidence are complete and identify the release SHA, seed, calling, browser,
  viewport, and date.

### Fill-in sign-off

| Run | Release SHA | Seed | Calling | Browser / version | OS | Viewport | Date/time (UTC) | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |

| Run | Act | Wall-clock start | Wall-clock end | Real elapsed (min) | In-game date/time at end | Level | Class rank/stage | Class XP shown | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 |  |  |  |  |  |  |  |  |
| 1 | 2 |  |  |  |  |  |  |  |  |
| 1 | 3 |  |  |  |  |  |  |  |  |
| 1 | 4 |  |  |  |  |  |  |  |  |

| Run | Act | Cooking | Weaponsmithing | Alchemy | Projectile Crafting | Electronics | Enchanting | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | 1 |  |  |  |  |  |  |  |
| 1 | 2 |  |  |  |  |  |  |  |
| 1 | 3 |  |  |  |  |  |  |  |
| 1 | 4 |  |  |  |  |  |  |  |

Write recipe-tier cells as `known/crafted` (for example `2/1`); use `—` when a line is not available.

| Run | Act | Timing vs target | Level vs target | Class vs target | Recipe tiers vs target | Findings / action |
|---|---|---|---|---|---|---|
| 1 | 1 |  |  |  |  |  |
| 1 | 2 |  |  |  |  |  |
| 1 | 3 |  |  |  |  |  |
| 1 | 4 |  |  |  |  |  |

| Sign-off | Name / role | Date | Decision | Notes |
|---|---|---|---|---|
| Manual validator |  |  |  |  |
| I16 release owner / reviewer |  |  |  |  |

### Limits of automation

[`PERFORMANCE.md`](PERFORMANCE.md) records that full-act human elapsed time, natural recipe-tier
progression, and full-act class-XP are not measured. [`BALANCE.md`](BALANCE.md) and
[`PLAYTESTS.md`](PLAYTESTS.md) state the same; their bots are staged encounters, and the critical-path
regression grants progression and clears hostiles. No automated evidence replaces this item.

## Item 3: Manual browser matrix and production deployment drill outside Chromium

**Status: WAIVED — waived by the product owner on 2026-12-27; not executed.**

### Setup

- Build and serve the release SHA as a production HTTPS deployment following
  [`DEPLOYMENT.md`](DEPLOYMENT.md), or use the hosted production deployment for this release. Record
  the URL, release SHA, and whether the deployment is hosted or a local self-signed HTTPS rehearsal.
- Use a fresh player/slot or a dedicated test database. Record browser/version, OS/device, viewport,
  date/time in UTC, and evidence for every row.
- Desktop browser matrix target: real Safari on macOS at 1024×768 and 1440×900, real Safari on iOS on
  a device, and Windows browsers (at minimum Microsoft Edge and Mozilla Firefox) at both release
  viewports. Record the iOS device model, OS version, and viewport; add Windows Chrome or other
  browsers as extra rows if tested.
- Repeat the release-smoke scope that automation cannot settle in real browsers: app load and no
  horizontal overflow, a seeded new game, keyboard movement, Help/Display/Admin keyboard paths, and
  a save/reload round trip. Also open Help, Display, and Admin with a pointer and confirm focus moves
  into the dialog and returns to the opener (the WebKit fallback path). On iOS Safari record which
  checks are not applicable to the device input; still verify load, layout, save/reload, and
  touch/pointer behavior.
- For the production deployment drill outside Chromium, follow the restart/restore drill in
  [`DEPLOYMENT.md`](DEPLOYMENT.md) with a non-Chromium browser. Use `pnpm build:all`, the production
  HTTPS setup, and the documented `pnpm db:backup` / `pnpm db:restore` commands. The automated
  parity test is [`tests/e2e/deploymentDrill.spec.ts`](../tests/e2e/deploymentDrill.spec.ts).

### Production drill steps (outside Chromium)

| Step | Expected result | Result | Evidence |
|---|---|---|---|
| Load the production HTTPS origin and `GET /health` | App and health endpoint answer over HTTPS; no critical console/security error |  |  |
| Create a new player and record the recovery code | Player is created; code is shown and usable |  |  |
| Create a slot, play, save, reload | Slot, seed, and progress survive the reload |  |  |
| Restart the production server | Player, slot, and progress survive the restart |  |  |
| Take an online backup with a new timestamped file | Backup command succeeds and reports the destination |  |  |
| Delete the player, then try the recovery code | Recovery is refused |  |  |
| Try a restore without `--yes` | Refused; no change |  |  |
| Restore with `--yes`, restart, open in a fresh browser | Player, slot, and progress return |  |  |

### What counts as pass

- Every required desktop and iOS browser row is recorded at both release viewports (or the recorded
  iOS device viewport), with no blocking/critical layout, keyboard, focus, save/reload, or console
  failure. Pointer-opened dialog focus return is confirmed where applicable.
- At least one non-Chromium desktop browser completes every production drill step with the expected
  result and attached evidence.
- Any non-critical finding is recorded with its disposition; no critical bug remains.
- A failed or incomplete row is a failed attempt, not a pass.

### Fill-in sign-off

| Target | OS / device | Browser / version | Viewport | Release SHA | Date/time (UTC) | Result | Evidence |
|---|---|---|---|---|---|---|---|
| Safari macOS |  |  | 1024×768 and 1440×900 |  |  |  |  |
| Safari iOS |  |  | device |  |  |  |  |
| Windows Edge |  |  | 1024×768 and 1440×900 |  |  |  |  |
| Windows Firefox |  |  | 1024×768 and 1440×900 |  |  |  |  |
| Production drill outside Chromium |  |  |  |  |  |  |  |

| Sign-off | Name / role | Date | Decision | Notes |
|---|---|---|---|---|
| Manual validator |  |  |  |  |
| I16 release owner / reviewer |  |  |  |  |

### Limits of automation

The automated cross-browser coverage is the focused Firefox/WebKit release smoke, not the full
suite; Chromium keeps the full e2e suite. The contrast and frame/redraw audits run in Chromium only,
and the contrast audit has documented map-overlay and native-chrome limitations. The automated
production HTTPS deployment drill runs in Chromium at both release viewports. Real Safari on
macOS/iOS, Windows browsers, and the production drill outside Chromium therefore require this manual
item.

## Item 4: Final clean-CI and no-critical-bugs sign-off

**Status: WAIVED — waived by the product owner on 2026-12-27; not executed.**

### Setup

- Freeze the release SHA after Items 1–3 and any fixes are complete. Record the SHA, confirm the
  working tree is clean, and identify the CI run for that exact SHA.
- The final CI run must include both jobs in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml):
  the loop-preset tests and the web job (lint, format check, typecheck, unit tests with coverage for
  client/shared/server, and `pnpm test:e2e`, which builds and runs the Playwright suite).
- Review the open bug list. List every open critical/blocker bug; none may remain. Record
  non-critical bugs and their dispositions.
- Confirm Items 1–3 are signed, the [I16 release validation checklist](PLAN.md#i16-release-validation-checklist)
  is current, and the README status is current.
- Final sign-off is a human decision by the release owner/reviewer. Record the decision and the exact
  SHA.

### What counts as pass

- The final CI run on the recorded release SHA is green for both jobs and every required gate,
  including lint, format check, typecheck, coverage, build, and e2e/browser smoke.
- No open critical/blocker bug remains. Non-critical findings are recorded and dispositioned.
- Items 1–3 are signed; all four items in this document and the PLAN I16 checklist are signed.
- No commit or config change has landed after the CI run. If one did, rerun the affected manual items
  and the final CI on the new SHA.
- The release owner/reviewer signs the decision. This sign-off records validation evidence only; it
  does not by itself change the plan status.

### Fill-in sign-off

| Required gate | Result | Evidence |
|---|---|---|
| Loop-preset tests |  |  |
| Lint |  |  |
| Format check |  |  |
| Typecheck |  |  |
| Unit/server tests with coverage |  |  |
| Build |  |  |
| Browser e2e/release smoke |  |  |
| Open critical/blocker bugs |  |  |

| Field | Entry |
|---|---|
| Release SHA |  |
| CI run URL and run ID |  |
| CI result / date (UTC) |  |
| Items 1–3 signed |  |
| PLAN I16 checklist and README current |  |
| Non-critical bugs and dispositions |  |
| Final sign-off name / role |  |
| Final sign-off date (UTC) |  |
| Decision (PASS / FAIL / BLOCKED) |  |

### Limits of automation

CI proves its configured automated gates; it does not prove the human full run, real-browser
behavior, full-act timing/recipe/class-XP measurements, or the absence of an unreported critical bug.
A clean CI run is necessary but not sufficient for this item. The final SHA link and human decision
are required.
