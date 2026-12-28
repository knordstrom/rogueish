# Development plan

**Working title:** The Backyard Below
**Status:** v25, 2026-12-27
**Scope:** first release of `rogueish`, a browser roguelike with server-backed saves

This is the plan we build against. It starts with the smallest playable slice and layers complexity in
the order the game needs it. Each iteration leaves `main` playable. The plan is a living document:
changing it is a reviewed change, like any other.

## 1. What we are building

`rogueish` is a turn-based, grid-based, procedurally generated roguelike that runs in the browser. The
player moves between a modern town whose outdoor map is much larger than the screen and a vast cave
world reached through a portal in their backyard. Every run is a new world, every run tells a story across the two worlds, and every action
teaches the character something.

### 1.1 The brief, mapped

| Requirement | How the game answers it | Arrives |
|---|---|---|
| Runs in the browser | Browser client (TypeScript, Vite, React, canvas); a small TypeScript server handles identity and save slots; all game simulation runs client-side | I0, I5 |
| Server saves and multiple concurrent games | A player key with a recovery code; several server-stored game slots per player; only one active-play lease at a time; switching, recovery, sync, and conflict handling | I5 |
| Wide screen, at least 1024 px | Layout is designed and tested at 1024×768 and 1440×900; map plus a visible sidebar at the minimum width | I0, checked every iteration |
| Real world larger than the viewport, continuous scrolling | The outdoor town is one contiguous generated map at least 168×72 tiles (three minimum map views in both dimensions); the camera follows the character with an eased pan and clamps at the map edges | I2 |
| All map tiles in color | Every terrain, item, person, and creature cell has a deliberate color; grass is green, streets are gray, people use varied brown tones, and each creature has a species color; glyphs and text still carry meaning without color | I8.5 |
| Procedurally generated open world, every game unique | One run seed builds a world graph: a large, contiguous outdoor town map (much larger than the viewport) and an interconnected cave network, freely traversable and persistent, with generated interiors, loot, monsters, NPCs, and quest sites | I1, I2, I3 |
| Story across two worlds | Real-world town (streets, houses, yards, largely outdoors) and fantasy cave world, joined by a backyard portal; four-act story with two endings | I1, I2, I9–I13 |
| Quests rewarding experience and items | Data-driven quest system; every quest pays XP and at least one item | I9, main chain through I13, side content through I14 |
| Rich class system and six crafting skills | Ten callings, each with five ranks (Novice, Initiate, Adept, Master, Grandmaster) and five stages per rank; class experience from favored-ability, favored-skill, and signature actions drives stage-ups, with each stage-up (including across rank boundaries) costing 50% more class XP than the previous; two specializations at Adept; six crafting skill trees: cooking, potions, electronics, magic items, melee weapons, projectile weapons | I8, I10–I12 |
| Eleven abilities, uncapped upgrades | Strength, Dexterity, Agility, Speed, Healthiness, Musicality, Intelligence, Wisdom, Luck, Charisma, Looks. Creation values are on a 1–20 scale; after creation, upgrades have no maximum | I7 |
| Initial screens: name and ability points | A new-game wizard collects a character name, calling, and a creation point distribution over all eleven abilities (creation values stay in 1–20) before the first turn; every New Game or Create path uses it | I8 |
| Single advancement configuration | All progression parameters — creation pools, baselines and caps; ability training, check modifiers and check-DC/challenge curves; derived-stat coefficients and soft-cap curves; skill thresholds; class stage bases, stage/rank bonuses, skill-node effect values and the 50% stage multiplier; character-level thresholds and insight — live in one `config/advancement.json` read by code and tests; any number that changes progression speed or a progression-gated check belongs there; balance changes are config-only | I6, I7, I8 |
| Advancement from actions | Abilities grow from what the character does, with no upper cap; class experience and class stages/ranks come only from favored-ability, favored-skill, and signature actions; skills level automatically from practice, with a player-chosen node from a progressive tree | I7, I8, I10 |
| Cooking trains Cooking and offers a tree choice | Cooking actions train the skill and its abilities; the level-up is automatic and the tree pick is the player's | I10 |
| Lifting heavy things makes you stronger | Lifting, carrying over capacity, and other Strength challenges train Strength | I7 |

### 1.2 Pillars

1. **Two worlds, one character, one story.** Both worlds are places to explore, not menus. Each has
   resources and knowledge the other lacks, so the player keeps crossing the gate.
2. **Actions are the character sheet.** Abilities, class experience, and class stages/ranks come from
   what you do. Skill level-ups happen automatically from practice; the player chooses which branch of
   the progressive tree to take.
3. **A new world every run.** The story skeleton is authored; the town, caves, interiors, people,
   loot, monsters, materials, quest sites, and side quests are generated from the run seed.
4. **Legible rules and a readable screen.** The player can inspect probabilities, training progress,
   recipe requirements, and quest state. A 1024-pixel screen is a supported first-class layout.
5. **Small slices, each playable.** Every iteration adds one complete layer to the core loop and ends
   with something a player can run.
6. **Many saved games, one on stage.** Several games can be started and kept, but only one holds the
   play lease at a time. Switching is an explicit save-and-load; idle slots do not run in the
   background.
7. **The town is bigger than the screen.** The outdoor real world is one large continuous map; the
   camera follows the character and scrolls with every move.

### 1.3 Working assumptions

- Desktop browser, single player, English, keyboard and mouse. Target 1280×800 and up; 1024×768 is the
  supported minimum. Touch/mobile is not a v1 target.
- A browser client plus a small TypeScript server for player identity and save slots. The server
  stores and serves saves; all game rules and simulation run in the client. No multiplayer, social
  network, or telemetry.
- Connected play is required to advance a game. The client caches the last confirmed snapshot and a
  separate unconfirmed tail for refresh resilience; a refresh restores only the confirmed snapshot and
  offers the tail as an explicit new slot or discards it. If the lease cannot be confirmed, or a save
  fails or times out, the client pauses and disables actions until it reconnects. Offline continuation
  is a stretch goal.
- Player identity is a client-generated high-entropy player key with a recovery code, registered with
  the server; the server stores only its hash. Email/password accounts and social login are stretch
  goals, not v1.
- Slot management and saves are server-authoritative. Creating, switching, and deleting game slots
  requires the server.
- Turn-based on a grid. Glyphs/ASCII first; a tileset is not required for v1.
- Permadeath and multiple games: a player may keep several game slots, but only one is played at a
  time (a server-enforced play lease). Death ends the active game and clears that slot's save; other
  slots remain. No meta-progression in v1.
- The story skeleton and its major characters are authored. Their locations, the world around them,
  and the quest dressing are generated.
- Names for the game, story, and characters are working names and can change without changing the
  systems.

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
generated world gives it new places and problems. A game can be parked and another slot played, but
only one holds the play lease at a time.

## 2. The world

### 2.1 A world graph

A **game slot** is one saved run: its seed, world graph, character, journal, and flags. A player may
own several slots; an idle slot does not simulate, and only one slot can hold the play lease at a
time. Slot management is described in 6.4.

A run is a seed and a graph of areas. Areas are nodes (the town's one large outdoor map, a house
interior, a cave level, a special site); edges are physical transitions (doors, the portal, stairs,
shafts). Streets and yards belong to the town's outdoor map, not to separate nodes. The graph is
generated from the run seed, traversed freely, and persisted. There is no fixed chapter order inside
the world: story quests gate specific transitions, but the rest is open to explore and revisit.

### 2.2 Generation and uniqueness

- One run seed. Each area gets a derived seed from the run seed and its coordinates, so an area is
  identical every time it is revisited and different in every run.
- **Real world (I2):** one large, contiguous outdoor town map, at least 168×72 tiles (three minimum
  visible maps in both dimensions), generated as a road network with blocks and lots, house
  footprints, enterable houses with generated room plans, yards, fences, trees, street furniture,
  the player's home, and its backyard with the portal. Streets are internal to this map; house
  interiors are separate areas entered through doors. Generators guarantee every lot is reachable
  from a street, every house has a working door and exit, and the outdoor map's dimensions are
  independent of the viewport.
- **Fantasy world (I3):** a graph of cave levels in the NetHack tradition: rooms and corridors,
  stairs and some one-way shafts, branches, and special sites (settlement, shrine, lake, nest,
  resonator). Depth bands vary terrain, monsters, loot, and materials. Generators guarantee
  connectivity and that every required site on the critical path is reachable.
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

- **The real world** is a modern town whose outdoor map is one contiguous sheet much larger than the
  viewport: streets, houses with enterable interiors, yards, garages, kitchens, sheds, and a
  backyard. It is largely outdoors, and the camera scrolls with the character as it moves. It is the
  source of mundane tools, scrap, electronics, cookware, food, and social problems. It is safer than
  the caves, but not safe forever: as the story advances, the failing Current starts showing up as
  outages, floods, and worse.
- **The fantasy world** is "the Under": a cave world of levels, settlements, shrines, and deeper
  dangers, reached through the portal in the backyard. It is the source of reagents, ores, monster
  parts, magical knowledge, and the story's deepest questions.
- The portal is the main connection. The ring is dormant until the Act 1 quest sequence brings it
  online; after that, crossing is a normal movement transition and the player is expected to commute
  for materials, stations, and quests. Early iterations leave the portal open for development; I9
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
| **1. The Ring in the Yard** | I9 | The storm, the ring, the grandmother's notes, the first crossing. The tutorial arc for exploring, items, combat, training, and quests. |
| **2. The Lanternless Deep** | I10–I11 | The cave settlement of Emberfall, the dying Hearth Lantern, and the first cave quests. The player proves the two worlds can help each other and learns the Current is being drawn away. |
| **3. Echoes** | I11–I12 | The same failure appears in both worlds: outages at home, floods below. The player rebuilds, wards, brews, arms, feeds, and scouts for both sides, and learns who the Hollow Warden was. |
| **4. The Unmaking** | I13 | The descent to the Resonator. Each of the six crafts contributes a required part to the finale. The player confronts the Hollow Warden and chooses an ending. |

**Endings.** v1 ships two: **Bind** (repair the Resonator and keep the worlds linked, sharing the
Current) and **Seal** (sever the gate to save both sides at a cost). The choice is the player's;
epilogues vary with which people and settlements the player helped. A third ending ("Cross") is a
stretch goal, not a v1 commitment. Both v1 endings require the all-craft finale, so the story cannot
be finished by a single specialization.

**Delivery.** The story is told through quests, dialogue, the journal, and the world: objects, notes,
places, and changes in generation as acts progress. There are no cutscenes. A new game slot is a new
world and a new chance at the story; death ends that slot's story.

## 4. The character

### 4.1 Abilities

Eleven abilities. At a new game, the initial creation screens collect a character name, a calling,
and an allocation of a creation point pool. Each calling provides a baseline for every ability; the
player distributes the pool on top, and creation values stay on the 1–20 scale. After creation no
manual points are added: abilities grow automatically when practice thresholds are reached, and
**there is no maximum value** — upgrades can take an ability above 20 indefinitely. Temporary
modifiers from items and effects apply on top of the trained value. The creation pool, baselines,
creation cap, training thresholds, and check modifier curve live in `config/advancement.json`.

| Ability | What it drives | How it grows | First wired |
|---|---|---|---|
| **Strength** | Carrying capacity, melee damage, lifting, forcing, mining | Carrying over capacity, lifting heavy objects, heavy melee, mining | I7 |
| **Dexterity** | Attack accuracy, fine craft quality, precision work | Landing attacks, fine crafting, tinkering, delicate item use | I7 |
| **Agility** | Evasion, balance, climbing, stealth | Dodging, Sneak, Climb/Vault | I7 |
| **Speed** | Movement steps per move action, chase and flee | Sprinting, chases, fleeing | I7 |
| **Healthiness** | Hit points, recovery, resistance to poison and illness | Enduring and recovering from harm, meals, long expeditions without rest | I7 |
| **Musicality** | Songs and performance potency and options | Meaningful performances: audiences, calming creatures, song-locks | I9 |
| **Intelligence** | Recipe knowledge, electronics and enchantment work, mechanisms | Studying, identifying, tinkering, enchantment, solving mechanisms | I7 |
| **Wisdom** | Perception, willpower, alchemy and enchantment safety, survival | Exploring, resisting effects, brewing, reflecting at quiet sites | I7 |
| **Luck** | Loot quality, critical results, avoiding mishaps | Calculated risks that pay off: narrow escapes, critical successes, voluntarily taking a long shot | I7 |
| **Charisma** | Dialogue outcomes, prices, quest options, leading | Bargaining, persuading, resolving disputes, leading | I9 |
| **Looks** | First impressions, prices, performance and social outcomes | Grooming and attire, social occasions, performances | I9 |

