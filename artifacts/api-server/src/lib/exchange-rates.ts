/**
 * Live Exchange Rates Service
 * Fetches real-time exchange rates from open internet APIs.
 * Supports all global currencies. Caches in-memory to prevent rate limiting.
 */

let cachedRates: Record<string, number> = {};
let lastFetchTime = 0;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export async function fetchLiveExchangeRates(): Promise<{ base: string; updatedAt: string; rates: Record<string, number> }> {
  const now = Date.now();
  if (cachedRates && Object.keys(cachedRates).length > 10 && now - lastFetchTime < CACHE_TTL_MS) {
    return {
      base: "USD",
      updatedAt: new Date(lastFetchTime).toISOString(),
      rates: cachedRates,
    };
  }

  // Try Primary API: open.er-api.com
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      headers: { "User-Agent": "TaskNest-CurrencyService" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as any;
      if (data && data.rates && typeof data.rates === "object") {
        cachedRates = { ...data.rates, USD: 1 };
        lastFetchTime = now;
        console.log(`[TaskNest Render] Live exchange rates updated from open.er-api.com. NGN: ${cachedRates.NGN}, EUR: ${cachedRates.EUR}, GBP: ${cachedRates.GBP}, KES: ${cachedRates.KES}`);
        return {
          base: "USD",
          updatedAt: new Date(lastFetchTime).toISOString(),
          rates: cachedRates,
        };
      }
    }
  } catch (err: any) {
    console.warn("[ExchangeRate] Primary API failed, trying fallback:", err.message);
  }

  // Try Fallback API: exchangerate-api.com
  try {
    const res = await fetch("https://api.exchangerate-api.com/v4/latest/USD", {
      headers: { "User-Agent": "TaskNest-CurrencyService" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as any;
      if (data && data.rates && typeof data.rates === "object") {
        cachedRates = { ...data.rates, USD: 1 };
        lastFetchTime = now;
        console.log(`[TaskNest Render] Live exchange rates updated from fallback API. NGN: ${cachedRates.NGN}`);
        return {
          base: "USD",
          updatedAt: new Date(lastFetchTime).toISOString(),
          rates: cachedRates,
        };
      }
    }
  } catch (err: any) {
    console.error("[ExchangeRate] Fallback API failed:", err.message);
  }

  // If already have old cached rates, keep using them
  if (Object.keys(cachedRates).length > 0) {
    return {
      base: "USD",
      updatedAt: new Date(lastFetchTime).toISOString(),
      rates: cachedRates,
    };
  }

  // Emergency initial seed if offline
  cachedRates = {
    USD: 1,
    NGN: 1328.78,
    EUR: 0.92,
    GBP: 0.78,
    KES: 129.5,
    GHS: 14.8,
    ZAR: 18.2,
    INR: 83.5,
    CAD: 1.36,
    AUD: 1.52,
  };
  return {
    base: "USD",
    updatedAt: new Date().toISOString(),
    rates: cachedRates,
  };
}

export function getRateForCurrency(currencyCode: string): number {
  const code = (currencyCode || "USD").toUpperCase();
  if (code === "USD") return 1;
  return cachedRates[code] || 1;
}
