# I15 balance report — bot encounter measurements

Status: part of completed I15. This report covers the encounter-bot baseline and is generated from the
measurements in `tests/unit/botMetrics.json` plus arithmetic on `config/advancement.json` and the
fixed 25-stage class curve. The measurements are encounter-level, not full-act timings. Every
measured table comes from a real deterministic bot run; every cost and action count is config
arithmetic. The baseline adds the casual-gear and casual cohorts and records the Section 8.1 target
revision as I15 evidence. **No `config/advancement.json` value and no content was changed;
config/content tuning has not started.** The required new-game-to-ending story path is covered for
every calling and both endings by the per-calling critical-path regression; its setup grants
skills, abilities, and inventory and clears hostiles for navigation, while movement, quests,
dialogue, and crafts run through the engine. Full-act act-time, natural recipe-tier progression, and
class-XP measurements were not performed in I15; their I16 release-validation checks were waived by
the product owner on 2026-12-27 and were not executed. The companion playtest guide is
[PLAYTESTS.md](PLAYTESTS.md).

**Historical I16 waiver note (2026-12-27):** the I16 release-validation measurements referenced in
this report were waived by the product owner and were not executed. The I15 record that they were not
measured remains historical. See [RELEASE_VALIDATION.md](RELEASE_VALIDATION.md).

## Scope

These are **combat encounter** measurements, not full-act timings. Three cohorts share the same real
cave generator, spawn bands, command dispatcher, and deterministic engine:

| Cohort | Gear | Melee / defense | Combat-ability increments | Seeds |
|---|---|---|---:|---|
| Optimized | Act loadout plus the starter kit and calling kit | 2 / 4 / 6 / 8 | +0 / +1 / +2 / +3 | all act seeds (140 calling/act/seed scenarios) |
| Casual gear | Starter + calling kit (no act loadout) | 2 / 4 / 6 / 8 | +0 / +1 / +2 / +3 | first seed of each act (40 scenarios) |
| Casual | Starter + calling kit (no act loadout) | 1 / 2 / 3 / 4 | +0 / +0 / +1 / +1 | first seed of each act (40 scenarios) |

All three use the act's target level and the same granted class rank/stage. The optimized cohort uses
Novice stage 3 in Act 1, the upper end of the Act 2–3 target bands (Adept and Master stage 1), and
Grandmaster stage 1 in Act 4 as an upper-bound long-tail build. The revised Act 4 target is Master.
Class ranks are granted with real `gainClassXp`; they are **not** reachability evidence. Class rank
adds HP, not defense, so it does not drive the late-act combat result. Skill-tree nodes are picked for
every tier each skill level opens.

Other details:

- 10 callings × 4 acts; levels 3, 7, 12, 18.
- Real cave levels, real spawn-band species, and real spawn counts from the seed. Two hostiles per
  encounter, staged into the opening field of view so the run isolates combat.
- Real progression APIs build the character; the bot equips gear, heals, approaches, and attacks
  only through real engine commands.
- Standard runs start at full HP. A separate wounded check starts each calling/act at 40% HP to
  exercise healing.
- Optimized repeats every scenario twice for determinism (140 calling/act/seed scenarios, 280 runs).
  The casual-gear and casual cohorts also repeat their 40 scenarios twice (80 runs each). 220
  scenarios in total.

The encounter bot does not measure act elapsed time, natural recipe-tier progression, quests,
crafting, social actions, hunger/rest, vendors, the economy, full-act class XP from non-combat
favored actions, or full-act survival. The per-calling critical-path regression in
`tests/unit/criticalPath.test.ts` now covers the required new-game-to-ending story path for every
calling and both endings using real movement, quests, dialogue, and crafts. Its setup grants
skills, abilities, and inventory and clears hostiles for navigation. It is not an act-timing,
natural recipe-progression, or full-act class-XP measurement; I15 has no full-act timing or human
playtest measurement, and those verifications were deferred to I16 release validation; the product
owner waived those checks on 2026-12-27 and they were not executed. A full-act
progression/attrition bot is the main follow-up.

## Run-shape targets versus this build