"First wired" is the iteration when an ability first gets a training action; later systems add more
ways to train it (for example, mining joins Strength in I10).

**Agility, Dexterity, and Speed.** Dexterity is hand precision: attack accuracy, fine crafting, and
delicate item handling. Agility is whole-body control: evasion, balance, climbing, vaulting, and
stealth. Speed is pace: how many tiles a move action covers, and how chases and escapes
resolve. Sprint moves beyond that allowance for one action and costs the next turn's move action;
Climb/Vault crosses a fence, ledge, or rubble with an Agility check. Speed does not grant extra attacks or item uses; those remain one action per turn. The Speed-derived movement allowance, Sprint, and Climb/Vault
land in I7.

**Early training actions.** I7 adds a Study action (desks, books, notes), a Reflect action (quiet
sites), a Lift/Force action (heavy objects and doors), a Sneak action, a Sprint action, a Climb/Vault
action (fences, ledges, and rubble), and the carrying rules, so every ability whose action exists by
then is trainable. Performance, dialogue, and grooming arrive with the instruments, NPCs, and objects
added in I9; crafting actions train their governed abilities as the lines arrive in I10–I12.

**Training rules.** Only meaningful actions train: the action must pose a real challenge relative to
the current ability or skill. Practice scales with challenge and never resets on rest; resting cannot
farm training. Repeating an action that is already easy for the character gives less and eventually
nothing, and trivial actions give nothing. To grow, the character needs harder or heavier challenges.
Training progress is visible on the character sheet, along with the kinds of actions that train it.
The value has no maximum; each next increase costs more practice, and the curve is in the advancement
config. "Lift heavy things and you get stronger" is a literal system rule.

**Carrying and lifting.** Carry capacity is derived from Strength; staying within it has no penalty.
Over capacity, movement and evasion suffer, and qualifying turns train Strength. A Lift action tries
heavy objects (furniture, boulders, laden crates) with a Strength check; forcing doors, heavy tool
use, and mining share the same rule. Heavy objects and forceable doors are placed by the generators;
mining nodes arrive with the material system in I10. An object or action that is trivial relative to
the current Strength gives no practice.

**Checks.** Ability checks roll a d20, add a modifier derived from the ability value, and compare the
result with a difficulty class (DC); skill, item, and situational modifiers adjust the roll, and the
margin sets the degree of success. The modifier curve extends above 20 and is defined in
`config/advancement.json`, so uncapped abilities remain meaningful against scaling DCs; it replaces the
old roll-under-d20 formula, which would cap out at 20. Derived stats (HP, carrying, speed, accuracy,
evasion) use the config's coefficients and soft-cap curves as abilities grow past 20. The formulas are
settled in I7 and documented in-game.

### 4.2 Skills and skill trees

Fifteen skills. Each is trained by its actions and levels automatically from practice.

- **Crafting (six, first-class):** Cooking, Alchemy (potions), Electronics, Enchanting (magic items),
  Weaponsmithing (melee weapons), Projectile Crafting (projectile weapons and ammunition).
- **Combat (three):** Melee, Ranged, Defense.
- **Field (six):** Athletics, Stealth, Lore, Persuasion, Performance, Survival.

**What trains each skill.** Melee, Ranged, and Defense train in real fights (attacks, throws, evasions,
and absorbed hits). Athletics trains from lifting, forcing, carrying, sprinting, climbing, and
vaulting. Stealth trains from Sneak actions taken while creatures could notice. Lore trains from
Study. Persuasion trains from dialogue and trade; Performance from playing and singing; Survival from
foraging and wilderness travel. Each crafting skill trains from its craft. Sneak and Sprint land in
I7, dialogue and instruments in I9, foraging and the crafting actions in I10–I12.

Each skill has a progressive tree. Levels run 1–10; every level improves the skill's numeric bonus,
and levels 2, 4, 6, 8, and 10 open tiers 1–5 and grant one pick in the newly opened tier. A tree has
five tiers with two nodes per tier; nodes may have prerequisites, and some tiers are exclusive: the
first node chosen in the tier closes the other permanently. Picks are permanent for the run. Nodes
unlock recipes, new actions or techniques, passive bonuses, and efficiency or quality improvements.

Crafting trees use the same structure; their recipes and signature nodes are filled in by the
iteration that introduces the craft (I10–I12). Combat and field trees fill in as their actions land
(I7–I9) and are completed in I14. Every tree is data-driven and validated for cycles, unreachable
nodes, and dead ends.

### 4.3 Classes

Ten callings. A calling sets a starting kit, ability baselines, favored skills and abilities, and
access to signature nodes. It accelerates learning and unlocks options; it never locks another
calling's skills. Any character can train any skill and reach mastery by doing the work. There is no
multiclassing in v1; the calling is chosen at character creation.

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
| **Athlete** | Athletics, Strength, Agility, Speed | Brawler, Runner |
| **Scrounger** | Stealth, Agility, Luck, Charisma | Cutpurse, Trader |

Classes have five ranks: Novice, Initiate, Adept, Master, and Grandmaster. Each rank has five
stages; a character starts at Novice stage 1, for 25 stages total. Class experience is earned from
actions using the calling's favored skills or favored abilities, plus its signature actions; the
weights live in the advancement config. It is never earned from general character XP or insight. A
stage advances automatically when its class-experience cost is met. Every stage-up costs 50% more class experience
than the previous stage-up, including the transition that enters a new rank; the base cost and the
multiplier (`stageXpMultiplier`, default 1.5) live in `config/advancement.json`. Class-XP award bands
may scale by calling, rank, and content tier in the same file so the 25-stage curve can be balanced.
Stage-ups grant the calling's configured stage benefit; rank boundaries unlock signature node/recipe
content. When the character enters Adept (Adept stage 1), the player chooses one of two
specializations; the choice and generic specialization benefits are available for every calling from
I8, while calling-specific signature content arrives with its actions (I9 for the social/field
callings, I10–I12 for the craft callings). General XP never advances a class stage or rank. All
calling content reaches the v1 floor by I12.

### 4.4 Experience, insight, and character level

XP comes from kills, discoveries, and quests. It raises the character level (1–20), which adds hit
points and grants one insight token per level. Insight buys an extra pick in any skill tree whose
tier is already open, except that it cannot reopen an exclusive choice; it never opens a tier and
never raises an ability or a class stage/rank. General XP never raises the class experience that
advances stages. This is what quest XP buys, and why quest rewards matter beyond items.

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
| **Cooking** | Kitchen, campfire, cook kit | Food, herbs, cookware, preserved goods | Mushrooms, cave meat, strange produce | Meals, snacks, rations; satiety and buffs | I10 |
| **Weaponsmithing** | Garage forge, cave forge, anvil | Scrap steel, tools, wood | Ore, bone, monster parts | Clubs, blades, staves; quality and repair | I10 |
| **Alchemy** | Basement bench, cave lab, alembic kit | Herbs, clean water, bottles, jars | Mushrooms, glands, crystals, water | Healing, buff, resistance, utility potions | I11 |
| **Projectile Crafting** | Fletching bench, workbench | Pipe, rubber, wood, feathers | Bow wood, bone, sinew, stingers | Bows, crossbows, slings, ammunition | I11 |
| **Electronics** | Workbench with power | Scrap, wire, batteries, appliances | Conductive crystal, powered salvage | Lights, sensors, shock weapons, power cells | I12 |
| **Enchanting** | Enchanting bench, ley site | Conduits, keepsakes, tools | Reagents, crystals, rune shards | Charms, wands, wards, bags | I12 |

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

- The world grid uses 10-foot squares. A base action takes 10 seconds of game time. Movement costs
  10 seconds per square at Speed 10, 1.4 times that diagonally, and scales inversely with Speed
  (Speed 20 crosses a square in 5 seconds). The calendar clock advances continuously and drives
  hunger, rest, vendor restock, and daily node resets; it is not a story fail timer.
- A new run's calendar year is the real current year, with a random month, day, and time chosen by
  the run seed. The status panel shows the in-game day, time, date, and a day or night symbol; a day
  is 24 hours long.
- Satiety has five stages: sated, normal, hungry, famished, and starving. A full character becomes
  Hungry after 3 hours, becomes Famished (weaker and slower) 24 hours after becoming Hungry, and
  dies of starvation 72 hours after becoming Hungry. Hungry stops natural healing. Food items use
  explicit ration, snack, or meal tags. All meals and rations fully restore satiety (100/100),
  including all cooked meals; fruit and other light, non-meal snack foods restore half (50/100).
  Meals can grant buffs; the warm ration is both a meal and a ration and still grants Well Fed. Some
  raw cave food carries a risk. Quality still scales food effects and caps at maximum satiety, and
  no item is both a ration and a snack. No cooking recipe consumes more than one full ration per
  output; the Smoked ration and Grandmother's pie recipes each consume one Field ration (down from
  two). Cooking still combines ingredients into one output; a meal or ration output is worth 100
  satiety and a snack output 50, so other snack or meal inputs can contribute more satiety than the
  result. The recipe changes avoid the specific double-ration losses but do not guarantee total
  conservation of all ingredient satiety. Hunger lands in I10.
- Resting needs a bed or campfire and no hostile creature in sight. A valid rest advances the clock
  by 24 hours, drains hunger for that day, and restores HP unless the rest would leave the character
  starving. It never resets training progress. Resting, the day clock, and safe beds and campfires
  land in I6.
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
| **1024×768 (minimum)** | Header, map pane, and one 320 px tabbed sidebar | At least 56×24 cells at a 12 px cell size; the camera follows the player across all maps | Sidebar tabs: Character, Pack, Journal, Log. Crafting, skill trees, dialogue, help, new run, Games, identity/recovery, and the overmap open as full-height overlays |
| **1440×900 and up** | Three panes: character/skills, map, pack/journal/log | At least 70×25 cells at 12 px or larger; the camera follows the player across all maps | Overlays remain available |

- **Layout:** no horizontal scrolling at either viewport. Every overlay is usable at 1024×768 as well
  as at 1440×900.
- **Camera and scrolling:** the outdoor town is one contiguous map much larger than the viewport. The
  camera targets the player's tile and eases toward it each render frame, so it scrolls with every
  move rather than only at area transitions; it clamps at the map edges and is used in caves and
  interiors too (which may be smaller than the viewport). Input stays responsive while the camera
  catches up, and the turn-based simulation is unaffected by the scroll animation. Only the camera
  window is drawn.
- **Games and sync:** a Games overlay lists the player's saved slots (label, seed, calling, class
  rank/stage, act, level, last played, sync and lease state) with create/New Game, play, park, save
  now, delete/abandon, and copy-recovery-code actions. Create/New Game opens the creation wizard and
  never creates a blank slot. Only the leased slot can be played; selecting another
  saves and releases the current slot first. The header shows saved, syncing, paused, and conflict
  states. A recovery-code screen shows or restores the player key. These screens work at 1024×768.
- **New-game creation screens:** New Game opens a wizard: (1) character name, (2) calling, (3) ability
  points, (4) review and start. The name is trimmed, length-limited, and display-safe; it is also the
  default slot label, while the player key remains the identity. The ability screen shows all eleven
  abilities with the calling baseline and creation pool from `config/advancement.json`; the player
  adds points one-for-one, sees the remaining pool, cannot go below a baseline or above the creation
  cap (20), and must spend the pool before starting. Confirming saves/releases the current slot, creates the server slot,
  and starts the first turn. Existing slots resume directly without the wizard.
