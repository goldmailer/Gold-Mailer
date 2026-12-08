import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getCurrencyForCountry } from "./country-currencies";

export type MinimumBaseCurrency = "NGN" | "USD";

export interface PaymentMinimumSettings {
  minDepositAmount: number;
  minDepositCurrency: MinimumBaseCurrency;
  minWithdrawAmount: number;
  minWithdrawCurrency: MinimumBaseCurrency;
  updatedAt?: string;
}

const DEFAULT_MINIMUM_SETTINGS: PaymentMinimumSettings = {
  minDepositAmount: 1000,
  minDepositCurrency: "NGN",
  minWithdrawAmount: 1000,
  minWithdrawCurrency: "NGN",
};

const SETTING_KEY = "payment_minimums";
let cachedMinimums: { value: PaymentMinimumSettings; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 15_000;

export function invalidatePaymentMinimumsCache() {
  cachedMinimums = null;
}

function sanitizeBaseCurrency(val: unknown): MinimumBaseCurrency {
  return String(val || "").trim().toUpperCase() === "USD" ? "USD" : "NGN";
}

function sanitizePositiveAmount(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.round(n * 100) / 100;
}

export async function getPaymentMinimumSettings(): Promise<PaymentMinimumSettings> {
  if (cachedMinimums && Date.now() - cachedMinimums.fetchedAt < CACHE_TTL_MS) {
    return cachedMinimums.value;
  }
  try {
    const rows = await db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.key, SETTING_KEY))
      .limit(1);

    if (rows[0]?.value) {
      const parsed = JSON.parse(rows[0].value);
      const settings: PaymentMinimumSettings = {
        minDepositAmount: sanitizePositiveAmount(parsed?.minDepositAmount, DEFAULT_MINIMUM_SETTINGS.minDepositAmount),
        minDepositCurrency: sanitizeBaseCurrency(parsed?.minDepositCurrency),
        minWithdrawAmount: sanitizePositiveAmount(parsed?.minWithdrawAmount, DEFAULT_MINIMUM_SETTINGS.minWithdrawAmount),
        minWithdrawCurrency: sanitizeBaseCurrency(parsed?.minWithdrawCurrency),
        updatedAt: rows[0].updatedAt ? new Date(rows[0].updatedAt).toISOString() : undefined,
      };
      cachedMinimums = { value: settings, fetchedAt: Date.now() };
      return settings;
    }
  } catch {
    // Fall back safely to defaults
  }
  cachedMinimums = { value: DEFAULT_MINIMUM_SETTINGS, fetchedAt: Date.now() };
  return DEFAULT_MINIMUM_SETTINGS;
}

export async function savePaymentMinimumSettings(input: Partial<PaymentMinimumSettings>): Promise<PaymentMinimumSettings> {
  const current = await getPaymentMinimumSettings();
  const next: PaymentMinimumSettings = {
    minDepositAmount: sanitizePositiveAmount(input.minDepositAmount, current.minDepositAmount),
    minDepositCurrency: input.minDepositCurrency ? sanitizeBaseCurrency(input.minDepositCurrency) : current.minDepositCurrency,
    minWithdrawAmount: sanitizePositiveAmount(input.minWithdrawAmount, current.minWithdrawAmount),
    minWithdrawCurrency: input.minWithdrawCurrency ? sanitizeBaseCurrency(input.minWithdrawCurrency) : current.minWithdrawCurrency,
    updatedAt: new Date().toISOString(),
  };

  const valueStr = JSON.stringify({
    minDepositAmount: next.minDepositAmount,
    minDepositCurrency: next.minDepositCurrency,
    minWithdrawAmount: next.minWithdrawAmount,
    minWithdrawCurrency: next.minWithdrawCurrency,
  });

  const existing = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, SETTING_KEY))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(settingsTable)
      .set({ value: valueStr, updatedAt: new Date() })
      .where(eq(settingsTable.key, SETTING_KEY));
  } else {
    await db.insert(settingsTable).values({ key: SETTING_KEY, value: valueStr });
  }

  cachedMinimums = { value: next, fetchedAt: Date.now() };
  return next;
}

export function roundLocalMinimum(rawLocal: number, currencyCode: string, localRate: number): number {
  if (currencyCode === "USD") {
    return Math.max(0.01, Math.round(rawLocal * 100) / 100);
  }
  if (localRate >= 50) {
    return Math.max(1, Math.ceil(rawLocal));
  }
  return Math.max(0.01, Math.round(rawLocal * 100) / 100);
}

export function getRateSafe(rates: Record<string, number>, currencyCode: string): number {
  const code = String(currencyCode || "USD").toUpperCase();
  if (code === "USD") return 1;
  const r = Number(rates?.[code]);
  if (Number.isFinite(r) && r > 0) return r;
  const fallbacks: Record<string, number> = {
    NGN: 1328.78,
    GHS: 14.8,
    ZAR: 18.2,
    KES: 129.5,
    XOF: 600,
    XAF: 600,
    EGP: 48,
    GBP: 0.78,
    EUR: 0.92,
    CAD: 1.36,
    AUD: 1.52,
    INR: 83.5,
  };
  return fallbacks[code] || 1;
}

export async function computeCountryMinimums(countryCode: string | null | undefined, rates: Record<string, number>) {
  const settings = await getPaymentMinimumSettings();
  const countryInfo = getCurrencyForCountry(countryCode);
  const ngnRate = getRateSafe(rates, "NGN");
  const localRate = getRateSafe(rates, countryInfo.currencyCode);

  const minDepositUsd =
    settings.minDepositCurrency === "USD"
      ? settings.minDepositAmount
      : Math.max(0.01, Math.round((settings.minDepositAmount / ngnRate) * 100) / 100);

  const minWithdrawUsd =
    settings.minWithdrawCurrency === "USD"
      ? settings.minWithdrawAmount
      : Math.max(0.01, Math.round((settings.minWithdrawAmount / ngnRate) * 100) / 100);

  const minDepositLocal =
    countryInfo.currencyCode === settings.minDepositCurrency
      ? settings.minDepositAmount
      : roundLocalMinimum(minDepositUsd * localRate, countryInfo.currencyCode, localRate);

  const minWithdrawLocal =
    countryInfo.currencyCode === settings.minWithdrawCurrency
      ? settings.minWithdrawAmount
      : roundLocalMinimum(minWithdrawUsd * localRate, countryInfo.currencyCode, localRate);

  return {
    settings,
    countryInfo,
    ngnRate,
    localRate,
    minDepositUsd,
    minWithdrawUsd,
    minDepositLocal,
    minWithdrawLocal,
  };
}
