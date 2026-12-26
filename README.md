# rogueish

A rich roguelike game with server-backed saves and multiple game slots, developed by a gated
loop-engineering team.

## Contents

| Path | What it is |
|---|---|
| [`docs/PLAN.md`](docs/PLAN.md) | The development plan: the game design, server-backed saves and game slots, the engineering architecture, the quality gates, and the layer-by-layer iteration roadmap. |
| [`loop-preset/`](loop-preset/README.md) | The engineering team and process as a DeepSeek Harness bundle: seven Claude-style agent files (lead, planner, database, backend, frontend, committer, reviewer) plus the loader that imports them as agent presets. |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Runs the loop-preset tests and the workspace checks (lint, format, typecheck, coverage, build, browser smoke) on every pull request. |

## Development

Requires Node 22.12+ and pnpm 10. This is a pnpm workspace: the client is at the repository root,
with `server/` and `shared/` as workspace packages.

| Command | What it does |
|---|---|
| `pnpm install` | Install the workspace dependencies |
| `pnpm dev` | Serve the client shell at <http://localhost:5173> |
| `pnpm server:dev` | Run the server scaffold at <http://127.0.0.1:3000/health> |
| `pnpm lint` / `pnpm format:check` | ESLint and Prettier checks |
| `pnpm typecheck` | TypeScript checks for the client and both workspace packages |
| `pnpm test` | Unit tests for the client, shared package, and server scaffold |
| `pnpm test:coverage` | Unit tests with the branch-coverage gate (above 85%) |
| `pnpm build:all` | Build the shared package, client, and server |
| `pnpm test:e2e` | Build, then run the browser smoke tests at 1024×768 and 1440×900 |

The browser tests need Chromium once: `pnpm exec playwright install chromium`.

In the current shell, **New game** starts a seeded run in Millbrook, in the home's backyard. Move
with the arrow keys, WASD, vi keys, or the numpad. The **Overmap** button lists the discovered town,
home, house, and cave-level sites, and the backyard portal leads into the Under and back. The **Pack**
tab shows equipment, carried items, and anything underfoot; press **G** or use the Pack tab to pick
items up. Runs autosave to a local IndexedDB cache, and **Abandon** clears that cache.

## Engineering team

The team is defined in [`loop-preset/agents/`](loop-preset/agents/) and wired together by
[`loop-preset/team.json`](loop-preset/team.json). Each role is its own preset, so the lead can start a
teammate with `agent_preset` and pass only the task-specific context.

| Preset | What it is |
|---|---|
| **Loop engineering** | The Lead. Plans, delegates to the layer owners, verifies, commits nothing itself, and stops after every review verdict. |
| **Loop planner** | Read-only investigator. Returns numbered atoms, each with files, tests, and one commit subject per layer slice. |
| **Loop database developer** | Owns schema, migrations, queries and data integrity; never edits the UI. |
| **Loop backend developer** | Owns routes, services, domain rules and integrations; never edits templates or the schema. |
| **Loop frontend developer** | Owns templates, styles, client behaviour and accessibility; never queries the database. |
| **Loop committer** | Applies the atomicity tests, runs the slice's tests, creates one commit per layer slice; never pushes. |
| **Loop reviewer** | Judges each layer commit and the merge request for intent, message match, greenness, series revert; never fixes them. |

## Process

```
plan -> code -> commit -> review -> gate (you approve) -> next round
```

- **One round, one atom.** The Lead plans, delegates in layer order (database, then backend, then
  frontend), and the round ends at the gate. Nothing starts again until you approve.
- **Commit is one layer slice of an atom.** It has a single intent, is green at its point in the
  series, reverts cleanly, and its message matches the diff.
- **Quality gates.** Branch coverage must stay above 85% (85.0% fails), and every behaviour ships with
  at least one edge-case or boundary test alongside the happy path.
- **Branches and merge requests.** `main` is never written directly. Each atom lives on
  `feat/<atom-slug>`, reaches `main` only through a reviewed pull request, and merging waits for the
  human's go-ahead.
- **Stop at every verdict.** The loop never iterates by itself; the reviewer's verdict and the round
  report are where a round ends.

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

The engineering team, process, and development plan are in place. **I0 — Foundation** through **I4 —
Pack and provisions** are delivered: the workspace and responsive shell; the seeded engine, portal
loop, Millbrook, the Under's cave network, and the discovered overmap; then items with tags, weight,
stacks, and quality; pack and equipment slots; pickup, drop, use, and light-changing FOV; deterministic
loot placement; and a versioned, migratable local IndexedDB save cache with autosave and an explicit
Abandon action. The next step is **I5 — The save service** in [`docs/PLAN.md`](docs/PLAN.md).