- **Rendering:** glyphs on a canvas, a display grid produced by a pure function (so it is testable),
  with a thin canvas adapter. Every visible and remembered cell renders in its own deliberate
  color: all terrain tiles, items, people, and creatures have deterministic colors, with remembered
  cells dimmed while keeping their hue. Ground items use ADOM's item-symbol classes, so their glyph
  identifies the class of item; the legend names the specific items on screen. Grass is green,
  streets are gray, people use varied browns, and creatures have species-specific colors. Color is
  redundant with glyph and text; meaning is never carried by color alone. Font sizes are adjustable;
  the map scales to its pane with device-pixel-ratio awareness.
- **Input:** fully playable by keyboard (movement including a diagonal set, pickup, inventory,
  character, journal, craft, help, confirm/cancel). Targeting is keyboard-complete: a target cursor
  moves with the movement keys, Tab/Shift+Tab cycles visible targets, Enter confirms, and Esc cancels.
  Mouse clicking also selects targets and panels. Every dialog has visible focus, keyboard controls,
  and an accessible name.
- **Information:** the character sheet shows abilities, practice progress, "how to train" hints,
  skills and their trees, class rank/stage, class experience and the next-stage cost, HP, level, XP,
  insight, and equipment. The craft panel shows recipe requirements and the exact station and skill
  check. The log reports every important result.
- **Onboarding:** the creation screens explain the calling baseline, creation pool, and uncapped
  ability growth; the first act then teaches movement, light, combat, items, training, talking, and
  quests through play. Crafting is taught when it arrives in Act 2 (I10); each later system adds its
  own short tutorial. A help screen explains the rules throughout.

## 6. Architecture

### 6.1 Stack

| Concern | Choice |
|---|---|
| Language | TypeScript, strict |
| Client build | Vite; static client assets |
| UI | React for panels and dialogs; canvas 2D for the map |
| Server | TypeScript on Node 22 (Fastify) |
| Database | SQLite (WAL) behind a repository interface; versioned snapshots; migrations |
| Player identity | Client-generated player key + recovery code, registered with the server; hashed at rest; HttpOnly session cookie |
| Advancement config | One file, `config/advancement.json`, read by the client and tests; no other progression numbers |
| Shared | `shared/` package: save schema, API protocol types, validators, version constants |
| Tests | Vitest (client and server) with v8 branch coverage; Playwright for client + local server e2e |
| Lint/format | ESLint + Prettier |
| Package manager | pnpm workspace (client root, `server/`, `shared/`), Node 22 in CI |
| Runtime | Client and API served from one HTTPS origin; no third-party runtime scripts or telemetry |

Versions are pinned in the lockfile at I0. Dependencies stay few and are only added for a clear need.

### 6.2 Modules

```
src/
  engine/     pure simulation: state, commands, systems, generation, RNG
  content/    data: abilities, skills, classes, items, recipes, quests, monsters, dialogue
  ui/         React shell, panels, canvas renderer, camera, input, store
  platform/   IndexedDB, sync client, clipboard/seed, anything that touches the browser
  main.tsx    client entrypoint
server/
  api/        identity, game slots, leases, sync routes
  db/         SQLite schema, migrations, repositories
  test/       API and persistence tests
shared/       save schema, API protocol types, validators, version constants
config/       advancement.json: the single source for all progression numbers
tests/        client tests, fixtures/golden seeds, integration and e2e
docs/         this plan and other project docs
```

The engine is pure TypeScript: no DOM, no React, no `Math.random`. New-game creation reads the real
year once to anchor the run's randomized in-game calendar; after that, simulation time comes only
from stored state. The UI reads state snapshots and dispatches commands; it never changes rules itself. The renderer's display-grid
and camera math are pure and tested; only the canvas blit is a thin adapter. The server has no game rules and
never imports the engine or content: it authenticates, stores, versions, and leases saves, validating
payloads with the shared schema.

For the loop's layer ownership, the mapping is:

- **Database layer** — content tables, the advancement configuration, and persistence: content
  schema, server database schema/migrations, save version/injection, content and config validation
  tests, item/recipe/quest data integrity.
- **Backend layer** — the engine (generation, rules, systems) and the server API (identity, slots,
  leases, sync), with unit, property, and API tests.
- **Frontend layer** — the UI: React panels, canvas renderer, input, sync/lease status, e2e tests,
  accessibility.

The shared save schema and protocol are the contract crossing those boundaries. Each layer is reviewed
against the others' contracts; a layer that needs a contract change reports it rather than reaching
across.

### 6.3 Determinism, saves, and replays

- All randomness comes from a seeded PRNG with derived streams per area and system. The RNG state is
  saved. The same seed plus the same commands produces the same state.
- A command log and state hash support deterministic tests and bug reports. Tests compare state hashes
  across independent runs of the engine.
- A save is a versioned snapshot validated against the shared schema on the client and the server;
  untrusted or corrupt snapshots are rejected without crashing. Every change to the snapshot shape
  ships with a migration and round-trip tests.
- The save records the generator, content, and advancement-config versions. On load, unexplored or
  partially explored areas regenerate from the seed with the current generator and the saved deltas
  are replayed; new required objects are added by a deterministic injection pass for modified areas. If a lossless
  migration is impossible, the save is rejected with a clear message instead of being loaded
  corrupted. Every iteration that changes generation ships a migration/injection test from the
  previous version.
- A player may own several game slots; each slot has its own seed, snapshot, revision, and
  generator/content/advancement versions. Only one slot holds the play lease at a time. The full server rules are
  in 6.4.
- The local cache keeps the confirmed snapshot and a separate unconfirmed tail. Autosave updates the
  tail locally and sends a server write carrying the lease/fencing token and the expected revision;
  ordinary in-flight saves are coalesced and do not block input. Play advances only while the client
  can confirm a live lease. If the lease cannot be confirmed, or a save fails or times out, the client
  pauses and accepts no new actions; on reconnect it confirms the lease and save before continuing.
  On refresh, the client restores only the confirmed snapshot and never replays the tail
  automatically. There is no offline advancement. Creating, switching, and deleting slots require the
  server. There are no manual save files; Save now only flushes the autosave.
- Death ends the active game and clears that slot's save on the client and the server (conditional on
  the lease and expected revision); other slots are untouched.

### 6.4 Server saves and concurrent games

**Player identity.** The client generates a high-entropy player key and registers it with the server;
the server stores only a hash. The key is also the recovery code, so the client can show it at any
time. The client can exchange the key for a session cookie rather than resending it on each request.
Entering the recovery code in another browser reaches the same slots. Email/password accounts and
social login are stretch goals, not v1.

**Game slots and quotas.** A game slot is one saved run: a stable id, label (the character name by
default), seed, snapshot, revision, and version metadata. A player may own several slots up to a
configurable cap (default 8) and a total stored-byte quota; each snapshot is size-limited. The slot
list shows each slot's character name, calling, class rank/stage, act, level, seed, last-played time,
and sync/lease state. An idle slot does not simulate. Only one slot per player
holds the play lease at a time. A create or save that exceeds a quota is rejected with 413 or 429 and
a clear message; deleting a slot frees its space.

**Play lease and fencing.** Playing a slot acquires a short-lived lease keyed by player, slot, session
cookie, and a per-tab client-instance id; there is at most one active lease per player. The
client-instance id lives in sessionStorage so a refresh can reattach to the same lease. Because
`window.open` can copy sessionStorage into a new tab, a loaded client runs a BroadcastChannel
handshake and regenerates its id if another live tab already uses it; that tab follows the takeover
flow. Acquisition and takeover are atomic, and the server returns an increasing fencing token. The client renews the lease with a heartbeat; same-browser tabs also coordinate through
BroadcastChannel, but the server's lease is the authority. Switching slots, starting a new game, or deleting the leased slot requires
saving/releasing first (see the atomic switch below). A second tab or browser is told that the player
is already playing and can take over only explicitly or after the lease expires; the replaced session
becomes read-only. Every save, delete, and switch carries the fencing token and expected revision; the
server rejects a stale or unleased one. A save or delete is a conditional transaction that checks the
fencing token, lease, and revision before writing. This is how "several games, one played at a time"
is enforced.

**Server authority, atomicity, and retries.** The server is authoritative. The client caches the slot
list, the confirmed active snapshot, and a separate unconfirmed tail in IndexedDB for refresh
resilience, but play advances only while a live lease is confirmed. Autosaves are coalesced and flushed on a timer, at slot
changes, and on Save now. A save with a stale revision or fencing token gets 409 or 412 and never
overwrites; the client pauses and reloads the server snapshot, or offers the local snapshot as a new
slot if the player explicitly chooses. Slot switching uses one transaction that saves the current
slot, releases its lease, and acquires the target's; a failed save leaves the current lease and save
intact. Every mutating request carries a client idempotency key, so a retry after a lost response
returns the first result and cannot create a duplicate player or slot or a false conflict. If the
lease cannot be confirmed, or a save fails or times out, play pauses and accepts no new actions;
ordinary in-flight saves are coalesced and do not block input. On reconnect it confirms the lease and
save before continuing. On refresh, the client restores only the confirmed snapshot and never
replays the unconfirmed tail automatically. There is no offline advancement and no silent merge.

**Storage model.** At minimum: `players` (id, key hash, created), `game slots` (id, player id, label,
seed, snapshot, schema/generator/content/advancement versions, revision, timestamps), and `leases` (one per player,
with slot id, session id, client-instance id, fencing token, expiry). Quotas and per-request limits
are enforced server-side. Snapshots are JSON validated by the shared schema and size-limited; database
migrations are versioned and tested. The client never writes the database directly.

**API sketch** (final route names settled in I5; every mutation accepts an idempotency key):

| Method and path | Purpose |
|---|---|
| `POST /v1/players` | Register a client-generated player key; idempotent |
| `POST /v1/sessions` | Exchange a player key for a session cookie |
| `GET /v1/games` | List the player's slots |
| `POST /v1/games` | Create a new slot; enforces slot and byte quotas |
| `GET /v1/games/:id` | Load a slot snapshot |
| `PUT /v1/games/:id` | Save with expected revision and lease/fencing token |
| `DELETE /v1/games/:id` | Delete with expected revision and, when leased, the lease |
| `POST /v1/games/:id/lease` | Acquire, heartbeat, or release the play lease |
| `POST /v1/games/:id/switch` | Atomically save current, release its lease, and lease this slot |

Every slot request is authorized for its owning player. Slot ids and player ids are unguessable. A
save is rejected if it is too large, exceeds a quota, fails schema or version validation, carries a
stale revision or fencing token, or comes from a session without the lease.

### 6.5 Content data

Rules live in code; content lives in typed data modules with stable ids. Effects register pure
handlers by id. Load-time and test-time validation catches missing references, duplicate ids, cycles
in skill trees or quest chains, unreachable recipes, missing item sources, unachievable class
stages/ranks, quest objectives that cannot be satisfied, and finale recipes or stations that are
locked behind choices the player might not have made (a reachability check covers both branches of
every exclusive tier that can gate a finale part). The save schema and API protocol live in
`shared/`; the server validates every snapshot, version, and request against them. There is no
dynamic code evaluation in content.

