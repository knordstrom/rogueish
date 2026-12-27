import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VendorOverlay } from "../../src/components/VendorOverlay";
import { getVendorDefinition, VENDORS } from "../../src/content/vendors";
import type { GameState } from "../../src/engine/game";
import { createGame } from "../../src/engine/game";
import { vendorServicePriceFor, vendorStock } from "../../src/engine/vendors";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

const VENDOR_ID = "town_vendor";

function vendorGame(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createGame(12345),
    currentArea: "town",
    vendorOpen: VENDOR_ID,
    ...overrides,
  };
}

describe("VendorOverlay", () => {
  it("shows the vendor, coins, stock, services, and inventory and routes trade commands", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onClose = vi.fn();
    const fresh = createGame(12345);
    const game = vendorGame({
      coins: 100,
      character: { ...fresh.character, hp: fresh.character.maxHp - 10 },
    });
    const vendor = getVendorDefinition(VENDOR_ID)!;
    const stock = vendorStock(game, VENDOR_ID);
    const ration = stock.find((entry) => entry.itemId === "field_ration")!;
    const service = vendor.services[0]!;
    const servicePrice = vendorServicePriceFor(game, vendor, service.id) ?? service.cost;
    const rationIndex = game.inventory.findIndex((stack) => stack.id === "field_ration");
    const rationStack = game.inventory[rationIndex]!;
    const rationLabel = `Field ration${rationStack.count > 1 ? ` ×${rationStack.count}` : ""}`;

    render(
      <VendorOverlay game={game} vendorId={VENDOR_ID} onCommand={onCommand} onClose={onClose} />,
    );

    expect(screen.getByRole("dialog", { name: vendor.name })).toBeInTheDocument();
    expect(screen.getByText("Coins: 100")).toBeInTheDocument();

    const stockSection = screen.getByRole("region", { name: "Stock" });
    const buyRation = within(stockSection).getByRole("button", { name: "Buy Field ration" });
    const rationRow = buyRation.closest("li")!;
    expect(within(rationRow).getByText(`${ration.remaining} remaining`)).toBeInTheDocument();
    expect(within(rationRow).getByText(`${ration.price} coins`)).toBeInTheDocument();

    await user.click(buyRation);
    expect(onCommand).toHaveBeenCalledWith({
      type: "buyVendorItem",
      vendorId: VENDOR_ID,
      itemId: "field_ration",
    });

    const servicesSection = screen.getByRole("region", { name: "Services" });
    const buyService = within(servicesSection).getByRole("button", {
      name: `Buy ${service.name}`,
    });
    const serviceRow = buyService.closest("li")!;
    expect(within(serviceRow).getByText(`${servicePrice} coins`)).toBeInTheDocument();

    await user.click(buyService);
    expect(onCommand).toHaveBeenCalledWith({
      type: "buyVendorService",
      vendorId: VENDOR_ID,
      serviceId: service.id,
    });

    const inventorySection = screen.getByRole("region", { name: "Inventory" });
    const sellRation = within(inventorySection).getByRole("button", {
      name: `Sell ${rationLabel}`,
    });

    await user.click(sellRation);
    expect(onCommand).toHaveBeenCalledWith({
      type: "sellVendorItem",
      vendorId: VENDOR_ID,
      index: rationIndex,
    });
  });

  it("disables stock sold out for the day while leaving affordable stock enabled", () => {
    const base = vendorGame({ coins: 100 });
    const game: GameState = {
      ...base,
      vendorSales: {
        [VENDOR_ID]: { day: base.clock.day, sold: { hand_drum: 1 } },
      },
    };

    render(
      <VendorOverlay game={game} vendorId={VENDOR_ID} onCommand={vi.fn()} onClose={vi.fn()} />,
    );

    const stockSection = screen.getByRole("region", { name: "Stock" });
    const handDrumRow = within(stockSection)
      .getByRole("button", { name: "Buy Hand drum" })
      .closest("li")!;

    expect(within(handDrumRow).getByText("0 remaining")).toBeInTheDocument();
    expect(within(handDrumRow).getByRole("button", { name: "Buy Hand drum" })).toBeDisabled();
    expect(within(stockSection).getByRole("button", { name: "Buy Field ration" })).toBeEnabled();
  });

  it("disables purchases the player cannot afford", () => {
    render(
      <VendorOverlay
        game={vendorGame({ coins: 0 })}
        vendorId={VENDOR_ID}
        onCommand={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Buy Field ration" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Buy Hot meal" })).toBeDisabled();
  });

  it("offers Sell only for inventory items with a value", () => {
    const base = vendorGame();
    const game: GameState = {
      ...base,
      inventory: [...base.inventory, { id: "grandmothers_notes", count: 1, quality: "plain" }],
    };

    render(
      <VendorOverlay game={game} vendorId={VENDOR_ID} onCommand={vi.fn()} onClose={vi.fn()} />,
    );

    const inventorySection = screen.getByRole("region", { name: "Inventory" });
    expect(within(inventorySection).getByText("Grandmother's notes")).toBeInTheDocument();
    expect(
      within(inventorySection).queryByRole("button", { name: "Sell Grandmother's notes" }),
    ).not.toBeInTheDocument();
    expect(
      within(inventorySection).getByRole("button", { name: "Sell Walking staff" }),
    ).toBeEnabled();
  });

  it("closes through onClose instead of dispatching a close command", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onClose = vi.fn();
    render(
      <VendorOverlay
        game={vendorGame()}
        vendorId={VENDOR_ID}
        onCommand={onCommand}
        onClose={onClose}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("handles empty stock, services, and pack with nonplain quality labels", () => {
    const original = VENDORS[VENDOR_ID]!;
    VENDORS[VENDOR_ID] = { ...original, stock: [], services: [] };

    try {
      const { unmount } = render(
        <VendorOverlay
          game={vendorGame({ inventory: [] })}
          vendorId={VENDOR_ID}
          onCommand={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(screen.getByText("No goods today.")).toBeInTheDocument();
      expect(screen.getByText("No services offered.")).toBeInTheDocument();
      expect(screen.getByText("Your pack is empty.")).toBeInTheDocument();
      unmount();

      VENDORS[VENDOR_ID] = {
        ...original,
        stock: [{ itemId: "mystery_trinket", stock: 1 }],
      };
      render(
        <VendorOverlay
          game={vendorGame({
            inventory: [{ id: "mystery_trinket", count: 2, quality: "fine" }],
          })}
          vendorId={VENDOR_ID}
          onCommand={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(screen.getByText("mystery_trinket")).toBeInTheDocument();
      expect(screen.getByText("Fine mystery_trinket ×2")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sell Fine Mystery trinket ×2" }),
      ).not.toBeInTheDocument();
    } finally {
      VENDORS[VENDOR_ID] = original;
    }
  });

  it("does not render for an unknown vendor", () => {
    const { container } = render(
      <VendorOverlay
        game={vendorGame()}
        vendorId="missing_vendor"
        onCommand={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("moves focus inside, traps it, closes with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onClose = vi.fn();
    const Harness = createDialogHarness((close) => (
      <VendorOverlay
        game={vendorGame()}
        vendorId={VENDOR_ID}
        onCommand={onCommand}
        onClose={() => {
          onClose();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: getVendorDefinition(VENDOR_ID)!.name });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(onCommand).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
