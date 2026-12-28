# I15 playtests — bot encounters and QA notes

Status: part of completed I15. This document covers the encounter-bot baseline. The suite covers an
optimized cohort plus casual-gear and casual cohorts that isolate combat investment, all through
real engine commands, with a deterministic metrics fixture. The measurements are encounter-level,
and the Section 8.1 target revision is I15 evidence. The encounter-bot baseline does **not** change
`config/advancement.json`, the engine, or content; config/content tuning has not started. The
balance reconciliation is in [BALANCE.md](BALANCE.md).

**Historical I16 waiver note (2026-12-27):** the I16 release-validation measurements referenced in
this guide were waived by the product owner and were not executed. The I15 record that they were not
measured remains historical. See [RELEASE_VALIDATION.md](RELEASE_VALIDATION.md).

The I13 per-calling finale regression in `tests/unit/finale.test.ts` remains the finale-chain
regression. The new per-calling critical-path regression in `tests/unit/criticalPath.test.ts`
covers a new game to both Bind and Seal endings through real movement, quests, dialogue, and crafts;
its setup grants skills, abilities, and inventory and clears hostiles for navigation. The
encounter-bot suite supplements both.

## Files and how to run

| File | What it does |
|---|---|
| `tests/unit/botHarness.ts` | Real-command bot: equip the best weapon/body/light, heal with carried items, approach and attack hostiles, explore, and expose deterministic metrics. |
| `tests/unit/botScenarios.ts` | Act/calling loadouts, optimized and casual cohort builders, and staged cave encounters using the real cave generator and real spawn-band monsters. |
| `tests/unit/bots.test.ts` | Strict suite: cohort coverage across callings, acts, and seeds, two-run determinism, no stuck states, gear selection, healing, and fixture drift. |
| `tests/unit/botMetrics.json` | Machine-readable measured results (schema v2: cohort metadata, one row per calling and act per cohort, per-seed arrays, and summaries). |
| `tests/unit/criticalPathHarness.ts` | Real-command new-game-to-ending driver: walks, talks, picks up items, and crafts through the engine; setup grants crafting skills, abilities, and inventory and clears hostiles for navigation. |
| `tests/unit/criticalPath.test.ts` | Per-calling regression: every calling runs from a new game to both Bind and Seal endings, and a setup check confirms only progression and resources are granted. |

Commands:

```bash
pnpm exec vitest run tests/unit/bots.test.ts
UPDATE_BOT_METRICS=1 pnpm exec vitest run tests/unit/bots.test.ts
BOT_REPORT=1 pnpm exec vitest run tests/unit/bots.test.ts
pnpm exec vitest run tests/unit/criticalPath.test.ts
```

- The first command runs the suite. Every encounter is built and fought twice, so the determinism
  test alone performs 440 bot runs (280 optimized, 80 casual-gear, 80 casual).
- The second regenerates `tests/unit/botMetrics.json` after an intentional change to the bot,
  encounter, or content that feeds the measurements.
- The third prints the per-act summary tables while running the same suite.
- The last command runs the per-calling critical-path regression from a new game to both Bind and
  Seal endings.
- On the authoring machine the determinism test took about 16 seconds and the whole file about 20
  seconds. The suite asserts every calling/act outcome is `win` or `loss`, never `stuck` or
  `timeout`.

## Bot contract

The bot starts from a prepared encounter state and then plays only through the real command
dispatcher. It does not directly edit monster health, kills, turn counts, or inventory during play.

What it sets up before the first fight:

1. **Act profile.** Act, cave level, depth/spawn band, character level, class rank/stage, melee and
   defense skill levels, ability training increments, seeds, added gear, and healing kit.
2. **Character.** `autoSpendRemaining` spends the calling's creation pool from its baseline, matching
   the wizard's **Spend remaining**. The character then gains XP, class XP, the Adept specialization
   (where applicable), ability training, skill training, and regular skill-tree nodes through the
   real progression APIs. Combat-ability increments are +0/+1/+2/+3 by act. Melee and defense nodes
   are picked one branch per open tier.
