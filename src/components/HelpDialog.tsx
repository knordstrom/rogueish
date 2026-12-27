import { keyLabelsForAction, type ActionId, type Keymap } from "../ui/keymap";
import { useKeymap } from "../ui/keymapContext";
import { useDialogFocus } from "../ui/useDialogFocus";

type HelpDialogProps = {
  onClose: () => void;
};

function keyLabels(action: ActionId, keymap: Keymap): string[] {
  return keyLabelsForAction(action, keymap);
}

/** Prose form of an action's current bindings, e.g. "5 or ." or "unbound". */
function keyProse(action: ActionId, keymap: Keymap): string {
  const labels = keyLabels(action, keymap);
  return labels.length > 0 ? labels.join(" or ") : "unbound";
}

function isBound(action: ActionId, keymap: Keymap): boolean {
  return keyLabels(action, keymap).length > 0;
}

const STRAIGHT_MOVES: ReadonlyArray<{ action: ActionId; direction: string }> = [
  { action: "moveUp", direction: "up" },
  { action: "moveDown", direction: "down" },
  { action: "moveLeft", direction: "left" },
  { action: "moveRight", direction: "right" },
];

const DIAGONAL_MOVES: ReadonlyArray<{ action: ActionId; direction: string }> = [
  { action: "moveUpLeft", direction: "up-left" },
  { action: "moveUpRight", direction: "up-right" },
  { action: "moveDownLeft", direction: "down-left" },
  { action: "moveDownRight", direction: "down-right" },
];

const PACK_OPENERS: ReadonlyArray<{ action: ActionId; label: string }> = [
  { action: "drop", label: "Drop" },
  { action: "use", label: "Use" },
  { action: "equip", label: "Equip" },
];

function movementSummary(
  moves: ReadonlyArray<{ action: ActionId; direction: string }>,
  keymap: Keymap,
): string {
  return moves
    .map(({ action, direction }) => `${keyProse(action, keymap)} ${direction}`)
    .join(", ");
}

