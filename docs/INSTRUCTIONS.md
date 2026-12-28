# Game instructions

*rogueish* (working title *The Backyard Below*) is a browser roguelike with server-backed saves and
multiple game slots. This guide explains how to play it. For the project overview, development setup,
and engineering process, see the [README](../README.md).

## Contents

- [Start a run](#start-a-run)
- [Reading the screen](#reading-the-screen)
- [Controls](#controls)
- [Admin and key bindings](#admin-and-key-bindings)
- [Exploring the world](#exploring-the-world)
- [Combat, health, and hunger](#combat-health-and-hunger)
- [Pack and equipment](#pack-and-equipment)
- [Characters and progression](#characters-and-progression)
- [Crafting](#crafting)
- [Quests and story](#quests-and-story)
- [Saving and multiple runs](#saving-and-multiple-runs)

## Start a run

### Launch the game

1. Install dependencies once: `pnpm install`.
2. In one terminal, start the save service: `pnpm server:dev`. It listens on
   <http://127.0.0.1:3000>.
3. In another terminal, start the client: `pnpm dev`. It serves <http://localhost:5173>.
4. Open <http://localhost:5173> and choose **New game**.

The game requires Node 22.13+ and pnpm 10. Vite proxies `/v1` to the save service, so the browser
keeps one origin and its session cookie. If the save service is not running, the client reports it as
unreachable instead of starting an unowned local run. The browser smoke tests start both processes
automatically; see [Development](../README.md#development) for the full command list.

### Create a character

The **New game** wizard has four steps.

| Step | What to do |
|---|---|
| **1. Name** | Enter a name of 1-32 characters. The first must be a letter or number; the rest may be letters, numbers, spaces, apostrophes, periods, underscores, or hyphens. |
| **2. Calling** | Choose one of the ten callings below. The calling sets your baseline abilities, favored skill and abilities, starting kit, and later specializations. |
| **3. Abilities** | Spend exactly 8 creation points above the calling's baselines, up to 20 per ability. Use **−** and **+**, or **Spend remaining**. |
| **4. Review** | Check your name, calling, class (Novice stage 1), favored skills, and ability scores. Optionally enter a **World seed**; leave it blank for a random world. Choose **Start run**. |

**World seed.** A run seed controls world generation: the town layout, cave network, sites,
monster spawns, loot, and side quests. Leave **World seed** blank to use a fresh random seed (the
default). To replay or share a world, enter a whole number from 0 to 4294967295; spaces around the
number are ignored. Signs, decimals, other text, and values outside that range are rejected with an
inline error, and **Start run** stays disabled until the value is valid. The seed is stored in the
save, shown in the top bar and in **Games**, and does not change the rules or your character.

The run begins in Millbrook, in the home's backyard, with the calling's starting kit plus the standard
starter items: a storm lantern (equipped), walking staff, canvas coat, brass bell, field rations,
candles, throwing stones, and a hand drum.

### Callings

| Calling | Favored skill | Favored abilities | Specializations |
|---|---|---|---|
| Tinkerer | Electronics | Intelligence, Dexterity | Gadgeteer, Sparkwright |
| Hearth Cook | Cooking | Wisdom, Healthiness | Hearty Cook, Trail Cook |
| Hobby Alchemist | Alchemy | Intelligence, Wisdom | Healer, Poisoner |
| Curio Keeper | Enchanting | Wisdom, Musicality | Wardwright, Wandmaker |
| Garage Smith | Weaponsmithing | Strength, Healthiness | Bladesmith, Hammerhand |
| Basement Fletcher | Projectile Crafting | Dexterity, Luck | Bowyer, Slinger |
| Street Musician | Performance | Musicality, Charisma, Looks | Busker, Battle-Bard |
| Scholar | Lore | Intelligence, Wisdom | Naturalist, Theorist |
| Athlete | Athletics | Strength, Agility, Speed | Brawler, Runner |
| Scrounger | Stealth | Agility, Luck, Charisma | Cutpurse, Trader |

Each specialization is chosen once, at Adept rank, and gives a signature edge to its named skill check.
The callings' class XP favors their listed abilities and skills; see
[Characters and progression](#characters-and-progression).

The calling's starting kit is:

- **Tinkerer:** scrap metal ×2, copper wire ×2, electronics kit.
- **Hearth Cook:** field ration, empty bottle, wild herbs ×2, cook kit.
- **Hobby Alchemist:** empty bottle ×2, cave mushroom ×2, wild herbs ×2, alembic kit.
- **Curio Keeper:** lucky coin, copper wire ×2, crystal shard ×2, empty bottle ×2, enchanting kit.
- **Garage Smith:** scrap metal ×2, iron ore ×2, field forge kit.
- **Basement Fletcher:** pocket knife, throwing stone ×2, hardwood bundle ×4, sinew cord ×2,
  feathers ×4, fletching kit.
- **Street Musician:** lucky coin.
- **Scholar:** candle.
- **Athlete:** field ration.
- **Scrounger:** pocket knife, scrap metal.

The six craft callings start with their matching portable kit, which lets them use their tier-1
recipes away from a station. See [Crafting](#crafting).

## Reading the screen

| Area | What it shows |
|---|---|
| **Top bar** | Current area, turn, seed, and save status. Buttons for **Help**, **Admin**, **Display**, **Overmap**, **Games**, **Save now**, **New game**, and **Abandon**. |
| **Map** | Your character, visible people, creatures, items, and terrain. Remembered terrain is dimmed. |
| **Here** line | The tile you stand on, the area and any special site, and the items underfoot with counts and qualities. The line becomes the Look message while look mode is active. |
| **Status panel** | HP, level, XP, insight, hunger stage and satiety, the in-game day, time, date, and day/night symbol, kills, coins, the **Rest** control and hint, and active effects. |
| **Sidebar** | Five tabs: **Character**, **Pack**, **Journal**, **Log**, **Craft**. |
| **Actions** | Bottom-right toggle listing what you can do now; the list stays live as you move and always includes **Look**. |
| **Legend** | Toggle for the glyphs, colors, labels, and counts currently on screen. |

The sidebar tabs are:

| Tab | Contents |
|---|---|
| **Character** | Calling; class rank, stage, and class XP; insight; class specialization; abilities with practice; all 15 skills with levels, practice, and **Tree** buttons; derived stats. |
| **Pack** | Weight, items on the ground here, equipment, and carried items with their actions. |
| **Journal** | Active quests with objective progress and hints, **Track**, and completed quests. |
| **Log** | **Play log** of attempted actions that change the run, and **Events** for turn-stamped combat, XP, rest, travel, training, and successful pickup, drop, equip, and unequip confirmations. Both sections list their full retained logs, newest first. |
| **Craft** | Known recipes grouped by craft line, with inputs, output, station status, check, and **Craft**. |

The **Legend** lists the player, people, creatures, items, remembered terrain, and quest markers that
are currently on screen. Ground items use ADOM's item-symbol classes: `?` scrolls, `!` potions, `$`
money, `%` food, `(` hand weapons, `}` missile weapons, `/` missiles, `*` rocks, `[` protective gear,
`'` necklaces, `]` tools, `\` wands, `=` rings, `{` instruments, `"` books, and `~` bracers. The
legend names the specific items on screen; carried coins are shown in the status panel. The
**Actions** panel also carries the movement and pack hints and includes the shortcuts for available
actions. Opening the Legend closes the Actions panel, and vice versa.

### Play log and events

The **Log** tab has two sections, **Play log** and **Events**. Both display their full retained logs,
newest first; the engine retains up to 500 Play log entries and 200 event entries.

**Play log** lists your attempted player actions that change the run, with their turns. It records
moving and sprinting (including attacks), waiting, picking up, equipping and unequipping, using,
dropping, throwing, firing, quick-eating, resting, interacting, studying, reflecting, lifting,
forcing, toggling sneak, crafting, choosing skill nodes or specializations, dialogue choices, and
vendor purchases, sales, or services. A failed skill check that consumes a turn is recorded. Failed
or no-op commands that change nothing, and interface-only actions such as looking, closing a
dialogue or vendor, and tracking a quest, are not recorded.

**Events** holds the turn-stamped combat, XP, rest, travel, and training events, plus confirmations
for successful pickups, drops, equips, and unequips. These confirmations appear in **Events**, not
the Play log, and use the item's actual name with its quality and stack count where applicable—for
example, "You pick up the Healing tonic.", "You pick up 3× Field ration.", "You drop the Fine Field
ration.", "You equip the Walking staff.", and "You unequip the Storm lantern."

Existing use, eat, drink, invoke, perform, throw, fire, craft, buy, and sell messages remain
unchanged and are not duplicated. Failed or no-op item actions add no confirmation. The Play log is
unchanged: it continues to record attempted actions and, as before, is part of the saved run and
stored with the server save, so it survives reloads and slot switches; it is not a separate audit
log.

### Display and motion

Choose **Display** in the top bar to open display settings before a run or during one.

- **Text size** offers **Normal** (the default), **Large**, and **Larger** (the maximum). It scales
  interface text in the top bar, panels, dialogs, and controls. Map glyphs and their spacing on the
  canvas keep their current size.
- **Reduced motion** offers **System** (the default), **Reduced**, and **Full**. System follows your
  browser's reduced-motion setting. Reduced makes the map camera jump to your character instead of
  easing and stops interface transitions and animations; Full uses camera easing and allows
  interface motion.

Changes apply immediately. They are stored in this browser, not in a character or save slot, and
do not change game state. If browser storage is unavailable, the choice applies for the current
page only and the game still works. The dialog keeps keyboard focus inside it, **Escape** or
**Close** dismisses it, and focus returns to the **Display** button.

## Controls

| Action | Control | Notes |
|---|---|---|
| Move | Arrow keys or numpad **2 4 6 8** | Orthogonal steps. |
| Move diagonally | Numpad **7 9 1 3** | Up-left, up-right, down-left, down-right in that order. |
| Melee attack | Move into a monster | The move becomes an attack. |
| Sprint | Shift + a movement key | Moves at sprint speed, cancels sneaking, and your next movement action is spent catching your breath. |
| Wait | **5** or **.** | Spends one turn without resting; while recovering from a sprint, waiting catches your breath instead. |
| Sneak | **z** | Toggles sneaking. |
| Look | **l** | Enters or exits look mode; see [Looking around](#looking-around). Looking never moves your character or advances the turn. |
| Interact | **a** | Uses the first applicable interaction; see [Interact with A](#interact-with-a). |
| Pick up | **,** or **;** | Picks up everything on your tile. |
| Inventory | **i** | Opens the Pack tab. |
| Drop, Use, Equip | **d**, **u**, **w** | Open the Pack tab for item selection; they do not directly drop, use, or equip an item. |
| Eat | **e** | Quick-eats the first carried food and spends a turn; choose a specific food in Pack. |
| Throw | **t** | Throws the highest-damage carried thrown item at the nearest visible hostile. |
| Fire | **f** | Fires the equipped ranged weapon at the nearest visible hostile, spending one matching ammo. |
| Rest | **r** | Works at a bed or campfire; see [Resting](#resting). |
| Recipes | **R** | Opens the Craft tab. |
| Help and controls | **?** or the top bar's **Help** button | Opens the in-game help dialog before a run starts or during a run. Unavailable while play is paused. |
| Admin and key bindings | The top bar's **Admin** button | Opens the Admin modal before a run starts or during a run; see [Admin and key bindings](#admin-and-key-bindings). |
| Display settings | The top bar's **Display** button | Opens text size and reduced motion settings before a run or during one. Choices apply immediately. |
| Close or cancel | **Escape** | Closes the topmost dialog, overlay, or panel. **Games** ignores Escape while busy; the unsaved-tail recovery dialog has no close action. |
| Use a button | Click | Sidebar tabs, dialogs, and map panels are clickable. |

The bindings in this table are the ADOM defaults. Choose **Admin** in the top bar to change them;
see [Admin and key bindings](#admin-and-key-bindings).

### Looking around

**l** (or **Look** in the **Actions** panel) enters look mode without moving your character or
advancing the turn. Look mode is transient interface state, not part of the run or its saves.

- **Choose a square:** direction keys — arrows for orthogonal steps, or the numpad for all eight
  directions — inspect the neighboring square. Press the same direction again to look one square
  farther (2 squares away); pressing it again at 2 squares stays at 2. A different direction
  returns to the neighboring square. Shift + direction also looks instead of sprinting.
- **Message bar:** while you choose, the **Here** line under the map switches to a **Look** kicker
  and a prompt. Once you select a square, it names the target. Visible squares name their terrain,
  people, creatures, and items; remembered terrain is named without its occupants; hidden squares
  are reported as unseen; and squares beyond the map are reported as off-map.
- **Exit:** **l** or **Escape** leaves look mode and restores the **Here** line. **Escape** exits
  look before closing an already-open **Legend** or **Actions** panel. Any other game shortcut
  (for example **,**, **r**, **t**, **f**, **a**, or **z**) leaves look mode and runs its normal
  command.
- **Panels:** opening **Legend**, **Actions**, **Help**, **Admin**, **Display**, **Overmap**, **Games**,
  a skill tree, or a sidebar tab, or choosing **Save now**, leaves look mode. Look remains available
  from an already-open **Actions** panel, and entering look does not immediately exit it. **l** is
  ignored while a dialog or other modal blocks play, and the **Actions** panel always includes
  **Look**, even when no contextual action is available.

### Interact with A

**a** tries the following in order and takes the first that applies, so a nearby Study object takes
precedence over a Reflect site next to it, while standing on a Reflect tile comes before both.

| Order | When the condition is true | Action |
|---|---|---|
| 1 | You are next to a person | Talk; opens dialogue. |
| 2 | You are standing on a Reflect tile | Reflect (Wisdom). |
| 3 | You are next to a study object (desk, books, notes) | Study (Intelligence + Lore). |
| 4 | You are next to another Reflect site | Reflect (Wisdom). |
| 5 | You are next to a mirror | Groom (Looks). |
| 6 | You are next to a forceable door | Force (Strength + Athletics). |
| 7 | You are next to heavy furniture | Lift (Strength + Athletics). |
| 8 | You are next to an ore vein or herb patch | Mine (Strength) or forage (Wisdom + Survival). |
| 9 | You are next to a fence, ledge, or rubble | Climb or vault (Agility + Athletics). |

Walking into a fence, ledge, or rubble also attempts to climb or vault it. The **Actions** panel labels
the current interaction and makes it available as a button, so you do not need to remember the order.
Mining yields iron ore and foraging yields wild herbs; each node yields at most once per day, and a
failed attempt can be retried.

## Admin and key bindings

Choose **Admin** in the top bar to open the Admin modal before a run starts or during a run. The
modal lists every action that can take a key, grouped into **Movement**, **Actions**, **Panels**, and
**System**. The bindings in [Controls](#controls) are the ADOM defaults; the key names used in the
rest of this guide are those defaults unless you rebind an action.

- **Browser-local.** Changes apply immediately and are stored in this browser only; they do not
  become part of your character, run, saves, or server data. **Reset to ADOM defaults** restores the
  original bindings.
- **Case-sensitive, with multiple keys.** **r** and **R** are different keys, and an action can have
  more than one key. Select **Add key**, then press the key you want; select **Remove** to remove
  one binding.
- **Sprint stays Shift + movement.** Sprint has no single-key binding and cannot be edited in Admin.
  Shift + a movement binding sprints unless another action is bound to the exact shifted key; an
  exact binding wins over that fallback. A movement binding that itself uses a shifted key is
  sprint-only. For example, with Move up on **j** and Wait on **J**, Shift + **j** waits; with Move
  up on **J**, that key only sprints.
- **Capturing a key.** Admin captures the next bindable key instead of letting it trigger a game
  shortcut. Escape cancels capture without closing Admin. Modifier-only keys, Tab, and Escape cannot
  be bound. A duplicate or conflicting key is rejected with an error naming the action that uses
  it; a conflicting key is never taken from another action, and capture stays open for another try.
- **Unbound actions.** Removing every key leaves an action **Unbound**, and it cannot be triggered
  from the keyboard until you bind a key again. Some actions remain available as buttons or sidebar
  tabs.
- **Labels follow your bindings.** Shortcut labels in Help, the Actions panel, the character sheet,
  the status panel, and the top bar, and the look-mode prompts, update immediately.

When you are not capturing a key, **Escape** or **Close** closes Admin.

## Exploring the world

- **Millbrook** is the starting town. It contains your home and backyard, houses you can enter, the
  shop, workshop stations, resource nodes, and townspeople.
- **The Under** is a cave network with six main levels and special sites: Emberfall (a settlement),
  The Still Shrine, The Sunken Mirror (a lake), The Hollow Nest, and The Resonator at depth 9 beneath
  the Root. Deeper levels are more dangerous.
- Walk onto stairs, shafts, and portals to move between areas. The **Overmap** lists every discovered
  area and the connections you have walked; cave entries show depth, band, and special site.
- The ring in the backyard starts dormant. Search **Your home** for grandmother's notes, carry them
  to the ring, and step onto it. The ring wakes, **The Ring in the Yard** completes, and the way into
  the Under opens.
- Surface areas have a fixed field of view. In the Under, your equipped light sets how far you see:
  the starting storm lantern reaches 8 tiles, and a signal lantern reaches farther. Without a light
  in a cave you can see only the tile you stand on.
- A day is 24 hours long. Ore veins and herb patches can be harvested once per day, and the shop
  restocks daily when the day rolls over.

The **Here** line and **Legend** update as you move, so use them to identify terrain, items, and
figures on the map.

## Combat, health, and hunger

### Time and movement

- Each grid square is about 10 feet across. A character with average Speed (10) crosses one square
  in 10 seconds; moving diagonally costs 1.4 times as long. At Speed 20 the crossing takes half as
  long, and higher Speed keeps reducing the time.
- A move action still crosses several squares when your Speed allowance allows it; each square
  actually crossed adds its own time. Other actions take 10 seconds.
- The clock shows the in-game day, date, time, and a day or night symbol. Daytime runs from 06:00 to
  18:00, and night covers the rest of the day.
- A new run starts at a random month, day, and time in the current real year; the run seed chooses
  the starting date and time.

### Combat

- **Melee:** move into a monster. A weapon's damage, your Strength-derived damage bonus, and the
  weapon's quality improve the hit.
- **Throw:** **t** throws the highest-damage carried thrown item at the nearest visible hostile. To
  choose a specific item, use **Throw** in the **Pack** tab.
- **Ranged:** equip a bow, crossbow, or sling and carry matching ammunition. **f** fires at the
  nearest visible hostile; the **Actions** panel lists every visible target so you can choose one.
  Bows use arrows, crossbows use bolts, and slings use stones.
- Monsters wander, chase, attack, and flee when badly hurt. Better gear and training improve your
  attacks and defense.

Movement, attacks, and most item actions take a turn and advance the clock. The **Log** tab shows your
actions in the **Play log**, and world events and item-action confirmations in **Events**.

### Resting

Press **r** (or use the status panel's **Rest** control) next to a bed or campfire.

- Rest advances the clock by 24 hours and restores HP to full unless the rest leaves you starving.
- The day of hunger passes while you rest, and rest is refused while a hostile is in sight.
- You cannot rest again until you take a meaningful action such as fighting, crafting, or moving to
  a new area.
- Resting never resets training practice.

### Hunger

Satiety runs from 0 to 100 and starts full. A full, sated character becomes Hungry after 3 hours; 24
hours after becoming Hungry they start getting weaker (Famished), and 72 hours after becoming Hungry
they die of starvation. Foods restore satiety, so eating delays hunger. The status panel shows the
stage name and the rounded satiety value.

| Stage | Satiety | Effect |
|---|---|---|
| **Sated** | 80-100 | You recover 1 HP every 10 turns. |
| **Normal** | 51-79 | You recover 1 HP every 10 turns. |
| **Hungry** | 34-50 | Natural healing stops. |
| **Famished** | 1-33 | Natural healing is stopped and movement slows; you start getting weaker. |
| **Starving** | 0 | You die of starvation. |

- All meals and rations fully restore satiety, including all cooked meals; fruit and other light,
  non-meal snack foods restore half. No item is both a ration and a snack. Quality raises food
  effects, with satiety capped at maximum.
- Cooked meals also heal and grant **Well Fed**: +1 to checks and combat rolls for 10 turns. The
  warm ration is both a meal and a ration and still grants Well Fed.
- Raw cave foods keep their risks. Cave mushrooms are raw snack food: eating one restores half
  satiety but can cost 2 health.
- Warding tonics and effects grant **Warded**, which reduces each incoming hit by 1 while active.
- Cooking and crafting can turn gathered ingredients into better meals and tonics.

### Death

When HP reaches 0, including through starvation, the run ends and the run-end summary opens. It
starts with what happened — a neutral opening for a death — and a **Why it ended** reason giving the
death cause. It also shows level, XP, insight, kills, turns, and day, then the last 10 entries from
the saved Play log in chronological order with their turns (fewer if the run was shorter, or an
empty state if there are none). The active slot and its save are cleared; your other slots are
untouched. If the save service could not confirm the clear, the summary reports that error. Choose
**New game** to start again.

## Pack and equipment

Open the **Pack** tab to manage items; **i** opens it. **,** or **;** picks up every item on your
tile.

**d**, **u**, and **w** open the Pack for Drop, Use, and Equip; they do not directly drop, use, or
equip an item. **e** quick-eats the first carried food; choose a specific food in Pack. Successful
pickup, drop, equip, and unequip actions add a confirmation to **Events**; see
[Play log and events](#play-log-and-events).

| Pack section or control | What it does |
|---|---|
| **On the ground here** / **Pick up** | Lists items underfoot and takes all of them. |
| **Equipment** | Shows the four slots; **Unequip** returns an item to the pack. |
| **Weight** | Shows the combined weight of carried and equipped items. |
| **Carried** | Shows each stack's count, quality, and charges, with the actions that item supports. |
| **Eat** / **Drink** / **Perform** | Consumes a food, tonic, or instrument action. |
| **Use** / **Equip** | Equips an item or triggers its use. For a charm or wand, **Use** invokes its effect and spends one charge. |
| **Throw** | Throws one item from that stack at the nearest visible hostile; disabled when there is no visible target. |
| **Drop** | Leaves one item from the stack on your tile. |

The equipment slots are:

| Slot | Holds | Effect |
|---|---|---|
| **Weapon** | Melee or ranged weapon | Sets melee damage and determines whether you can fire. An empty slot leaves you unarmed. |
| **Body** | Armor or clothing | Adds its defense to your defense. |
| **Light** | Candle, torch, or lantern | Sets how far you see in the Under. |
| **Charm** | Charm or trailing bag | A worn trail bag raises your carrying capacity. |

Carrying capacity comes from Strength, plus bonuses from worn items. Carrying more than that slows
movement, lowers evasion, and trains Strength and Athletics while you travel over capacity.

Charged gear:

- Charms, wands, and field repair kits store charges per item; the item lists show the remaining
  charges.
- **Use** spends one charge, applies the item's effect, and can backlash for health loss.
- A **field repair kit** restores the charges of your other charged gear.
- Throwable items include stones, scrap, and other items with thrown damage. **t** throws the
  highest-damage carried thrown item; use **Throw** in **Pack** for a particular item.

## Characters and progression

You start at level 1 with 1 insight. Kills and completed quests award XP, and each character level
raises your max HP and grants 1 insight. The character level cap is 20.

### Class and specialization

- Class ranks are **Novice**, **Initiate**, **Adept**, **Master**, and **Grandmaster**, with five
  stages per rank. You begin at Novice stage 1.
- Class XP comes from using your calling's favored abilities, its favored skills, and its
  specialization's signature action. Each new class stage or rank increases max HP.
- The **Character** tab shows the current rank and stage and the class XP needed for the next stage.
- At **Adept**, choose one of your calling's two specializations. It gives +2 max HP and a signature
  edge to its named skill check.

### Abilities

| Ability | What it affects | Trains when you |
|---|---|---|
| **Strength** | Carrying capacity, melee damage, and checks to lift or force | Lift, force, mine, and carry over capacity |
| **Dexterity** | Accuracy of attacks | Make melee, thrown, or ranged attacks |
| **Agility** | Evasion, stealth, and climb/vault checks | Dodge attacks, move while sneaking near creatures, and climb or vault |
| **Speed** | Movement allowance and sprinting | Sprint and chase |
| **Healthiness** | Hit points and eating | Take hits and eat |
| **Musicality** | Performance checks | Perform for a visible audience |
| **Intelligence** | Study and lore | Study desks, books, and notes |
| **Wisdom** | Reflect and exploration checks, and foraging | Reflect, enter a new area, and forage herb patches |
| **Luck** | Critical chance, loot, and bold checks | Have bold or critical check outcomes |
| **Charisma** | Social and trade checks | Talk and trade |
| **Looks** | Social checks | Groom at a mirror |

Ability training is automatic and challenge-scaled; the **Character** tab shows each ability's value
and its practice meter. Abilities have no training cap during play. Resting never resets practice.

### Skills

There are 15 skills. Each has a maximum level of 10, and each level above 1 adds +1 to that skill's
checks. Skill practice is also automatic and challenge-scaled.

| Skill | Category | Trains when you |
|---|---|---|
| **Cooking** | Crafting | Craft a cooking recipe |
| **Alchemy** | Crafting | Craft an alchemy recipe |
| **Electronics** | Crafting | Craft an electronics recipe |
| **Enchanting** | Crafting | Craft an enchanting recipe |
| **Weaponsmithing** | Crafting | Craft a weaponsmithing recipe |
| **Projectile Crafting** | Crafting | Craft a projectile recipe |
| **Melee** | Combat | Make a melee attack |
| **Ranged** | Combat | Throw or fire a ranged weapon |
| **Defense** | Combat | Face monster attacks |
| **Athletics** | Field | Lift, force, climb, vault, sprint, or carry over capacity |
| **Stealth** | Field | Move while sneaking where creatures could notice |
| **Lore** | Field | Study desks, books, and notes |
| **Persuasion** | Field | Talk and trade |
| **Performance** | Field | Perform for an audience |
| **Survival** | Field | Forage herb patches |

### Skill trees

Open a skill's **Tree** button in the **Character** tab to choose nodes.

- Each tree has five tiers with two nodes per tier. Tiers open at skill levels 2, 4, 6, 8, and 10.
- You get one regular pick in each open tier. The **Character** tab marks any regular picks waiting.
- Tiers 3 and 5 are exclusive: choosing one node locks the other node in that tier.
- In the tree, **Choose** spends a regular pick and **Use insight** spends 1 insight. Insight can buy
  additional nodes in tiers 1, 2, and 4. You start with 1 insight and gain 1 per character level.
- Picked nodes improve the skill's checks. Crafting-tree nodes also unlock recipes.

Resting never resets ability or skill practice. Skill levels, tree picks, class rank and stage,
insight, and specialization all survive saves.

## Crafting

Press **R** (or choose **Craft** in the sidebar) to open the **Craft** tab, which lists recipes you
know, grouped by craft line. Each recipe shows its inputs, output, exact station, check, and DC. The
**Craft** button is enabled only when the recipe is known, its
tree tier is open, a suitable station is within one tile (or its portable kit is in your pack), and
you have the ingredients.

| Craft line | Station (within one tile) | Portable kit | Makes |
|---|---|---|---|
| **Cooking** | Kitchen, campfire | Cook kit | Meals, teas, and preserved rations |
| **Alchemy** | Alchemy bench, cave lab | Alembic kit | Healing, warding, well-fed, and utility tonics |
| **Weaponsmithing** | Garage forge, forge | Field forge kit | Weapons and forged parts |
| **Projectile Crafting** | Fletching bench, workbench | Fletching kit | Bows, crossbows, slings, bowstrings, and ammunition |
| **Electronics** | Powered workbench | Electronics kit | Signal lanterns, power cells, sensors, shock weapons, and field repair kits |
| **Enchanting** | Enchanting bench, ley site | Enchanting kit | Rune shards, charms, wands, wards, and trailing bags |

- All six craft lines have recipes across five tiers. Each line has a tier-2 recipe marked
  **finale part** in the Craft tab.
- Tier-1 recipes are known from the start and can use the matching portable kit anywhere while you
  carry it.
- Tier 2 and above recipes need a station and are learned from either branch of the matching skill
  tree tier. A tree tier opens at its skill level (tier 2 at level 4, tier 3 at level 6, and so on).
- Some recipes require a specific station (for example, a ley site rather than an enchanting bench);
  the Craft tab always names the exact station.
- A good check margin makes a **Fine** or **Masterwork** item, and a critical success makes a
  masterwork. Quality raises weapon damage (+1 for fine, +2 for masterwork) and scales the effect of
  meals and tonics.
- A failed check spends the ingredients. Alchemy failures also make sludge, and a critical failure
  is a mishap that costs 2 health (and can kill).
- No cooking recipe consumes more than one full ration per output; the Smoked ration and
  Grandmother's pie recipes use one Field ration (down from two). Cooking still combines ingredients
  into one output; a meal or ration output is worth 100 satiety and a snack output 50, so other
  snack or meal inputs can contribute more satiety than the result. Those recipe changes avoid the
  specific double-ration losses but do not guarantee total conservation of all ingredient satiety.
- Crafting trains the recipe's ability and skill and can open skill-tree tiers, leaving regular picks
  waiting.

Alchemy tonics heal, grant the well-fed bonus, ward against damage, or restore satiety. Electronics
build lights that widen cave vision, power cells, sensors, shock weapons, and field repair kits.
Enchanting makes rune shards, charms, wands, wards, and trailing bags. Charm and wand charges are
stored per item; invoking spends one, applies the effect, and can backlash. A field repair kit
restores spent charges on your other charged gear.

## Quests and story

The **Journal** tab lists active quests with their objectives, progress, and hints, plus completed
quests. **Track** marks one quest as your tracked quest. Quest givers and turn-ins show **!** for a
quest available and **?** for a turn-in on the map. Rewards pay XP, coins, and items exactly once.

The main quests start automatically when their prerequisites are met:

| Quest | Starts when | How to complete |
|---|---|---|
| **The Ring in the Yard** | The run begins | Find grandmother's notes in the home, carry them to the ring in the backyard, and step onto it. |
| **First Crossing** | The Ring in the Yard is complete | Cross the active ring into the Under and speak with the scout in the first cave. |
| **The Emberfall Table** | First Crossing is complete | Reach Emberfall, the settlement at depth 2. Completing it begins Act 2. |
| **The Emberfall Kitchen** | Emberfall is reached | Cook any meal at Emberfall's kitchen or campfire. |
| **The Emberfall Forge** | Emberfall is reached | Forge a weapon at Emberfall's forge. |
| **The Failing Current** | Both Emberfall food and forge quests are complete | Tell the neighbor in Millbrook and the scout in the first cave. Completing it begins Act 3. |
| **Hold the Line** | The Failing Current is complete | Craft an electronics device and an enchanting ward. Completing it reveals the Hollow Warden's link to the Resonator and begins Act 4. |
| **The Unmaking** | Hold the Line is complete | Carry all six tier-2 finale parts to The Resonator at depth 9 beneath the Root. Each objective lists the part's skill tier, station, and recipe source. |
| **Face the Warden** | The Unmaking is complete | Speak with the Hollow Warden at the Resonator. |
| **The Still Shrine** (optional exploration) | First Crossing is complete | Reach the Still Shrine in the caves. |
| **The Sunken Mirror** (optional exploration) | The Emberfall Table is complete | Reach the Sunken Mirror in the caves. |
| **The Hollow Nest** (optional exploration) | The Failing Current is complete | Reach the Hollow Nest in the caves. |

The Still Shrine, The Sunken Mirror, and The Hollow Nest are optional exploration quests: they start
automatically when their prerequisites are met, but they are not required for the finale.

At the Resonator the Hollow Warden asks what the Current should become. With all six parts in hand,
choose **Bind** or **Seal**. Both endings consume the six parts, set their ending flag, clear the run,
and show the run-end summary. It starts with the ending epilogue, which varies by ending, calling, and
completed side quests, and a **Why it ended** reason naming the Bind or Seal choice. The summary also
shows level, XP, insight, kills, turns, and day, followed by the last 10 Play log entries in
chronological order with their turns (fewer if the run was shorter, or an empty state if there are
none).

Town NPCs and the first-cave scout offer side quests through dialogue. Side quests are not automatic:
talk to the person and accept the quest.

| Quest | Giver | Available | Objective |
|---|---|---|---|
| **A Neighbor's Errand** | Millbrook neighbor | From the start | Bring 2 of the requested item (field ration, candle, or throwing stone) to the neighbor. |
| **Supplies for the Scout** | Millbrook shopkeeper | After First Crossing | Bring 1 of the requested item (field ration, candle, or throwing stone) to the scout in the first cave. |
| **Quiet the Shallows** | First-cave scout | After First Crossing | Defeat 1 creature in the Under. |
| **Find Emberfall** | First-cave scout | After First Crossing | Reach Emberfall. |
| **A Bundle for the Shop** | Millbrook neighbor | After First Crossing | Bring 1 of the requested item (wild herbs, cave mushroom, or hardwood) to the Millbrook shopkeeper. |
| **A Parcel for the Neighbor** | Millbrook shopkeeper | After First Crossing | Bring 2 of the requested item (spore bread, smoked eel, or cave salt) to the Millbrook neighbor. |
| **Medicine for the Scout** | Millbrook neighbor | After First Crossing | Bring 1 of the requested item (linen bandage or herbal tea) to the scout in the first cave. |
| **Quiet the Deeper Tunnels** | First-cave scout | After First Crossing | Defeat 3 creatures in the Under. |
| **A Contract for the Dark** | Millbrook shopkeeper | After First Crossing | Defeat 2 creatures in the Under. |
| **Resin for Repairs** | Millbrook shopkeeper | After First Crossing | Bring 2 resin lumps to the Millbrook shopkeeper. |
| **Warm Threads** | Millbrook neighbor | After First Crossing | Bring 2 silk wraps to the Millbrook neighbor. |
| **Salt for the Cellar** | First-cave scout | After First Crossing | Bring 2 cave salt to the Millbrook shopkeeper. |

Talking and trading train Charisma and Persuasion. The Millbrook shopkeeper runs Millbrook Supply:
you can buy stock, sell carried items, and buy healing services (Hot meal restores 10 health, Tend
wounds restores 25). Stock and sold counts reset each day. Press **a** next to a person to talk; the
dialogue overlay lists the available choices, and **Escape** or **Close** ends the conversation.

## Saving and multiple runs

Every run is a server-backed slot. The client must be able to reach the save service; it does not
fall back to an unowned local run when the service is unavailable.

### Saving

- Progress autosaves to the active slot. **Save now** forces an immediate confirmation, and the top
  bar shows the save status: Saved, Saving, Paused, Offline, or Connecting.
- If the save service cannot answer, the game enters **Paused** and blocks input until the save and
  lease are confirmed. Use **Retry save** in the Save paused panel (or **Save now**) to try again.
- The game keeps a server-confirmed snapshot and a separate local tail of unconfirmed actions. A
  refresh loads the last confirmed snapshot. If a newer autosave was interrupted, the game offers
  **Save as new slot** or **Discard tail** for that local tail.
- A run that ends in death clears the active slot; **Abandon** deletes the current server slot on
  purpose. Both leave your other slots untouched.
- Older save snapshots are migrated to the current format when they are loaded.

### Games and slots

Open **Games** in the top bar to manage slots. Each card shows the character's calling, class rank
and stage, level, act, area, turn, seed, revision, and last-played time, and labels the slot Active,
Playing elsewhere, Leased, or Idle. The slot count and its limit are shown at the top of the list.

| Control | What it does |
|---|---|
| **New game** | Creates a new server-backed slot after the character wizard. |
| **Play** | Loads that slot. If another slot is active, the game saves it and switches to the new one. |
| **Park** | Confirms the active save, releases the slot, and returns to the Games screen. |
| **Delete** | Deletes one slot. |
| **Delete all player data** | Opens the danger-zone confirmation and, if confirmed, permanently deletes the player, every slot, and the recovery code. |
| **Check deletion status** | After an unconfirmed deletion, checks whether the server still knows the recovery code and resolves the pending deletion. |
| **Continue with a new identity** | After a confirmed deletion, registers a fresh player and recovery code. |
| **Take over** | Starts a slot shown as Playing elsewhere, taking the play lease from another browser. |
| **Copy code** | Copies your player recovery code. |
| **Use a recovery code** | Switches to the player identified by a recovery code; park the active run first. |
| **Import local save** | Appears when an older local save is available to import. |
| **Reconnect** | Appears while offline; reconnects to the save service. |

- Only one slot per player can be played at a time, and only one browser can hold a slot's play
  lease. If another browser is playing a slot, it shows Playing elsewhere and offers **Take over**.
- The recovery code identifies your player, not a single slot. Save it somewhere safe and enter it
  in another browser to reach the same slots.
- **Abandon** in the top bar deletes the current server slot if the active lease and revision still
  match. It is the deliberate way to discard a live run.

### Delete all player data

Use **Games → Danger zone → Delete all player data** to permanently erase the player from the save
service. The **Delete** action on a slot card removes only that one slot. **Delete all player data**
removes the player, every slot (including the active run), its leases, sessions, and server-side
save records. That includes the recovery code, so the old code cannot restore anything afterward.

1. Open **Games** and choose **Delete all player data** in the **Danger zone**.
2. In the **Delete all player data?** dialog, choose **Delete all data permanently**. Choose
   **Cancel** or press **Escape** to keep everything.
3. Wait for the server to confirm. The Games dialog then reports **All player data deleted** and
   that the old recovery code is invalid.
4. Choose **Continue with a new identity** to register a fresh player and receive a new recovery
   code. The Games list is empty and ready for a new run.

While the request is running, the confirmation dialog shows **Deleting all player data...** and its
controls are disabled. Before sending the delete request, the client saves a local
deletion-pending marker and pauses autosave, heartbeat, and other writes. Other open tabs for the
same player receive the same pending state, pause writes, and show **Deletion in progress** so
their old in-memory run or tail cannot overwrite the deletion. The danger-zone action is
unavailable while the client is offline or still connecting.

If the delete request does not receive a clear confirmation, the client asks the session endpoint
whether the retained recovery code still belongs to a player:

- **Player still exists:** the deletion did not commit. The marker is cleared, the confirmation
  dialog shows **Your data was not deleted. You can try again.**, and you can retry or cancel.
- **Recovery code is unknown:** the server deletion committed even though its response was lost.
  The client treats the deletion as confirmed, clears all local data, and shows **All player data
  deleted**.
- **Save service still unreachable:** the Games dialog shows **Deletion could not be confirmed**.
  Play and writes stay paused, and the stored recovery code is held back. Choose **Check deletion
  status** to try again.

The client waits for the local save and cache cleanup to finish before it removes the recovery code
or the deletion marker. If that cleanup fails after the server has already deleted the player, the
dialog stays on **Deletion could not be confirmed** rather than reporting success; **Check deletion
status** retries the local cleanup.

A reload with a pending marker follows the same resolution before anything else. It does not
register the old recovery code again and does not import an older local save while the outcome is
unknown. If the player is gone it clears local data and shows the success state; if the player
still exists it resumes the normal connection; if the service is still unreachable it stays in the
**Deletion could not be confirmed** state. The relay of the pending state between tabs uses a
BroadcastChannel plus the shared local marker, so a deletion that started in one tab also pauses
other tabs that are currently open.

After the server confirms, the client clears the stored recovery code, the active slot, the cached
confirmed save, the cached tail, any older local save, and the deletion marker. The old recovery
code is invalid, and reloading the page starts a fresh identity instead of restoring the deleted
player. Other tabs clear their in-memory player state and local caches when the deletion commits;
if the attempt is later confirmed not to have committed, other tabs reload the player's slots. If
registering the fresh identity fails, the success message stays with the error and **Continue with
a new identity** retries the registration.

**Limitation:** a tab that is suspended or offline when a deletion starts can miss the live
BroadcastChannel and storage notifications. While the marker remains, its saves and heartbeats
refuse to write; once the tab resumes, it reconciles through the shared marker and its next save
or reload. A tab that is completely unable to receive those notifications may keep stale
in-memory data until its next server request fails, but the invalidated session prevents that
stale data from being written back to the server.

## More information

- [README](../README.md) — project overview, development commands, and engineering process.
- [Development plan](PLAN.md) — the design, quality gates, and iteration roadmap.
- [`config/advancement.json`](../config/advancement.json) — tuning values used by the game, from
  ability baselines and practice costs to level thresholds, XP, combat constants, hunger, and day
  length.
