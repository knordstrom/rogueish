# Development plan

**Working title:** The Backyard Below
**Status:** v1, 2026-12-24
**Scope:** first release of `rogueish`, a browser roguelike

This is the plan we build against. It starts with the smallest playable slice and layers complexity in
the order the game needs it. Each iteration leaves `main` playable. The plan is a living document:
changing it is a reviewed change, like any other.

## 1. What we are building

`rogueish` is a turn-based, grid-based, procedurally generated roguelike that runs in the browser. The
player moves between a modern small town and a vast cave world reached through a portal in their
backyard. Every run is a new world, every run tells a story across the two worlds, and every action
teaches the character something.

### 1.1 The brief, mapped

| Requirement | How the game answers it | Arrives |
|---|---|---|
| Runs in the browser | Static client-side app; no backend, accounts, or runtime network | I0 |
| Wide screen, at least 1024 px | Layout is designed and tested at 1024×768 and 1440×900; map plus a visible sidebar at the minimum width | I0, checked every iteration |
| Procedurally generated open world, every game unique | One run seed builds a world graph: a generated town and an interconnected cave network, freely traversable and persistent, with generated interiors, loot, monsters, NPCs, and quest sites | I1, I2, I3 |
| Story across two worlds | Real-world town (streets, houses, yards, largely outdoors) and fantasy cave world, joined by a backyard portal; four-act story with two endings | I1, I2, I8–I12 |
| Quests rewarding experience and items | Data-driven quest system; every quest pays XP and at least one item | I8, main chain through I12, side content through I13 |
| Rich class system and six crafting skills | Ten callings with action-earned ranks and two specializations each; six crafting skill trees: cooking, potions, electronics, magic items, melee weapons, projectile weapons | I7, I9–I11 |
| Nine abilities on a 1–20 scale | Strength, Dexterity, Healthiness, Musicality, Intelligence, Wisdom, Luck, Charisma, Looks | I6 |
| Advancement from actions | Abilities and class ranks grow only from what the character does; skills level automatically from practice, with a player-chosen node from a progressive tree | I6, I7, I9 |
| Cooking trains Cooking and offers a tree choice | Cooking actions train the skill and its abilities; the level-up is automatic and the tree pick is the player's | I9 |
| Lifting heavy things makes you stronger | Lifting, carrying over capacity, and other Strength challenges train Strength | I6 |

### 1.2 Pillars

1. **Two worlds, one character, one story.** Both worlds are places to explore, not menus. Each has
   resources and knowledge the other lacks, so the player keeps crossing the gate.
2. **Actions are the character sheet.** Abilities and class ranks come from what you do. Skill
   level-ups happen automatically from practice; the player chooses which branch of the progressive
   tree to take.
3. **A new world every run.** The story skeleton is authored; the town, caves, interiors, people,
   loot, monsters, materials, quest sites, and side quests are generated from the run seed.
4. **Legible rules and a readable screen.** The player can inspect probabilities, training progress,
   recipe requirements, and quest state. A 1024-pixel screen is a supported first-class layout.
5. **Small slices, each playable.** Every iteration adds one complete layer to the core loop and ends
   with something a player can run.

### 1.3 Working assumptions

- Desktop browser, single player, English, keyboard and mouse. Target 1280×800 and up; 1024×768 is the
  supported minimum. Touch/mobile is not a v1 target.
- A static client-side application. No server, accounts, multiplayer, telemetry, or network access at
  runtime.
- Turn-based on a grid. Glyphs/ASCII first; a tileset is not required for v1.
- Permadeath: one active run, saved automatically so a browser refresh does not lose it; death ends
  the run and clears the save. No meta-progression in v1.
- The story skeleton and its major characters are authored. Their locations, the world around them,
  and the quest dressing are generated.
- Names for the game, story, and characters are working names until I7/I8 and can change without
  changing the systems.

### 1.4 The core loop

```
explore an area -> notice an opportunity or threat -> act (fight, talk, gather, cook, craft, solve)
  -> consequences (items, XP, training, class progress, world change)
  -> spend insight or choose a tree node -> go deeper or go home
  -> return with what the other world needs
```

Every action is a turn, and every turn costs time in a dangerous place. Training, XP, and quest
progress all come from the loop; nothing is granted for idling. The loop repeats inside one area (a
cave floor, a town block) and across the world (a whole run). The story gives the loop direction; the
generated world gives it new places and problems.

## 2. The world

### 2.1 A world graph

A run is a seed and a graph of areas. Areas are nodes (the town, a house interior, a cave level, a
special site); edges are physical transitions (doors, streets, the portal, stairs, shafts). The graph
is generated from the run seed, traversed freely, and persisted. There is no fixed chapter order
inside the world: story quests gate specific transitions, but the rest is open to explore and revisit.

### 2.2 Generation and uniqueness

- One run seed. Each area gets a derived seed from the run seed and its coordinates, so an area is
  identical every time it is revisited and different in every run.
- **Real world (I2):** a small town generated as a road network with blocks and lots, house
  footprints, enterable houses with generated room plans, yards, fences, trees,
  street furniture, the player's home, and its backyard with the portal. Generators guarantee every
  lot is reachable from a street and every house has a working door and exit.
- **Fantasy world (I3):** a graph of cave levels in the NetHack tradition: rooms and corridors,
  stairs and some one-way shafts, branches, and special sites (settlement, shrine, lake, nest). Depth
  bands vary terrain, monsters, loot, and materials. Generators guarantee connectivity and that every
  required site on the critical path is reachable.
- **Uniqueness:** layout, interior plans, loot, monster placement, NPC identities and placement,
  material availability, quest givers, quest sites, and side quests vary by seed. The authored story
  beats are fixed.
- **Guarantees:** generation validates its output and retries with a derived seed when an invariant
  fails (bounded retries, then a deterministic fallback). Critical quest sites are placed by
  constrained generators, not left to chance. The finale's six required parts are validated per seed:
  each part's recipe, ingredients, station, and skill tier must be reachable before Act 4. Resource
  nodes and vendors renew so a run cannot become unwinnable. Every seed also guarantees reachable
  Study objects (desks, books, notes) and Reflect sites (quiet spots) in both worlds.

### 2.3 The two worlds

