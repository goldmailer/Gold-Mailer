import { useState, useEffect, useCallback } from "react";
import { ALL_COUNTRIES, type CountryInfo, getCountryByCode } from "./countries";

export type CountryCode = string;

// Live cached rates in memory & localStorage
let liveRatesMemory: Record<string, number> = {};
let ratesFetchedAt = 0;

// Global Active Currency Preference: default is USD, with toggle to NGN
let activeCurrencyMode: "USD" | "NGN" = "USD";
if (typeof window !== "undefined") {
  const savedCur = localStorage.getItem("tn_preferred_currency");
  if (savedCur === "NGN" || savedCur === "USD") {
    activeCurrencyMode = savedCur;
  }
}

export function getActiveCurrencyMode(): "USD" | "NGN" {
  return activeCurrencyMode;
}

export function setActiveCurrencyMode(mode: "USD" | "NGN") {
  activeCurrencyMode = mode;
  if (typeof window !== "undefined") {
    localStorage.setItem("tn_preferred_currency", mode);
  }
  notifyRateListeners();
}

export function toggleActiveCurrency(): "USD" | "NGN" {
  const next = activeCurrencyMode === "USD" ? "NGN" : "USD";
  setActiveCurrencyMode(next);
  return next;
}

const LISTENERS = new Set<() => void>();

function notifyRateListeners() {
  LISTENERS.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

// Load cached rates from localStorage on initial script execution
if (typeof window !== "undefined") {
  try {
    const saved = localStorage.getItem("tn_live_exchange_rates");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.rates && typeof parsed.rates === "object") {
        liveRatesMemory = parsed.rates;
        ratesFetchedAt = parsed.time || 0;
      }
    }
  } catch {}
}

export async function fetchLiveRates(): Promise<Record<string, number>> {
  const now = Date.now();
  // Cache for 10 minutes in memory
  if (Object.keys(liveRatesMemory).length > 20 && now - ratesFetchedAt < 10 * 60 * 1000) {
    return liveRatesMemory;
  }

  // 1. Try Backend endpoint /api/currency/rates
  try {
    const res = await fetch("/api/currency/rates", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      if (data?.rates && Object.keys(data.rates).length > 10) {
        liveRatesMemory = { ...data.rates, USD: 1 };
        ratesFetchedAt = now;
        if (typeof window !== "undefined") {
          localStorage.setItem("tn_live_exchange_rates", JSON.stringify({ rates: liveRatesMemory, time: now }));
        }
        notifyRateListeners();
        return liveRatesMemory;
      }
    }
  } catch {}

  // 2. Direct Internet API fallback (free, no key required)
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    if (res.ok) {
      const data = await res.json();
      if (data?.rates && Object.keys(data.rates).length > 10) {
        liveRatesMemory = { ...data.rates, USD: 1 };
        ratesFetchedAt = now;
        if (typeof window !== "undefined") {
          localStorage.setItem("tn_live_exchange_rates", JSON.stringify({ rates: liveRatesMemory, time: now }));
        }
        notifyRateListeners();
        return liveRatesMemory;
      }
    }
  } catch {}

  return liveRatesMemory;
}

// Initial eager fetch
if (typeof window !== "undefined") {
  setTimeout(() => {
    fetchLiveRates().catch(() => {});
  }, 100);
}

// Automatic Country Detection (IP Geo + Browser Locale)
let detectedCountryCache: string = "US";
if (typeof window !== "undefined") {
  const savedCountry = localStorage.getItem("tn_user_country");
  if (savedCountry) {
    detectedCountryCache = savedCountry.toUpperCase();
  } else {
    // Guess from browser language e.g. en-NG -> NG, en-GB -> GB
    const lang = (navigator.language || "").toUpperCase();
    if (lang.includes("-")) {
      const parts = lang.split("-");
      if (parts[1] && parts[1].length === 2) {
        detectedCountryCache = parts[1];
      }
    }
    // Async IP geo lookup (skip for search engine crawlers so they do not log third-party XHR errors)
    const isCrawler = /bot|crawl|spider|slurp|googlebot|google-inspectiontool|inspectiontool|googleother|adsbot|mediapartners|bingbot|yandex|baidu|duckduckbot|lighthouse|headlesschrome/i.test(navigator.userAgent || "");
    if (!isCrawler) fetch("https://ipapi.co/json/")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.country_code) {
          detectedCountryCache = data.country_code.toUpperCase();
          localStorage.setItem("tn_user_country", detectedCountryCache);
          notifyRateListeners();
        }
      })
      .catch(() => {});
  }
}

export function detectUserCountry(userCountry?: string | null): string {
  if (userCountry && userCountry.trim()) {
    return userCountry.trim().toUpperCase();
  }
  return detectedCountryCache || "US";
}

export function getCurrencyInfoForCountry(countryCode?: string | null): {
  code: string;
  name: string;
  currencyCode: string;
  currencySymbol: string;
} {
  const cCode = (countryCode || detectUserCountry()).toUpperCase();
  const info = getCountryByCode(cCode);
  if (info) {
    return {
      code: info.code,
      name: info.name,
      currencyCode: info.currencyCode || "USD",
      currencySymbol: info.currencySymbol || "$",
    };
  }
  return {
    code: cCode,
    name: "Global",
    currencyCode: "USD",
    currencySymbol: "$",
  };
}