3. **Gear.** The act loadout is added to the calling's starting kit and the common starter kit. The
   bot itself must select the best item and issue the real `equip` commands.
4. **Encounter.** The real cave generator produces the act's level. The real spawner selects the
   seed's species and count from that depth's spawn band. The player starts at the real map arrival;
   the two hostiles are staged into the opening field of view (Chebyshev distance 2–5) so the run
   measures combat rather than a long cross-map search. Ambient NPCs are omitted (see the cave scout
   finding below); loot and the full cave map are generated normally.

What the bot chooses each turn:

1. If a hostile is adjacent and a single melee hit will kill it, attack before healing. Otherwise, if
   HP is at or below 40% of max HP, use the best real healing item: prefer items without backlash,
   then the smallest heal that covers the missing HP, then the largest heal. Items are consumed with
   the real `use`/eat/drink/invoke path.
2. Target the nearest visible hostile (ties: lower HP, then id). If adjacent, move into it to attack.
   Otherwise take a BFS path to an adjacent tile, blocking NPCs, transitions, and visible monsters.
3. If no hostile is visible, pursue the last seen hostile position, then walk to the nearest
   reachable unexplored tile, then sweep remembered ground outside the current field of view.
4. Recompute visibility from the current player position and light after the monster phase; the
   engine ends a turn with monster movement without refreshing `visible`.

Metrics recorded by each run: outcome, turns, HP remaining/max HP, kills, monsters remaining, damage
taken (parsed from real combat/mishap log messages), healing items used and their ids, attacks,
exploration moves, gear actions, XP gained, levels gained, class stages gained, class XP gained,
equipped weapon/body/light, and a stuck reason. The determinism check compares both the full report
and a state fingerprint (player, turns, character, inventory, equipment, monsters, ground items, and
recent log) across two fresh builds of the same scenario.

## Act scenarios

Character progression targets follow Section 8.1's run-shape table. The optimized cohort uses
upper-bound references: Novice stage 3 in Act 1, Adept stage 1 in Act 2, Master stage 1 in Act 3,
and Grandmaster stage 1 in Act 4 as a long-tail upper bound. The revised Section 8.1 Act 4 target is
Master, so the Act 4 cohort is an upper-bound reference rather than the required target band. The
casual cohorts keep the same granted ranks to isolate combat investment. These ranks are granted
with real `gainClassXp` and do not prove the rank is reachable by play (see
[BALANCE.md](BALANCE.md)).

### Cohorts

| Cohort | Gear | Melee / defense | Combat ability increments | Seeds |
|---|---|---|---|---|
| optimized | Act loadout + starter kit + calling kit | 2 / 4 / 6 / 8 | +0 / +1 / +2 / +3 | all act seeds |
| casual-gear | Starter + calling kit (no act loadout) | 2 / 4 / 6 / 8 | +0 / +1 / +2 / +3 | first seed of each act |
| casual | Starter + calling kit (no act loadout) | 1 / 2 / 3 / 4 | +0 / +0 / +1 / +1 | first seed of each act |

Optimized runs 140 calling/act/seed scenarios (10 callings × 4 acts with 3, 3, 4, and 4 seeds). Each
casual cohort runs 40 scenarios (10 callings × 4 acts, first seed per act: 1, 2, 2, 1). Skill-tree
nodes are picked for every tier the skill level opens. Class ranks add HP, not defense.

### Optimized act profiles

