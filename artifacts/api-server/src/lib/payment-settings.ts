import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getCurrencyForCountry } from "./country-currencies";

export type MinimumBaseCurrency = "NGN" | "USD";

export interface OtherCountriesMinimumRule {
  minDepositAmount: number;
  minDepositCurrency: MinimumBaseCurrency;
  minWithdrawAmount: number;
  minWithdrawCurrency: MinimumBaseCurrency;
}

export interface CountryMinimumOverride {
  minDepositAmount: number;
  minDepositCurrency: string;
  minWithdrawAmount: number;
  minWithdrawCurrency: string;
}

export interface PaymentMinimumSettings {
  // Nigeria (NG) ONLY limits (kept at top level for backwards compatibility)
  minDepositAmount: number;
  minDepositCurrency: MinimumBaseCurrency;
  minWithdrawAmount: number;
  minWithdrawCurrency: MinimumBaseCurrency;
  // Default limits for all countries outside Nigeria
  otherCountries: OtherCountriesMinimumRule;
  // Optional per-country overrides keyed by uppercase 2-letter ISO code (excluding NG)
  countryOverrides: Record<string, CountryMinimumOverride>;
  updatedAt?: string;
}

const DEFAULT_OTHER_COUNTRIES: OtherCountriesMinimumRule = {
  minDepositAmount: 1,
  minDepositCurrency: "USD",
  minWithdrawAmount: 1,
  minWithdrawCurrency: "USD",
};

const DEFAULT_MINIMUM_SETTINGS: PaymentMinimumSettings = {
  minDepositAmount: 1000,
  minDepositCurrency: "NGN",
  minWithdrawAmount: 1000,
  minWithdrawCurrency: "NGN",
  otherCountries: { ...DEFAULT_OTHER_COUNTRIES },
  countryOverrides: {},
};

const SETTING_KEY = "payment_minimums";
let cachedMinimums: { value: PaymentMinimumSettings; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 15_000;

export function invalidatePaymentMinimumsCache() {
  cachedMinimums = null;
}

function sanitizeBaseCurrency(val: unknown, fallback: MinimumBaseCurrency = "NGN"): MinimumBaseCurrency {
  const upper = String(val || "").trim().toUpperCase();
  if (upper === "USD") return "USD";
  if (upper === "NGN") return "NGN";
  return fallback;
}

function sanitizePositiveAmount(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.round(n * 100) / 100;
}

export function sanitizeOverrideCurrency(val: unknown, countryCurrencyCode: string): string {
  const upper = String(val || "").trim().toUpperCase();
  const localUpper = String(countryCurrencyCode || "USD").trim().toUpperCase();
  if (upper === "USD") return "USD";
  if (upper === localUpper) return localUpper;
  return localUpper || "USD";
}

function sanitizeOtherCountriesRule(
  raw: unknown,
  fallback: OtherCountriesMinimumRule = DEFAULT_OTHER_COUNTRIES,
): OtherCountriesMinimumRule {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    minDepositAmount: sanitizePositiveAmount(obj.minDepositAmount, fallback.minDepositAmount),
    minDepositCurrency: sanitizeBaseCurrency(obj.minDepositCurrency, fallback.minDepositCurrency),
    minWithdrawAmount: sanitizePositiveAmount(obj.minWithdrawAmount, fallback.minWithdrawAmount),
    minWithdrawCurrency: sanitizeBaseCurrency(obj.minWithdrawCurrency, fallback.minWithdrawCurrency),
  };
}