export function getLiveRate(currencyCode: string): number {
  const c = (currencyCode || "USD").toUpperCase();
  if (c === "USD") return 1;
  const rate = liveRatesMemory[c];
  if (typeof rate === "number" && rate > 0) return rate;
  // Emergency fallbacks if rate hasn't loaded yet
  if (c === "NGN") return 1328.78;
  if (c === "EUR") return 0.92;
  if (c === "GBP") return 0.78;
  if (c === "KES") return 129.5;
  if (c === "GHS") return 14.8;
  if (c === "INR") return 83.5;
  if (c === "CAD") return 1.36;
  if (c === "AUD") return 1.52;
  return 1;
}

// Dynamic getter for USD to NGN rate
export function getLiveUsdToNgnRate(): number {
  return getLiveRate("NGN");
}

export const USD_TO_NGN_RATE = 1328.78; // for any legacy static imports

export function convertUsdToLocal(amountUsd: number, countryCode?: string | null) {
  const val = Number(amountUsd) || 0;
  const info = getCurrencyInfoForCountry(countryCode);
  const rate = getLiveRate(info.currencyCode);
  const localVal = val * rate;

  let formatted = "";
  if (rate >= 100) {
    if (localVal > 0 && localVal < 10) {
      formatted = localVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } else {
      formatted = Math.round(localVal).toLocaleString("en-US");
    }
  } else {
    formatted = localVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  return {
    amountUsd: val,
    localAmount: localVal,
    formatted,
    symbol: info.currencySymbol,
    currencyCode: info.currencyCode,
    countryCode: info.code,
    rate,
    displayFull: `${info.currencySymbol}${formatted} ${info.currencyCode}`,
  };
}

export function formatLocalValue(
  amount: number,
  symbol: string,
  currencyCode: string,
  rateVsUsd = 1,
): string {
  const val = Number(amount) || 0;
  const isWholeLike =
    rateVsUsd >= 100 ||
    currencyCode === "NGN" ||
    currencyCode === "JPY" ||
    currencyCode === "XOF" ||
    currencyCode === "XAF" ||
    currencyCode === "KES";
  if (isWholeLike && val >= 10) {
    const rounded = Math.round(val * 100) % 100 === 0 ? Math.round(val) : Number(val.toFixed(2));
    return `${symbol}${rounded.toLocaleString("en-US")}`;
  }
  return `${symbol}${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatLocalOnly(amountUsd: number, countryCode?: string | null): string {
  const conv = convertUsdToLocal(amountUsd, countryCode);
  return `${conv.symbol}${conv.formatted} ${conv.currencyCode}`;
}

export function formatDualBalance(amountUsd: number, countryCode?: string | null): string {
  return formatLocalOnly(amountUsd, countryCode);
}

// React Hook for live reactive currency updates
export function useLiveCurrency(userCountry?: string | null) {
  const [, setTick] = useState(0);
  const activeCountry = detectUserCountry(userCountry);
  const currencyInfo = getCurrencyInfoForCountry(activeCountry);
  const currentRate = getLiveRate(currencyInfo.currencyCode);

  useEffect(() => {
    fetchLiveRates().catch(() => {});
    const onUpdate = () => setTick((t) => t + 1);
    LISTENERS.add(onUpdate);
    return () => {
      LISTENERS.delete(onUpdate);
    };
  }, []);

  const convert = useCallback(
    (amountUsd: number) => convertUsdToLocal(amountUsd, activeCountry),
    [activeCountry, currentRate]
  );

  const formatDual = useCallback(
    (amountUsd: number) => formatLocalOnly(amountUsd, activeCountry),
    [activeCountry, currentRate]
  );

  return {
    country: activeCountry,
    currencyCode: currencyInfo.currencyCode,
    currencySymbol: currencyInfo.currencySymbol,
    rate: currentRate,
    convert,
    formatDual,
    formatLocal: formatDual,
    refreshRates: fetchLiveRates,
  };
}

// Legacy helper adapters for backward compatibility
export function usdToNgn(amountUsd: number): number {
  return Math.round((Number(amountUsd) || 0) * getLiveUsdToNgnRate());
}

export function fmtNgn(amountUsd: number): string {
  return "₦" + usdToNgn(amountUsd).toLocaleString("en-US");
}

export function fmtUsd(amountUsd: number): string {
  const val = Number(amountUsd) || 0;
  return "$" + val.toFixed(2);
}

export function fmtAvailableUsdAndNgn(amountUsd: number, country?: string | null): string {
  return formatDualBalance(amountUsd, country);
}

export function fmt(amount: number, country?: string | null): string {
  return formatDualBalance(amount, country);
}

export function getLocalCurrency(country?: string | null) {
  const info = getCurrencyInfoForCountry(country);
  if (info.currencyCode === "USD") return null;
  const rate = getLiveRate(info.currencyCode);
  return { symbol: info.currencySymbol, rate, name: info.currencyCode };
}

export function roundMoney(val: any): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return 0;
  return Math.round(num * 100) / 100;
}
if (typeof window !== "undefined") {
  (window as any).roundMoney = roundMoney;
}
if (typeof globalThis !== "undefined") {
  (globalThis as any).roundMoney = roundMoney;
}