| Act | Cave / depth / band | Level | Class rank / stage | Melee / defense skill | Combat ability increments | Seeds |
|---|---|---:|---|---:|---:|---|
| 1 | `cave-1`, depth 1, The Shallows | 3 | Novice stage 3 | 2 / 2 | +0 | 1, 11, 99 |
| 2 | `cave-3`, depth 3, The Lantern Deeps | 7 | Adept stage 1 (specialization) | 4 / 4 | +1 | 2, 11, 8675309 |
| 3 | `cave-5`, depth 5, The Drowned Galleries | 12 | Master stage 1 | 6 / 6 | +2 | 2, 3, 7, 202 |
| 4 | `cave-resonator`, depth 9, The Root | 18 | Grandmaster stage 1 | 8 / 8 | +3 | 1, 2, 7, 99 |

The seed sets were chosen so the real spawner covers every species in each act's spawn band:

- **Act 1 (The Shallows):** `dust_mite+cave_rat` (1), `cave_rat+tunnel_slug` (11),
  `cave_bat+pale_spore` (99). Band: cave_rat, cave_bat, dust_mite, tunnel_slug, pale_spore.
- **Act 2 (The Lantern Deeps):** `cave_lizard+blind_eel` (2), `cave_bat+fungi_crawler` (11),
  `goblin_scavenger+lantern_moth` (8675309). Band: cave_bat, cave_lizard, goblin_scavenger,
  blind_eel, fungi_crawler, lantern_moth.
- **Act 3 (The Drowned Galleries):** `cave_lizard+stone_brute` (2),
  `gallery_ogre+root_hound` (3), `goblin_scavenger+bone_walker` (7),
  `sporeback_boar+iron_shell_crab` (202). Band: cave_lizard, goblin_scavenger, bone_walker,
  stone_brute, iron_shell_crab, gallery_ogre, sporeback_boar, root_hound.
- **Act 4 (The Root):** `resonator_shade+chord_horror` (1),
  `resonator_shade+resonator_herald` (2), `unmaking_servitor+deep_watcher` (7),
  `deep_horror+unmaking_servitor` (99). Band: deep_horror, resonator_shade, unmaking_servitor,
  deep_watcher, resonator_herald, chord_horror.

Inventory additions and expected bot choices by act (optimized cohort; the casual cohorts carry the
starter + calling kit and no act loadout):

| Act | Added loadout | Expected final weapon / body / light | Equip actions | Healing kit |
|---|---|---|---:|---|
| 1 | `mushroom_skillet ×2`, `warm_ration ×2` | `walking_staff` / `canvas_coat` / `storm_lantern` | 2 | warm_ration, mushroom_skillet |
| 2 | `iron_sword`, `iron_maul`, `leather_armor`, `healing_tonic ×2`, `mushroom_skillet ×2` | `iron_sword` / `leather_armor` / `storm_lantern` | 2 | healing_tonic, mushroom_skillet |
| 3 | fine `iron_sword`, `copper_maul`, `iron_ringmail`, `signal_lantern`, `healing_tonic ×2`, `cave_stew ×2` | `iron_sword` / `iron_ringmail` / `signal_lantern` | 3 | healing_tonic, cave_stew |
| 4 | masterwork `rune_blade`, fine `iron_sword`, `iron_ringmail`, `signal_lantern`, `greater_healing_tonic ×2`, `preserved_feast ×2`, `current_elixir` | `rune_blade` / `iron_ringmail` / `signal_lantern` | 3 | greater_healing_tonic, preserved_feast, current_elixir |

Each calling also has its own starting kit and the common starter kit; the bot may choose a starting
item instead of an added item if it is better.

## Observed outcomes

The standard runs are full-health, two-hostile fights. The optimized cohort covers 140
calling/act/seed scenarios (10 callings × 4 acts with 3, 3, 4, and 4 seeds); casual-gear and casual
cover 40 scenarios each (10 callings × 4 acts, first seed per act).

- 220 wins, 0 losses, 0 timeouts, 0 stuck states across all three cohorts (140 optimized, 40
  casual-gear, 40 casual).
