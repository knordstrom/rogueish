# rogueish

A rich roguelike game with server-backed saves and multiple game slots, developed by a
loop-engineering team.

**How to play:** see the [Game instructions](docs/INSTRUCTIONS.md) for controls, character creation,
combat, crafting, quests, and saves.

## Contents

| Path | What it is |
|---|---|
| [`docs/INSTRUCTIONS.md`](docs/INSTRUCTIONS.md) | The player's guide: starting a run, the screen and controls, character progression, combat and hunger, equipment, crafting, quests, and saves. |
| [`docs/PLAN.md`](docs/PLAN.md) | The development plan: the game design, server-backed saves and game slots, the engineering architecture, the quality gates, and the layer-by-layer iteration roadmap. |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Production server security settings: session cookies, trusted origins, rate limits, security headers, and proxy trust assumptions. |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Self-hosted production deployment: one-origin client and API serving, HTTPS, database backup and restore, and the restart/restore drill. |
| [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) | The UI contrast audit: scope, computed-style method, thresholds, results, fixes, and the limits of the automated checks. |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) | Automated performance budgets: CI ceilings, local measurements, methodology, limitations, and the targets that remain unmeasured. |
| [`docs/RELEASE_VALIDATION.md`](docs/RELEASE_VALIDATION.md) | Manual I16 release-validation procedure and waiver record: automated evidence, limits of automation, and fill-in sign-off tables for the four manual checks waived by the product owner. |
| [`AGENTS.md`](AGENTS.md) | The standing instructions for all work, which take precedence over conflicting process prose: documentation as code, test-driven bug fixes, tests for "should" and "must" conditions, atomic pull requests, every request implying a pull request and merge, isolation of work in its own pull request, domain specialists, automatic plan continuation, and merge authority. |
| [`loop-preset/`](loop-preset/README.md) | The engineering team and process as a DeepSeek Harness bundle: seven Claude-style agent files (lead, planner, database, backend, frontend, committer, reviewer) plus the loader that imports them as agent presets. |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Runs the loop-preset tests and the workspace checks (lint, format, typecheck, coverage, build, browser smoke) on every pull request. |

## Quick start

Requires Node 22.13+ and pnpm 10. This is a pnpm workspace: the client is at the repository root,
with `server/` and `shared/` as workspace packages.

```bash
pnpm install
pnpm server:dev   # terminal 1: save service at http://127.0.0.1:3000
pnpm dev          # terminal 2: client at http://localhost:5173
```

Open <http://localhost:5173> and choose **New game**. Vite proxies `/v1` to the save service, so the
browser keeps one origin and its session cookie. Run without the save service and the client reports
it as unreachable instead of silently falling back to an unowned local run. The browser smokes start
both processes automatically.

For controls, character creation, and every game system, see the
[Game instructions](docs/INSTRUCTIONS.md).

## Development

| Command | What it does |
|---|---|
| `pnpm install` | Install the workspace dependencies |
| `pnpm dev` | Serve the client shell at <http://localhost:5173> |
| `pnpm server:dev` | Run the save service at <http://127.0.0.1:3000>; the client proxies `/v1` to it |
| `pnpm server:start` | Serve the built client and save API from one origin after `pnpm build:all` |
| `pnpm db:backup` / `pnpm db:restore` | Online SQLite backup and explicitly confirmed restore |
| `pnpm cert:dev` | Generate an ignored self-signed local certificate pair for HTTPS drills |
| `pnpm drill:restore` | Run the production restart/restore drill after `pnpm build:all` |
| `pnpm lint` / `pnpm format:check` | ESLint and Prettier checks |
| `pnpm typecheck` | TypeScript checks for the client and both workspace packages |
| `pnpm test` | Unit tests for the client, shared package, and save service |
| `pnpm test:coverage` | Unit tests with the branch-coverage gate (above 85%) |
| `pnpm build:all` | Build the shared package, client, and server |
| `pnpm test:e2e` | Build, run the full Chromium browser suite and the Firefox/WebKit release smoke at 1024×768 and 1440×900, and run the production one-origin deployment drill |

The browser tests need Chromium, Firefox, and WebKit once:
`pnpm exec playwright install chromium firefox webkit`. Chromium runs the full e2e suite; Firefox
and WebKit run `tests/e2e/releaseSmoke.spec.ts` at both release viewports.

## Production

`pnpm build:all` produces the client in `dist/` and the server in `server/dist/`. The server can
serve both from one origin. Production deployments must enable the server's security mode and use
HTTPS:

```bash
pnpm build:all
ROGUEISH_PRODUCTION=true \
ROGUEISH_PUBLIC_ORIGIN=https://game.example \
ROGUEISH_TLS_CERT=/etc/rogueish/tls/fullchain.pem \
ROGUEISH_TLS_KEY=/etc/rogueish/tls/privkey.pem \
ROGUEISH_DB_PATH=/var/lib/rogueish/rogueish.sqlite \
HOST=0.0.0.0 PORT=3000 \
pnpm server:start
```

