export type CountryCode = string;

export const USD_TO_NGN_RATE = 1550;

export type StakePlan = {
  tier: number;
  entry: number;
  weeklyReturn: number;
};

export const NG_PLANS: StakePlan[] = Array.from({ length: 10 }, (_, i) => ({
  tier: i + 1,
  entry: (i + 1) * 1000,
  weeklyReturn: (i + 1) * 15800,
}));

const USD_ENTRIES = [10, 120, 230, 340, 450, 560, 670, 780, 890, 1000];
export const USD_PLANS: StakePlan[] = USD_ENTRIES.map((entry, i) => ({
  tier: i + 1,
  entry,
  weeklyReturn: Math.round(entry * 15),
}));

const NG = {
  symbol: "$",
  localSymbol: "₦",
  rate: USD_TO_NGN_RATE,
  name: "Nigeria",
  flag: "🇳🇬",
  minStake: 10,
  maxStake: 1000,
  signupBonus: 2,
  referralBonus: 0.5,
  baseProfit: 150,
  dailyReward: 0.1,
  firstWithdrawMin: 1,
  plans: USD_PLANS,
};

const USD = {
  symbol: "$",
  localSymbol: "$",
  rate: 1,
  name: "Global",
  flag: "🌍",
  minStake: 10,
  maxStake: 1000,
  signupBonus: 2,
  referralBonus: 0.5,
  baseProfit: 150,
  dailyReward: 0.1,
  firstWithdrawMin: 1,
  plans: USD_PLANS,
};

export function getConfig(country?: string | null) {
  if (country === "NG") return NG;
  return { ...USD };
}

export function usdToNgn(amountUsd: number): number {
  return Math.round((Number(amountUsd) || 0) * USD_TO_NGN_RATE);
}

export function fmtNgn(amountUsd: number): string {
  return "₦" + usdToNgn(amountUsd).toLocaleString("en-US");
}

export function fmtUsd(amountUsd: number): string {
  const val = Number(amountUsd) || 0;
  return "$" + val.toFixed(2);
}

export function fmtAvailableUsdAndNgn(amountUsd: number): string {
  const val = Number(amountUsd) || 0;
  return "Available: $" + val.toFixed(2) + " (≈ ₦" + usdToNgn(val).toLocaleString("en-US") + ")";
}

export function fmt(amount: number, country?: string | null): string {
  const val = Number(amount) || 0;
  if (country === "NG") {
    return "$" + val.toFixed(2) + " (≈ ₦" + usdToNgn(val).toLocaleString("en-US") + ")";
  }
  return "$" + val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export { getLocalCurrency } from "./countries";