- All 220 scenarios reproduced exactly on a second fresh build (report and state fingerprint).
- Optimized totals 1,294 turns (longest 24); casual-gear totals 509 (longest 32); casual totals 764
  (longest 46).
- Standard full-health runs used **zero** healing items in every cohort; the separate wounded check
  below exercises the heal branch. This is expected for these short, staged fights but means the
  standard run shape does not test potion economy.

### Per act — optimized cohort

| Act | Cave / depth / band | Build level | Build rank / stage | Runs | Wins | Avg turns | Avg HP remaining | Avg damage taken | Avg healing items | Avg XP | Avg class XP |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | cave-1 depth 1 (The Shallows) | 3 | 1/3 | 30 | 30 | 7.27 | 90.18% | 3.4 | 0 | 30 | 7.73 |
| 2 | cave-3 depth 3 (The Lantern Deeps) | 7 | 3/1 | 30 | 30 | 7.47 | 98.48% | 1.2 | 0 | 55 | 9.8 |
| 3 | cave-5 depth 5 (The Drowned Galleries) | 12 | 4/1 | 40 | 40 | 10.82 | 99.4% | 0.6 | 0 | 90 | 19.07 |
| 4 | cave-resonator depth 9 (The Root) | 18 | 5/1 | 40 | 40 | 10.47 | 100% | 0 | 0 | 160 | 22.8 |

### Cohort comparison — matched first seed of each act

Each row is 10 runs (one per calling) on the first seed of the optimized act seed set. All runs won.

| Act | Cohort | Runs | Avg turns | Avg HP remaining | Avg damage taken | Avg healing items |
|---:|---|---:|---:|---:|---:|---:|
| 1 | optimized | 10 | 5.6 | 91.46% | 2.8 | 0 |
| 1 | casual-gear | 10 | 5.6 | 91.46% | 2.8 | 0 |
| 1 | casual | 10 | 5.6 | 90.36% | 3.2 | 0 |
| 2 | optimized | 10 | 6.4 | 99.4% | 0.4 | 0 |
| 2 | casual-gear | 10 | 12.4 | 99.71% | 0.6 | 0 |
| 2 | casual | 10 | 20.5 | 96.14% | 4.2 | 0 |
| 3 | optimized | 10 | 7.4 | 100% | 0 | 0 |
| 3 | casual-gear | 10 | 9 | 100% | 0 | 0 |
| 3 | casual | 10 | 14.3 | 97.91% | 2.7 | 0 |
| 4 | optimized | 10 | 11 | 100% | 0 | 0 |
| 4 | casual-gear | 10 | 23.9 | 100% | 0 | 0 |
| 4 | casual | 10 | 36 | 90.99% | 15.6 | 0 |

The Act 4 result separates build investment from monster tuning: the optimized (defense 28–29) and
casual-gear (26–27) builds cannot be hit by depth-9 monsters (maximum roll 22), while the casual build
(defense 17–19) takes 15.6 average damage. See [BALANCE.md](BALANCE.md) for the derivation. No monster
content was changed.

### Per calling and act — optimized cohort

#### Act 1 — The Ring in the Yard

`cave-1`, depth 1, The Shallows; level 3; Novice stage 3; melee/defense 2/2; combat ability
increments +0.

