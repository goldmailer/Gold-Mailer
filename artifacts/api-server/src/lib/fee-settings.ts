import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface FeeSettings {
  depositFeeEnabled: boolean;
  depositFeePercent: number;
  withdrawCommissionEnabled: boolean;
  withdrawCommissionPercent: number;
  updatedAt?: string;
}

const DEFAULT_FEE_SETTINGS: FeeSettings = {
  depositFeeEnabled: false,
  depositFeePercent: 0,
  withdrawCommissionEnabled: true,
  withdrawCommissionPercent: 15,
};

const FEE_SETTING_KEY = "fee_settings";
let cachedFeeSettings: { value: FeeSettings; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 10_000;

export function invalidateFeeSettingsCache() {
  cachedFeeSettings = null;
}

function sanitizePercent(val: unknown, fallback: number, max = 90): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(max, Math.round(n * 100) / 100);
}

export async function getFeeSettings(): Promise<FeeSettings> {
  if (cachedFeeSettings && Date.now() - cachedFeeSettings.fetchedAt < CACHE_TTL_MS) {
    return cachedFeeSettings.value;
  }
  try {
    const rows = await db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.key, FEE_SETTING_KEY))
      .limit(1);

    if (rows[0]?.value) {
      const parsed = JSON.parse(rows[0].value);
      const settings: FeeSettings = {
        depositFeeEnabled:
          typeof parsed?.depositFeeEnabled === "boolean"
            ? parsed.depositFeeEnabled
            : DEFAULT_FEE_SETTINGS.depositFeeEnabled,
        depositFeePercent: sanitizePercent(
          parsed?.depositFeePercent,
          DEFAULT_FEE_SETTINGS.depositFeePercent,
          50,
        ),
        withdrawCommissionEnabled:
          typeof parsed?.withdrawCommissionEnabled === "boolean"
            ? parsed.withdrawCommissionEnabled
            : DEFAULT_FEE_SETTINGS.withdrawCommissionEnabled,
        withdrawCommissionPercent: sanitizePercent(
          parsed?.withdrawCommissionPercent,
          DEFAULT_FEE_SETTINGS.withdrawCommissionPercent,
          90,
        ),
        updatedAt: rows[0].updatedAt ? new Date(rows[0].updatedAt).toISOString() : undefined,
      };
      cachedFeeSettings = { value: settings, fetchedAt: Date.now() };
      return settings;
    }
  } catch {
    // fallback safely
  }
  cachedFeeSettings = { value: { ...DEFAULT_FEE_SETTINGS }, fetchedAt: Date.now() };
  return { ...DEFAULT_FEE_SETTINGS };
}

export async function saveFeeSettings(input: Partial<FeeSettings>): Promise<FeeSettings> {
  const current = await getFeeSettings();
  const next: FeeSettings = {
    depositFeeEnabled:
      typeof input.depositFeeEnabled === "boolean"
        ? input.depositFeeEnabled
        : current.depositFeeEnabled,
    depositFeePercent:
      input.depositFeePercent !== undefined
        ? sanitizePercent(input.depositFeePercent, current.depositFeePercent, 50)
        : current.depositFeePercent,
    withdrawCommissionEnabled:
      typeof input.withdrawCommissionEnabled === "boolean"
        ? input.withdrawCommissionEnabled
        : current.withdrawCommissionEnabled,
    withdrawCommissionPercent:
      input.withdrawCommissionPercent !== undefined
        ? sanitizePercent(input.withdrawCommissionPercent, current.withdrawCommissionPercent, 90)
        : current.withdrawCommissionPercent,
    updatedAt: new Date().toISOString(),
  };

  const valueStr = JSON.stringify({
    depositFeeEnabled: next.depositFeeEnabled,
    depositFeePercent: next.depositFeePercent,
    withdrawCommissionEnabled: next.withdrawCommissionEnabled,
    withdrawCommissionPercent: next.withdrawCommissionPercent,
  });

  const existing = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, FEE_SETTING_KEY))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(settingsTable)
      .set({ value: valueStr, updatedAt: new Date() })
      .where(eq(settingsTable.key, FEE_SETTING_KEY));
  } else {
    await db.insert(settingsTable).values({ key: FEE_SETTING_KEY, value: valueStr });
  }

  cachedFeeSettings = { value: next, fetchedAt: Date.now() };
  return next;
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export interface PaystackDepositBreakdown {
  depositAmount: number;
  platformFeePercent: number;
  platformFee: number;
  paystackFee: number;
  totalFee: number;
  totalToPay: number;
}

/**
 * Calculates Paystack transaction fee and optional platform deposit fee ADDED ON TOP
 * of the user's desired deposit amount so that after Paystack deducts its fee
 * (1.5% + ₦100, ₦100 waived under ₦2,500, capped at ₦2,000), the merchant receives
 * the full deposit amount (plus any enabled platform deposit fee) and the user's
 * wallet is credited the exact depositAmount they entered.
 */
export function calculatePaystackDepositBreakdown(params: {
  depositAmount: number;
  chargeCurrency: string;
  ngnRate: number;
  chargeCurrencyRate: number;
  depositFeeEnabled: boolean;
  depositFeePercent: number;
}): PaystackDepositBreakdown {
  const depositAmount = Math.max(0, round2(params.depositAmount));
  if (depositAmount <= 0) {
    return {
      depositAmount: 0,
      platformFeePercent: 0,
      platformFee: 0,
      paystackFee: 0,
      totalFee: 0,
      totalToPay: 0,
    };
  }

  const effectivePlatformPercent =
    params.depositFeeEnabled && params.depositFeePercent > 0 ? params.depositFeePercent : 0;
  const platformFee =
    effectivePlatformPercent > 0 ? round2(depositAmount * (effectivePlatformPercent / 100)) : 0;
  const merchantTarget = round2(depositAmount + platformFee);

  const curr = String(params.chargeCurrency || "NGN").trim().toUpperCase();
  const safeNgnRate = params.ngnRate > 0 ? params.ngnRate : 1328.78;
  const safeChargeRate = curr === "NGN" ? safeNgnRate : curr === "USD" ? 1 : params.chargeCurrencyRate > 0 ? params.chargeCurrencyRate : 1;
  const scale = curr === "NGN" ? 1 : safeChargeRate / safeNgnRate;

  const rate = 0.015;
  const waiveThreshold = round2(2500 * scale);
  const flatFee = round2(100 * scale);
  const feeCap = round2(2000 * scale);

  let totalToPay: number;
  let paystackFee: number;

  const candidateNoFlat = round2(merchantTarget / (1 - rate));
  const feeNoFlat = round2(candidateNoFlat - merchantTarget);

  if (candidateNoFlat < waiveThreshold && feeNoFlat <= feeCap) {
    totalToPay = candidateNoFlat;
    paystackFee = feeNoFlat;
  } else {
    const candidateWithFlat = round2((merchantTarget + flatFee) / (1 - rate));
    const feeWithFlat = round2(candidateWithFlat - merchantTarget);
    if (feeWithFlat <= feeCap) {
      totalToPay = candidateWithFlat;
      paystackFee = feeWithFlat;
    } else {
      paystackFee = feeCap;
      totalToPay = round2(merchantTarget + feeCap);
    }
  }

  return {
    depositAmount,
    platformFeePercent: effectivePlatformPercent,
    platformFee,
    paystackFee,
    totalFee: round2(platformFee + paystackFee),
    totalToPay,
  };
}