- **The real world** is a modern town: streets, houses with enterable interiors, yards, garages,
  kitchens, sheds, and a backyard. It is largely outdoors. It is the source of mundane tools, scrap,
  electronics, cookware, food, and social problems. It is safer than the caves, but not safe forever:
  as the story advances, the failing Current starts showing up as outages, floods, and worse.
- **The fantasy world** is "the Under": a cave world of levels, settlements, shrines, and deeper
  dangers, reached through the portal in the backyard. It is the source of reagents, ores, monster
  parts, magical knowledge, and the story's deepest questions.
- The portal is the main connection. The ring is dormant until the Act 1 quest sequence brings it
  online; after that, crossing is a normal movement transition and the player is expected to commute
  for materials, stations, and quests. Early iterations leave the portal open for development; I8
  puts the story gate in place.

## 3. The story

**Working title: The Backyard Below.** The protagonist inherits their grandmother's house in the town
of Millbrook. After a storm, a ring of unfamiliar metal surfaces in the backyard. It is one of her
works: a gate to the Under, a cave world whose people remember her as the Lamplighter. The Current
that lights both worlds is failing. Lights flicker in town, lanterns die below, and the Hollow Warden
— her old partner, who tried to hold the Current for himself — is drawing it in. To mend or end the
link, the protagonist needs what each world has: scrap, tools, and cookware from home; ores, reagents,
and knowledge from below.

| Act | Lands in | What happens |
|---|---|---|
| **1. The Ring in the Yard** | I8 | The storm, the ring, the grandmother's notes, the first crossing. The tutorial arc for exploring, items, combat, training, and quests. |
| **2. The Lanternless Deep** | I9–I10 | The cave settlement of Emberfall, the dying Hearth Lantern, and the first cave quests. The player proves the two worlds can help each other and learns the Current is being drawn away. |
| **3. Echoes** | I10–I11 | The same failure appears in both worlds: outages at home, floods below. The player rebuilds, wards, brews, arms, feeds, and scouts for both sides, and learns who the Hollow Warden was. |
| **4. The Unmaking** | I12 | The descent to the Resonator. Each of the six crafts contributes a required part to the finale. The player confronts the Hollow Warden and chooses an ending. |

**Endings.** v1 ships two: **Bind** (repair the Resonator and keep the worlds linked, sharing the
Current) and **Seal** (sever the gate to save both sides at a cost). The choice is the player's;
epilogues vary with which people and settlements the player helped. A third ending ("Cross") is a
stretch goal, not a v1 commitment. Both v1 endings require the all-craft finale, so the story cannot
be finished by a single specialization.

**Delivery.** The story is told through quests, dialogue, the journal, and the world: objects, notes,
places, and changes in generation as acts progress. There are no cutscenes. A run start is a new
world and a new chance at the story; death ends that run's story.

## 4. The character

### 4.1 Abilities

Nine abilities, each from 1 to 20. A calling sets starting values (roughly 8–14); there is no manual
point pool afterwards. Growth is automatic when an ability's practice threshold is reached. Temporary
modifiers from items and effects exist; the base value stays in 1–20.

| Ability | What it drives | How it grows | First wired |
|---|---|---|---|
| **Strength** | Carrying capacity, melee damage, lifting, forcing, mining | Carrying over capacity, lifting heavy objects, heavy melee, mining | I6 |
| **Dexterity** | Attack accuracy, evasion, fine craft quality, stealth | Landing attacks, dodging, fine crafting, tinkering, sneaking | I6 |
| **Healthiness** | Hit points, recovery, resistance to poison and illness | Enduring and recovering from harm, meals, long expeditions without rest | I6 |
| **Musicality** | Songs and performance potency and options | Meaningful performances: audiences, calming creatures, song-locks | I8 |
| **Intelligence** | Recipe knowledge, electronics and enchantment work, mechanisms | Studying, identifying, tinkering, enchantment, solving mechanisms | I6 |
| **Wisdom** | Perception, willpower, alchemy and enchantment safety, survival | Exploring, resisting effects, brewing, reflecting at quiet sites | I6 |
| **Luck** | Loot quality, critical results, avoiding mishaps | Calculated risks that pay off: narrow escapes, critical successes, voluntarily taking a long shot | I6 |
| **Charisma** | Dialogue outcomes, prices, quest options, leading | Bargaining, persuading, resolving disputes, leading | I8 |
| **Looks** | First impressions, prices, performance and social outcomes | Grooming and attire, social occasions, performances | I8 |

"First wired" is the iteration when an ability first gets a training action; later systems add more
ways to train it (for example, mining joins Strength in I9).

**Early training actions.** I6 adds a Study action (desks, books, notes), a Reflect action (quiet
sites), a Lift/Force action (heavy objects and doors), and the carrying rules, so every ability whose
action exists by then is trainable. Performance, dialogue, and grooming arrive with the instruments,
NPCs, and objects added in I8; crafting actions train their governed abilities as the lines arrive in
I9–I11.

**Training rules.** Only meaningful actions train: the action must pose a real challenge relative to
the current ability or skill. Practice scales with challenge and never resets on rest; resting cannot
farm training. Repeating an action that is already easy for the character gives less and eventually
nothing, and trivial actions give nothing. To grow, the character needs harder or heavier challenges.
Training progress is visible on the character sheet, along with the kinds of actions that train it.
"Lift heavy things and you get stronger" is a literal system rule.

**Carrying and lifting.** Carry capacity is derived from Strength; staying within it has no penalty.
Over capacity, movement and evasion suffer, and qualifying turns train Strength. A Lift action tries
heavy objects (furniture, boulders, laden crates) with a Strength check; forcing doors, heavy tool
use, and mining share the same rule. Heavy objects and forceable doors are placed by the generators;
mining nodes arrive with the material system in I9. An object or action that is trivial relative to
the current Strength gives no practice.

**Checks.** Ability checks are roll-under d20 against the ability, with skill, item, and situational
modifiers; the margin sets the degree of success. Difficulty is applied as a modifier. The formulas
are settled in I6 and documented in-game.

### 4.2 Skills and skill trees

Fifteen skills. Each is trained by its actions and levels automatically from practice.

- **Crafting (six, first-class):** Cooking, Alchemy (potions), Electronics, Enchanting (magic items),
  Weaponsmithing (melee weapons), Projectile Crafting (projectile weapons and ammunition).