| Act | Target time | Target level | Build level | Target class rank/stage | Optimized build rank/stage | Target recipe tiers | Measured? |
|---|---|---|---|---:|---|---|---|
| 1 | 20–40 min | 2–4 | 3 | Novice stages 1–5 | Novice stage 3 | none required | Time and recipe tiers not measured |
| 2 | 45–75 min | 5–8 | 7 | Initiate–Adept (specialization at Adept) | Adept stage 1 | Cooking/Weaponsmithing 1–2; Alchemy/Projectile 1 by end | Time and recipe tiers not measured |
| 3 | 60–90 min | 9–14 | 12 | Adept–Master | Master stage 1 | Cooking/Weaponsmithing/Alchemy/Projectile 2–3; Electronics/Enchanting 1–2 by end | Time and recipe tiers not measured |
| 4 | 45–75 min | 15–20 | 18 | Master (Grandmaster is a long-tail goal) | Grandmaster stage 1 (upper bound) | all six at tier 2; tier 3–4 improves outcomes | Time, recipe tiers, and class reachability not measured |

The class ranks above were **granted with real `gainClassXp`** to match the optimized build. They are
not evidence that a player can reach those ranks. The arithmetic below reconciles the target bands
with the live class-XP economy.

## Measured outcomes

### Per act — optimized cohort

| Act | Runs | Wins | Avg turns | Avg HP remaining | Avg damage taken | Avg healing items | Avg XP | Avg class XP |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 30 | 30 | 7.27 | 90.18% | 3.4 | 0 | 30 | 7.73 |
| 2 | 30 | 30 | 7.47 | 98.48% | 1.2 | 0 | 55 | 9.8 |
| 3 | 40 | 40 | 10.82 | 99.4% | 0.6 | 0 | 90 | 19.07 |
| 4 | 40 | 40 | 10.47 | 100% | 0 | 0 | 160 | 22.8 |

- 140/140 wins, 0 losses, 0 timeouts, 0 stuck states.
- Total 1,294 bot turns; longest run 24 turns.
- Measured damage falls steadily with act while HP remaining rises to 100%. See Outlier 2 for the
  cohort check that separates build investment from monster tuning.
- The per-calling finale regression and these combat encounters pass. The known cave-1 scout blocker
  was fixed and merged by PR #24 (see the resolved finding below).

### Per calling and act — optimized cohort

`Avg dmg taken` is the sum of hit/loss messages parsed from real combat logs. `Avg class XP` is the
class-XP award measured during the encounter, using the stage-cost accounting in the harness.