| Calling | Specialization | Max HP | Wins/runs | Avg turns | Avg HP remaining | Avg kills | Avg damage taken | Avg healing items | Avg XP | Avg class XP |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| tinkerer | — | 32.7 | 3/3 | 8.33 | 29.3 (89.83%) | 2 | 3.67 | 0 | 30 | 17.33 |
| hearth_cook | — | 36 | 3/3 | 7.33 | 32.3 (89.81%) | 2 | 3.67 | 0 | 30 | 9.33 |
| hobby_alchemist | — | 32.3 | 3/3 | 8.33 | 29 (89.71%) | 2 | 3.67 | 0 | 30 | 0 |
| curio_keeper | — | 32.3 | 3/3 | 8.33 | 29 (89.71%) | 2 | 3.67 | 0 | 30 | 0 |
| garage_smith | — | 35 | 3/3 | 5.33 | 32.3 (92.38%) | 2 | 2.67 | 0 | 30 | 6.67 |
| basement_fletcher | — | 32 | 3/3 | 6.67 | 29 (90.63%) | 2 | 3 | 0 | 30 | 14.67 |
| street_musician | — | 32.3 | 3/3 | 7.33 | 28.7 (88.7%) | 2 | 3.67 | 0 | 30 | 0 |
| scholar | — | 32.3 | 3/3 | 8.33 | 29 (89.71%) | 2 | 3.67 | 0 | 30 | 0 |
| athlete | — | 35.3 | 3/3 | 5.67 | 32.7 (92.46%) | 2 | 2.67 | 0 | 30 | 13.33 |
| scrounger | — | 32.7 | 3/3 | 7 | 29 (88.85%) | 2 | 3.67 | 0 | 30 | 16 |

#### Act 2 — The Lanternless Deep

`cave-3`, depth 3, The Lantern Deeps; level 7; Adept stage 1; melee/defense 4/4; combat ability
increments +1.

| Calling | Specialization | Max HP | Wins/runs | Avg turns | Avg HP remaining | Avg kills | Avg damage taken | Avg healing items | Avg XP | Avg class XP |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| tinkerer | tinkerer_gadgeteer | 67 | 3/3 | 8 | 66 (98.51%) | 2 | 1 | 0 | 55 | 20 |
| hearth_cook | hearth_cook_hearty_cook | 71 | 3/3 | 6 | 69.7 (98.12%) | 2 | 1.33 | 0 | 55 | 6 |
| hobby_alchemist | hobby_alchemist_healer | 67 | 3/3 | 9 | 65.7 (98.01%) | 2 | 1.67 | 0 | 55 | 0 |
| curio_keeper | curio_keeper_wardwright | 67 | 3/3 | 9 | 65.7 (98.01%) | 2 | 1.67 | 0 | 55 | 0 |
| garage_smith | garage_smith_bladesmith | 70 | 3/3 | 5 | 68.7 (98.1%) | 2 | 1.33 | 0 | 55 | 6 |
| basement_fletcher | basement_fletcher_bowyer | 67 | 3/3 | 5.67 | 66 (98.51%) | 2 | 1 | 0 | 55 | 20 |
| street_musician | street_musician_busker | 67 | 3/3 | 9 | 66 (98.51%) | 2 | 1.33 | 0 | 55 | 0 |
| scholar | scholar_naturalist | 67 | 3/3 | 9 | 66 (98.51%) | 2 | 1.33 | 0 | 55 | 0 |
| athlete | athlete_brawler | 70 | 3/3 | 5 | 69.3 (99.05%) | 2 | 0.67 | 0 | 55 | 22 |
| scrounger | scrounger_cutpurse | 67 | 3/3 | 9 | 66.7 (99.5%) | 2 | 0.67 | 0 | 55 | 24 |

#### Act 3 — Echoes

`cave-5`, depth 5, The Drowned Galleries; level 12; Master stage 1; melee/defense 6/6; combat ability
increments +2.