- **Combat (three):** Melee, Ranged, Defense.
- **Field (six):** Athletics, Stealth, Lore, Persuasion, Performance, Survival.

**What trains each skill.** Melee, Ranged, and Defense train in real fights (attacks, throws, evasions,
and absorbed hits). Athletics trains from lifting, forcing, and carrying. Stealth trains from Sneak
actions taken while creatures could notice. Lore trains from Study. Persuasion trains from dialogue and
trade; Performance from playing and singing; Survival from foraging and wilderness travel. Each
crafting skill trains from its craft. Sneak lands in I6, dialogue and instruments in I8, foraging and
the crafting actions in I9–I11.

Each skill has a progressive tree. Levels run 1–10; every level improves the skill's numeric bonus,
and levels 2, 4, 6, 8, and 10 open tiers 1–5 and grant one pick in the newly opened tier. A tree has
five tiers with two nodes per tier; nodes may have prerequisites, and some tiers are exclusive: the
first node chosen in the tier closes the other permanently. Picks are permanent for the run. Nodes
unlock recipes, new actions or techniques, passive bonuses, and efficiency or quality improvements.

Crafting trees use the same structure; their recipes and signature nodes are filled in by the
iteration that introduces the craft (I9–I11). Combat and field trees fill in as their actions land
(I6–I8) and are completed in I13. Every tree is data-driven and validated for cycles, unreachable
nodes, and dead ends.

### 4.3 Classes

Ten callings. A calling sets a starting kit, favored skills and abilities, and access to signature
nodes. It accelerates learning and unlocks options; it never locks another calling's skills. Any
character can train any skill and reach mastery by doing the work. There is no multiclassing in v1;
the calling is chosen at character creation.

| Calling | Favors | Specializations at Adept (working names) |
|---|---|---|
| **Tinkerer** | Electronics, Intelligence, Dexterity | Gadgeteer, Sparkwright |
| **Hearth Cook** | Cooking, Wisdom, Healthiness | Hearty Cook, Trail Cook |
| **Hobby Alchemist** | Alchemy, Intelligence, Wisdom | Healer, Poisoner |
| **Curio Keeper** | Enchanting, Wisdom, Musicality | Wardwright, Wandmaker |
| **Garage Smith** | Weaponsmithing, Strength, Healthiness | Bladesmith, Hammerhand |
| **Basement Fletcher** | Projectile Crafting, Dexterity, Luck | Bowyer, Slinger |
| **Street Musician** | Performance, Musicality, Charisma, Looks | Busker, Battle-Bard |
| **Scholar** | Lore, Intelligence, Wisdom | Naturalist, Theorist |
| **Athlete** | Athletics, Strength, Dexterity | Brawler, Runner |
| **Scrounger** | Stealth, Luck, Charisma | Cutpurse, Trader |

Classes have three ranks: Initiate, Adept, and Master. Rank advancement is automatic when the action
trace and the favored skill/ability thresholds are met: for example, a Tinkerer reaches Adept after
enough electronics work, a high enough Electronics skill, and a high enough Intelligence. At Adept
the player chooses one of two specializations; Master's requirements are higher. Rank-ups grant
perks and signature nodes/recipes. XP never advances a class rank. The four social and field
callings' specializations and signature content arrive with their actions in I8; each craft iteration
installs the signature content and rank requirements for its two callings. All calling content
reaches the v1 floor by I11.

### 4.4 Experience, insight, and character level

XP comes from kills, discoveries, and quests. It raises the character level (1–20), which adds hit
points and grants one insight token per level. Insight buys an extra pick in any skill tree whose
tier is already open, except that it cannot reopen an exclusive choice; it never opens a tier and
never raises an ability or a class rank. This is what quest XP buys, and why quest rewards matter
beyond items.

### 4.5 Crafting

Recipes are data: inputs (items or tags), tools/stations, a skill and ability check, difficulty,
turn cost, output with a quality tier, failure and mishap consequences, and practice. Quality runs
from plain to fine to masterwork and changes stats, effects, or durability. A success by a wide
margin can improve quality; a failure consumes some or all inputs and may trigger a mishap.

Three scales are kept separate: a **skill-tree tier** (1–5, opened at skill levels 2/4/6/8/10), a
**recipe tier** (1–5; a recipe of recipe tier N needs that skill's tree tier N open, its recipe source,
and its station; low band 1–2, mid 3, high 4–5), and a **quality tier** (plain, fine, masterwork).

- Recipes come from starting knowledge, tree nodes, written notes/scrolls, NPCs, and quest rewards.
  Critical recipes always have a guaranteed source.
- Stations are world objects: kitchens, campfires, workbenches, forges, alchemy benches, enchanting
  sites. Basic recipes work with portable kits; advanced recipes need a station. At least one
  accessible station for each line exists in the world, and the two worlds have different specialties.
- Materials are tiered and tagged (metal, wood, scrap, food, reagent, crystal, ...). Ingredients
  renew through resource nodes, monsters, and vendors so a run cannot be starved of them.
- Crafting trains its skill and governing abilities by the same rules as every other action.

| Skill | Stations | Town inputs | Cave inputs | Makes | Arrives |
|---|---|---|---|---|---|
| **Cooking** | Kitchen, campfire, cook kit | Food, herbs, cookware, preserved goods | Mushrooms, cave meat, strange produce | Meals, snacks, rations; satiety and buffs | I9 |
| **Weaponsmithing** | Garage forge, cave forge, anvil | Scrap steel, tools, wood | Ore, bone, monster parts | Clubs, blades, staves; quality and repair | I9 |
| **Alchemy** | Basement bench, cave lab, alembic kit | Herbs, clean water, bottles, jars | Mushrooms, glands, crystals, water | Healing, buff, resistance, utility potions | I10 |
| **Projectile Crafting** | Fletching bench, workbench | Pipe, rubber, wood, feathers | Bow wood, bone, sinew, stingers | Bows, crossbows, slings, ammunition | I10 |
| **Electronics** | Workbench with power | Scrap, wire, batteries, appliances | Conductive crystal, powered salvage | Lights, sensors, shock weapons, power cells | I11 |
| **Enchanting** | Enchanting bench, ley site | Conduits, keepsakes, tools | Reagents, crystals, rune shards | Charms, wands, wards, bags | I11 |

