import { getItemDefinition, QUALITY_NAMES } from "../content/items";
import { getVendorDefinition } from "../content/vendors";
import type { Command } from "../engine/commands";
import type { GameState } from "../engine/game";
import type { ItemStack } from "../engine/items";
import { vendorServicePriceFor, vendorStock } from "../engine/vendors";
import { useDialogFocus } from "../ui/useDialogFocus";

type VendorOverlayProps = {
  game: GameState;
  vendorId: string;
  onCommand: (command: Command) => void;
  onClose: () => void;
};

function stackLabel(stack: ItemStack): string {
  const definition = getItemDefinition(stack.id);
  const name = definition?.name ?? stack.id;
  const quality = stack.quality === "plain" ? "" : `${QUALITY_NAMES[stack.quality]} `;
  const count = stack.count > 1 ? ` ×${stack.count}` : "";

  return `${quality}${name}${count}`;
}

export function VendorOverlay({ game, vendorId, onCommand, onClose }: VendorOverlayProps) {
  const vendor = getVendorDefinition(vendorId);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    active: vendor !== undefined,
    onEscape: onClose,
  });

  if (!vendor) {
    return null;
  }

  const stock = vendorStock(game, vendorId);

  return (
    <div
      ref={dialogRef}
      className="overlay vendor-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vendor-heading"
      aria-describedby="vendor-coins"
      tabIndex={-1}
    >
      <div className="overlay-panel vendor-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Vendor</p>
            <h2 id="vendor-heading">{vendor.name}</h2>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>

        <p id="vendor-coins" className="vendor-coins">{`Coins: ${game.coins}`}</p>

        <section className="vendor-section" aria-labelledby="vendor-stock-heading">
          <h3 id="vendor-stock-heading">Stock</h3>
          {stock.length > 0 ? (
            <ul className="vendor-grid">
              {stock.map((entry) => {
                const name = getItemDefinition(entry.itemId)?.name ?? entry.itemId;
                const soldOut = entry.remaining <= 0;
                const unaffordable = game.coins < entry.price;
                const title = soldOut
                  ? "Out of stock today"
                  : unaffordable
                    ? `Needs ${entry.price - game.coins} more coins`
                    : undefined;

                return (
                  <li key={entry.itemId} className="vendor-row">
                    <span className="vendor-row-main">
                      <span className="vendor-row-name">{name}</span>
                      <span className="vendor-row-meta">{entry.remaining} remaining</span>
                    </span>
                    <span className="vendor-price">{entry.price} coins</span>
                    <button
                      type="button"
                      className="pack-button pack-button--small vendor-action"
                      aria-label={`Buy ${name}`}
                      disabled={soldOut || unaffordable}
                      title={title}
                      onClick={() =>
                        onCommand({ type: "buyVendorItem", vendorId, itemId: entry.itemId })
                      }
                    >
                      Buy
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="vendor-empty">No goods today.</p>
          )}
        </section>

        <section className="vendor-section" aria-labelledby="vendor-services-heading">
          <h3 id="vendor-services-heading">Services</h3>
          {vendor.services.length > 0 ? (
            <ul className="vendor-grid">
              {vendor.services.map((service) => {
                const price = vendorServicePriceFor(game, vendor, service.id) ?? service.cost;
                const unaffordable = game.coins < price;

                return (
                  <li key={service.id} className="vendor-row">
                    <span className="vendor-row-main">
                      <span className="vendor-row-name">{service.name}</span>
                      <span className="vendor-row-meta">{service.description}</span>
                    </span>
                    <span className="vendor-price">{price} coins</span>
                    <button
                      type="button"
                      className="pack-button pack-button--small vendor-action"
                      aria-label={`Buy ${service.name}`}
                      disabled={unaffordable}
                      title={unaffordable ? `Needs ${price - game.coins} more coins` : undefined}
                      onClick={() =>
                        onCommand({ type: "buyVendorService", vendorId, serviceId: service.id })
                      }
                    >
                      Buy
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="vendor-empty">No services offered.</p>
          )}
        </section>

        <section className="vendor-section" aria-labelledby="vendor-inventory-heading">
          <h3 id="vendor-inventory-heading">Inventory</h3>
          {game.inventory.length > 0 ? (
            <ul className="vendor-grid">
              {game.inventory.map((stack, index) => {
                const definition = getItemDefinition(stack.id);
                const label = stackLabel(stack);

                return (
                  <li key={`${stack.id}-${stack.quality}-${index}`} className="vendor-row">
                    <span className="vendor-row-main">
                      <span className="vendor-row-name">{label}</span>
                    </span>
                    {definition && definition.value > 0 ? (
                      <button
                        type="button"
                        className="pack-button pack-button--small vendor-action"
                        aria-label={`Sell ${label}`}
                        onClick={() => onCommand({ type: "sellVendorItem", vendorId, index })}
                      >
                        Sell
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="vendor-empty">Your pack is empty.</p>
          )}
        </section>
      </div>
    </div>
  );
}
