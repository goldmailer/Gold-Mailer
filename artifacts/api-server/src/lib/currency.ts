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
  minStake: 10,
  maxStake: 1000,
  signupBonus: 2,
  referralBonus: 0.5,
  baseProfit: 150,
  dailyReward: 0.1,
  firstWithdrawMin: 1,
  plans: USD_PLANS,
};

export function getCountryConfig(country?: string | null) {
  if (country === "NG") return NG;
  return { ...USD };
}

export function fmtAmount(amount: number, country?: string | null): string {
  const val = Number(amount) || 0;
  if (country === "NG") {
    const ngn = Math.round(val * USD_TO_NGN_RATE).toLocaleString("en-US");
    return "$" + val.toFixed(2) + " (≈ ₦" + ngn + ")";
  }
  return "$" + val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function calcProfit(amount: number, country?: string | null): number {
  const cfg = getCountryConfig(country);
  const plan = cfg.plans.find(p => p.entry === amount);
  if (plan) return plan.weeklyReturn;
  return Math.floor((amount / cfg.minStake) * cfg.baseProfit);
}