The two-world dependency is deliberate: electronics work at home with town scrap and cave crystals;
enchanting needs a ley site below and a mundane conduit from above; cooking and forging span both.

The finale requires one part from each line, made at that line's recipe tier 2 (skill-tree tier 2,
skill level 4) at the matching station; higher quality improves the result. Every finale part must have a guaranteed
non-exclusive source of its recipe, obtainable ingredients, and a reachable station for the seed before
Act 4, regardless of the skill-tree choices the player made; a multi-seed test asserts this, and the
Act 4 quests show the requirements and sources.

### 4.6 Quests and rewards

Quests are data-driven definitions with prerequisites, objectives, progress events, completion,
and rewards. Objectives include visit, talk, collect, craft, kill, deliver, and use a skill or
ability. There are no real-time or turn timers in v1. Main-story quests are authored; side quests come
from templates and are validated against the run and the character's current access (the item,
monster, skill, recipe, or site must be reachable) before they are offered. Every quest rewards XP and at least one item; quests may also unlock a
recipe, station, service, or story flag. Rewards are paid exactly once, survive save/load, and are
logged in the journal. The journal tracks active quests, gives hints, and shows completed ones.

Coins come from loot, quests, and vendors. Vendors stock limited, rotating goods by region and restock
once per in-game day; Charisma and Looks influence prices. Trade is helpful but never the only source of a
critical item or recipe, so a poor run cannot be locked out of the story.

### 4.7 Food, rest, and time

- A turn is a unit of time. A simple day clock advances with turns and valid rests; it is used for
  vendor restock and rest, not for story fail timers.
- Satiety has five stages: sated, normal, hungry, famished, and starving. Hungry stops natural healing;
  famished imposes action penalties; starving deals damage over time. Meals restore satiety and grant
  buffs; rations restore some; some raw cave food carries a risk. Hunger lands in I9.
- Resting needs a bed or campfire and no hostile creature in sight. A valid rest restores HP and
  advances to the next day; from I9 it also burns satiety and cannot restore HP while starving. It
  never resets training progress. Resting, the day clock, and safe beds and campfires land in I5.
- A rest cannot be taken again until at least one meaningful action has happened since the last rest
  (a fight, a craft, a quest step, or a new area explored). A refused rest does not advance the day,
  restores nothing, and triggers no restock. The actual anti-farm bound is one valid rest per
  meaningful action, not immunity to cycling.
- Vendors restock once per day at the start of the day. Crafting stations and beds are placed by the
  generators as ordinary world objects; the home provides a bed and a kitchen, and campfires provide
  the cave equivalent.

## 5. Interface

| Viewport | Layout | Map | Panels and overlays |
|---|---|---|---|
| **1024×768 (minimum)** | Header, map pane, and one 320 px tabbed sidebar | At least 56×24 cells at a 12 px cell size; the camera scrolls over larger areas | Sidebar tabs: Character, Pack, Journal, Log. Crafting, skill trees, dialogue, help, new run, and the overmap open as full-height overlays |
| **1440×900 and up** | Three panes: character/skills, map, pack/journal/log | At least 70×25 cells at 12 px or larger | Overlays remain available |

- **Layout:** no horizontal scrolling at either viewport. Every overlay is usable at 1024×768 as well
  as at 1440×900.
- **Rendering:** glyphs on a canvas, a display grid produced by a pure function (so it is testable),
  with a thin canvas adapter. Color plus glyph plus text; meaning is never carried by color alone.
  Font sizes are adjustable; the map scales to its pane with device-pixel-ratio awareness.
- **Input:** fully playable by keyboard (movement including a diagonal set, pickup, inventory,
  character, journal, craft, help, confirm/cancel). Targeting is keyboard-complete: a target cursor
  moves with the movement keys, Tab/Shift+Tab cycles visible targets, Enter confirms, and Esc cancels.
  Mouse clicking also selects targets and panels. Every dialog has visible focus, keyboard controls,
  and an accessible name.
- **Information:** the character sheet shows abilities, practice progress, "how to train" hints,
  skills and their trees, class rank and requirements, HP, level, XP, insight, and equipment. The
  craft panel shows recipe requirements and the exact station and skill check. The log reports every
  important result.
- **Onboarding:** the first act teaches movement, light, combat, items, training, talking, and quests
  through play. Crafting is taught when it arrives in Act 2 (I9); each later system adds its own short
  tutorial. A help screen explains the rules throughout.

## 6. Architecture

### 6.1 Stack

| Concern | Choice |
|---|---|
| Language | TypeScript, strict |
| Build | Vite; static client-side output |
| UI | React for panels and dialogs; canvas 2D for the map |
| Tests | Vitest with v8 coverage and branch coverage; Playwright for browser smoke/e2e |
| Lint/format | ESLint + Prettier |
| Package manager | pnpm, Node 22 in CI |
| Storage | Versioned run snapshot in IndexedDB; validated on load |
| Runtime | No backend or network; all assets bundled |

Versions are pinned in the lockfile at I0. Dependencies stay few and are only added for a clear need.

### 6.2 Modules

```
src/
  engine/     pure simulation: state, commands, systems, generation, RNG
  content/    data: abilities, skills, classes, items, recipes, quests, monsters, dialogue
  ui/         React shell, panels, canvas renderer, input, store
  platform/   IndexedDB, clipboard/seed, anything that touches the browser
  main.tsx    entrypoint
tests/        engine, content validation, fixtures/golden seeds, e2e
docs/         this plan and other project docs
```

The engine is pure TypeScript: no DOM, no React, no `Math.random`, no wall-clock time. The UI reads
state snapshots and dispatches commands; it never changes rules itself. The renderer's display-grid
logic is pure and tested; only the canvas blit is a thin adapter.

For the loop's layer ownership, the mapping is:

- **Database layer** — content tables and persistence: content schema, save version/migrations,
  content validation tests, item/recipe/quest data integrity.
- **Backend layer** — the engine: generation, rules, systems, and their unit/property tests.
- **Frontend layer** — the UI: React panels, canvas renderer, input, e2e tests, accessibility.

Each layer is reviewed against the others' contracts; a layer that needs a contract change reports it
rather than reaching across.

### 6.3 Determinism, saves, and replays

- All randomness comes from a seeded PRNG with derived streams per area and system. The RNG state is
  saved. The same seed plus the same commands produces the same state.
