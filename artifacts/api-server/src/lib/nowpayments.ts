import { roundMoney } from "./paystack";

const NOWPAYMENTS_API_BASE = "https://api.nowpayments.io/v1";
const WITHDRAW_COMMISSION_RATE = 0.30;
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface NowpaymentsDepositMinimum {
  currency: string;
  minDepositUsd: number;
  minDepositCrypto: number | null;
  source: "live" | "default";
}

export interface NowpaymentsWithdrawMinimum {
  currency: string;
  minWithdrawNetUsd: number;
  minWithdrawGrossUsd: number;
  minWithdrawCrypto: number | null;
  source: "live" | "default";
}

// Conservative standard NOWPayments minimums used only if API key is missing or upstream call fails
const DEFAULT_DEPOSIT_USD: Record<string, number> = {
  usd: 5,
  usdttrc20: 5,
  btc: 10,
  eth: 10,
  ltc: 5,
  trx: 2,
  sol: 5,
  ton: 5,
};

const DEFAULT_PAYOUT_NET_USD: Record<string, number> = {
  usdttrc20: 5,
  btc: 15,
  eth: 15,
  ltc: 5,
  trx: 2,
  sol: 5,
  ton: 5,
};

const depositMinCache = new Map<string, { data: NowpaymentsDepositMinimum; fetchedAt: number }>();
const withdrawMinCache = new Map<string, { data: NowpaymentsWithdrawMinimum; fetchedAt: number }>();

function ceilCents(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.ceil(n * 100) / 100;
}

export function normalizeNowpaymentsCoin(currency?: string | null): string {
  const clean = String(currency || "usdttrc20").trim().toLowerCase();
  if (!clean || clean === "usd") return "usd";
  return clean;
}