The server serves the static client with SPA fallback and keeps `/v1` and `/health` as API routes.
`ROGUEISH_PRODUCTION=true` requires trusted HTTPS origins; it makes cookies `Secure`, enables HSTS,
and rejects mutating requests without a matching `Origin`. Set `ROGUEISH_TRUST_PROXY` only for the
exact proxy addresses in front of the process; production rejects `true`. Startup fails closed for
ambiguous deployments: TLS without production mode, a non-loopback listener without production mode,
and production without TLS unless a loopback listener names a trusted TLS proxy. See
[`docs/SECURITY.md`](docs/SECURITY.md) for those settings.

Local HTTPS checks can generate an ignored self-signed pair with `pnpm cert:dev`. Back up a running
database with `pnpm db:backup --out <file>`; restore it only after the server has stopped with
`pnpm db:restore --backup <file> --yes`. `pnpm drill:restore` proves the restart and restore path end
to end, including an HTTPS pass when certificate variables are supplied. See
[Self-hosted deployment](docs/DEPLOYMENT.md) for the environment variables, systemd example,
backup/restore safety rules, and limits.

Local development uses the non-production security defaults: plain HTTP, no `Secure` session cookie
or HSTS, and a missing `Origin` allowed for non-browser test clients. Production mode requires an
explicit `ROGUEISH_PRODUCTION=true` and trusted HTTPS origins; see
[`docs/SECURITY.md`](docs/SECURITY.md) for every environment variable and the reverse-proxy trust
assumptions.

## Engineering team

The team is defined in [`loop-preset/agents/`](loop-preset/agents/) and wired together by
[`loop-preset/team.json`](loop-preset/team.json). Each role is its own preset, so the lead can start a
teammate with `agent_preset` and pass only the task-specific context.

| Preset | What it is |
|---|---|
| **Loop engineering** | The Lead. Plans, delegates to the layer owners, verifies, commits nothing itself, merges after reviewer approval once checks are green and no review comment requires human input, and continues to the next atom automatically. |
| **Loop planner** | Read-only investigator. Returns numbered atoms, each with files, tests, and one commit subject per layer slice. |
| **Loop database developer** | Owns schema, migrations, queries and data integrity; never edits the UI. |
| **Loop backend developer** | Owns routes, services, domain rules and integrations; never edits templates or the schema. |
| **Loop frontend developer** | Owns templates, styles, client behaviour and accessibility; never queries the database. |
| **Loop committer** | Applies the atomicity tests, runs the slice's tests, creates one commit per layer slice; never pushes or merges. |
| **Loop reviewer** | Judges each layer commit and the merge request for intent, message match, greenness, series revert; never fixes them. Approval authorizes the merge once checks are green and no review comment requires human input. |

## Process

```
plan -> code -> commit -> review -> merge -> next atom
```

- **One round, one atom.** The Lead plans, delegates in layer order (database, then backend, then
  frontend), and carries the atom through review to merge. A round never accumulates several atoms.
- **Commit is one layer slice of an atom.** It has a single intent, is green at its point in the
  series, reverts cleanly, and its message matches the diff.
- **Quality gates.** Branch coverage must stay above 85% (85.0% fails), and every behaviour ships with
  at least one edge-case or boundary test alongside the happy path. Bug fixes are test-first: add or
  update the test that reproduces the bug, confirm it fails for the expected reason, then fix the
  code; the test and fix ship together in the same pull request. Any condition stated with "should"
  or "must" gets a test that asserts it.
- **Documentation is code.** Documentation changes follow the same review, pull request, and merge
  rules as any other change.
- **Branches and merge requests.** `main` is never written directly. Each atom lives on
  `feat/<atom-slug>`, reaches `main` only through a reviewed pull request, and the reviewer's
  approval authorizes the merge once checks are green and no review comment requires human input.
- **Every request is a pull request.** A request implies the feature branch, pull request, review,
  and merge process even when the prompt does not mention it; do not stop at a local edit or commit.
- **Isolate work in its own pull request.** Each request starts a new feature branch and a new pull
  request, even when an existing pull request touches the same files; never add the new work to an
  existing pull request.
- **Continue automatically.** Once the reviewer approves and the pull request merges, the next atom
  or iteration starts without a human gate. Stop only for an open question about fundamental design
  or a review comment that requires human input.

The full specification, including the atomicity tests and layer ownership rules, is in
[`loop-preset/README.md`](loop-preset/README.md).

## Activate the team

Open a session with the **Loop engineering** preset and point it at this repository. To wire the
profile to this repository's copy of the bundle, add it to the profile's `package.json` and reload:

```json
{
  "dependencies": {
    "@local/dsh-loop-preset": "link:/absolute/path/to/rogueish/loop-preset"
  }
}
```

Then add `"@local/dsh-loop-preset"` to the profile's existing `dsh.profile.bundles` list and reload the
profile. The agent files are read when the bundle activates, so an agent change takes a reload.

Run the loader's checks directly with:

```bash
node --test loop-preset/test/*.test.mjs
```

## Status

**I0 — Foundation** through **I16 — Accessibility, polish, release** are delivered. The product
owner waived I16's remaining manual release-validation checks on 2026-12-27; those checks were not
executed. The post-I15 time, space, and hunger rescale is also in `main`, and further development
continues. See the [I16 release validation checklist](docs/PLAN.md#i16-release-validation-checklist)
and [manual release-validation record](docs/RELEASE_VALIDATION.md); automated Section 6.7 performance
budgets and recorded local measurements are in [PERFORMANCE.md](docs/PERFORMANCE.md).