- A command log and state hash support deterministic tests and bug reports. Tests compare state hashes
  across independent runs of the engine.
- A save is a versioned snapshot validated on load; untrusted or corrupt snapshots are rejected
  without crashing. Every change to the snapshot shape ships with a migration and round-trip tests.
- The save records the generator and content versions. On load, unexplored or partially explored
  areas regenerate from the seed with the current generator and the saved deltas are replayed; new
  required objects are added by a deterministic injection pass for modified areas. If a lossless
  migration is impossible, the save is rejected with a clear message instead of being loaded
  corrupted. Every iteration that changes generation ships a migration/injection test from the
  previous version.
- One active run. Autosave at meaningful actions and transitions; death clears the save. No in-game
  manual saves.

### 6.4 Content data

Rules live in code; content lives in typed data modules with stable ids. Effects register pure
handlers by id. Load-time and test-time validation catches missing references, duplicate ids, cycles
in skill trees or quest chains, unreachable recipes, missing item sources, unachievable class ranks,
quest objectives that cannot be satisfied, and finale recipes or stations that are locked behind
choices the player might not have made (a reachability check covers both branches of every exclusive
tier that can gate a finale part). There is no dynamic code evaluation in content.

### 6.5 Testing and CI

CI runs lint, typecheck, unit/property tests with branch coverage, content validation, production
build, and the Playwright suite. The quality gate is **branch coverage above 85%** (85.0% fails) for
testable source, plus edge cases alongside happy paths. Entrypoint bootstrap and thin platform/canvas
adapters are the only coverage exclusions, and they are listed in the config with a reason.

- Unit tests for rules: movement, checks, combat, training, trees, classes, crafting, quests, saves,
  rest, and hunger.
- Save tests cover round-trips, corrupt input, migrations, and generator/content additions that change
  already-generated areas.
- Property/golden tests: generation invariants, determinism, generation over many seeds, save
  round-trips, quest validity, crafting conservation, finale reachability, no orphan content.
- Headless bot runs: random-legal-action runs over many seeds assert invariants and catch crashes; a
  scripted critical-path run parameterized by calling proves the story is completable for every
  calling; goal-directed bots gather the run-shape and balance statistics in Section 8.
- Playwright: shell and flows at 1024×768 and 1440×900, including keyboard-only movement, targeting,
  dialogs, journal, crafting, save/reload, and every overlay state at 1024×768.
- Content validation runs as its own test target and is part of the PR gate.

### 6.6 Performance budget

Area generation under 100 ms on a typical desktop; typical action resolution under 10 ms; map redraw
under one 60 fps frame; first load under two seconds from a local build. Budgets are checked with
generous CI limits to avoid flakiness and tighter local measurements during I14.

### 6.7 Security and privacy

The game is fully client-side. No accounts, analytics, network calls, or third-party runtime scripts.
Saved data is treated as untrusted input and validated. React escapes displayed text; content is
data, not code. The game remains playable offline once loaded.

## 7. Iterations

Each phase below is a milestone. An iteration is not one giant pull request: the lead splits it into
atoms, and each atom travels through the normal plan → code → commit → review → human gate loop. The
phase order is deliberate: a playable slice of the two worlds first, then the character growth systems
that the later content depends on, then the crafting and story layers.

Feature content lands with the system that needs it. The breadth pass in I13 fills only the remaining
counts to the floor (no new systems), and I14 runs the bots and playtests. The iteration content
schedule:

| Content family | Lands in |
|---|---|
| The world sliver, the town, the cave network | I1, I2, I3 |
| Items, light, saves | I4 |
| Monsters, combat, XP, rest and the day clock | I5 |
| Nine abilities, Study, Reflect, Lift/Force, encumbrance | I6 |
| Skill/class/tree framework, character creation, content for the actions that exist | I7 |
| NPCs, dialogue, vendors, quests, Act 1, the four social and field callings' content, social/musical training | I8 |
| Cooking and Weaponsmithing (full trees, recipes, stations, recipe-tier-2 finale parts) and the Hearth Cook and Garage Smith content | I9 |
| Alchemy and Projectile Crafting (full trees, recipes, stations, recipe-tier-2 finale parts) and the Hobby Alchemist and Basement Fletcher content | I10 |
| Electronics and Enchanting (full trees, recipes, stations, recipe-tier-2 finale parts) and the Tinkerer and Curio Keeper content | I11 |
| Act 4, the finale, the endings, and the content the finale requires | I12 |
| Content breadth to the v1 floor: the rest of the side quests, deep locations, monster and item definitions, recipes, and skill-tree nodes | I13 |
| Goal-directed bots per calling and act, structured playtests, balance tuning | I14 |
| Accessibility, polish, release | I15 |

A content family missing from its scheduled iteration fails that iteration; moving it is a plan
revision.

### Phase A — A world to move in (I0–I3)

**I0 — Foundation.**
*Ships:* the static app shell at the repo root (Vite, React, TypeScript strict), test/lint/format
tooling, Playwright harness, CI extended to lint, typecheck, unit tests, build, and browser smoke,
and the responsive empty game shell.
*Done when:* `pnpm dev` serves the shell; 1024×768 and 1440×900 show the layout with no horizontal
scroll and the map pane mounted; all checks pass in CI; the loop-preset tests still pass.
*Evidence:* viewport smoke tests, build, coverage configuration, CI green.

**I1 — First playable: the gate.**
*Ships:* the pure engine core (state, seeded RNG, tile grid, command dispatch, turns), 8-direction
movement and collision, a generated sliver of the backyard and one generated cave level joined by a
portal (open in the prototype; I8 puts the story gate on it), canvas glyph rendering with field of
view and remembered tiles, keyboard input, and a new-run flow that shows the seed.
*Done when:* a new run starts in a unique yard; the portal enters a unique cave and returns; FOV and
collision work; the same seed reproduces the same world; a browser smoke test can start a run, move,
and cross.
*Evidence:* determinism, movement/collision, reachability, FOV, display-grid tests; Playwright portal
smoke at 1024×768.