| Act | Calling | Specialization | Max HP | Wins/runs | Avg turns | Avg HP% | Avg dmg taken | Avg heals | Avg class XP |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | tinkerer | — | 32.7 | 3/3 | 8.33 | 89.83 | 3.67 | 0 | 17.33 |
| 1 | hearth_cook | — | 36 | 3/3 | 7.33 | 89.81 | 3.67 | 0 | 9.33 |
| 1 | hobby_alchemist | — | 32.3 | 3/3 | 8.33 | 89.71 | 3.67 | 0 | 0 |
| 1 | curio_keeper | — | 32.3 | 3/3 | 8.33 | 89.71 | 3.67 | 0 | 0 |
| 1 | garage_smith | — | 35 | 3/3 | 5.33 | 92.38 | 2.67 | 0 | 6.67 |
| 1 | basement_fletcher | — | 32 | 3/3 | 6.67 | 90.63 | 3 | 0 | 14.67 |
| 1 | street_musician | — | 32.3 | 3/3 | 7.33 | 88.7 | 3.67 | 0 | 0 |
| 1 | scholar | — | 32.3 | 3/3 | 8.33 | 89.71 | 3.67 | 0 | 0 |
| 1 | athlete | — | 35.3 | 3/3 | 5.67 | 92.46 | 2.67 | 0 | 13.33 |
| 1 | scrounger | — | 32.7 | 3/3 | 7 | 88.85 | 3.67 | 0 | 16 |
| 2 | tinkerer | tinkerer_gadgeteer | 67 | 3/3 | 8 | 98.51 | 1 | 0 | 20 |
| 2 | hearth_cook | hearth_cook_hearty_cook | 71 | 3/3 | 6 | 98.12 | 1.33 | 0 | 6 |
| 2 | hobby_alchemist | hobby_alchemist_healer | 67 | 3/3 | 9 | 98.01 | 1.67 | 0 | 0 |
| 2 | curio_keeper | curio_keeper_wardwright | 67 | 3/3 | 9 | 98.01 | 1.67 | 0 | 0 |
| 2 | garage_smith | garage_smith_bladesmith | 70 | 3/3 | 5 | 98.1 | 1.33 | 0 | 6 |
| 2 | basement_fletcher | basement_fletcher_bowyer | 67 | 3/3 | 5.67 | 98.51 | 1 | 0 | 20 |
| 2 | street_musician | street_musician_busker | 67 | 3/3 | 9 | 98.51 | 1.33 | 0 | 0 |
| 2 | scholar | scholar_naturalist | 67 | 3/3 | 9 | 98.51 | 1.33 | 0 | 0 |
| 2 | athlete | athlete_brawler | 70 | 3/3 | 5 | 99.05 | 0.67 | 0 | 22 |
| 2 | scrounger | scrounger_cutpurse | 67 | 3/3 | 9 | 99.5 | 0.67 | 0 | 24 |
| 3 | tinkerer | tinkerer_gadgeteer | 100 | 4/4 | 7 | 98 | 2 | 0 | 24.5 |
| 3 | hearth_cook | hearth_cook_hearty_cook | 104 | 4/4 | 13.75 | 100 | 0 | 0 | 0 |
| 3 | hobby_alchemist | hobby_alchemist_healer | 100 | 4/4 | 7 | 98 | 2 | 0 | 0 |
| 3 | curio_keeper | curio_keeper_wardwright | 100 | 4/4 | 7 | 98 | 2 | 0 | 0 |
| 3 | garage_smith | garage_smith_bladesmith | 103 | 4/4 | 12.5 | 100 | 0 | 0 | 0 |
| 3 | basement_fletcher | basement_fletcher_bowyer | 100 | 4/4 | 13.75 | 100 | 0 | 0 | 38.5 |
| 3 | street_musician | street_musician_busker | 100 | 4/4 | 13.75 | 100 | 0 | 0 | 0 |
| 3 | scholar | scholar_naturalist | 100 | 4/4 | 7 | 100 | 0 | 0 | 0 |
| 3 | athlete | athlete_brawler | 103 | 4/4 | 13 | 100 | 0 | 0 | 80.5 |
| 3 | scrounger | scrounger_cutpurse | 100 | 4/4 | 13.5 | 100 | 0 | 0 | 47.25 |
| 4 | tinkerer | tinkerer_gadgeteer | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 32 |
| 4 | hearth_cook | hearth_cook_hearty_cook | 142 | 4/4 | 9.75 | 100 | 0 | 0 | 0 |
| 4 | hobby_alchemist | hobby_alchemist_healer | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 0 |
| 4 | curio_keeper | curio_keeper_wardwright | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 0 |
| 4 | garage_smith | garage_smith_bladesmith | 141 | 4/4 | 14.25 | 100 | 0 | 0 | 0 |
| 4 | basement_fletcher | basement_fletcher_bowyer | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 46 |
| 4 | street_musician | street_musician_busker | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 0 |
| 4 | scholar | scholar_naturalist | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 0 |
| 4 | athlete | athlete_brawler | 141 | 4/4 | 12.5 | 100 | 0 | 0 | 88 |
| 4 | scrounger | scrounger_cutpurse | 138 | 4/4 | 9.75 | 100 | 0 | 0 | 62 |

### Cohort comparison — matched first seed of each act

Each row is 10 runs (one per calling) on the first seed of optimized's act seed set (Acts 1–4:
seeds 1, 2, 2, 1). The casual-gear and casual cohorts run only these seeds; the optimized column is
the matching subset of its 140-run matrix. All runs won.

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

The full 40-run casual cohorts total 764 turns (longest 46); casual-gear totals 509 (longest 32).
Optimized totals 1,294 turns (longest 24).

## Outlier 1 — class progression and the Act 4 rank target

### What the fixed curve costs

The design fixes five ranks, five stages per rank (25 stages), and a 1.5× step on every stage-up,
including rank boundaries (`classes.stagesPerRank`, `classes.ranks`, `classes.stageXpMultiplier`).
`stageCosts` therefore produces the same 24 costs scaled by each calling's `stageXpBase` (8–11).
Cumulative class XP from Novice stage 1 to the band edges is:

| Calling | Novice stage 3 (bot Act 1) | Novice stage 5 (Act 1 top) | Initiate stage 1 (Act 2 floor) | Adept stage 1 (Act 2 top) | Master stage 1 (Act 3 top / Act 4 floor) | Grandmaster stage 1 (long-tail) |
|---|---:|---:|---:|---:|---:|---:|
| tinkerer | 20 | 65 | 106 | 926 | 7,169 | 54,593 |
| hearth_cook | 23 | 76 | 124 | 1,074 | 8,302 | 63,208 |
| hobby_alchemist | 25 | 83 | 136 | 1,191 | 9,209 | 70,101 |
| curio_keeper | 28 | 93 | 152 | 1,331 | 10,299 | 78,417 |
| garage_smith | 23 | 76 | 124 | 1,074 | 8,302 | 63,208 |
| basement_fletcher | 25 | 83 | 136 | 1,191 | 9,209 | 70,101 |
| street_musician | 23 | 76 | 124 | 1,074 | 8,302 | 63,208 |
| scholar | 25 | 83 | 136 | 1,191 | 9,209 | 70,101 |
| athlete | 23 | 76 | 124 | 1,074 | 8,302 | 63,208 |
| scrounger | 25 | 83 | 136 | 1,191 | 9,209 | 70,101 |

### What the live awards pay

`classXpAward` has weights of 4 (favored ability), 6 (favored skill), and 12 (signature action),
multiplied by the rank multiplier, the content-tier multiplier, and the calling multiplier.

- At Novice, favored abilities pay 4 and favored skills pay 6. At Initiate they pay 5 and 8, at Adept
  6 and 9, at Master 7 and 11, and at Grandmaster 8 and 12 (rank multipliers 1, 1.25, 1.5, 1.75, 2).
- Every live caller passes content tier 0 (`contentTierMultipliers[0] = 1`). The higher configured
  tier awards (up to 16 / 24 / 48) are not used in play.
- **`awardSignatureClassXp` is unreachable in live play.** `src/engine/classes.ts` exports it and
  `src/engine/training.ts` wraps it as `awardSignatureClassXp(state, contentTier)`, but no command,
  action, or content effect invokes the wrapper; only tests call it. The signature weight and its
  higher awards are therefore not part of the live economy.
- Measured class XP per staged encounter is 7.73 / 9.8 / 19.07 / 22.8 on average by act. Several
  callings measured 0 in every standard encounter: hobby_alchemist, curio_keeper, street_musician,
  and scholar. Hearth_cook measured 0 in Acts 3–4 because its favored Healthiness only trains when
  the character is actually hit, and later builds take no damage. Those zeros are expected: the
  staged encounters do not perform the callings' favored crafting, social, or field actions.

### What actions it takes

The best case for a normal action is training a favored skill **and** one favored ability. That is
what a favored craft or field action can do; some actions train only one source, so these counts are
lower bounds. Counts below are exact minimums and include class XP carried over from earlier stages.
From Novice stage 1:

| Target | Favored-skill awards only | Actions training favored skill + one favored ability |
|---|---:|---:|
| Adept stage 1 | 121–173 | 74–107 |
| Master stage 1 | 814–1,170 | 490–705 |
| Grandmaster stage 1 | 5,126–7,362 | 3,125–4,489 |

The costs are paid at the rank the character is in when the stage ends, not at the destination rank.
For the Master → Grandmaster segment alone, tinkerer's five stages cost
3,596 + 5,394 + 8,091 + 12,137 + 18,206 = **47,424** (curio_keeper: **68,118**). At Master rates
(11 per favored skill, 7 per favored ability), that segment needs **4,312–6,192 favored-skill
awards** or **2,635–3,784 actions** that train both. The full climb from Novice uses lower awards at
earlier ranks and needs 3,125–4,489 such actions. (The earlier draft divided the whole cost by the
Grandmaster award of 12; that was optimistic because the Master segment is paid before Grandmaster
rates apply.)

### Bot evidence against the class targets

| Act | Band top | Cumulative cost range | Optimized avg class XP per staged encounter | Encounters at that rate |
|---:|---|---:|---:|---:|
| 1 | Novice stage 5 | 65–93 | 7.73 | 9–13 |
| 2 | Adept stage 1 | 926–1,331 | 9.8 | 95–136 |
| 3 | Master stage 1 | 7,169–10,299 | 19.07 | 376–541 |
| 4 | Grandmaster stage 1 (long-tail) | 54,593–78,417 | 22.8 | 2,395–3,440 |

