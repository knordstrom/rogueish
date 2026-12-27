export interface VendorStockEntry {
  itemId: string;
  stock: number;
}

export interface VendorService {
  id: string;
  name: string;
  description: string;
  cost: number;
  heal: number;
}

export interface VendorDefinition {
  id: string;
  name: string;
  stock: readonly VendorStockEntry[];
  services: readonly VendorService[];
}

export const VENDORS: Record<string, VendorDefinition> = {
  town_vendor: {
    id: "town_vendor",
    name: "Millbrook Supply",
    stock: [
      { itemId: "field_ration", stock: 6 },
      { itemId: "wild_herbs", stock: 6 },
      { itemId: "hardwood", stock: 6 },
      { itemId: "iron_ore", stock: 4 },
      { itemId: "cave_mushroom", stock: 4 },
      { itemId: "feathers", stock: 12 },
      { itemId: "sinew", stock: 8 },
      { itemId: "candle", stock: 4 },
      { itemId: "linen_bandage", stock: 3 },
      { itemId: "empty_bottle", stock: 4 },
      { itemId: "copper_wire", stock: 3 },
      { itemId: "crystal_shard", stock: 2 },
      { itemId: "scrap_metal", stock: 3 },
      { itemId: "electronics_kit", stock: 1 },
      { itemId: "enchanting_kit", stock: 1 },
      { itemId: "throwing_stone", stock: 8 },
      { itemId: "hand_drum", stock: 1 },
      { itemId: "lucky_coin", stock: 1 },
      { itemId: "oil_lantern", stock: 1 },
      { itemId: "leather_armor", stock: 1 },
      { itemId: "iron_maul", stock: 1 },
      { itemId: "miners_hat", stock: 1 },
      { itemId: "miners_pick", stock: 1 },
      { itemId: "spore_bread", stock: 4 },
      { itemId: "wild_berry", stock: 6 },
      { itemId: "cave_salt", stock: 4 },
      { itemId: "bitterroot_tonic", stock: 2 },
    ],
    services: [
      {
        id: "hot_meal",
        name: "Hot meal",
        description: "Restores 10 health. It is mostly soup and stubbornness.",
        cost: 6,
        heal: 10,
      },
      {
        id: "tend_wounds",
        name: "Tend wounds",
        description: "Restores 25 health with clean linen and a steady hand.",
        cost: 14,
        heal: 25,
      },
    ],
  },
};

export function getVendorDefinition(id: string): VendorDefinition | undefined {
  return Object.hasOwn(VENDORS, id) ? VENDORS[id] : undefined;
}