**Advancement configuration.** All progression parameters live in one file,
`config/advancement.json`: ability baselines, per-calling creation pools, the 1–20 creation cap and
uncapped upgrade setting; ability training curves, derived-stat coefficients and soft-cap curves
(HP, carrying, Speed movement, accuracy, evasion), ability-check modifiers, check-DC tables, and
challenge-scaling curves; skill level and tree-tier thresholds; class rank/stage counts, each
calling's class stage base cost, the stage multiplier (`stageXpMultiplier`, default 1.5; every
stage-up, including across rank boundaries, costs 50% more than the previous), class-XP weights, and
class-XP award bands that may scale by calling, rank, and content tier; stage/rank bonus values and
skill-node effect values; character-level thresholds and insight; and XP award and training-practice
bands for actions, kills, discoveries, quests, and class contributions. The rule is simple: if a
number changes how fast a character progresses or how a progression-gated check is calculated, it
belongs in this file. Content modules may reference these values but must not redefine them; no
advancement number is hard-coded elsewhere. A validation test checks the schema and the invariants:
five ranks × five stages; the 1.5 multiplier on every stage-up including rank boundaries; creation
cap 1–20 and no upgrade cap; for every calling, each baseline is within 1–20 and the creation pool is
no larger than the total headroom (`Σ(20 − baseline)`), so the wizard is always feasible; and the
check/soft-cap curves remain monotone. Every iteration that adds or changes a progression number
extends this file and its validation tests in the same change. The config has its own version
recorded in saves; a config change that alters saved progress bumps the version and ships migration
or rejection tests. Balance changes to advancement are config-only PRs.

### 6.6 Testing and CI

CI runs lint, typecheck, unit/property tests with branch coverage for the client and the server,
content validation, production builds for both, and the Playwright suite against a local server. The
quality gate is **branch coverage above 85%** (85.0% fails) for testable client and server source, plus
edge cases alongside happy paths. Bug fixes are test-first: add or update the test that reproduces
the bug, confirm it fails for the expected reason, then change the code; the test and fix ship
together in the same pull request. Any condition stated with "should" or "must" gets a test that
asserts it. Entrypoint bootstrap and thin platform adapters (canvas blit, database driver wrapper)
are the only coverage exclusions, and they are listed in the config with a reason.

- Unit tests for rules: movement, checks, combat, training, trees, classes, crafting, quests, saves,
  rest, and hunger.
- Advancement tests: `config/advancement.json` schema and invariants (5 ranks × 5 stages; the 1.5
  multiplier on every stage-up including rank boundaries; creation cap 1–20; no upgrade cap; per-calling
  baselines within 1–20 and creation pool within total headroom), class stage thresholds and rank
  boundaries, class XP from favored abilities/skills and signature actions only, class XP award
  scaling, creation point allocation and every new-game route through the wizard, checks above 20 and
  scaling DCs, derived-stat soft caps, character-level thresholds, and no hard-coded progression values
  in code or content.
- Server tests: player key registration and hashing, session creation, per-player authorization,
  slot isolation, lease acquire/expiry/takeover, fencing tokens, same-browser tabs and two-browser
  sessions, stale-revision 409/412s, idempotency and lost-response retries, conditional delete,
  atomic switch, quota and payload limits, refresh restoring only the confirmed snapshot, in-flight
  and timed-out saves, window.open tab-id detection, and database migrations from every prior schema.
- Integration tests: pause/resume on a lost server connection, server restart, death deleting only
  the active slot, local-save import, abandon of a server slot, and cross-slot isolation.
- Save tests cover round-trips, corrupt input, migrations, and generator/content additions that change
  already-generated areas.
- Property/golden tests: generation invariants, determinism, generation over many seeds, save
  round-trips, quest validity, crafting conservation, finale reachability, no orphan content.
- Headless bot runs: random-legal-action runs over many seeds assert invariants and catch crashes; a
  scripted critical-path run parameterized by calling proves the story is completable for every
  calling; goal-directed bots gather the run-shape and balance statistics in Section 8.
- Camera tests: target/ease/clamp math, map dimensions above both viewports, and visible-only
  rendering.
- Playwright: shell and flows at 1024×768 and 1440×900 against the local server, including keyboard-only
  movement, targeting, dialogs, journal, crafting, save/reload, the creation wizard (name, calling,
  creation point pool validation), player registration and recovery, two slots with switching, a lease
  conflict, pause/reconnect, refresh recovery, sync status, camera scrolling across the town before
  any area transition, clamping at map edges, and every overlay state at 1024×768.
- Content validation runs as its own test target and is part of the PR gate.

### 6.7 Performance budget

Area generation under 100 ms on a typical desktop; the large outdoor town meets the same budget;
typical action resolution under 10 ms; map redraw and the eased camera scroll stay within one 60 fps
frame; first load under two seconds from a local build. Only the camera window is drawn, never the
whole map. Save writes hit the local cache
immediately and coalesce server writes; typical server acknowledgement is under 500 ms and the client
stays interactive while a save is in flight. The slot list loads under 500 ms on a local server; lease
heartbeats and conflicts never block input. The server is a single instance in v1; no horizontal
scaling target. Budgets are checked with generous CI limits to avoid flakiness and tighter local
measurements during I15–I16. Automated coverage for the measurable items, including browser
frame/redraw/camera measurements and lease heartbeat/conflict input tests, the CI ceilings, and the
recorded local measurements are in [PERFORMANCE.md](PERFORMANCE.md). The 60 fps target is a local
measurement; CI asserts generous ceilings. Full-act timing, natural recipe-tier progression, and
class-XP measurements were not measured by the automated budgets; their I16 release-validation
checks were waived by the product owner on 2026-12-27 and were not executed.

### 6.8 Security and privacy

The browser is untrusted; the server is authoritative for identity and saves. All traffic is over
HTTPS. Player keys have high entropy, are stored only as hashes, and act as bearer credentials;
sessions use HttpOnly, Secure, SameSite cookies, and mutating requests check their origin. Every slot
request is authorized for its owning player, and ids are unguessable. Request bodies are size-limited,
schema-validated, and version-checked; saves require the lease and the current revision. Rate limits
protect the identity and save endpoints. Logs avoid keys and save contents. The database is backed up
and the player can delete slots and all player data. The server never executes content, game code, or
user-supplied scripts. No analytics, ads, telemetry, or third-party runtime scripts. React escapes
displayed text; content is data, not code. A lost connection pauses play rather than diverging from
the server save; retries are idempotent and stale writes are rejected. Slot and byte quotas cap the
storage one player can consume.

## 7. Iterations

Each phase below is a milestone. An iteration is not one giant pull request: the lead splits it into
atoms, and each atom travels through the normal plan → code → commit → review → merge loop. The
phase order is deliberate: a playable slice of the two worlds first, then the save service, then the
character growth systems that the later content depends on, then the crafting and story layers.

Feature content lands with the system that needs it. The breadth pass in I14 fills only the remaining
counts to the floor (no new systems), and I15 runs the bots and playtests. The iteration content
schedule:

| Content family | Lands in |
|---|---|
| The world sliver, the large scrolling town, the cave network | I1, I2, I3 |
| Items, light, and the local save cache | I4 |
| Server saves, player identity, server slots, sync, and the active-play lease | I5 |
| Monsters, combat, XP, rest and the day clock, initial advancement config (character-level, XP, insight) | I6 |
| Eleven abilities, ability/character advancement config, Study, Reflect, Lift/Force, Sprint, Climb/Vault, encumbrance | I7 |
| Initial screens (name, calling, ability points), five-rank/five-stage class progression with class XP, advancement config extension, skill/tree framework, content for the actions that exist | I8 |
| NPCs, dialogue, vendors, quests, Act 1, the four social and field callings' content, social/musical training | I9 |
| Standing-site message and toggleable on-screen map legend | I9.5 |
| Toggleable context-aware available-actions panel | I9.6 |
| Cooking and Weaponsmithing (full trees, recipes, stations, recipe-tier-2 finale parts), hunger, mining/foraging nodes, Emberfall food/forge quests, and the Hearth Cook and Garage Smith content | I10 |
| Alchemy and Projectile Crafting (full trees, recipes, stations, recipe-tier-2 finale parts), potions/ranged combat, and the Hobby Alchemist/Basement Fletcher content | I11 |
| Electronics and Enchanting (full trees, recipes, stations, recipe-tier-2 finale parts) and the Tinkerer and Curio Keeper content | I12 |
| Act 4, the finale, the endings, and the content the finale requires | I13 |
| Content breadth to the v1 floor: the rest of the side quests, deep locations, monster and item definitions, recipes, and skill-tree nodes | I14 |
| Encounter-bot baseline per calling and act, full new-game-to-ending critical path, and balance report | I15 |
| Accessibility, polish, release, and full-act time, natural recipe-tier, and class-XP validation | I16 |

A content family missing from its scheduled iteration fails that iteration; moving it is a plan
revision. Any iteration that adds or changes a progression parameter extends
`config/advancement.json` and its validation tests in the same change.

### Phase A — A world to move in (I0–I3)

**I0 — Foundation.**
*Ships:* the pnpm workspace (client root, `server/`, `shared/`), the static client shell (Vite,
React, TypeScript strict), server and shared package scaffolds, test/lint/format tooling, Playwright
harness, CI extended to lint, typecheck, unit tests, build, and browser smoke for the workspace, and
the responsive empty game shell.
*Done when:* `pnpm dev` serves the shell; 1024×768 and 1440×900 show the layout with no horizontal
scroll and the map pane mounted; the workspace builds; all checks pass in CI; the loop-preset tests
still pass.
*Evidence:* workspace build, viewport smoke tests, coverage configuration, CI green.

**I1 — First playable: the gate.**
*Ships:* the pure engine core (state, seeded RNG, tile grid, command dispatch, turns), 8-direction
movement and collision, a generated sliver of the backyard and one generated cave level joined by a
portal (open in the prototype; I9 puts the story gate on it), canvas glyph rendering with field of
view and remembered tiles, a clamped follow camera, keyboard input, and a new-run flow that shows the
seed.
*Done when:* a new run starts in a unique yard; the portal enters a unique cave and returns; FOV and
collision work; the camera follows and clamps at map edges; the same seed reproduces the same world; a
browser smoke test can start a run, move, and cross.
*Evidence:* determinism, movement/collision, reachability, FOV, display-grid and camera tests;
Playwright portal smoke at 1024×768.

**I2 — The town.**
*Ships:* the town generator — one large, contiguous outdoor map at least 168×72 tiles (three minimum
visible maps in both dimensions), road grid, blocks, lots, house footprints, enterable interiors
(doors, rooms, furniture placeholders, reserved kitchen/garage), yards, fences, trees, the player's
home (with a bed, kitchen, Study desk with books and notes, mirror, and a Reflect corner), and the
backyard portal — plus house-interior areas, a reachable Reflect site in town, an area graph,
transitions, a discovered-sites map, and a follow camera that eases with each move and clamps at the
map edges.
*Done when:* the outdoor map meets the minimum size independent of the viewport; the camera scrolls
with the player continuously and clamps at the edges; every lot is reachable from a street, every
house has a working door and exit, the portal is reachable from home, the home's Study and Reflect
objects and the town Reflect site are reachable, interiors are enterable, and two seeds produce
different towns; the generator cannot soft-lock the run.
*Evidence:* large-map dimensions, camera follow/ease/clamp, connectivity, door access, portal
reachability, Study/Reflect placement, determinism, golden-seed snapshots, property tests over many
seeds; Playwright walk across a viewport boundary at 1024×768 and 1440×900.

**I3 — The caves.**
*Ships:* the cave-world generator — a graph of levels with NetHack-style rooms and corridors, stairs,
some shafts, branch levels, special-site templates (settlement, shrine, lake, nest; resonator added
in I13), depth bands, at least one reachable Reflect site and some note-bearing Study objects in the
special sites, persistent level state, and a discovered-levels overmap.
*Done when:* from the portal a player can descend at least five levels and return along explored
paths, reach side branches, and find sites; levels are connected and fully reachable; the cave
Reflect and Study objects are reachable; each seed produces a different network; levels generate on
demand and persist.
*Evidence:* connectivity/stairs, Study/Reflect placement, determinism, persistence, property tests,
generation timing.

### Phase B — Saves and a character who changes (I4–I8)

**I4 — Pack and provisions.**
*Ships:* items (ids, tags, weight, stacks, quality field), inventory, equipment slots (weapon, body,
light, charm), pickup/drop/use, light sources and darkness, loot-table placement, and one local save
cache: versioned IndexedDB snapshots recording generator and content versions, validation, autosave,
and an explicit abandon action that clears the cache.
*Done when:* items spawn, move, equip, and work; light changes FOV; a reload resumes the current game
exactly; abandon clears the cache; invalid saves are rejected safely; the save format records
generator and content versions and has a migration path.
*Evidence:* inventory/equipment, light/FOV, save round-trip/corruption/migration, abandon, determinism;
Playwright save/reload.