These encounter counts are informative, not predictions, and are rounded up to whole encounters. The
bot is already at the band's rank when it measures the encounter (Grandmaster for Act 4), so the
late-act rate uses the highest awards. The Act 4 optimized bot is at Grandmaster rank, so 22.8 is a
Grandmaster-rate measurement; there is no Master-rate encounter measurement for Act 4, and the Master
floor is assessed by the action arithmetic above, not by this encounter-rate table. The cave network
has only about 20 hostiles in total, so combat alone cannot fund any band above Novice. The intended
route is favored crafting, social, and field actions, which this bot does not run.

### Decision on the run-shape target

- **Act 1–3 bands stand as tuning goals, not verified outcomes.** The action lower bounds (about
  74–107 actions to Adept, 490–705 to Master from Novice stage 1) are plausible for focused
  favored-action play across the opening three acts, but a full-act progression bot would be needed
  to measure them; the I16 release-validation checks were waived by the product owner on 2026-12-27
  and were not executed. The current bot only proves that combat alone is
  far short.
- **Act 4's required target is Master, not Grandmaster.** A 45–75 minute act cannot contain the
  2,635–3,784 combined favored actions the Master → Grandmaster segment needs. Section 8.1 now says
  Master, with Grandmaster as a long-tail goal. Grandmaster remains achievable in the game through
  extended favored-action play; it is no longer a run-shape requirement.
- **No config change.** The 25-stage, 1.5× shape is a fixed design constraint. The remaining knobs
  (calling stage bases, award weights/rank multipliers) affect every rank, and there is no full-act
  class-XP measurement to tune them against. Lowering the base or multiplying high-rank awards without
  that measurement would risk trivializing Acts 1–3. Signature-action XP and content-tier scaling
  remain unwired code gaps, not values to tune; wiring them is a separate progression change.
  The I15 baseline records the target revision as I15 evidence; it does not start config/content
  tuning.
- If a later change wires signature actions or content tiers, re-run the full-act class-XP measurement
  and revisit the long tail. Do not change the five-rank, 25-stage, 1.5× structure.

## Outlier 2 — late-act monsters and the optimized build

The optimized Act 4 build takes 0 damage across 40 runs while its HP remaining is 100%. Measured
final defenses on the first seed of each act (10 callings) are:

| Act | Depth band | Optimized defense | Casual-gear defense | Casual defense | Max depth monster attack roll |
|---:|---|---:|---:|---:|---:|
| 1 | depth 1 | 13–15 | 13–15 | 12–14 | 1d20 + 1 = 21 |
| 2 | depth 3 | 15–19 | 17–18 | 14–16 | 1d20 + 1 = 21 |
| 3 | depth 5 | 22–25 | 21–23 | 15–17 | 1d20 + 2 = 22 |
| 4 | depth 9 | 28–29 | 26–27 | 17–19 | 1d20 + 2 = 22 |

- The optimized Act 4 defense (28–29) is far above the maximum depth-9 roll (22). The bots were not
  over capacity on Act 4 (encumbrance penalty 0), so the -2 penalty is not part of the 28–29; even
  with it, 26–27 would still exceed 22.
- Removing the act loadout (casual-gear) lowers Act 4 defense by only 2, to 26–27—still above 22.
  That cohort takes 0 damage but needs 23.9 turns instead of 11.0, because its starting weapon does
  far less damage and the fight lasts longer. Gear is not the driver.
- Reducing the combat investment (casual) drops Act 4 defense to 17–19. That cohort takes **15.6**
  average damage per encounter, ends at **90.99%** HP, needs 36 turns, and still wins 10/10. The
  depth-9 monsters hit on rolls of roughly 15–17 or higher (about 20–30% of rolls), so they are not
  globally unable to hit.
  The Act 3 trend is the same: optimized 0, casual-gear 0, casual 2.7 average damage.
- The defense gap is mostly the defense skill and the nodes it opens: optimized defense skill 8
  (+7) with four nodes (+6) versus casual 4 (+3) with two nodes (+2). The gear swap is only +2
  (iron_ringmail +3 versus canvas_coat +1); that is why casual-gear still cannot be hit. The bot
  grants combat skill levels and ability increments; it does not earn them, so the optimized defense
  is an upper bound on a real run.

