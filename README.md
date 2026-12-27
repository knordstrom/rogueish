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

Requires Node 22.13+ and pnpm 10. This is a pnpm workspace: the client is at the repository root,
with `server/` and `shared/` as workspace packages.

| Command | What it does |
|---|---|
| `pnpm install` | Install the workspace dependencies |
| `pnpm dev` | Serve the client shell at <http://localhost:5173> |
| `pnpm server:dev` | Run the save service at <http://127.0.0.1:3000>; the client proxies `/v1` to it |
| `pnpm lint` / `pnpm format:check` | ESLint and Prettier checks |
| `pnpm typecheck` | TypeScript checks for the client and both workspace packages |
| `pnpm test` | Unit tests for the client, shared package, and save service |
| `pnpm test:coverage` | Unit tests with the branch-coverage gate (above 85%) |
| `pnpm build:all` | Build the shared package, client, and server |
| `pnpm test:e2e` | Build, start the client and save service, then run the browser smokes at 1024×768 and 1440×900 |

The browser tests need Chromium once: `pnpm exec playwright install chromium`.

For the full game, run `pnpm server:dev` and `pnpm dev` in two terminals. The save service listens on
port 3000 and Vite proxies `/v1` to it, so the browser keeps one origin and its session cookie. Run
without the server and the client will report the save service as unreachable instead of silently
falling back to an unowned local run. The browser smokes start both processes automatically.

In the current shell, **New game** creates a server-backed slot and starts a seeded run in Millbrook,
in the home's backyard. Move with the arrow keys, WASD, vi keys, or the numpad. The **Overmap** button
lists the discovered town, home, house, and cave-level sites. The backyard ring begins dormant:
search the home for grandmother's notes, then step into the ring to wake it, complete **The Ring in
the Yard**, and begin **First Crossing** in the Under. Caves contain depth-appropriate monsters that
wander, chase, attack, and flee; moving into one is a melee attack, and **T** throws the best carried
thrown item at the nearest visible hostile. The sidebar shows HP, level, XP, insight, day, kills,
coins, and the rest prompt. Press **R** at a bed or campfire to restore HP and advance the day; a rest
is refused next to hostiles and cannot be repeated until a meaningful action. The **Pack** tab shows
equipment, carried items, anything underfoot, and Throw actions; press **G** or use the Pack tab to
pick items up. The **Log** tab records combat, XP, rest, and travel events. Death ends the run, shows
a summary, and clears the active slot while leaving the player's other slots untouched. The
**Character** panel shows the calling, class rank and stage, class XP to the next stage, insight, all
fifteen skills with their levels and tree buttons, all eleven abilities and their uncapped values,
practice progress, training hints, and the derived stats used by play. Skill levels, skill-tree
picks, class stages and ranks, insight, and specialization choices survive saves.

The message bar under the map names the surface you are standing on, the town or cave area and any
special site, and the stacks, counts, and qualities underfoot. The **Legend** button toggles a live
key for the glyphs, colors, labels, and counts currently on screen, including the player, people,
creatures, items, remembered terrain, and quest markers. The **Actions** button at the bottom-right
opens the context-aware action list and lets you take those actions directly; the list stays live as
you move, and movement and pack hints stay in that panel.

Press **E** to talk to a neighbouring townsperson, interact with a Study object, mirror, Reflect
site, heavy furniture, forceable door, or climbable obstacle; **Z** toggles sneaking. Hold **Shift**
while moving to sprint, which spends the next movement action; walking into a fence, ledge, or
rubble attempts a Climb/Vault. Abilities train automatically with challenge-scaled practice: attacks
and throws train Dexterity, dodging and stealth train Agility, chases and sprints train Speed,
lifting and over-capacity carrying train Strength, taking hits and eating train Healthiness, Study
trains Intelligence, Reflect and exploration train Wisdom, bold or critical checks train Luck,
talking and trading train Charisma, grooming at a mirror trains Looks, and performing on a starter
instrument for a visible audience trains Musicality. Resting never resets practice. Ability
baselines, practice curves, check modifiers, derived-stat coefficients and soft caps, challenge
ratings, encumbrance, character-level thresholds, kill XP, quest XP, social practice, combat
constants, and the day length live in `config/advancement.json`.

The **Journal** tab lists active and completed quests with objective progress, hints, a **Track**
control, and a tracked marker; quest givers and turn-ins carry a `!` or `?` marker on the map. Town
NPCs and the first-cave scout offer dialogue and side quests, and the town shop buys and sells items,
restocks daily, and serves healing meals. Quest rewards pay XP, coins, and items exactly once. The
four social and field callings (Street Musician, Scholar, Athlete, Scrounger) and the Hearth Cook and
Garage Smith have working Adept specialization signatures for their named skill checks.