**I5 — The save service.**
*Ships:* the server API and database (players, game slots, revisions, leases, quotas), a
client-generated player key and recovery code, authenticated slot endpoints (list, create, load, save,
delete, switch, lease), server-authoritative saves with lease/fencing and expected-revision checks,
a per-player play lease keyed by client instance so only one session can play at a time, idempotent
retries, atomic switch and conditional delete, slot and byte quotas, and the client layer: cached
slots, split confirmed/unconfirmed cache, sync/lease/paused indicators, pause on failed or timed-out
saves or a lost lease, a Save now action, a Games screen (create, select, park, delete/abandon, copy
the recovery code), and import of an existing local save as the first server slot. After import, abandon
is the lease/revision-conditional delete of the server slot.
*Done when:* a player's slots survive a browser change (via a recovery code) and a server restart;
the I4 local save imports as a slot; a player can own several saved games but hold only one play
lease; same-browser tabs and a second browser cannot write while another holds the lease; stale saves
and deletes are rejected and never overwrite newer state; a switch saves the current slot, releases
its lease, and acquires the target's atomically, and a failed save leaves the current lease and save
intact; retries after lost responses are idempotent; quota limits are enforced; Save now reports a
server confirmation or a pause; ordinary in-flight saves coalesce without blocking input; a refresh
restores only the confirmed snapshot and offers the tail as a new slot or discards it; abandoning an
imported or server slot deletes it only with the current lease and revision; deleting one slot cannot
touch another; no actions advance after a save fails, times out, or the lease is lost.
*Evidence:* API tests (identity registration, authorization, slot isolation, leases/fencing, two
tabs and two browsers including a window.open clone, revision conflicts, quotas, idempotency/lost
responses, atomic switch, conditional delete/abandon, atomic saves, payload and version validation),
database migration tests, server restart, local save import, refresh/tail recovery tests, in-flight
and timed-out save tests, and Playwright against a local server (new player, recovery code, two slots,
switching, pause/reconnect, refresh, conflict, quota error).

**I6 — Danger and experience.**
*Ships:* monsters with depth-appropriate species, spawn tables, AI (wander, chase, attack, flee),
bump melee and basic thrown attacks, HP, death, kill XP, the character-level curve with +HP and one
insight token per level from the new `config/advancement.json`, the in-game day clock, resting at beds
and campfires (placed by the generators; safe places only; restores HP, advances the day; no rest next
to hostiles), combat log, and the run-end summary that clears the active slot's save and releases its
lease.
*Done when:* monsters spawn, pursue, attack, and can be killed; the active game ends when the player
dies, its slot is cleared, and other slots are untouched; XP levels the character and banks insight
from config thresholds; a valid rest restores HP and advances the day, while a refused rest does not
advance the day; combat is deterministic; encounters at each depth are survivable with the gear
available.
*Evidence:* combat math, AI transitions, death/permadeath and slot-clearing scope, XP curve from config,
rest/day advancement, refused-rest no-advance and no-repeat, spawn constraints, fuzz-bot runs;
Playwright fight.

**I7 — Abilities that grow.**
*Ships:* all eleven abilities with practice pools, automatic increases, challenge scaling, no
practice from trivial actions, no practice reset on rest, no upper cap on upgrades, save persistence,
the config extended with ability training curves, check modifiers, check-DC/challenge curves, and
derived-stat soft-cap curves, ability checks (d20 + ability modifier versus DC), derived stats (HP, carrying, accuracy,
evasion, movement allowance, damage, social, lore, magic, crit/loot), carrying and lifting rules
(capacity from Strength, over-capacity penalties and training, Lift and Force actions, heavy objects
and forceable doors placed by the generators), Study and Reflect actions (bound to the Study and
Reflect objects guaranteed in both worlds), Sneak, Sprint, and Climb/Vault actions (fences, ledges,
and rubble placed by the generators), the Speed-derived movement allowance and chase/flee checks, the
training hooks for the actions that exist by now (Strength via lifting and carrying; Dexterity via
fighting and fine work; Agility via dodging, Sneak, and Climb/Vault; Speed via Sprint and chase/flee;
Healthiness via endurance and eating; Intelligence via Study; Wisdom via Reflect and exploring; Luck
via calculated risk), the character-sheet UI with progress and "how to train" hints, and checks
retrofitted into combat and interaction.
*Done when:* lifting heavy things visibly raises Strength; the eight wired abilities progress
automatically with no upper cap; Study and Reflect make Intelligence and Wisdom trainable; Agility
and Speed are trainable through dodging, Sneak, Climb/Vault, Sprint, and chase/flee; the three
social/musical training sources are the only ones still to wire (I9); trivial actions and repeated
resting cannot farm training; abilities survive save/load; the ability/character advancement numbers
come only from the config file.
*Evidence:* thresholds, challenge scaling, no-rest-reset and no-trivial-progress tests, ability-check
math, derived stats, Speed movement allowance, config invariants (no upgrade cap), guaranteed
Study/Reflect/climbable-object placement, save; sheet and combat/check tests.

**I8 — Initial screens, skills, classes, and trees.**
*Ships:* the 15 skills, automatic skill level-ups, the progressive-tree framework (five tiers, two
choices per tier, tier opening at levels 2/4/6/8/10, prerequisites, exclusive tiers, effect hooks,
one pick in each newly opened tier), character level insight picks, ten callings with starting kits,
ability baselines, favored skills/abilities, five ranks (Novice, Initiate, Adept, Master, Grandmaster)
with five stages per rank and 25 stages total, class experience earned from actions using favored
skills, favored abilities, or signature actions, the 50% stage-up cost progression across every
stage-up including rank boundaries (base and multiplier in config), automatic stage-ups, two
specializations at Adept with the choice and generic specialization benefits available for every
calling, the initial new-game screens (character name, calling, creation point allocation over all
eleven abilities), the wizard validation (baseline floor, creation cap 20, all points spent,
display-safe name, feasible pool), server-slot creation on confirmation (every New Game/Create route
goes through the wizard), and the skill/class UI. The advancement config is extended with skill,
class, creation, and class-XP award parameters, including feasible per-calling baselines and pools;
trees and generic class stage/rank content are defined for all 15 skills and 10 callings, with
content filled in where actions exist by now. Calling-specific signature content arrives with its
actions in I9 (social/field callings) and I10–I12 (craft callings).
*Done when:* actions raise skills automatically, and every skill whose actions exist by now produces
tree picks that change play; class stages advance only from favored-ability, favored-skill, and
signature-action class XP; every stage-up, including rank boundaries, costs 50% more than the
previous stage-up and General XP never advances a class stage; the Adept choice and generic
specialization benefits are defined for every calling, with test harnesses reaching Adept for every
calling and live paths verified in I9; the new-game wizard collects a name, calling,
and ability allocation within the pool and creation cap, requires all points spent, and creates the
server slot after confirmation; every New Game/Create entry uses the wizard; insight buys an extra
pick only in an open, non-exclusive tier; all six crafting skills appear on the sheet; save/load
preserves trees, class XP, and ranks/stages; config invariants pass, including per-calling baseline
and pool feasibility.
*Evidence:* tier opening, prerequisites, exclusivity, skill XP, class stage thresholds and 50%
progression including rank boundaries, class XP from favored abilities/skills and signature actions,
specialization choice and generic benefits for every calling in tests, insight, creation wizard/name
validation, config invariants (including baseline/pool feasibility and every new-game route),
server-slot creation after confirmation, save, content validation for content present, property
tests.

**I8.5 — Full-color map.**
*Ships:* a central color palette covering every map tile, item, person, and creature; grass green,
streets gray, varied brown person tones, and species-specific creature colors; a display grid that
carries a deliberate color with every cell; a canvas that renders visible and remembered cells with
their colored glyph and a subtle cell-color backdrop; a deterministic name-based person tone used by
the player (and available to I9 townspeople); and color coverage plus browser-level evidence.
*Done when:* every rendered terrain tile, item, person, and creature has a deliberate color rather
than a shared monochrome default; grass, streets, people, and creatures read as specified; remembered
cells stay colored but dimmed; glyphs still carry all meaning without color; and tests cover every
tile, every creature, person-tone variation, and the rendered canvas.
*Evidence:* palette coverage tests, display-grid color tests, canvas color browser test, no color-only
information in the accessibility checks.

### Phase C — People, quests, and craft (I9–I12)

**I9 — People, quests, and Act 1. (Delivered.)**
*Ships:* the quest framework (definitions, prerequisites, visit/talk/collect/kill/deliver/skill
objectives, event-driven progress, completion, XP + item rewards paid once, journal, tracking,
markers; craft objectives are wired when crafting lands in I10), the dialogue system (nodes, choices,
conditions, effects), NPCs in town and a first cave outpost, vendors and services, coins, Act 1 "The
Ring in the Yard" and the portal gate that brings the ring online, side-quest templates (fetch, hunt,
deliver, visit) with validity checks, starter instruments and mirrors, the social/musical actions that
train Charisma, Looks, and Musicality, and the specialization and signature content for the four
social and field callings (Street Musician, Scholar, Athlete, Scrounger).
*Done when:* Act 1 is playable from new game to the first crossing through the newly active gate;
NPCs talk, give quests, and track them; every quest reward pays XP and an item exactly once;
generated side quests are achievable; all eleven abilities now have a training source; all callings
have live class-XP sources and the Adept specialization choice is verified for every calling; the
four social and field callings have working specialization content; journal and dialogue work at
1024×768.
*Evidence:* quest state machine, reward idempotency, dialogue conditions/effects, side-quest
validity, portal gate, social/musical training, calling content validation, per-calling Adept
transitions, mid-quest save/load, content validation; Playwright accept and complete a quest.

**I9.5 — Site message and map legend.**
*Ships:* a persistent message below the map naming the surface the player is standing on, the town or
cave site, any special-site role, and the stacks, counts, and qualities underfoot; a toggleable
**Legend** overlay that lists every glyph, label, color, and count actually rendered in the current map
viewport, including the player, NPCs, creatures, ground items with their ADOM item-symbol classes and
names, quest markers, and remembered terrain.
*Done when:* the site message updates on every turn and names items underfoot; the legend opens and
closes from the map, follows the actual canvas viewport (including remembered terrain), distinguishes
dormant rings and quest markers, closes with Escape, and the map keeps its supported 24-row viewport
under the site-message bar at 1024×768.
*Evidence:* tile-name coverage, standing-site message tests, viewport-legend tests, keyboard/Escape
tests, component tests, and Playwright coverage of the message and legend toggle.

**I9.6 — Available actions panel.**
*Ships:* a bottom-right **Actions** toggle that lists the actions the player can take right now —
context interaction (talk, study, reflect, groom, force, lift, or climb), pickup, rest, performance,
throw, and the sneak toggle — as rule-checked, keyboard-labelled buttons; movement and pack hints; and
live updates while the player continues to move.
*Done when:* the actions panel opens and closes from the map, shows only actions currently available,
executes each through the existing command path, updates after actions and movement, closes with
Escape back to its toggle, and never overlaps the legend panel or shrinks the supported map below its
minimum.
*Evidence:* engine action-list tests, component tests, keyboard/Escape tests, and Playwright coverage
of opening the panel, toggling sneak, and picking up an item through it.