**No monster content was changed.** The evidence says the zero-damage outlier is an artifact of the
maximally invested build, not a gear-only effect and not a table that cannot hit anyone. The casual
cohort takes real damage, so there is no basis for raising depth 7–9 attack bonuses from this sample.
Revisit late-act monster offense only if a full-act bot shows that the optimized defense is the
realistic competent baseline; then consider attack-bonus scaling or a defense soft-cap. Do not tune
from the optimized sample alone.

## Other observations and coverage gaps

- **Healing economy is still untested by the standard runs.** Full-health encounters consumed 0
  healing items in all three cohorts, including the casual Act 4 fights where damage was taken but
  never fell to the harness's 40% heal threshold. The separate 40-run wounded check consumed at least
  one real item per run and validated the harness branch, but potion strength, drop rates, and
  attrition healing still need a multi-encounter no-rest scenario.
- **Encumbrance.** Some Act 2–3 optimized callings do carry more than capacity and include the -2
  evasion penalty; the Act 4 runs do not. The bot carries the starter kit plus the act loadout and
  never drops or sells spares. A weight-managed or overloaded player would differ.
- **No losses.** All 220 standard runs won (140 optimized, 40 casual-gear, 40 casual), including
  Act 4 at 100% HP for the two stronger cohorts. The casual Act 4 damage shows the builds are not
  equivalent, but these are two-hostile staged fights. A loss-rate result requires an attrition or
  full-act gauntlet.
- **Class XP from non-combat actions is unmeasured.** The class section is arithmetic plus
  encounter-only evidence. Favored crafting, social, performance, and field actions are the intended
  source of most rank XP and are not exercised by this bot.

## Resolved non-balance finding — cave-1 scout (PR #24)

The cave-1 `cave_scout` could stand at `{ x: 9, y: 6 }`, the one-tile exit from the arrival clearing
at `{ x: 7, y: 6 }`, and block a real Act 1 walkthrough. **PR #24 fixed and merged this** by placing
the scout on a connectivity-safe tile; `tests/unit/npcs.test.ts` now covers real placement across
1,000 seeds. The known cave-1 blocker is fixed. The per-calling finale regression, these combat
encounters, and the per-calling new-game-to-ending critical path all pass. The critical path grants
skills, abilities, and inventory in setup and clears hostiles for navigation; movement, quests,
dialogue, and crafts run through the engine, and both endings are exercised. Full-act act-time,
natural recipe-tier progression, and class-XP measurements were deferred to I16 release validation;
the product owner waived those checks on 2026-12-27 and they were not executed. The bot still omits
ambient NPCs from combat encounters to keep each run focused, not to
hide a blocker.

## Recommended order of follow-up

The encounter-bot baseline is complete for I15. Full-act measurements, including act time, natural
recipe-tier progression, and class XP, were deferred to I16 release validation; the product owner
waived those checks on 2026-12-27 and they were not executed.

1. Add a full-act favored-action bot (crafting, social, field) and measure class XP per act; verify
   the Act 2–3 bands and the Act 4 Master floor before any further class tuning.
2. Add a multi-encounter attrition gauntlet without resting to measure healing, hunger, and loss
   rates; use it to decide whether late-act monster offense needs a second pass.
3. If a full-act bot shows the optimized defense is the realistic competent baseline, revisit
   depth 7–9 monster attack bonuses or a defense soft-cap. Do not tune from this encounter sample.
4. If the design wants Grandmaster inside a normal run, wire signature-action class XP and
   content-tier awards (or adjust stage bases/awards) in a separate progression change, then
   re-measure. Keep the five-rank, 25-stage, 1.5× structure.
5. Expand the bot to act elapsed time, recipe-tier progression, hunger/rest, and economy before
   judging the remaining Section 8.1 targets.

## Reproduction

```bash
pnpm exec vitest run tests/unit/bots.test.ts
UPDATE_BOT_METRICS=1 pnpm exec vitest run tests/unit/bots.test.ts
BOT_REPORT=1 pnpm exec vitest run tests/unit/bots.test.ts
```

`tests/unit/botMetrics.json` is the machine-readable source for these tables. It is schema version 2
and includes cohort metadata plus optimized, casual-gear, and casual results. If the bot, content, or
progression tables change, regenerate the fixture and update this report; the drift test will fail
until they match.