**I2 — The town.**
*Ships:* the town generator — road grid, blocks, lots, house footprints, enterable interiors (doors,
rooms, furniture placeholders, reserved kitchen/garage), yards, fences, trees, the player's home (with
a bed, kitchen, Study desk with books and notes, mirror, and a Reflect corner), and the backyard
portal — plus a reachable Reflect site in town, an area graph, transitions, and a discovered-sites
map.
*Done when:* every lot is reachable from a street, every house has a working door and exit, the
portal is reachable from home, the home's Study and Reflect objects and the town Reflect site are
reachable, interiors are enterable, and two seeds produce different towns; the generator cannot
soft-lock the run.
*Evidence:* connectivity, door access, portal reachability, Study/Reflect placement, determinism,
golden-seed snapshots, property tests over many seeds; Playwright home-to-yard walk.

**I3 — The caves.**
*Ships:* the cave-world generator — a graph of levels with NetHack-style rooms and corridors, stairs,
some shafts, branch levels, special-site templates (settlement, shrine, lake, nest), depth bands, at
least one reachable Reflect site and some note-bearing Study objects in the special sites, persistent
level state, and a discovered-levels overmap.
*Done when:* from the portal a player can descend at least five levels and return along explored
paths, reach side branches, and find sites; levels are connected and fully reachable; the cave
Reflect and Study objects are reachable; each seed produces a different network; levels generate on
demand and persist.
*Evidence:* connectivity/stairs, Study/Reflect placement, determinism, persistence, property tests,
generation timing.

### Phase B — A character who changes (I4–I7)

**I4 — Pack and provisions.**
*Ships:* items (ids, tags, weight, stacks, quality field), inventory, equipment slots (weapon, body,
light, charm), pickup/drop/use, light sources and darkness, loot-table placement, and save/load:
versioned IndexedDB snapshots recording generator and content versions, validation, autosave, and
the one-run/permadeath rule.
*Done when:* items spawn, move, equip, and work; light changes FOV; a reload resumes the exact run;
invalid saves are rejected safely; the save format records generator and content versions and has a
migration path.
*Evidence:* inventory/equipment, light/FOV, save round-trip/corruption/migration, determinism;
Playwright save/reload.

**I5 — Danger and experience.**
*Ships:* monsters with depth-appropriate species, spawn tables, AI (wander, chase, attack, flee),
bump melee and basic thrown attacks, HP, death, kill XP, the character-level curve with +HP and one
insight token per level, the in-game day clock, resting at beds and campfires (placed by the
generators; safe places only; restores HP, advances the day; no rest next to hostiles), combat log,
and the run-end summary that clears the save.
*Done when:* monsters spawn, pursue, attack, and can be killed; the player can die and the run ends;
XP levels the character and banks insight; a valid rest restores HP and advances the day, while a
refused rest does not advance the day; combat is deterministic; encounters at each depth are
survivable with the gear available.
*Evidence:* combat math, AI transitions, death/permadeath, XP curve, rest/day advancement, refused-rest
no-advance and no-repeat, spawn constraints, fuzz-bot runs; Playwright fight.

**I6 — Abilities that grow.**
*Ships:* all nine abilities (1–20) with calling-based starting values, practice pools, automatic
increases, challenge scaling, no practice from trivial actions, no practice reset on rest, save
persistence, ability checks, derived stats (HP, carrying, accuracy/evasion, damage, social, lore,
magic, crit/loot), carrying and lifting rules (capacity from Strength, over-capacity penalties and
training, Lift and Force actions, heavy objects and forceable doors placed by the generators), Study
and Reflect actions (bound to the Study and Reflect objects guaranteed in both worlds), a Sneak
action, the training hooks for the actions that exist by now (Strength via lifting and
carrying; Dexterity via fighting and dodging; Healthiness via endurance and eating; Intelligence via
Study; Wisdom via Reflect and exploring; Luck via calculated risk), the character-sheet UI with
progress and "how to train" hints, and checks retrofitted into combat and interaction.
*Done when:* lifting heavy things visibly raises Strength; every ability value is 1–20 and the six
wired abilities progress automatically; Study and Reflect make Intelligence and Wisdom trainable; the
three social/musical training sources are the only ones still to wire (I8); trivial actions and
repeated resting cannot farm training; abilities survive save/load.
*Evidence:* thresholds, challenge scaling, no-rest-reset and no-trivial-progress tests, roll-under
checks, derived stats, guaranteed Study/Reflect placement, save; sheet and combat/check tests.

**I7 — Skills, classes, and trees.**
*Ships:* the 15 skills, automatic skill level-ups, the progressive-tree framework (five tiers, two
choices per tier, tier opening at levels 2/4/6/8/10, prerequisites, exclusive tiers, effect hooks,
one pick in each newly opened tier), character level insight picks, ten callings with starting kits,
favored skills/abilities, three ranks, two specializations at Adept, action-based rank criteria and
automatic rank-ups, character creation (name and calling), and the skill/class UI. Trees and rank
requirements are defined for all 15 skills and 10 callings; content is filled in where the actions
exist by now. The four social and field callings' specialization/signature content is scheduled for
I8; the craft callings' content is scheduled with their craft in I9–I11.
*Done when:* actions raise skills automatically, and every skill whose actions exist by now produces
tree picks that change play; class ranks advance only from action traces and thresholds; Adept offers
the specialization choice for a calling with live actions; insight buys an extra pick only in an open,
non-exclusive tier; all six crafting skills appear on the sheet; new game lets the player choose a
calling; save/load preserves trees and ranks.
*Evidence:* tier opening, prerequisites, exclusivity, skill XP, class advancement, insight,
character creation, save, content validation for content present, property tests.

### Phase C — People, quests, and craft (I8–I11)

**I8 — People, quests, and Act 1.**
*Ships:* the quest framework (definitions, prerequisites, visit/talk/collect/kill/deliver/skill
objectives, event-driven progress, completion, XP + item rewards paid once, journal, tracking,
markers; craft objectives are wired when crafting lands in I9), the dialogue system (nodes, choices,
conditions, effects), NPCs in town and a first cave outpost, vendors and services, coins, Act 1 "The
Ring in the Yard" and the portal gate that brings the ring online, side-quest templates (fetch, hunt,
deliver, visit) with validity checks, starter instruments and mirrors, the social/musical actions that
train Charisma, Looks, and Musicality, and the specialization and signature content for the four
social and field callings (Street Musician, Scholar, Athlete, Scrounger).
*Done when:* Act 1 is playable from new game to the first crossing through the newly active gate;
NPCs talk, give quests, and track them; every quest reward pays XP and an item exactly once;
generated side quests are achievable; all nine abilities now have a training source; the four social
and field callings have working specialization content; journal and dialogue work at 1024×768.
*Evidence:* quest state machine, reward idempotency, dialogue conditions/effects, side-quest
validity, portal gate, social/musical training, calling content validation, mid-quest save/load,
content validation; Playwright accept and complete a quest.

