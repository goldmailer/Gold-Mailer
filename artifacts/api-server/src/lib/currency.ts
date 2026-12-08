export type CountryCode = string;

import { getRateForCurrency } from "./exchange-rates";
import { formatCurrencyValue, getCurrencyForCountry } from "./country-currencies";

// Dynamic helper instead of static fake rate
export function getLiveUsdToNgnRate(): number {
  return getRateForCurrency("NGN") || 1328.78;
}

// Fallback constant for backwards compatibility if referenced
export const USD_TO_NGN_RATE = 1328.78;

export type StakePlan = {
  tier: number;
  entry: number;
  weeklyReturn: number;
};

const USD_ENTRIES = [10, 120, 230, 340, 450, 560, 670, 780, 890, 1000];

export const USD_PLANS: StakePlan[] = USD_ENTRIES.map((entry, i) => ({
  tier: i + 1,
  entry,
  weeklyReturn: Math.round(entry * 15),
}));

export const NG_PLANS: StakePlan[] = USD_PLANS;

const GLOBAL_CONFIG = {
  symbol: "$",
  minStake: 10,
  maxStake: 1000,
  signupBonus: 2,
  referralBonus: 0.0015,
  baseProfit: 150,
  dailyReward: 0.1,
  firstWithdrawMin: 1,
  plans: USD_PLANS,
};

export function getCountryConfig(_country?: string | null) {
  return { ...GLOBAL_CONFIG };
}

export function fmtAmount(amount: number, country?: string | null): string {
  const val = Number(amount) || 0;
  const info = getCurrencyForCountry(country);
  if (info.currencyCode === "USD") {
    return "$" + val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const rate = getRateForCurrency(info.currencyCode) || (info.currencyCode === "NGN" ? 1328.78 : 1);
  return formatCurrencyValue(val * rate, info.currencySymbol, info.currencyCode, rate);
}

export function calcProfit(amount: number, country?: string | null): number {
  const cfg = getCountryConfig(country);
  const plan = cfg.plans.find(p => p.entry === amount);
  if (plan) return plan.weeklyReturn;
  return Math.floor((amount / cfg.minStake) * cfg.baseProfit);
}