**I10 — Cooking and weaponsmithing (Act 2 begins).**
*Ships:* the crafting framework (recipes, tag inputs, stations/tools, skill + ability check,
difficulty, turns, plain/fine/masterwork quality, failures and mishaps, practice), stations in both
worlds, cooking and weaponsmithing with their full five-tier trees, recipes, and recipe-tier-2 finale parts,
mining nodes and ore, foraging nodes and Survival practice, the hunger and satiety rules in 4.7, the Hearth Cook and Garage Smith
specialization and signature content, and Act 2's opening: Emberfall and its food and forge quests.
Tier-1 recipes are the basic band and work from level 1; each tier from 2 to 5 unlocks from either
branch of that tier's skill-tree nodes. I10's recipe sources are starting knowledge and tree nodes;
written notes, NPC instruction, and quest-reward recipes remain later content. Portable cook and
forge kits cover the basic band until those sources arrive. Hunger burns satiety each turn, stops
natural healing while hungry, reduces movement while famished, deals damage while starving, and
burns extra satiety on rest.
*Done when:* a player can gather ingredients, cook a meal, and watch Cooking advance automatically
with a tree pick offered; can forge and equip a melee weapon; failures and mishaps occur and matter;
hunger has the documented stages and effects when fed and when starving, meals grant their well-fed
check bonus, and resting burns satiety; mining trains Strength;
stations and ingredients are available; the recipe-tier-2 finale parts for both lines exist; save preserves
all crafting state.
*Evidence:* recipe/input, quality/failure, station checks, hunger, mining, skill advancement from
crafting, calling content, content validation (recipes reachable, at least eight per line across
tiers, all ingredients obtainable, recipe-tier-2 finale parts present), save; Playwright cook and craft.

**I11 — Alchemy and projectile weapons (Act 2 closes, Act 3 opens).**
*Ships:* alchemy (healing, buff, resistance, and utility potions; reagents; alchemy stations; failure
sludge and backlash), projectile crafting (bows, crossbows, slings, ammunition, fletching, special
tips), ranged combat with ammo, both full five-tier trees, recipes, and recipe-tier-2 finale parts, the Hobby
Alchemist and Basement Fletcher specialization and signature content, and the turn of Act 2 into
Act 3 as the Current falters in both worlds. Alchemy failures bottle sludge and critical failures
backlash; potions heal, grant the well-fed check buff, reduce incoming damage, or restore satiety.
Ranged weapons fire with a matching equipped weapon and ammo, consume one piece of ammunition per
shot, and train Ranged; the Actions panel lists each visible target and F fires at the nearest.
Broadhead arrows cover special tips. Warding softens monster attacks. Act 2 closes when both
Emberfall quests are complete; telling Millbrook and the cave scout opens Act 3. I11's recipe sources
are starting knowledge and tree nodes, with notes, NPC, and quest-reward recipes remaining later.
*Done when:* a player can brew a useful potion and craft and use a projectile weapon with ammo; both
skills train and level; ranged attacks consume ammo; materials and stations are available in both
worlds; the recipe-tier-2 finale parts for both lines exist; save preserves all state.
*Evidence:* potion effects, mishaps, ammo/combat, quality, calling content, content validation, save;
Playwright ranged attack or potion use.

**I12 — Electronics and enchantment (Act 3 closes).**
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

I12 ships powered workbenches, an enchanting bench, cave ley sites, and portable electronics and
enchanting kits. Signal lanterns raise the equipped light radius and the visible FOV; charms and wands
carry per-stack charges, spend them on invoke, can backlash, and can be recharged with a field repair
kit. Tinkerer and Curio Keeper have kits and signatures. After **The Failing Current**, **Hold the
Line** asks for an electronics device and an enchanting ward; completing it reveals the Hollow
Warden's connection to the Resonator and begins Act 4. I12 tells the town outages and cave floods
through that quest; dedicated global hazard tiles and defense mechanics remain future work. Sensors
and powered mechanisms are craftable parts for this line, shock weapons use their weapon damage, and
charges stand in for separate cooldowns.

### Phase D — The story and release (I13–I16)

**I13 — The Unmaking (Act 4, finale, endings).**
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

I13 adds The Resonator at depth 9 beneath the Root, the Hollow Warden, and Resonator shades. **The
Unmaking** lists every finale part's skill tier, station, and recipe source, then **Face the Warden**
turns on the Warden's Bind and Seal choices. Both endings consume the six parts, set ending flags, and
end the run with an epilogue varied by ending, calling, and completed side quests. The I13 test harness
runs all ten callings to an ending, checks both tier-2 tree branches for every finale part, validates
save/load at Act 4 and at an ending, and drives the same boundary in Playwright. The save schema is 10.

**I14 — Content breadth pass.**
The breadth pass filled the counts the feature iterations did not reach; no system work was deferred
here.
*Ships:* the remaining counts of the v1 content floor that the feature iterations did not reach — the
remaining side quests and side locations, cave settlements and NPCs, monster and item definitions,
recipes, and skill-tree nodes (finishing every tree to five tiers with two nodes per tier). No new
systems.
*Done when:* the v1 content floor is met; every content family is present and validated with no
orphans; the content-completion matrix is green.
*Evidence:* content-floor checklist, content validation, content-completion matrix.

I14 delivered the v1 content floor without new systems. The Still Shrine, The Sunken Mirror, and The
Hollow Nest join the main quest list as optional exploration quests beside the nine-quest chain and
are not finale prerequisites.

| Content family | v1 floor | I14 delivered |
|---|---|---|
| **Story** | Four acts; two endings with epilogue variations; 12–16 main quests; at least 12 side-quest templates | Four acts; Bind and Seal endings; epilogues vary by ending, by calling (crafting callings get a distinct line), and by each completed side quest; 12 main quests (9 chain + 3 optional exploration); 12 side-quest templates |
| **Character** | 11 abilities (creation 1–20; upgrades uncapped); 15 skills; 10 callings; 20 specializations; 5 ranks × 5 stages per calling; every skill has a five-tier tree with at least two nodes per tier; every specialization has at least one signature node | 11 abilities (creation 1–20; upgrades uncapped); 15 skills, each with a five-tier tree and at least two nodes per tier; 10 callings; 20 specializations, each with at least one signature node; 5 ranks × 5 stages per calling |
| **Crafting** | Six lines, each with at least 8 recipes across tiers 1–5; quality, failure, and a line-appropriate mishap; at least one station per line in the world; every ingredient obtainable and renewable; a tier-2 finale part per line | Cooking 8, Weaponsmithing 8, Alchemy 8, Projectile Crafting 9, Electronics 9, Enchanting 8; every line has recipes in tiers 1–5; quality, failure, and a line-appropriate mishap; stations for all six lines in the home, town, and Emberfall; every ingredient obtainable and renewable; one tier-2 finale part per line |
| **World** | One contiguous town at least 168×72 tiles with roughly 12–20 houses plus the player's home; a cave network of roughly 8–11 levels total across four depth bands with branches and special sites; at least one cave settlement; at least 25 monster types; at least 100 item definitions | 192×96 contiguous town; 14 houses plus the player's home; cave network of 11 levels total: 6 main levels plus 5 special sites (settlement, shrine, lake, nest, resonator) across four depth bands with branches; Emberfall settlement; 25 monsters; 100 item definitions |

**I15 — Bots, playtests, and balance.**
*Ships:* the encounter-bot baseline for each calling and act; the full new-game-to-ending critical
path as a regression for every calling, both endings; the playtest guide and balance report; the Act
4 class-target revision from I15 evidence.
*Done when:* the per-calling critical path runs from a new game to both endings; the encounter-bot
baseline, playtest guide, and balance report are in place; the Act 4 class target revision is
recorded with its evidence; no calling is blocked on the critical path; no critical dead ends remain.
Act time, natural recipe-tier progression, and full-act class-XP targets are not claimed measured in
I15; the product owner waived their I16 release-validation verification on 2026-12-27 and it was not
executed.
*Evidence:* per-calling critical-path regression, per-calling bot reports, playtest notes, balance
table against the targets.

The completed I15 iteration adds an encounter-bot baseline and a full new-game-to-ending critical
path. The encounter baseline is a deterministic combat bot suite with an optimized cohort and two
weaker cohorts, plus the machine-readable measurements, the [balance report](BALANCE.md), and the
[playtest guide](PLAYTESTS.md). The optimized cohort covers 140 calling/act/seed scenarios. The
casual-gear cohort keeps the optimized combat build but carries the starter plus calling kit and no
act loadout; the casual cohort carries the same kits and halves the melee/defense skill levels and
combat-ability increments. Both casual cohorts run the first seed of each act (40 scenarios each). All
220 scenarios win and reproduce exactly.

- **New-game-to-ending critical path:** `tests/unit/criticalPath.test.ts` starts every calling from a
  real new game and plays the required story chain through the ring, the first crossing, Emberfall's
  kitchen and forge, the Failing Current, Hold the Line, all six tier-2 finale parts, the Resonator,
  and the Hollow Warden to both the Bind and Seal endings. Setup grants crafting skills, abilities,
  and inventory and clears hostiles for navigation; quest state, visited areas, position, quest
  pieces, and finale parts are not injected. Movement, pickups, dialogue, transitions, quests, and
  all crafts use real engine commands.
- **Accepted I15 evidence — class target:** Act 4's required class band is Master, not Grandmaster.
  Under the fixed 25-stage, 1.5× curve and live awards, Grandmaster stage 1 costs 54,593–78,417
  cumulative class XP; the Master→Grandmaster segment alone needs 2,635–3,784 actions that train a
  favored skill and one favored ability. That is a long-tail goal. No `config/advancement.json`
  value changed; Section 8.1 was revised rather than tuning every rank against an unmeasured
  full-act progression.
- **Late-act combat:** the optimized Act 4 build's defense is 28–29 against a depth-9 maximum roll of
  22 (1d20 + 2), so the 0-damage result is real for that build. The casual-gear build (defense 26–27)
  also takes 0, but the casual build (defense 17–19) takes 15.6 average damage and ends at 90.99% HP.
  The outlier is combat investment, not gear alone and not a monster table that cannot hit. No monster
  content was changed; a full-act attrition measurement comes before any late-act offense tuning.
- **Resolved:** the cave-1 scout dead end was fixed and merged in PR #24; the bot still omits ambient
  NPCs only to keep encounters focused.
- **Not claimed measured:** Act elapsed time, natural recipe-tier progression, full-act class-XP
  targets, healing attrition, and the economy. I15 has no full-act timing or human playtest
  measurement, so the I16 release-validation verification of those run-shape targets was waived by the
  product owner on 2026-12-27 and was not executed. The
  encounter bot remains a combat encounter harness, not a full-act playtest, and the critical path
  grants skills/abilities/inventory and clears hostiles.

**I16 — Accessibility, polish, release. Delivered and released under explicit product-owner waiver; the remaining manual release validation was not executed.**
*Ships:* accessibility (keyboard-only, focus, contrast, text size, non-color cues, reduced motion,
accessible dialogs); onboarding, help, controls, seed entry; desktop browser matrix; performance;
client, save-schema, and server database migrations; the client and server deployed on one HTTPS
origin with database backup and restore; recovery-code and data-deletion flows; final docs.
*Done when:* the v1 targets and content floor in Section 8 are met; a full run plays from new game to
an ending in a browser; a second browser can restore the player and the slots, and only one can
play; server restart and restore drills pass; all gates are green (lint, typecheck, branch coverage
above 85%, unit/property, server, e2e, build); 1024×768 and 1440×900 pass; no critical bugs remain;
this plan and the README are current.
*Evidence:* final CI, e2e suite against the deployed server, bot soak, accessibility checks, manual
browser matrix, recovery/restore drill.

I16 feature work is in `main`: accessibility, focus, and dialogs; Help, controls, and seed entry;
display preferences; data deletion and recovery flows; production HTTPS deployment and security;
and backup/restore with drills. Four post-I15 player-experience additions are also in `main`:
ADOM-style default controls, the Admin keymapping menu, the server-persisted player action log, and
the run-end summary with its reason and last-10 Play log entries. A post-I15 core-rules change, not
an I16 deliverable, is also in `main`: the time, space, and hunger rescale merged in PR #46 (calendar
clock; Speed-scaled 10-second movement; 10-second actions; revised hunger timing; advancement
config version 6; save schema 12; clock migration; Section 4.7). Automated performance budgets for
the measurable Section 6.7 items, including browser frame/redraw/camera and lease heartbeat/conflict
input coverage, with CI ceilings and recorded local measurements, are in
[PERFORMANCE.md](PERFORMANCE.md). The full-act timing, natural recipe-tier progression, full-act
class-XP, full browser run, cross-browser/manual matrix, and final sign-off checks were waived by the
product owner on 2026-12-27 and were not executed. I16 is delivered and released under that explicit
waiver; future development continues.