**I9 — Cooking and weaponsmithing (Act 2 begins).**
*Ships:* the crafting framework (recipes, tag inputs, stations/tools, skill + ability check,
difficulty, turns, plain/fine/masterwork quality, failures and mishaps, practice), stations in both
worlds, cooking and weaponsmithing with their full five-tier trees, recipes, and recipe-tier-2 finale parts,
mining nodes and ore, foraging nodes and Survival practice, the hunger and satiety rules in 4.7, the Hearth Cook and Garage Smith
specialization and signature content, and Act 2's opening: Emberfall and its food and forge quests.
*Done when:* a player can gather ingredients, cook a meal, and watch Cooking advance automatically
with a tree pick offered; can forge and equip a melee weapon; failures and mishaps occur and matter;
hunger has the documented stages and effects and resting burns satiety; mining trains Strength;
stations and ingredients are available; the recipe-tier-2 finale parts for both lines exist; save preserves
all crafting state.
*Evidence:* recipe/input, quality/failure, station checks, hunger, mining, skill advancement from
crafting, calling content, content validation (recipes reachable, at least eight per line across
tiers, all ingredients obtainable, recipe-tier-2 finale parts present), save; Playwright cook and craft.

**I10 — Alchemy and projectile weapons (Act 2 closes, Act 3 opens).**
*Ships:* alchemy (healing, buff, resistance, and utility potions; reagents; alchemy stations; failure
sludge and backlash), projectile crafting (bows, crossbows, slings, ammunition, fletching, special
tips), ranged combat with ammo, both full five-tier trees, recipes, and recipe-tier-2 finale parts, the Hobby
Alchemist and Basement Fletcher specialization and signature content, and the turn of Act 2 into
Act 3 as the Current falters in both worlds.
*Done when:* a player can brew a useful potion and craft and use a projectile weapon with ammo; both
skills train and level; ranged attacks consume ammo; materials and stations are available in both
worlds; the recipe-tier-2 finale parts for both lines exist; save preserves all state.
*Evidence:* potion effects, mishaps, ammo/combat, quality, calling content, content validation, save;
Playwright ranged attack or potion use.

**I11 — Electronics and enchantment (Act 3 closes).**
*Ships:* electronics (scrap, wire, batteries, components, workbenches with power, lights that extend
FOV, sensors, shock weapons, powered mechanisms, charges, repair), enchanting (conduits and cave
reagents, ley sites, charms, wands, wards, bags, charges/cooldowns, backlash), both full five-tier
trees, recipes, and recipe-tier-2 finale parts, the Tinkerer and Curio Keeper specialization and signature
content, and Act 3's completion: town outages, cave floods, defense of both sides, and the Hollow
Warden's connection revealed, with hazards and mechanisms that devices and magic interact with.
*Done when:* a crafted light extends FOV, a crafted magic item has a real effect with charges and
backlash, both skills train and level, all six crafting lines are operational with their
recipe-tier-2 finale parts, and their content is reachable in both worlds.
*Evidence:* device/charge/effect tests, enchantment/backlash, FOV, cross-line recipes, calling
content, content validation, save; Playwright craft and use a device.

### Phase D — The story and release (I12–I15)

**I12 — The Unmaking (Act 4, finale, endings).**
*Ships:* Act 4: the descent to the Resonator; the final quest chain in which each of the six crafting
lines contributes a required recipe-tier-2 part, with the quest text listing each part's skill tier,
station, and known sources; the Hollow Warden confrontation; Bind and Seal endings with epilogue
variations; the final rewards; and the final cave sites, encounters, monsters, and major NPCs that Act
4 needs.
*Done when:* a seeded run can go from new game to an ending; both worlds are essential; all six
crafts are required at recipe tier 2; both endings are reachable and consistent with saved state;
every finale part is reachable per seed; no Act 4 content is orphaned; the Act 4 quests show their
requirements.
*Evidence:* a scripted headless critical-path run parameterized by calling, run for at least one seed
per calling (a test harness for setup, not in-game cheats); a multi-seed finale-reachability test that
covers both branches of every exclusive skill-tree tier that can gate a finale part (a solver proves
at least one allowed branch remains for each part); ending and flag tests; quest-chain validation;
save/load at act boundaries; content validation; long fuzz/bot runs; Playwright act-boundary smoke.

**I13 — Content breadth pass.**
This is the planned breadth pass for counts the feature iterations did not reach; no system work is
deferred here.
*Ships:* the remaining counts of the v1 content floor that the feature iterations did not reach — the
remaining side quests and side locations, cave settlements and NPCs, monster and item definitions,
recipes, and skill-tree nodes (finishing every tree to five tiers with two nodes per tier). No new
systems.
*Done when:* the v1 content floor is met; every content family is present and validated with no
orphans; the content-completion matrix is green.
*Evidence:* content-floor checklist, content validation, content-completion matrix.

**I14 — Bots, playtests, and balance.**
*Ships:* the scripted critical path as a regression for every calling; goal-directed/heuristic bots for
each calling and act; structured playtests; balance tuning across abilities, skills, classes, recipes,
quests, monsters, loot, hunger, and economy; the balance report.
*Done when:* the run-shape targets in Section 8.1 are met, or the targets and the plan are revised in
the same pull request with the evidence; no calling is blocked on the critical path; no critical dead
ends remain.
*Evidence:* per-calling bot reports, playtest notes, balance table against the targets.

**I15 — Accessibility, polish, release.**
*Ships:* accessibility (keyboard-only, focus, contrast, text size, non-color cues, reduced motion,
accessible dialogs); onboarding, help, controls, seed entry; desktop browser matrix; performance;
save migrations; the static build and, if chosen, a GitHub Pages deployment; final docs.
*Done when:* the v1 targets and content floor in Section 8 are met; a full run plays from new game to
an ending in a browser; all gates are green (lint, typecheck, branch coverage above 85%,
unit/property, e2e, build); 1024×768 and 1440×900 pass; no critical bugs remain; this plan and the
README are current.
*Evidence:* final CI, e2e suite, bot soak, accessibility checks, manual browser matrix checklist.