export async function getNowpaymentsDepositMinimumUsd(
  currencyInput?: string | null,
): Promise<NowpaymentsDepositMinimum> {
  const coin = normalizeNowpaymentsCoin(currencyInput);
  const queryCoin = coin === "usd" ? "usdttrc20" : coin;

  const cached = depositMinCache.get(coin);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const apiKey = (process.env.NOWPAYMENTS_API_KEY || "").trim();
  const fallbackUsd = DEFAULT_DEPOSIT_USD[coin] ?? DEFAULT_DEPOSIT_USD[queryCoin] ?? 5;

  if (!apiKey) {
    return {
      currency: coin,
      minDepositUsd: fallbackUsd,
      minDepositCrypto: null,
      source: "default",
    };
  }

  const tryPairs =
    queryCoin === "usdttrc20"
      ? [["usdttrc20", "usdttrc20"], ["usdttrc20", "btc"]]
      : [[queryCoin, "usdttrc20"], [queryCoin, queryCoin]];

  for (const [fromCoin, toCoin] of tryPairs) {
    try {
      const url = `${NOWPAYMENTS_API_BASE}/min-amount?currency_from=${encodeURIComponent(fromCoin)}&currency_to=${encodeURIComponent(toCoin)}&fiat_equivalent=usd`;
      const res = await fetch(url, {
        headers: { "x-api-key": apiKey },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const body = (await res.json().catch(() => ({}))) as any;
      const fiatEq = Number(body?.fiat_equivalent);
      const minCrypto = Number(body?.min_amount);

      if (Number.isFinite(fiatEq) && fiatEq > 0) {
        const data: NowpaymentsDepositMinimum = {
          currency: coin,
          minDepositUsd: Math.max(0.5, ceilCents(fiatEq)),
          minDepositCrypto: Number.isFinite(minCrypto) && minCrypto > 0 ? minCrypto : null,
          source: "live",
        };
        depositMinCache.set(coin, { data, fetchedAt: Date.now() });
        return data;
      }

      if (Number.isFinite(minCrypto) && minCrypto > 0) {
        const usdEst = await estimateCryptoToUsd(minCrypto, fromCoin, apiKey);
        if (usdEst && usdEst > 0) {
          const data: NowpaymentsDepositMinimum = {
            currency: coin,
            minDepositUsd: Math.max(0.5, ceilCents(usdEst)),
            minDepositCrypto: minCrypto,
            source: "live",
          };
          depositMinCache.set(coin, { data, fetchedAt: Date.now() });
          return data;
        }
      }
    } catch {
      // try next pair or fallback
    }
  }

  return {
    currency: coin,
    minDepositUsd: fallbackUsd,
    minDepositCrypto: null,
    source: "default",
  };
}

export async function estimateCryptoToUsd(
  amount: number,
  currencyFrom: string,
  apiKeyOverride?: string,
): Promise<number | null> {
  const apiKey = apiKeyOverride || (process.env.NOWPAYMENTS_API_KEY || "").trim();
  if (!apiKey || !Number.isFinite(amount) || amount <= 0) return null;
  try {
    const url = `${NOWPAYMENTS_API_BASE}/estimate?amount=${encodeURIComponent(String(amount))}&currency_from=${encodeURIComponent(currencyFrom)}&currency_to=usd`;
    const res = await fetch(url, {
      headers: { "x-api-key": apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as any;
    const est = Number(body?.estimated_amount);
    return Number.isFinite(est) && est > 0 ? est : null;
  } catch {
    return null;
  }
}

export async function estimateUsdToCrypto(
  usdAmount: number,
  currencyTo: string,
): Promise<number | null> {
  const apiKey = (process.env.NOWPAYMENTS_API_KEY || "").trim();
  if (!apiKey || !Number.isFinite(usdAmount) || usdAmount <= 0) return null;
  try {
    const url = `${NOWPAYMENTS_API_BASE}/estimate?amount=${encodeURIComponent(String(roundMoney(usdAmount)))}&currency_from=usd&currency_to=${encodeURIComponent(currencyTo.toLowerCase())}`;
    const res = await fetch(url, {
      headers: { "x-api-key": apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as any;
    const est = Number(body?.estimated_amount);
    if (!Number.isFinite(est) || est <= 0) return null;
    // NOWPayments payout API allows up to 6 decimals
    return Number(est.toFixed(6));
  } catch {
    return null;
  }
}

export async function getNowpaymentsWithdrawMinimumUsd(
  currencyInput?: string | null,
): Promise<NowpaymentsWithdrawMinimum> {
  const coin = normalizeNowpaymentsCoin(currencyInput);
  const queryCoin = coin === "usd" ? "usdttrc20" : coin;

  const cached = withdrawMinCache.get(queryCoin);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const apiKey = (process.env.NOWPAYMENTS_API_KEY || "").trim();
  const fallbackNetUsd = DEFAULT_PAYOUT_NET_USD[queryCoin] ?? 5;
  const fallbackGrossUsd = ceilCents(fallbackNetUsd / (1 - WITHDRAW_COMMISSION_RATE));

  if (!apiKey) {
    return {
      currency: queryCoin,
      minWithdrawNetUsd: fallbackNetUsd,
      minWithdrawGrossUsd: fallbackGrossUsd,
      minWithdrawCrypto: null,
      source: "default",
    };
  }

  try {
    const res = await fetch(
      `${NOWPAYMENTS_API_BASE}/payout-withdrawal/min-amount/${encodeURIComponent(queryCoin)}`,
      {
        headers: { "x-api-key": apiKey },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as any;
      const minCrypto = Number(body?.result ?? body?.min_amount ?? 0);
      if (Number.isFinite(minCrypto) && minCrypto > 0) {
        const usdEst = await estimateCryptoToUsd(minCrypto, queryCoin, apiKey);
        const netUsd = usdEst && usdEst > 0 ? Math.max(0.5, ceilCents(usdEst)) : fallbackNetUsd;
        const grossUsd = ceilCents(netUsd / (1 - WITHDRAW_COMMISSION_RATE));
        const data: NowpaymentsWithdrawMinimum = {
          currency: queryCoin,
          minWithdrawNetUsd: netUsd,
          minWithdrawGrossUsd: grossUsd,
          minWithdrawCrypto: Number(minCrypto.toFixed(6)),
          source: usdEst ? "live" : "default",
        };
        withdrawMinCache.set(queryCoin, { data, fetchedAt: Date.now() });
        return data;
      }
    }
  } catch {
    // fallback to deposit min-amount endpoint below
  }

  // Fallback to live deposit min-amount if payout min-amount endpoint wasn't available
  try {
    const depMin = await getNowpaymentsDepositMinimumUsd(queryCoin);
    if (depMin.source === "live") {
      const netUsd = depMin.minDepositUsd;
      const grossUsd = ceilCents(netUsd / (1 - WITHDRAW_COMMISSION_RATE));
      const data: NowpaymentsWithdrawMinimum = {
        currency: queryCoin,
        minWithdrawNetUsd: netUsd,
        minWithdrawGrossUsd: grossUsd,
        minWithdrawCrypto: depMin.minDepositCrypto,
        source: "live",
      };
      withdrawMinCache.set(queryCoin, { data, fetchedAt: Date.now() });
      return data;
    }
  } catch {
    // use default
  }

  return {
    currency: queryCoin,
    minWithdrawNetUsd: fallbackNetUsd,
    minWithdrawGrossUsd: fallbackGrossUsd,
    minWithdrawCrypto: null,
    source: "default",
  };
}