function joinWithAnd(items: readonly string[]): string {
  if (items.length === 0) {
    return "";
  }

  if (items.length === 1) {
    return items[0]!;
  }

  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }

  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export function HelpDialog({ onClose }: HelpDialogProps) {
  const { keymap } = useKeymap();
  const dialogRef = useDialogFocus<HTMLDivElement>({ onEscape: onClose });

  const helpLabel = keyProse("help", keymap);
  const helpBound = isBound("help", keymap);
  const lookLabel = keyProse("look", keymap);
  const lookBound = isBound("look", keymap);
  const waitLabel = keyProse("wait", keymap);
  const sneakLabel = keyProse("sneak", keymap);
  const throwLabel = keyProse("throw", keymap);
  const fireLabel = keyProse("fire", keymap);
  const interactLabel = keyProse("interact", keymap);
  const pickupLabel = keyProse("pickup", keymap);
  const restLabel = keyProse("rest", keymap);
  const eatLabel = keyProse("eat", keymap);
  const recipesLabel = keyProse("recipes", keymap);
  const inventoryLabel = keyProse("inventory", keymap);
  const boundPackOpeners = PACK_OPENERS.filter(({ action }) => isBound(action, keymap));
  const packKeys = boundPackOpeners.map(({ action }) => keyProse(action, keymap));
  const packActionLabels = boundPackOpeners.map(({ label }) => label);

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
              How to start, move, and manage your run. Key hints below show your current Admin key
              bindings. {helpBound ? `Press ${helpLabel} or choose Help` : "Choose Help"} to reopen
              this screen; Escape or Close returns to the previous screen.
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
                <dd>{movementSummary(STRAIGHT_MOVES, keymap)}.</dd>
              </div>
              <div className="help-key-row">
                <dt>Move diagonally</dt>
                <dd>{movementSummary(DIAGONAL_MOVES, keymap)}.</dd>
              </div>
              <div className="help-key-row">
                <dt>Melee attack</dt>
                <dd>Move into a monster.</dd>
              </div>
              <div className="help-key-row">
                <dt>Sprint</dt>
                <dd>
                  Shift + a movement key (not a separate key). An exact binding to the shifted key
                  wins, and a movement action bound to a shifted key can only sprint. Sprinting
                  cancels sneaking, and your next move is spent catching your breath.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Wait</dt>
                <dd>
                  {isBound("wait", keymap)
                    ? `${waitLabel} spends one turn without resting. While recovering from a sprint, waiting catches your breath instead.`
                    : "Waiting is unbound; use the Wait action or bind a key in Admin. It spends one turn without resting. While recovering from a sprint, waiting catches your breath instead."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Sneak</dt>
                <dd>
                  {isBound("sneak", keymap)
                    ? `${sneakLabel} toggles sneaking.`
                    : "The Sneak action toggles sneaking; it has no key bound."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Look</dt>
                <dd>
                  {lookBound
                    ? `${lookLabel} enters or exits look mode. Any movement key inspects the neighboring square; press the same direction again to look one square farther, or a different direction to start at one square. Looking never moves your character or advances the turn, and Shift + a movement direction looks instead of sprinting unless the shifted key is bound to another action (that action wins). ${lookLabel} or Escape exits.`
                    : "Look is unbound; use the Look action in the Actions panel to enter or exit look mode. Any movement key inspects the neighboring square; press the same direction again to look one square farther, or a different direction to start at one square. Looking never moves your character or advances the turn, and Shift + a movement direction looks instead of sprinting unless the shifted key is bound to another action (that action wins). Escape exits."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Throw</dt>
                <dd>
                  {isBound("throw", keymap)
                    ? `${throwLabel} throws the highest-damage carried thrown item at the nearest visible hostile. Choose a specific item with Throw in Pack.`
                    : "Throwing is unbound; use Throw in the Pack tab or bind a key in Admin. It throws the highest-damage carried thrown item at the nearest visible hostile."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Fire</dt>
                <dd>
                  {isBound("fire", keymap)
                    ? `${fireLabel} fires your equipped ranged weapon at the nearest visible hostile, spending one matching ammo.`
                    : "Firing is unbound; use Fire in the Actions panel or bind a key in Admin. It fires your equipped ranged weapon at the nearest visible hostile, spending one matching ammo."}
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
                  {isBound("interact", keymap)
                    ? `${interactLabel} interacts with what is available: talk to a person, study, reflect, groom at a mirror, force a door, lift furniture, mine or forage, or climb.`
                    : "Interact is unbound; use the Interact action or bind a key in Admin. It talks to a person, studies, reflects, grooms at a mirror, forces a door, lifts furniture, mines or forages, or climbs."}{" "}
                  Walking into a fence, ledge, or rubble also attempts a climb. Actions names what
                  is available.
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Pick up</dt>
                <dd>
                  {isBound("pickup", keymap)
                    ? `${pickupLabel} picks up everything on your tile.`
                    : "Pick up is unbound; use the Pick up action or bind a key in Admin. It picks up everything on your tile."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Rest</dt>
                <dd>
                  {isBound("rest", keymap)
                    ? `${restLabel} rests at a bed or campfire. It costs 20 satiety, skips to the next day, and restores HP unless starving; a hostile in sight blocks rest.`
                    : "Rest is unbound; use the Rest button or bind a key in Admin. It costs 20 satiety, skips to the next day, and restores HP unless starving; a hostile in sight blocks rest."}{" "}
                  Rest is locked again until you fight, craft, or move to a new area.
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
                  {isBound("inventory", keymap)
                    ? `${inventoryLabel} opens the Pack tab.`
                    : "Inventory is unbound; open the Pack tab directly."}{" "}
                  {boundPackOpeners.length > 0
                    ? `${joinWithAnd(packKeys)} also ${
                        boundPackOpeners.length === 1 ? "opens" : "open"
                      } the Pack tab for ${joinWithAnd(packActionLabels)}; ${
                        boundPackOpeners.length === 1
                          ? "this key only opens"
                          : "these keys only open"
                      } the tab, and no item is acted on until you choose one.`
                    : "Drop, Use, and Equip are unbound; choose them in the Pack tab once it is open. No item is acted on until you choose one."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Eat</dt>
                <dd>
                  {isBound("eat", keymap)
                    ? `${eatLabel} eats the first carried food and spends a turn. Choose a specific food in Pack.`
                    : "Quick eat is unbound; use Eat in the Pack tab or bind a key in Admin. It eats the first carried food and spends a turn."}
                </dd>
              </div>
              <div className="help-key-row">
                <dt>Recipes</dt>
                <dd>
                  {isBound("recipes", keymap)
                    ? `${recipesLabel} opens the Craft tab to see known recipes.`
                    : "Recipes is unbound; open the Craft tab directly."}
                </dd>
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
              clicking it enters or exits look mode. Opening Legend, Actions, Help, Admin, Display,
              Overmap, Games, a skill tree, or a sidebar tab, or saving now, leaves look mode.{" "}
              {lookBound
                ? `${lookLabel} is ignored while a dialog or other modal blocks play.`
                : "The Look action is ignored while a dialog or other modal blocks play."}
            </p>
          </section>

          <section className="help-section" aria-labelledby="help-admin">
            <h3 id="help-admin">Admin and key bindings</h3>
            <p>
              Choose Admin in the top bar to open the Admin menu before or during a run. Key
              bindings lists every action that can take a key. Select Add key, press the key you
              want, and use Remove to clear a binding. Rebind movement as often as you like. Escape
              cancels key capture without closing Admin; modifier keys, Tab, and Escape are not
              bindable.
            </p>
            <p>
              Bindings are case-sensitive: <kbd>r</kbd> and <kbd>R</kbd> are different keys. Shift +
              a movement key sprints unless another action is bound to the exact shifted key; that
              exact binding wins. A movement action bound to a shifted key can only sprint. Sprint
              has no separate key binding. A conflicting or duplicate key is rejected with the
              action that already owns it named in the error.
            </p>
            <p>
              Changes apply immediately to play, Help, Actions, the character sheet, the status
              panel, and the top bar. When this browser allows local storage, bindings are stored
              here only; they do not change your character, run, or saves. Reset to ADOM defaults
              restores the original controls. Escape or Close returns to the previous screen.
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