| Calling | Specialization | Max HP | Wins/runs | Avg turns | Avg HP remaining | Avg kills | Avg damage taken | Avg healing items | Avg XP | Avg class XP |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| tinkerer | tinkerer_gadgeteer | 100 | 4/4 | 7 | 98 (98%) | 2 | 2 | 0 | 90 | 24.5 |
| hearth_cook | hearth_cook_hearty_cook | 104 | 4/4 | 13.75 | 104 (100%) | 2 | 0 | 0 | 90 | 0 |
| hobby_alchemist | hobby_alchemist_healer | 100 | 4/4 | 7 | 98 (98%) | 2 | 2 | 0 | 90 | 0 |
| curio_keeper | curio_keeper_wardwright | 100 | 4/4 | 7 | 98 (98%) | 2 | 2 | 0 | 90 | 0 |
| garage_smith | garage_smith_bladesmith | 103 | 4/4 | 12.5 | 103 (100%) | 2 | 0 | 0 | 90 | 0 |
| basement_fletcher | basement_fletcher_bowyer | 100 | 4/4 | 13.75 | 100 (100%) | 2 | 0 | 0 | 90 | 38.5 |
| street_musician | street_musician_busker | 100 | 4/4 | 13.75 | 100 (100%) | 2 | 0 | 0 | 90 | 0 |
| scholar | scholar_naturalist | 100 | 4/4 | 7 | 100 (100%) | 2 | 0 | 0 | 90 | 0 |
| athlete | athlete_brawler | 103 | 4/4 | 13 | 103 (100%) | 2 | 0 | 0 | 90 | 80.5 |
| scrounger | scrounger_cutpurse | 100 | 4/4 | 13.5 | 100 (100%) | 2 | 0 | 0 | 90 | 47.25 |

#### Act 4 — The Unmaking

`cave-resonator`, depth 9, The Root; level 18; Grandmaster stage 1; melee/defense 8/8; combat ability
increments +3.

| Calling | Specialization | Max HP | Wins/runs | Avg turns | Avg HP remaining | Avg kills | Avg damage taken | Avg healing items | Avg XP | Avg class XP |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| tinkerer | tinkerer_gadgeteer | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 32 |
| hearth_cook | hearth_cook_hearty_cook | 142 | 4/4 | 9.75 | 142 (100%) | 2 | 0 | 0 | 160 | 0 |
| hobby_alchemist | hobby_alchemist_healer | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 0 |
| curio_keeper | curio_keeper_wardwright | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 0 |
| garage_smith | garage_smith_bladesmith | 141 | 4/4 | 14.25 | 141 (100%) | 2 | 0 | 0 | 160 | 0 |
| basement_fletcher | basement_fletcher_bowyer | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 46 |
| street_musician | street_musician_busker | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 0 |
| scholar | scholar_naturalist | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 0 |
| athlete | athlete_brawler | 141 | 4/4 | 12.5 | 141 (100%) | 2 | 0 | 0 | 160 | 88 |
| scrounger | scrounger_cutpurse | 138 | 4/4 | 9.75 | 138 (100%) | 2 | 0 | 0 | 160 | 62 |

## Wounded healing check

The suite also runs every optimized calling/act pair once with the character starting at 40% HP, using
the real spawn positions (no staging) and a 15-turn cap. All 40 runs consumed at least one real
carried healing item and stayed alive. This verifies the harness's heal branch independently of the
full-health encounters. Standard runs did not reach the 40% threshold in any cohort, so this check is
the only place healing items are exercised.

## Resolved finding: the cave-1 scout dead end (PR #24)

The cave-1 `cave_scout` could stand at `{ x: 9, y: 6 }`, the one-tile exit from the arrival clearing
at `{ x: 7, y: 6 }`, blocking a real Act 1 walkthrough. Talking did not move the scout and no quest
removed it. **PR #24 fixed and merged this** by placing the scout on a connectivity-safe tile;
`tests/unit/npcs.test.ts` now covers real placement across 1,000 seeds. The known cave-1 blocker is
fixed. The per-calling finale regression, these combat encounters, and the per-calling
new-game-to-ending critical path all pass. The critical path grants skills, abilities, and inventory
in setup and clears hostiles for navigation; movement, quests, dialogue, and crafts run through the
engine, and both endings are exercised. Full-act act-time, natural recipe-tier progression, and
class-XP measurements were deferred to I16 release validation; the product owner waived those checks
on 2026-12-27 and they were not executed.

