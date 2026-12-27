import type { XpTier } from "./advancement";

export const STARTING_COINS = 12;
export const SELL_VALUE_PERCENT = 50;
export const TRADE_SOCIAL_BUY_PER_MODIFIER = 0.02;
export const TRADE_SOCIAL_SELL_PER_MODIFIER = 0.01;
export const TRADE_MAX_BUY_DISCOUNT = 0.3;
export const TRADE_MAX_SELL_BONUS = 0.2;

export const KILL_COINS: Record<XpTier, number> = {
  vermin: 1,
  beast: 2,
  brute: 4,
  horror: 6,
};