A post-release balance change after I16, not an I16 deliverable, makes food tags explicit: all meals
and rations fully restore satiety (100/100), including all cooked meals, while fruit and other light,
non-meal snack foods restore half (50/100). The warm ration remains both a meal and a ration and
still grants Well Fed; raw cave foods keep their risks; quality still scales food effects and caps at
maximum satiety; no item is both a ration and a snack. No cooking recipe consumes more than one full
ration per output; the Smoked ration and Grandmother's pie recipes now consume one Field ration
instead of two. Cooking still combines ingredients into one output; a meal or ration output is worth
100 satiety and a snack output 50, so other snack or meal inputs can contribute more satiety than the
result. The recipe changes avoid the specific double-ration losses but do not guarantee total
conservation of all ingredient satiety. A field ration now fills satiety completely, while a snack
adds half.

#### I16 release validation checklist

Manual procedures and sign-off tables for the four waived items are in
[RELEASE_VALIDATION.md](RELEASE_VALIDATION.md). The product owner waived those items on 2026-12-27;
they were not executed. They are left unchecked and marked WAIVED, not passed. The automated evidence items below remain
recorded.

- [ ] Full new-game-to-ending browser run. Evidence: final e2e suite against the deployed server.
  **WAIVED by the product owner on 2026-12-27; not executed.**
- [x] Automated performance budgets for the measurable Section 6.7 items: large town and cave
  generation, typical engine action resolution, first load from the local build, server save
  acknowledgement, slot list load, and client input while a save is in flight. Evidence:
  [PERFORMANCE.md](PERFORMANCE.md) records the CI ceilings, local measurements, methodology, and
  limitations; covered by `tests/unit/performanceBudgets.test.ts`, `tests/unit/cave.test.ts`,
  `tests/unit/appSync.test.tsx`, `tests/unit/remoteSave.test.ts`,
  `server/test/performance.test.ts`, and `tests/e2e/performance.spec.ts`.
- [x] Section 6.7 frame and input budgets: map redraw and eased camera scroll within one 60 fps
  frame, and lease heartbeats and conflicts never blocking input. Evidence:
  [PERFORMANCE.md](PERFORMANCE.md) records the generous CI ceilings, local rAF/redraw/input-to-paint
  measurements, and what those measurements do and do not prove;
  `tests/e2e/performance.spec.ts` with `tests/e2e/frameBudget.ts` measures Chromium at both release
  viewports during camera-following movement on the large town, and `tests/unit/remoteSave.test.ts`
  covers pending heartbeats and lease conflicts with deferred API promises. A strict 16.7 ms frame
  assertion is not made in CI; the one-frame target is a recorded local measurement. The
  lease-conflict race that cleared the pause on a late save response was fixed test-first.
- [ ] Full-act timing, natural recipe-tier progression, and full-act class-XP measurements.
  Evidence: Section 6.7 measurements, bot soak, playtests, and recorded values against Section 8.1.
  **WAIVED by the product owner on 2026-12-27; not executed.**
- [ ] Cross-browser and manual matrix. Automated coverage: Chromium runs the full e2e suite at
  1024×768 and 1440×900; Firefox and WebKit run `tests/e2e/releaseSmoke.spec.ts` at 1024×768 and
  1440×900. The release smoke covers app load without horizontal overflow, seeded new-game creation,
  keyboard movement, Help/Display/Admin dialogs, a save/reload round trip, and the Act 4 Bind ending
  with the run-end summary. The manual checks not covered by automation were: real Safari on macOS and iOS (including
  pointer-opened dialog focus return, because WebKit does not focus a button on a pointer click, so
  the automated smoke exercises the keyboard path), Windows browsers, and the production deployment
  drill outside Chromium. Evidence: Playwright release-smoke matrix; manual browser matrix.
  **WAIVED by the product owner on 2026-12-27; not executed.**
- [x] UI contrast audit. Evidence: [ACCESSIBILITY.md](ACCESSIBILITY.md) records scope, method,
  thresholds, results, and limitations; `tests/e2e/contrastAudit.spec.ts` audits the rendered UI at
  1024×768 and 1440×900 with positive probe/selector coverage and self-tests, and
  `tests/unit/uiContrast.test.ts` covers static tokens, pairs, and text-entry boundaries. The audit
  fixed the top-bar status separator, input placeholder colours, the completed-quest state border,
  and resting text-input borders without changing thresholds. State borders are checked per side
  against a resting baseline; map-overlay approximation limits remain documented.
- [ ] Final clean CI and no-critical-bugs sign-off. Evidence: final CI.
  **WAIVED by the product owner on 2026-12-27; not executed.**

## 8. v1 targets and content floor

### 8.1 Run shape

Targets for a competent first run, tuned with bots and playtests. A death ends the run early; these are
the shape of a completed one.

| Act | Target time in this act | Character level | Class rank and stage | Recipe tiers expected |
|---|---|---|---|---|
| **1. The Ring in the Yard** | 20–40 min | 2–4 | Novice (stages 1–5) | none required |
| **2. The Lanternless Deep** | 45–75 min | 5–8 | Initiate–Adept (specialization on reaching Adept) | Cooking and Weaponsmithing recipe tier 1–2; Alchemy and Projectile Crafting recipe tier 1 by the end |
| **3. Echoes** | 60–90 min | 9–14 | Adept–Master (specialization chosen) | Cooking, Weaponsmithing, Alchemy, and Projectile Crafting recipe tier 2–3; Electronics and Enchanting recipe tier 1–2 by the end |
| **4. The Unmaking** | 45–75 min | 15–20 | Master (Grandmaster is a long-tail goal, not part of the Act 4 run shape) | all six recipe tier 2 required; recipe tier 3–4 improves outcomes |

A complete run is targeted at roughly 3–5 hours; a failed run at 15–60 minutes; a tutorial run to the first
crossing at 20–40 minutes. The finale requires each line's recipe tier 2; Electronics and Enchanting
open at the end of Act 3 (I12), so their Act 3 expectation is recipe tier 1–2 and they reach recipe
tier 2 during Act 4. The scripted critical path must be able to reach the finale for every calling.
Class targets are checked for every calling using the live favored-ability and favored-skill awards;
signature-action class XP and content-tier award scaling are not yet wired into live play. The
25-stage, 1.5× curve is fixed. Under the live awards, cumulative class XP reaches Novice stage 5 at
65–93, Initiate stage 1 at 106–152, Adept stage 1 at 926–1,331, Master stage 1 at 7,169–10,299, and
Grandmaster stage 1 at 54,593–78,417. The minimum favored actions to Adept/Master/Grandmaster are
74–107 / 490–705 / 3,125–4,489 (each action training a favored skill and one favored
ability); the Master→Grandmaster segment alone needs 2,635–3,784. A 45–75 minute Act 4 cannot hold
that segment, so Act 4 targets Master and Grandmaster is a long-tail goal. The Act 1–3 bands stand
as tuning goals. Act elapsed time, natural recipe-tier progression, and full-act class XP from
favored crafting/social actions are not claimed measured in I15: I15 has no full-act timing or
human playtest measurement. Their I16 release-validation verification was waived by the product owner
on 2026-12-27 and was not executed. These are tuning
goals; the content floor below is the gate.

### 8.2 Content floor

These are the minimums for a release; tuning may exceed them. They exist so "done" is inspectable.

- **Story:** four acts, two endings with epilogue variations, 12–16 main quests, at least 12
  side-quest templates.
- **Character:** 11 abilities (creation values on the 1–20 scale; upgrades uncapped), 15 skills, 10
  callings, 20 specializations, 5 ranks × 5 stages per calling. Every skill has a five-tier
  progressive tree with at least two nodes per tier; each specialization has at least one signature
  node.
- **Crafting:** all six lines with at least eight recipes each, spread across recipe tiers 1–5
  (low band 1–2, mid 3, high 4–5); quality, failure, and a line-appropriate mishap;
  at least one station per line in the world; every ingredient obtainable and renewable; a
  recipe-tier-2 finale part for each line.
- **World:** one generated town on a single contiguous outdoor map at least 168×72 tiles (three times
  the minimum visible map in both dimensions), with roughly 12–20 houses plus the player's home; a
  cave network of roughly 8–11 levels total across four depth bands with branches and special sites;
  at least one cave settlement; at least 25 monster types; at least 100 item definitions.
- **Character play:** every ability trainable through real actions; every class stage, rank, and
  specialization achievable; every crafting line usable; all six required on the critical path at
  recipe tier 2.
- **Progression:** `config/advancement.json` is the only source of progression numbers; the new-game
  wizard includes name, calling, and ability-point allocation; class ranks are Novice, Initiate,
  Adept, Master, Grandmaster with five stages each and every stage-up including rank boundaries
  costing 50% more class XP than the previous; ability upgrades are uncapped.
- **Interface:** playable at 1024×768 and 1440×900, keyboard-only, no horizontal scroll, accessible
  dialogs and focus, no color-only information; the initial creation screens collect name, calling,
  and ability points; the large outdoor town scrolls with a following camera; the Games/sync screens
  work at 1024×768.
- **Persistence:** server-backed saves with a client-generated player key and recovery code, multiple
  game slots, one active-play lease keyed by client instance, fencing tokens and expected-revision
  conflict handling, a confirmed snapshot with an explicit unconfirmed-tail recovery, pause after a
  failed or timed-out save or a lost lease, slot and byte quotas, and versioned server database
  migrations with backups; only one game per player is playable at a time.
- **Engineering:** deterministic simulation; versioned saves with migrations and advancement-config
  versions; branch coverage above 85% for client and server; CI green; server tests pass; content
  validation with no orphan content; config validation for its schema and progression invariants;
  no hard-coded progression numbers outside the config; finale reachability validated across many
  seeds and both branches of every exclusive skill-tree tier that can gate a finale part; the scripted
  critical path completed for every calling.

## 9. Risks, non-goals, and how we work

### 9.1 Risks and mitigations

| Risk | Mitigation |
|---|---|
| Scope: two worlds, eleven abilities, classes, six crafts, quests, a four-act story, and a save service is a lot of game. | Vertical slices every iteration; data-driven content; content scheduled with its system (Section 7); the v1 floor is a floor, not a wish list; stretch items are called out. |
| Generation fairness and quality: unreachable sites, dead ends, boring layouts, unachievable quests. | Invariant-checked generators with bounded retries and deterministic fallbacks; constrained quest-site placement; property tests over many seeds. |
| Balance and grind: action-based growth can be ground out or stall a run. | Challenge-scaled practice, no progress from trivial actions, no rest-based reset, diminishing returns; uncapped abilities face scaling check DCs and soft-capped derived stats; the class stage base, 1.5 multiplier, and class-XP awards are configurable; bot statistics and playtests; tuning in I15. |
| Class-stage or ability-point progression makes a rank unreachable, trivial, or unbalanced. | Class XP comes from favored abilities, favored skills, and signature actions; config stage base, 1.5× per stage including rank boundaries, class-XP award scaling, creation pool/cap, and uncapped upgrades; progression bots and playtests; save versioning for config changes. |
| Advancement values drift out of the single config or lose their required invariants. | `config/advancement.json` is the sole source; validation tests check schema, 5 ranks × 5 stages, 1.5× stage steps, creation cap 1–20, and no upgrade cap; balance changes are config-only PRs with the config version recorded in saves. |
| Save and determinism bugs across iterations. | Seeded RNG with derived streams, no clock or `Math.random` in the engine, state-hash tests, save versioning from I4, migrations for save and server database changes, lease/revision rules, and sync tests. |
| Server outage, lost identity, or concurrent-session overwrites. | The client pauses when the lease is lost or a save fails/times out; confirmed snapshot plus explicit tail recovery; exportable recovery code; short leases with explicit takeover and fencing tokens; expected-revision writes and 409 conflicts; no silent merge; slot/byte quotas; server restart, backup/restore, and conflict tests. |
| A 1024-pixel screen becomes cramped. | Layout designed at 1024 from I0, Playwright viewports at 1024 and 1440 every iteration, tabbed sidebars and overlays. |
| The large outdoor map and scrolling camera are slow or feel wrong. | Map-size tests above both viewports, visible-only rendering, pure camera target/ease/clamp math, Playwright scroll checks at 1024×768 and 1440×900, and generation budgets. |
| Content volume and content bugs. | Typed, validated content; a content test target in CI; every content-adding iteration ships its validation. |
| The full story cannot be proven playable by hand. | A scripted critical-path test harness grows with the story and runs per calling; goal-directed bots and fuzz bots catch crashes and invariants; playtests in I13–I16. |

