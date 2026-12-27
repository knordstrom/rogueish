import { getItemDefinition, QUALITY_NAMES } from "../content/items";
import type { EquipSlot } from "../content/items";
import type { GameState } from "../engine/game";
import { totalWeight } from "../engine/items";
import { visibleMonsters } from "../engine/combat";
import type { ItemStack } from "../engine/items";

type PackPanelProps = {
  game: GameState;
  onPickup: () => void;
  onDrop: (index: number) => void;
  onEquip: (index: number) => void;
  onUse: (index: number) => void;
  onThrow: (index: number) => void;
  onUnequip: (slot: EquipSlot) => void;
};

const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: "Weapon",
  body: "Body",
  light: "Light",
  charm: "Charm",
};

function stackLabel(stack: ItemStack): string {
  const definition = getItemDefinition(stack.id);
  const name = definition?.name ?? stack.id;
  const quality = stack.quality === "plain" ? "" : `${QUALITY_NAMES[stack.quality]} `;
  const count = stack.count > 1 ? ` ×${stack.count}` : "";
  const charges =
    stack.charges !== undefined
      ? ` (${stack.charges} charge${stack.charges === 1 ? "" : "s"})`
      : "";

  return `${quality}${name}${count}${charges}`;
}

export function PackPanel({
  game,
  onPickup,
  onDrop,
  onEquip,
  onUse,
  onThrow,
  onUnequip,
}: PackPanelProps) {
  const ground = (game.groundItems[game.currentArea] ?? []).filter(
    (item) => item.x === game.player.x && item.y === game.player.y,
  );
  const inventoryWeight = totalWeight(game.inventory);
  const equippedWeight = Object.values(game.equipment).reduce(
    (sum, stack) => sum + (stack ? totalWeight([stack]) : 0),
    0,
  );
  const displayedWeight = Number((inventoryWeight + equippedWeight).toFixed(1));
  const hasTarget = visibleMonsters(game).length > 0;

  return (
    <div className="pack-panel" data-testid="pack-panel">
      <div className="pack-heading">
        <h2>Pack</h2>
        <span className="pack-weight">Weight {displayedWeight}</span>
      </div>

      <section className="pack-section" aria-labelledby="ground-heading">
        <h3 id="ground-heading">On the ground here</h3>
        {ground.length > 0 ? (
          <>
            <ul className="pack-list">
              {ground.map((item, index) => (
                <li key={`${item.stack.id}-${index}`}>{stackLabel(item.stack)}</li>
              ))}
            </ul>
            <button type="button" className="pack-button" onClick={onPickup}>
              Pick up
            </button>
          </>
        ) : (
          <p className="pack-empty">Nothing within reach.</p>
        )}
      </section>

      <section className="pack-section" aria-labelledby="equipment-heading">
        <h3 id="equipment-heading">Equipment</h3>
        <ul className="pack-list">
          {(Object.keys(SLOT_LABELS) as EquipSlot[]).map((slot) => (
            <li key={slot} className="pack-slot">
              <span className="pack-slot-label">{SLOT_LABELS[slot]}:</span>
              <span className="pack-slot-item">
                {game.equipment[slot] ? stackLabel(game.equipment[slot]!) : "Empty"}
              </span>
              {game.equipment[slot] ? (
                <button
                  type="button"
                  className="pack-button pack-button--small"
                  aria-label={`Unequip ${SLOT_LABELS[slot]}`}
                  onClick={() => onUnequip(slot)}
                >
                  Unequip
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="pack-section" aria-labelledby="inventory-heading">
        <h3 id="inventory-heading">Carried</h3>
        {game.inventory.length > 0 ? (
          <ul className="pack-list">
            {game.inventory.map((stack, index) => {
              const definition = getItemDefinition(stack.id);
              const useLabel =
                definition?.use === "eat"
                  ? "Eat"
                  : definition?.use === "drink"
                    ? "Drink"
                    : definition?.use === "perform"
                      ? "Perform"
                      : "Use";

              return (
                <li key={`${stack.id}-${stack.quality}-${index}`} className="pack-item">
                  <span>{stackLabel(stack)}</span>
                  <span className="pack-actions">
                    {definition?.use ? (
                      <button
                        type="button"
                        className="pack-button pack-button--small"
                        aria-label={`${useLabel} ${stackLabel(stack)}`}
                        onClick={() => onUse(index)}
                      >
                        {useLabel}
                      </button>
                    ) : null}
                    {definition?.slot && definition.use !== "equip" ? (
                      <button
                        type="button"
                        className="pack-button pack-button--small"
                        aria-label={`Equip ${stackLabel(stack)}`}
                        onClick={() => onEquip(index)}
                      >
                        Equip
                      </button>
                    ) : null}
                    {definition?.thrownDamage !== undefined ? (
                      <button
                        type="button"
                        className="pack-button pack-button--small"
                        aria-label={`Throw ${stackLabel(stack)}`}
                        onClick={() => onThrow(index)}
                        disabled={!hasTarget}
                        title={
                          hasTarget ? "Throw at the nearest visible hostile" : "No visible target"
                        }
                      >
                        Throw
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="pack-button pack-button--small"
                      aria-label={`Drop ${stackLabel(stack)}`}
                      onClick={() => onDrop(index)}
                    >
                      Drop
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="pack-empty">Your pack is empty.</p>
        )}
      </section>
    </div>
  );
}