function sanitizeCountryOverrides(raw: unknown): Record<string, CountryMinimumOverride> {
  const result: Record<string, CountryMinimumOverride> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
  for (const [rawCode, entry] of Object.entries(raw as Record<string, any>)) {
    const info = getCurrencyForCountry(rawCode);
    const code = info.countryCode;
    if (!code || code === "NG" || code.length !== 2) continue;
    if (!entry || typeof entry !== "object") continue;
    const dep = Number(entry.minDepositAmount);
    const wd = Number(entry.minWithdrawAmount);
    if (!Number.isFinite(dep) || dep <= 0 || !Number.isFinite(wd) || wd <= 0) continue;
    result[code] = {
      minDepositAmount: Math.round(dep * 100) / 100,
      minDepositCurrency: sanitizeOverrideCurrency(entry.minDepositCurrency, info.currencyCode),
      minWithdrawAmount: Math.round(wd * 100) / 100,
      minWithdrawCurrency: sanitizeOverrideCurrency(entry.minWithdrawCurrency, info.currencyCode),
    };
  }
  return result;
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
        minDepositCurrency: sanitizeBaseCurrency(parsed?.minDepositCurrency, "NGN"),
        minWithdrawAmount: sanitizePositiveAmount(parsed?.minWithdrawAmount, DEFAULT_MINIMUM_SETTINGS.minWithdrawAmount),
        minWithdrawCurrency: sanitizeBaseCurrency(parsed?.minWithdrawCurrency, "NGN"),
        otherCountries: sanitizeOtherCountriesRule(parsed?.otherCountries, DEFAULT_OTHER_COUNTRIES),
        countryOverrides: sanitizeCountryOverrides(parsed?.countryOverrides),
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

export async function savePaymentMinimumSettings(
  input: Partial<PaymentMinimumSettings>,
): Promise<PaymentMinimumSettings> {
  const current = await getPaymentMinimumSettings();
  const next: PaymentMinimumSettings = {
    minDepositAmount: sanitizePositiveAmount(input.minDepositAmount, current.minDepositAmount),
    minDepositCurrency: input.minDepositCurrency
      ? sanitizeBaseCurrency(input.minDepositCurrency, current.minDepositCurrency)
      : current.minDepositCurrency,
    minWithdrawAmount: sanitizePositiveAmount(input.minWithdrawAmount, current.minWithdrawAmount),
    minWithdrawCurrency: input.minWithdrawCurrency
      ? sanitizeBaseCurrency(input.minWithdrawCurrency, current.minWithdrawCurrency)
      : current.minWithdrawCurrency,
    otherCountries: input.otherCountries
      ? sanitizeOtherCountriesRule(input.otherCountries, current.otherCountries)
      : current.otherCountries,
    countryOverrides:
      input.countryOverrides !== undefined
        ? sanitizeCountryOverrides(input.countryOverrides)
        : current.countryOverrides,
    updatedAt: new Date().toISOString(),
  };

  const valueStr = JSON.stringify({
    minDepositAmount: next.minDepositAmount,
    minDepositCurrency: next.minDepositCurrency,
    minWithdrawAmount: next.minWithdrawAmount,
    minWithdrawCurrency: next.minWithdrawCurrency,
    otherCountries: next.otherCountries,
    countryOverrides: next.countryOverrides,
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

function amountToUsd(amount: number, currencyCode: string, rates: Record<string, number>): number {
  const upper = String(currencyCode || "USD").toUpperCase();
  if (upper === "USD") {
    return Math.max(0.01, Math.round(amount * 100) / 100);
  }
  const rate = getRateSafe(rates, upper);
  return Math.max(0.01, Math.round((amount / rate) * 100) / 100);
}

export async function computeCountryMinimums(
  countryCode: string | null | undefined,
  rates: Record<string, number>,
) {
  const settings = await getPaymentMinimumSettings();
  const countryInfo = getCurrencyForCountry(countryCode);
  const ngnRate = getRateSafe(rates, "NGN");
  const localRate = getRateSafe(rates, countryInfo.currencyCode);

  const isNigeria = countryInfo.countryCode === "NG";
  const override = !isNigeria ? settings.countryOverrides?.[countryInfo.countryCode] : undefined;

  let appliedRuleScope: "nigeria" | "country_override" | "other_countries";
  let appliedDepositAmount: number;
  let appliedDepositCurrency: string;
  let appliedWithdrawAmount: number;
  let appliedWithdrawCurrency: string;

  if (isNigeria) {
    appliedRuleScope = "nigeria";
    appliedDepositAmount = settings.minDepositAmount;
    appliedDepositCurrency = settings.minDepositCurrency;
    appliedWithdrawAmount = settings.minWithdrawAmount;
    appliedWithdrawCurrency = settings.minWithdrawCurrency;
  } else if (override) {
    appliedRuleScope = "country_override";
    appliedDepositAmount = override.minDepositAmount;
    appliedDepositCurrency = override.minDepositCurrency;
    appliedWithdrawAmount = override.minWithdrawAmount;
    appliedWithdrawCurrency = override.minWithdrawCurrency;
  } else {
    appliedRuleScope = "other_countries";
    appliedDepositAmount = settings.otherCountries.minDepositAmount;
    appliedDepositCurrency = settings.otherCountries.minDepositCurrency;
    appliedWithdrawAmount = settings.otherCountries.minWithdrawAmount;
    appliedWithdrawCurrency = settings.otherCountries.minWithdrawCurrency;
  }

  const minDepositUsd = amountToUsd(appliedDepositAmount, appliedDepositCurrency, rates);
  const minWithdrawUsd = amountToUsd(appliedWithdrawAmount, appliedWithdrawCurrency, rates);

  const minDepositLocal =
    countryInfo.currencyCode === appliedDepositCurrency
      ? appliedDepositAmount
      : roundLocalMinimum(minDepositUsd * localRate, countryInfo.currencyCode, localRate);

  const minWithdrawLocal =
    countryInfo.currencyCode === appliedWithdrawCurrency
      ? appliedWithdrawAmount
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
    appliedRuleScope,
    appliedDepositAmount,
    appliedDepositCurrency,
    appliedWithdrawAmount,
    appliedWithdrawCurrency,
  };
}