### 9.2 Non-goals for v1

Multiplayer or co-op, leaderboards, social features, cross-player trading or sharing, named accounts
with email/password or social login, offline continuation, mobile/touch controls, gamepad support,
localization, a tileset or hand-drawn art, music and sound, full item identification, companions or
pets, modding, a level editor, and meta-progression. Stretch goals after v1: offline continuation,
named accounts (email/password, passkeys, social login), a third ending, a tile mode, sound,
identification, more callings and skills, companions, and meta-progression.

### 9.3 How we work

- The loop process in [`loop-preset/`](../loop-preset/README.md) governs delivery: plan → code →
  commit → review → merge. The lead splits each iteration into atoms; each atom is one pull request
  (one atomic layer commit, or a short ordered series of layer commits for one outcome); `main` is
  never written directly; the reviewer's approval authorizes the merge once checks are green and no
  review comment requires human input, and the next iteration starts automatically after the merge
  unless an open question about fundamental design needs a decision.
- Every request implies the pull request and merge process, even when the prompt does not mention it;
  do not stop at a local edit or commit.
- Isolate each request in its own pull request: start a new feature branch and a new pull request,
  even when an existing pull request touches the same files; never add the new work to an existing
  pull request.
- Documentation changes are code: they follow the same review, pull request, and merge rules as any
  other change.
- The loop's layers map to this repository as described in 6.2: content/persistence, engine and
  server, and UI, with tests at each boundary.
- Definition of done for an atom: the acceptance criteria in its plan are met; tests cover the happy
  path and at least one edge case; branch coverage stays above 85% for client and server; content
  validation passes; e2e covers new browser flows at 1024×768, including creation, Games, and sync
  flows; client and server builds pass; save, API, or server-database changes have contract and
  migration tests; generator/content additions that alter existing areas have a version bump plus
  migration/injection tests; progression changes go through `config/advancement.json` with its
  validation tests and version; no cross-slot or cross-player write is possible; docs and this plan
  are updated when behavior or order changes.
- Plan revisions are reviewed changes. If an iteration discovers that order, scope, or a design rule
  must change, the change is made in this document in the same pull request as the work that requires
  it, so the plan and the code never disagree for long.
- **I0 — Foundation** through **I16 — Accessibility, polish, release** are delivered; the product owner waived I16's remaining manual release-validation checks on 2026-12-27 (they were not executed), and further development continues. See the [I16 release validation checklist](#i16-release-validation-checklist) and [RELEASE_VALIDATION.md](RELEASE_VALIDATION.md).

## 10. Revision history

| Version | Date | Change |
|---|---|---|
| v1 | 2026-12-24 | Initial plan. |
| v2 | 2026-12-24 | Add server saves, player identity, multiple concurrent game slots, the active-play lease, and the save service iteration I5. |
| v3 | 2026-12-24 | Add Agility and Speed abilities, their training actions (Sprint, Climb/Vault), derived movement, and class affinities. |
| v4 | 2026-12-24 | Require the outdoor real-world town to be one large contiguous map much larger than the viewport, with a continuously following camera. |
| v5 | 2026-12-24 | Add character name and ability-point creation screens, five-rank/five-stage class XP progression (50% per stage across rank boundaries), uncapped ability upgrades, check/soft-cap curves, and the single advancement configuration. |
| v6 | 2026-12-26 | Add the I8.5 full-color map requirement: deliberate colors for every tile, item, person, and creature, with grass green, streets gray, varied brown people, and species-specific creature colors, without relying on color alone. |
| v7 | 2026-12-26 | Deliver I9: the quest framework, dialogue, town and cave NPCs, vendors, coins, Act 1 and the ring gate, side-quest templates, instruments and mirrors, social/musical training, and the four social and field callings' specialization signatures. |
| v8 | 2026-12-26 | Add I9.5: a standing-site message under the map and a toggleable legend for the characters currently visible on screen. |
| v9 | 2026-12-26 | Add I9.6: a bottom-right toggleable panel listing the actions available now and letting the player take them. |
| v10 | 2026-12-26 | Deliver I10: the crafting framework, Cooking and Weaponsmithing trees and recipes, stations and resource nodes, hunger and satiety, Emberfall and its food and forge quests, the Hearth Cook and Garage Smith callings, and the I10 save migration. |
| v11 | 2026-12-26 | Deliver I11: Alchemy and Projectile Crafting trees, potions and ranged weapons with ammo, alchemy sludge/backlash, Act 2's close and Act 3's opening, Hobby Alchemist/Basement Fletcher content, and the I11 save migration. |
| v12 | 2026-12-26 | Deliver I12: Electronics and Enchanting trees, powered workbenches, enchanting benches, ley sites, charged magic items and backlash, crafted light FOV, Tinkerer/Curio Keeper content, Act 3 completion, and the I12 save migration. |
| v13 | 2026-12-26 | Deliver I13: The Resonator, the Hollow Warden, the six-part finale chain, Bind and Seal endings and epilogues, finale-reachability and critical-path tests, and the I13 save migration. |
| v14 | 2026-12-26 | Deliver I14: content breadth to the v1 floor — 25 monsters, 100 items, 12 main quests (9 chain plus 3 optional exploration quests), 12 side-quest templates, 15 skills with five tiers and two nodes per tier, 10 callings, 20 specializations, at least eight recipes per craft line, and 5 special sites. |
| v15 | 2026-12-27 | Deliver I15: the encounter-bot baseline and balance report, the full new-game-to-ending critical-path regression for every calling and both endings, and the Act 4 class target revised to Master on I15 evidence; no advancement-config or content values changed. With no full-act timing or human playtest measurement in I15, Act time, natural recipe-tier progression, and full-act class-XP targets are not claimed measured and are verified during I16 release validation. |
| v16 | 2026-12-27 | Record I16 feature work in main and I16 release validation still open. I16 feature work: accessibility/focus/dialogs, Help/controls/seed entry, display preferences, data deletion/recovery, production HTTPS deployment/security, and backup/restore with drills. Post-I15 additions: ADOM-style default controls, Admin keymapping, server-persisted player action log, and run-end reason with last-10 Play log summary. Release validation remains open for the full new-game-to-ending browser run, performance and full-act timing/recipe/class-XP measurements, manual/cross-browser matrix beyond Chromium at 1024×768 and 1440×900, UI contrast audit, and final clean-CI/no-critical-bugs sign-off. |
| v17 | 2026-12-27 | Add the automated cross-browser release smoke: Firefox and WebKit run the focused `tests/e2e/releaseSmoke.spec.ts` at 1024×768 and 1440×900 while Chromium keeps the full e2e suite. I16 release validation remains open for the manual matrix (real Safari on macOS/iOS, Windows browsers), the production deployment drill outside Chromium, performance and full-act timing/recipe/class-XP measurements, the UI contrast audit, and final clean-CI/no-critical-bugs sign-off. |
| v18 | 2026-12-27 | Complete the automated UI contrast audit: computed-style checks at 1024×768 and 1440×900 cover the pre-run, run, sidebars, map overlays, dialogs, Games, run-end, error, focus, and selected/pressed states, text-entry boundaries, and per-side state borders against resting baselines, with positive probe/selector coverage, self-tests, and static token checks; fix the status separator, input placeholders, completed-quest state border, and resting text-input borders; record scope, method, thresholds, results, and limitations in `docs/ACCESSIBILITY.md`. I16 release validation remains open for the remaining checklist items. |
| v19 | 2026-12-27 | Add automated performance-budget coverage for large town and cave generation, typical engine action resolution, first load from the local build, server save acknowledgement, slot list load, and client input while a save is in flight; use generous CI ceilings and record local measurements, methodology, and limitations in `docs/PERFORMANCE.md`. No product performance defect was found and no production code changed. I16 remains open for full-act timing, natural recipe-tier progression, full-act class-XP, the remaining Section 6.7 frame and input budgets, the cross-browser/manual matrix, the full browser run, and final sign-off. |
| v20 | 2026-12-27 | Complete the remaining automated Section 6.7 frame and input budgets: measure rAF cadence, canvas redraw work, eased camera movement on the large town, and trusted input-to-paint in Chromium at both release viewports using generous CI ceilings with tighter local measurements; add deferred-promise controller tests for pending lease heartbeats and lease conflicts. Fix a controller race where a late successful save cleared a lease-conflict pause, reopening input without a confirmed lease. I16 remains open for full-act timing, natural recipe-tier progression, full-act class-XP, the full browser run, the cross-browser/manual matrix, and final sign-off. |
| v21 | 2026-12-27 | Record the post-I15 core-rules change merged in PR #46 (commit 8bf29d7): the time, space, and hunger rescale. It replaces the 200-turn day with a calendar clock tied to real seconds and the run seed; movement costs 10 seconds per 10-foot square at Speed 10 (1.4× diagonally, inversely Speed-scaled), other actions take 10 seconds, and a full character becomes Hungry after 3 hours, Famished 24 hours after becoming Hungry, and dies 72 hours after becoming Hungry. Advancement config version 6 and save schema 12 accompany the change, with clock migration; Section 4.7, the engine-purity text, INSTRUCTIONS, tests, and the Act 4 snapshot are updated. This is not an I16 deliverable; I16 release validation remains open. |
| v22 | 2026-12-27 | Add the manual I16 release-validation procedure and evidence checklist in `docs/RELEASE_VALIDATION.md`: current automated evidence with references, explicit limits of automation, and fill-in sign-off tables for the four open items (full new-game-to-ending browser run; full-act timing/recipe/class-XP measurements; real-browser matrix and production deployment drill outside Chromium; final clean-CI/no-critical-bugs sign-off). Link it from the I16 checklist and README docs table. Automated validation is recorded; the four manual items remain open and I16 is not delivered. |
| v23 | 2026-12-27 | Record the product owner's explicit waiver of the remaining I16 manual release-validation requirements and release I16 under that waiver. The four manual items in `docs/RELEASE_VALIDATION.md` were waived on 2026-12-27 and were not executed; this is an explicit product-owner decision, not evidence that those checks passed. Automated evidence, limitations, and the historical release-validation records are preserved. Future development continues. |
| v24 | 2026-12-27 | Add post-I16 Events confirmations for successful pickup, drop, equip, and unequip actions using the real item name and stack quality/count, while preserving the existing use, eat, drink, invoke, perform, throw, fire, craft, and vendor messages without duplicates; no save-schema, migration, Play log, gameplay, RNG, inventory, or quest changes. |
| v25 | 2026-12-27 | Add a post-release balance change after I16 with explicit ration and snack food tags: all meals and rations fully restore satiety (100/100), including all cooked meals; fruit and other light, non-meal snack foods restore half (50/100); the warm ration remains both a meal and a ration and still grants Well Fed; raw cave foods keep their risks; quality still scales food effects and caps at maximum satiety; no item is both a ration and a snack. No cooking recipe consumes more than one full ration per output; the Smoked ration and Grandmother's pie recipes each consume one Field ration (down from two). Cooking still combines ingredients into one output; a meal or ration output is worth 100 satiety and a snack output 50, so other snack or meal inputs can contribute more satiety than the result. The recipe changes avoid the specific double-ration losses but do not guarantee total conservation of all ingredient satiety. A field ration now fills satiety completely and a snack adds half. Not an I16 deliverable. |