The bot still omits ambient NPCs from combat encounters to keep each run focused and to reach the
staged hostiles. That omission is a scope limitation of the combat bot, not a workaround for a
blocker.

## Limitations and follow-ups

- This is a **combat/encounter bot**, not a full quest/crafting/social driver. It does not craft,
  accept or deliver quests, talk, vendor, rest, use ranged weapons, pick up loot, or choose
  non-combat skill nodes. Act time, natural recipe-tier progression, hunger/rest, the economy, and
  full-act class-XP measurements were deferred to I16 release validation; the product owner waived
  those checks on 2026-12-27 and they were not executed. The per-calling
  critical-path regression covers the new-game-to-ending story path with real movement, quests,
  dialogue, and crafts; it grants skills, abilities, and inventory in setup and clears hostiles for
  navigation. The I13 finale regression still covers the finale chain.
- Encounters are staged two-hostile fights. Hostile positions are moved into opening view; the real
  spawner still chooses the seed's species and count. Cross-map navigation and exploration are
  implemented but are not the main measurement path.
- Standard runs start full HP, so the heal branch is proven by the wounded check rather than by
  attrition. A future full-act bot should run multi-encounter attrition without resting. The casual
  cohort took damage in Act 4 (15.6 average) but stayed above the 40% heal threshold.
- The optimized cohort uses upper-bound references: Novice stage 3 in Act 1, Adept stage 1 in
  Act 2, Master stage 1 in Act 3, and Grandmaster stage 1 in Act 4 as a long-tail upper bound; the
  casual cohorts keep the same granted ranks to isolate combat investment. The revised Section 8.1
  Act 4 target is Master. These ranks are granted with real `gainClassXp` and are not proof a player
  can reach them. See the class-XP reconciliation in [BALANCE.md](BALANCE.md).
- The melee/defense skill levels, ability increments, and one-node-per-open-tier picks are explicit
  injected assumptions: optimized 2/4/6/8 with +0/+1/+2/+3, casual 1/2/3/4 with +0/+0/+1/+1. They are
  not earned from a full run, so a real player may be stronger or weaker.
- The optimized seed sets cover every species in each act's spawn band, but not every possible spawn
  layout. The casual cohorts sample only the first seed of each act, so they are not species-exhaustive.
  If the spawner or spawn bands change, the coverage test fails and the seeds/fixture must be
  refreshed.
- The harness recomputes FOV after the monster phase for observation. This does not consume a turn
  or issue a game command; it mirrors what a player sees on the next screen.
- This encounter-bot baseline changes no `config/advancement.json` value, engine code, or content;
  config/content tuning has not started. The Section 8.1 class target revision is I15 evidence, and
  the cohort evidence and follow-ups are in [BALANCE.md](BALANCE.md) and Section 8.1 of
  [PLAN.md](PLAN.md). The per-calling critical-path regression is in `tests/unit/criticalPath.test.ts`;
  full-act time, recipe, and class-XP measurements were deferred to I16 release validation; the
  product owner waived those checks on 2026-12-27 and they were not executed.

## QA checklist

1. Run `pnpm exec vitest run tests/unit/bots.test.ts`; confirm all seven tests pass and the fixture
   matches.
2. Run `pnpm exec vitest run tests/unit/criticalPath.test.ts`; confirm the setup check and all ten
   calling cases pass for both Bind and Seal endings.
3. Confirm the working tree has no changes under `config/` or `src/` from this baseline.
4. Inspect `tests/unit/botMetrics.json`; spot-check the cohort metadata, the per-act arrays, and the
   seed species coverage.
5. Compare the cohort rows on the matched first seed of each act; confirm the optimized and
   casual-gear Act 4 builds take no damage while the casual build does.
6. Review [BALANCE.md](BALANCE.md) for the class-XP reconciliation, the late-act combat cohort
   evidence, and the remaining unmeasured targets.
7. Treat the bot metrics as encounter evidence, not as a replacement for a full-act playtest.
