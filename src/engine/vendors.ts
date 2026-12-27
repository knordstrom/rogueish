import { ADVANCEMENT } from "../content/advancement";
import { baseChallenge, derivedStats } from "./abilities";
import {
  SELL_VALUE_PERCENT,
  TRADE_MAX_BUY_DISCOUNT,
  TRADE_MAX_SELL_BONUS,
  TRADE_SOCIAL_BUY_PER_MODIFIER,
  TRADE_SOCIAL_SELL_PER_MODIFIER,
} from "../content/economy";
import { getItemDefinition } from "../content/items";
import { getVendorDefinition } from "../content/vendors";
import type { VendorDefinition } from "../content/vendors";
import { appendLog } from "./character";
import type { GameState } from "./game";
import { addStack, removeOne } from "./items";
import { awardAbilityPractice, awardSkillPractice } from "./training";

interface VendorSales {
  day: number;
  sold: Record<string, number>;
}

function salesFor(state: GameState, vendorId: string): VendorSales {
  const current = state.vendorSales[vendorId];

  if (!current || current.day !== state.clock.day) {
    return { day: state.clock.day, sold: {} };
  }

  return { day: current.day, sold: { ...current.sold } };
}

function socialPriceFactor(state: GameState): number {
  const social = derivedStats(state.character.abilities).social;
  return Math.min(
    1.2,
    Math.max(1 - TRADE_MAX_BUY_DISCOUNT, 1 - social * TRADE_SOCIAL_BUY_PER_MODIFIER),
  );
}

export function vendorBuyPrice(state: GameState, baseValue: number): number {
  return Math.max(1, Math.ceil(baseValue * socialPriceFactor(state)));
}

export function vendorSellPrice(state: GameState, baseValue: number): number {
  const social = derivedStats(state.character.abilities).social;
  const factor = Math.min(
    1 + TRADE_MAX_SELL_BONUS,
    Math.max(0.8, 1 + social * TRADE_SOCIAL_SELL_PER_MODIFIER),
  );

  return Math.max(1, Math.floor((baseValue * SELL_VALUE_PERCENT * factor) / 100));
}

function vendorServicePrice(state: GameState, cost: number): number {
  return Math.max(1, Math.ceil(cost * socialPriceFactor(state)));
}

export function vendorStock(
  state: GameState,
  vendorId: string,
): Array<{
  itemId: string;
  stock: number;
  remaining: number;
  price: number;
}> {
  const vendor = getVendorDefinition(vendorId);

  if (!vendor) {
    return [];
  }

  const sales = salesFor(state, vendorId);

  return vendor.stock.map((entry) => {
    const definition = getItemDefinition(entry.itemId);
    return {
      itemId: entry.itemId,
      stock: entry.stock,
      remaining: Math.max(0, entry.stock - (sales.sold[entry.itemId] ?? 0)),
      price: vendorBuyPrice(state, definition?.value ?? 1),
    };
  });
}

export function vendorServicePriceFor(
  state: GameState,
  vendor: VendorDefinition,
  serviceId: string,
): number | null {
  const service = vendor.services.find((entry) => entry.id === serviceId);
  return service ? vendorServicePrice(state, service.cost) : null;
}

function trainTrade(state: GameState): GameState {
  if (state.character.hp <= 0) {
    return state;
  }

  const challenge = baseChallenge(ADVANCEMENT.social.trade);
  let next = awardAbilityPractice(state, "charisma", challenge);
  next = awardSkillPractice(next, "persuasion", challenge);
  return next;
}

function logVendor(state: GameState, message: string): GameState {
  return {
    ...state,
    log: appendLog(state.log, {
      turn: state.turns,
      message,
      tone: "info",
    }),
  };
}

export function buyVendorItem(state: GameState, vendorId: string, itemId: string): GameState {
  const vendor = getVendorDefinition(vendorId);
  const entry = vendor?.stock.find((stock) => stock.itemId === itemId);
  const definition = getItemDefinition(itemId);

  if (!vendor || !entry || !definition || state.character.hp <= 0) {
    return state;
  }

  const sales = salesFor(state, vendorId);
  const sold = sales.sold[itemId] ?? 0;

  if (sold >= entry.stock) {
    return logVendor(state, `${vendor.name} is out of ${definition.name} today.`);
  }

  const price = vendorBuyPrice(state, definition.value);

  if (state.coins < price) {
    return logVendor(state, `You cannot afford the ${definition.name}.`);
  }

  let next: GameState = {
    ...state,
    coins: state.coins - price,
    inventory: addStack(state.inventory, {
      id: itemId,
      count: 1,
      quality: "plain",
    }),
    vendorSales: {
      ...state.vendorSales,
      [vendorId]: {
        day: sales.day,
        sold: { ...sales.sold, [itemId]: sold + 1 },
      },
    },
  };

  next = logVendor(next, `You buy ${definition.name} for ${price} coins.`);
  return trainTrade(next);
}

export function sellInventoryItem(
  state: GameState,
  vendorId: string,
  inventoryIndex: number,
): GameState {
  const vendor = getVendorDefinition(vendorId);
  const stack = state.inventory[inventoryIndex];
  const definition = stack ? getItemDefinition(stack.id) : undefined;

  if (!vendor || !stack || !definition || definition.value <= 0 || state.character.hp <= 0) {
    return state;
  }

  const price = vendorSellPrice(state, definition.value);
  let next: GameState = {
    ...state,
    inventory: removeOne(state.inventory, inventoryIndex),
    coins: state.coins + price,
  };

  next = logVendor(next, `You sell ${definition.name} for ${price} coins.`);
  return trainTrade(next);
}

export function buyVendorService(state: GameState, vendorId: string, serviceId: string): GameState {
  const vendor = getVendorDefinition(vendorId);
  const service = vendor?.services.find((entry) => entry.id === serviceId);

  if (!vendor || !service || state.character.hp <= 0) {
    return state;
  }

  if (state.character.hp >= state.character.maxHp) {
    return logVendor(state, "You are already in good health.");
  }

  const cost = vendorServicePrice(state, service.cost);

  if (state.coins < cost) {
    return logVendor(state, `You cannot afford the ${service.name}.`);
  }

  let next: GameState = {
    ...state,
    coins: state.coins - cost,
    character: {
      ...state.character,
      hp: Math.min(state.character.maxHp, state.character.hp + service.heal),
    },
  };

  next = logVendor(next, `You pay ${cost} coins for ${service.name}.`);
  const challenge = baseChallenge(ADVANCEMENT.social.trade);
  next = awardAbilityPractice(next, "charisma", challenge);
  return awardSkillPractice(next, "persuasion", challenge);
}
