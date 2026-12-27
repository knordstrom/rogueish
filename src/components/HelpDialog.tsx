import { useDialogFocus } from "../ui/useDialogFocus";

type HelpDialogProps = {
  onClose: () => void;
};

export function HelpDialog({ onClose }: HelpDialogProps) {
  const dialogRef = useDialogFocus<HTMLDivElement>({ onEscape: onClose });

  return (
    <div
      ref={dialogRef}
      className="overlay help-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
      aria-describedby="help-description"
      tabIndex={-1}
      data-testid="help-dialog"
    >
      <div className="overlay-panel help-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Onboarding</p>
            <h2 id="help-title">Help &amp; Controls</h2>
            <p id="help-description" className="overlay-copy">
              How to start, move, and manage your run. Press ? or choose Help to reopen this screen;
              Escape or Close returns to the previous screen.
            </p>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="help-grid">
          <section className="help-section" aria-labelledby="help-first-steps">
            <h3 id="help-first-steps">First steps</h3>
            <p>
              Choose New game, pick a calling, spend your creation points, and on Review optionally
              enter a world seed before Start run. Leave the seed blank for a random world. You
              begin in Millbrook.
            </p>
            <p>
              Search Your home for grandmother&apos;s notes, carry them to the ring in the backyard,
              and step onto the ring to open the Under. The Journal tab lists active quests,
              objectives, and hints.
            </p>
          </section>

          <section className="help-section" aria-labelledby="help-movement">
            <h3 id="help-movement">Move and fight</h3>
            <dl className="help-keys">
              <div className="help-key-row">
                <dt>Move</dt>
                <dd>Arrow keys or numpad 8 2 4 6.</dd>
              </div>
              <div className="help-key-row">
                <dt>Move diagonally</dt>
                <dd>Numpad 7 9 1 3.</dd>
              </div>
              <div className="help-key-row">
                <dt>Melee attack</dt>
                <dd>Move into a monster.</dd>
              </div>
              <div className="help-key-row">
                <dt>Sprint</dt>
                <dd>
                  Shift + a movement key (not a separate key). Sprinting cancels sneaking, and your
                  next move is spent catching your breath.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Wait</dt>
                <dd>
                  5 or . spends one turn without resting. While recovering from a sprint, waiting
                  catches your breath instead.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Sneak</dt>
                <dd>z toggles sneaking.</dd>
              </div>
              <div className="help-key-row">
                <dt>Look</dt>
                <dd>
                  l enters or exits look mode. Any movement key inspects the neighboring square;
                  press the same direction again to look one square farther, or a different
                  direction to start at one square. Looking never moves your character or advances
                  the turn, and Shift + direction looks instead of sprinting. l or Escape exits.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Throw</dt>
                <dd>
                  t throws the highest-damage carried thrown item at the nearest visible hostile.
                  Choose a specific item with Throw in Pack.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Fire</dt>
                <dd>
                  f fires your equipped ranged weapon at the nearest visible hostile, spending one
                  matching ammo.
                </dd>
              </div>
            </dl>
          </section>

          <section className="help-section" aria-labelledby="help-explore">
            <h3 id="help-explore">Interact and rest</h3>
            <dl className="help-keys">
              <div className="help-key-row">
                <dt>Interact</dt>
                <dd>
                  a interacts with what is available: talk to a person, study, reflect, groom at a
                  mirror, force a door, lift furniture, mine or forage, or climb. Walking into a
                  fence, ledge, or rubble also attempts a climb. Actions names what is available.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Pick up</dt>
                <dd>, or ; picks up everything on your tile.</dd>
              </div>
              <div className="help-key-row">
                <dt>Rest</dt>
                <dd>
                  r rests at a bed or campfire. It costs 20 satiety, skips to the next day, and
                  restores HP unless starving; a hostile in sight blocks rest. Rest is locked again
                  until you fight, craft, or move to a new area.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Close or cancel</dt>
                <dd>
                  Escape closes most dialogs and panels. Games ignores Escape while busy, and the
                  unsaved-tail recovery dialog has no close action.
                </dd>
              </div>
            </dl>
          </section>

          <section className="help-section" aria-labelledby="help-pack">
            <h3 id="help-pack">Pack and equipment</h3>
            <dl className="help-keys">
              <div className="help-key-row">
                <dt>Inventory</dt>
                <dd>
                  i opens the Pack tab. d, u, and w also open the Pack tab for Drop, Use, and Equip;
                  none of them acts on an item until you choose one in the tab.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Eat</dt>
                <dd>
                  e eats the first carried food and spends a turn. Choose a specific food in Pack.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Recipes</dt>
                <dd>R opens the Craft tab to see known recipes.</dd>
              </div>
            </dl>
            <p>
              Open the Pack tab to manage equipment and carried stacks. The four equipment slots are
              Weapon, Body, Light, and Charm.
            </p>
            <p>
              Carried stacks show only their available actions: Eat, Drink, or Perform for food,
              tonics, and instruments; Use / Equip to equip gear or trigger an effect; Throw; and
              Drop. Using a charm or wand spends one charge. A light in the Light slot sets how far
              you see in the Under. Throw throws one item from the stack. Drop leaves one item from
              the stack on your tile.
            </p>
          </section>

          <section className="help-section" aria-labelledby="help-map">
            <h3 id="help-map">Map panels</h3>
            <p>
              Legend lists the glyphs, colors, labels, and counts currently on screen. Actions lists
              what you can do right now, including the current interaction. Opening Legend closes
              Actions, and opening Actions closes Legend.
            </p>
            <p>
              The Here line under the map names your tile, area, site, and items underfoot. Overmap
              lists discovered areas and the connections you have walked.
            </p>
            <p>
              While look mode is active, the Here line under the map becomes the Look message: it
              prompts you to choose a direction, then describes the square you selected. Visible
              squares name their terrain, people, creatures, and items; remembered terrain is named
              without its occupants; hidden squares are reported as unseen; and squares that are off
              the map are reported as off-map. Exiting look mode restores the Here line.
            </p>
            <p>
              Look is always in the Actions panel, even when there is no contextual action, and
              clicking it enters or exits look mode. Opening Legend, Actions, Help, Display,
              Overmap, Games, a skill tree, or a sidebar tab, or saving now, leaves look mode. l is
              ignored while a dialog or other modal blocks play.
            </p>
          </section>

          <section className="help-section" aria-labelledby="help-display">
            <h3 id="help-display">Display and motion</h3>
            <p>
              Choose Display in the top bar to open display settings before or during a run. Text
              size scales interface text in the top bar, panels, dialogs, and controls: Normal
              (default), Large, or Larger. Map glyphs and their spacing on the map canvas keep their
              current size.
            </p>
            <p>
              Reduced motion offers System (default), Reduced, and Full. System follows your
              browser&apos;s reduced-motion setting. Reduced makes the map camera jump to your
              character instead of easing and stops interface transitions and animations; Full uses
              camera easing. Choices apply immediately, are stored in this browser, and do not
              change your character, run, or saves. Escape or Close returns to the previous screen.
            </p>
          </section>

          <section className="help-section" aria-labelledby="help-saving">
            <h3 id="help-saving">Saving and slots</h3>
            <p>
              Progress autosaves to the active slot. Save now confirms a save immediately, and the
              top bar shows Saved, Saving, Paused, Offline, or Connecting.
            </p>
            <p>
              Games manages every slot: Play, Park, Delete, take over a slot playing elsewhere, or
              copy and use a recovery code. Only one slot per player can be played at a time.
            </p>
            <p>
              Abandon deletes the active slot; death ends the run and clears the active slot. Other
              slots are untouched. If the save service cannot answer, play pauses and Help is
              disabled until Retry save or Save now succeeds.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