The **Craft** tab lists known recipes with inputs, output, exact station, and check; craft near a
kitchen, campfire, garage, forge, alchemy bench, cave lab, fletching bench, workbench, powered
workbench, enchanting bench, or ley site. All six craft lines have recipes across five tiers, with
recipe-tier-2 finale parts for each line. Tier-1 recipes work from starting knowledge and can use the
matching portable kit; tier-2 and above recipes need their station and unlock from either branch of
the matching tree tier. Good margins make fine and masterwork items, failures spend the ingredients,
alchemy failures produce sludge, and a critical failure is a mishap that costs health. Crafting trains
its skill and abilities and offers waiting tree picks. The Hearth Cook, Garage Smith, Hobby Alchemist,
Basement Fletcher, Tinkerer, and Curio Keeper start with ingredients and the matching portable kit.

Alchemy brews healing, buff, resistance, and utility tonics: drinking a tonic heals, grants the
well-fed check bonus, reduces incoming damage while warded, or restores satiety. Projectile Crafting
makes bows, crossbows, slings, and matching ammunition, including broadhead arrows. Pack equipment
includes ranged weapons; the Actions panel lists each visible target, and **F** fires the equipped
weapon at the nearest visible hostile, consumes one matching ammo, and trains Ranged. Ammo types are
arrows for bows, bolts for crossbows, and stones for slings.

Completing both Emberfall food and forge quests opens **The Failing Current**; telling the Millbrook
neighbor and the cave scout begins Act 3. Holding the line then needs an electronics device and an
enchanting ward; completing it reveals the Hollow Warden's connection to the Resonator and begins
Act 4.

Electronics builds signal lanterns that widen the visible FOV, power cells, sensor and shock-weapon
parts, and field repair kits at powered workbenches, including the Emberfall settlement. Enchanting
makes rune shards, charms, wands, wards, and trailing bags at enchanting benches or cave ley sites.
Charm and wand charges are stored per item; invoking spends a charge, applies the item's effect, and
can backlash. A field repair kit restores spent charges. Tinkerer and Curio Keeper have working
specialization signatures for Electronics and Enchanting checks.

Satiety is shown in the status panel along with HP. Each turn burns satiety; hungry stops natural
healing, famished slows movement, and starving deals damage over time. Meals and rations restore
satiety and health (quality matters); a cooked meal also grants a well-fed check bonus for a while,
while eating raw cave food carries a risk. The status bar shows the current stage, exact value, and
the well-fed effect. Resting still
restores HP and advances the day, but also burns satiety and cannot restore HP while starving.
Kitchens, campfires, garages, and forges are world stations in both worlds; herb patches and ore
veins are daily resource nodes, with mining training Strength and foraging training Survival. The
second act opens at Emberfall, whose arrival starts the settlement's food and forge quests.

**Games** lists the player's slots with each character's calling, class rank and stage, level, act,
seed, and last-played time, and provides park, play, delete, import, and recovery-code controls.
**Save now** confirms the current snapshot or pauses if the service cannot answer; failed saves pause
input until the lease and save are confirmed. The save service keeps the server-confirmed snapshot and
a separate unconfirmed local tail, so a refresh loads only the confirmed state and offers an
interrupted tail as a new slot. **Abandon** deletes the current server slot conditionally on the
active lease and revision. I5, I6, I7, I8, I9, I10, and I11 snapshots are read by the service and
migrated by the client to the current I12 schema when loaded.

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

The engineering team, process, and development plan are in place. **I0 — Foundation** through **I8.5 —
Full-color map** are delivered: the workspace and responsive shell; the seeded engine, portal
loop, Millbrook, the Under's cave network, and the discovered overmap; items, pack, equipment, and
light; the SQLite-backed save service with hashed player recovery codes, sessions, isolated slots,
revisions, leases and fencing, idempotent mutations, quotas, atomic switch/delete, server-confirmed
and unconfirmed local snapshots, pause/reconnect, Save now, the Games screen, and import of the I4
local save; monsters, AI, combat, HP, kill XP, character levels and insight, the day clock, beds and
campfires, the combat log, and the run-end summary that clears only the active slot; then eleven
uncapped abilities with challenge-scaled practice, Study, Reflect, Lift, Force, Sneak, Sprint,
Climb/Vault, encumbrance, ability checks and derived stats, and the character sheet; then the
new-game wizard, ten callings, fifteen skills with five-tier trees, insight picks, five-rank and
five-stage class progression with favored-ability/skill XP, and the Adept specialization choice;
then a full-color map palette for every terrain, item, person, and creature, with readable brown
person tones and species-specific creature colors. The next step is
**I9 — Quests, dialogue, and the social and field callings** in [`docs/PLAN.md`](docs/PLAN.md).