## 8. v1 targets and content floor

### 8.1 Run shape

Targets for a competent first run, tuned with bots and playtests. A death ends the run early; these are
the shape of a completed one.

| Act | Target time in this act | Character level | Class rank | Recipe tiers expected |
|---|---|---|---|---|
| **1. The Ring in the Yard** | 20–40 min | 2–4 | Initiate | none required |
| **2. The Lanternless Deep** | 45–75 min | 5–8 | Initiate to Adept (one calling) | Cooking and Weaponsmithing recipe tier 1–2; Alchemy and Projectile Crafting recipe tier 1 by the end |
| **3. Echoes** | 60–90 min | 9–14 | Adept (specialization chosen; Tinkerer and Curio Keeper may specialize early in Act 4) | Cooking, Weaponsmithing, Alchemy, and Projectile Crafting recipe tier 2–3; Electronics and Enchanting recipe tier 1–2 by the end |
| **4. The Unmaking** | 45–75 min | 15–20 | Master possible | all six recipe tier 2 required; recipe tier 3–4 improves outcomes |

A complete run is targeted at roughly 3–5 hours; a failed run at 15–60 minutes; a tutorial run to the first
crossing at 20–40 minutes. The finale requires each line's recipe tier 2; Electronics and Enchanting
open at the end of Act 3 (I11), so their Act 3 expectation is recipe tier 1–2 and they reach recipe
tier 2 during Act 4. The scripted critical path must be able to reach the finale for every calling.
These are tuning goals; the content floor below is the gate.

### 8.2 Content floor

These are the minimums for a release; tuning may exceed them. They exist so "done" is inspectable.

- **Story:** four acts, two endings with epilogue variations, 12–16 main quests, at least 12
  side-quest templates.
- **Character:** 9 abilities at 1–20, 15 skills, 10 callings, 20 specializations, 3 class ranks.
  Every skill has a five-tier progressive tree with at least two nodes per tier; each specialization
  has at least one signature node.
- **Crafting:** all six lines with at least eight recipes each, spread across recipe tiers 1–5
  (low band 1–2, mid 3, high 4–5); quality, failure, and a line-appropriate mishap;
  at least one station per line in the world; every ingredient obtainable and renewable; a
  recipe-tier-2 finale part for each line.
- **World:** one generated town of roughly 12–20 houses plus the player's home; a cave network of
  roughly 8–10 levels across four depth bands plus branches and special sites; at least one cave
  settlement; at least 25 monster types; at least 100 item definitions.
- **Character play:** every ability trainable through real actions; every class rank and
  specialization achievable; every crafting line usable; all six required on the critical path at
  recipe tier 2.
- **Interface:** playable at 1024×768 and 1440×900, keyboard-only, no horizontal scroll, accessible
  dialogs and focus, no color-only information.
- **Engineering:** deterministic simulation; versioned saves with migrations; branch coverage above
  85%; CI green; content validation with no orphan content; finale reachability validated across many
  seeds and both branches of every exclusive skill-tree tier that can gate a finale part; the scripted
  critical path completed for every calling.

## 9. Risks, non-goals, and how we work

### 9.1 Risks and mitigations

| Risk | Mitigation |
|---|---|
| Scope: two worlds, nine abilities, classes, six crafts, quests, and a four-act story is a lot of game. | Vertical slices every iteration; data-driven content; content scheduled with its system (Section 7); the v1 floor is a floor, not a wish list; stretch items are called out. |
| Generation fairness and quality: unreachable sites, dead ends, boring layouts, unachievable quests. | Invariant-checked generators with bounded retries and deterministic fallbacks; constrained quest-site placement; property tests over many seeds. |
| Balance and grind: action-based growth can be ground out or stall a run. | Challenge-scaled practice, no progress from trivial actions, no rest-based reset, diminishing returns; bot statistics and playtests; tuning in I14. |
| Save and determinism bugs across iterations. | Seeded RNG with derived streams, no clock or `Math.random` in the engine, state-hash tests, save versioning from I4, migrations with every save change. |
| A 1024-pixel screen becomes cramped. | Layout designed at 1024 from I0, Playwright viewports at 1024 and 1440 every iteration, tabbed sidebars and overlays. |
| Content volume and content bugs. | Typed, validated content; a content test target in CI; every content-adding iteration ships its validation. |
| The full story cannot be proven playable by hand. | A scripted critical-path test harness grows with the story and runs per calling; goal-directed bots and fuzz bots catch crashes and invariants; playtests in I12–I14. |

### 9.2 Non-goals for v1

Multiplayer, accounts, a server, cloud saves, leaderboards, mobile/touch controls, gamepad support,
localization, a tileset or hand-drawn art, music and sound, full item identification, companions or
pets, modding, a level editor, and meta-progression. Stretch goals after v1: a third ending, a tile
mode, sound, identification, more callings and skills, companions, and meta-progression.

### 9.3 How we work

- The loop process in [`loop-preset/`](../loop-preset/README.md) governs delivery: plan → code →
  commit → review → gate. The lead splits each iteration into atoms; each atom is one pull request
  (one atomic layer commit, or a short ordered series of layer commits for one outcome); `main` is
  never written directly; merging waits for the human gate.
- The loop's layers map to this repository as described in 6.2: content/persistence, engine, and UI,
  with tests at each boundary.
- Definition of done for an atom: the acceptance criteria in its plan are met; tests cover the happy
  path and at least one edge case; branch coverage stays above 85%; content validation passes; e2e
  covers new browser flows at 1024×768; the build passes; save changes and generator/content additions
  that alter existing areas have a version bump plus migration/injection and round-trip tests; docs
  and this plan are updated when behavior or order changes.
- Plan revisions are reviewed changes. If an iteration discovers that order, scope, or a design rule
  must change, the change is made in this document in the same pull request as the work that requires
  it, so the plan and the code never disagree for long.
- The next step after this document is **I0 — Foundation**.

## 10. Revision history

| Version | Date | Change |
|---|---|---|
| v1 | 2026-12-24 | Initial plan. |
