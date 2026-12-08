import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "@workspace/db";

export interface PaystackCountryConfig {
  countryCode: string;
  name: string;
  currency: string;
  symbol: string;
  recipientType: string;
  paystackCountryParam: string;
  channels: string[];
  accountNumberLength?: number;
  supportsAccountResolution: boolean;
}

export const PAYSTACK_SUPPORTED_COUNTRIES: Record<string, PaystackCountryConfig> = {
  NG: {
    countryCode: "NG",
    name: "Nigeria",
    currency: "NGN",
    symbol: "₦",
    recipientType: "nuban",
    paystackCountryParam: "nigeria",
    channels: ["card", "bank", "ussd", "qr", "mobile_money", "bank_transfer"],
    accountNumberLength: 10,
    supportsAccountResolution: true,
  },
  GH: {
    countryCode: "GH",
    name: "Ghana",
    currency: "GHS",
    symbol: "₵",
    recipientType: "ghipss",
    paystackCountryParam: "ghana",
    channels: ["card", "bank", "mobile_money"],
    supportsAccountResolution: true,
  },
  ZA: {
    countryCode: "ZA",
    name: "South Africa",
    currency: "ZAR",
    symbol: "R",
    recipientType: "basa",
    paystackCountryParam: "south africa",
    channels: ["card", "bank", "eft"],
    supportsAccountResolution: false,
  },
  KE: {
    countryCode: "KE",
    name: "Kenya",
    currency: "KES",
    symbol: "KSh",
    recipientType: "kepss",
    paystackCountryParam: "kenya",
    channels: ["card", "mobile_money"],
    supportsAccountResolution: false,
  },
  CI: {
    countryCode: "CI",
    name: "Côte d'Ivoire",
    currency: "XOF",
    symbol: "CFA",
    recipientType: "mobile_money",
    paystackCountryParam: "cote d'ivoire",
    channels: ["card", "mobile_money"],
    supportsAccountResolution: false,
  },
};

export const MIN_NGN_AMOUNT = 1000; // Minimum ₦1,000 for deposits and withdrawals
export const DEPOSIT_FEE_RATE = 0.03; // 3% platform deposit fee
export const WITHDRAW_COMMISSION_RATE = 0.30; // 30% platform withdrawal commission

export function normalizeCountryCode(country?: string | null): string {
  const c = String(country || "").trim().toUpperCase();
  return c || "NG";
}

export function isPaystackSupportedCountry(country?: string | null): boolean {
  const code = normalizeCountryCode(country);
  return Boolean(PAYSTACK_SUPPORTED_COUNTRIES[code]);
}

export function getPaystackCountryConfig(country?: string | null): PaystackCountryConfig | null {
  const code = normalizeCountryCode(country);
  return PAYSTACK_SUPPORTED_COUNTRIES[code] ?? null;
}

export function roundMoney(val: unknown): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export function getMinUsdEquivalent(rates: Record<string, number>): number {
  const ngnRate = Number(rates?.NGN) > 0 ? Number(rates.NGN) : 1328.78;
  return Math.max(0.5, roundMoney(MIN_NGN_AMOUNT / ngnRate));
}

export function getAppBaseUrl(req?: { protocol?: string; get?: (name: string) => string | undefined }): string {
  const envUrl = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (envUrl) return envUrl;
  const host = req?.get?.("host");
  if (host && !host.includes("localhost") && !host.includes("127.0.0.1")) {
    const proto = req?.protocol || "https";
    return `${proto}://${host}`;
  }
  if (process.env.NODE_ENV === "production") {
    return "https://tasknest.name.ng";
  }
  return host ? `${req?.protocol || "http"}://${host}` : "https://tasknest.name.ng";
}

export function getPaystackSecretKey(): string {
  return (process.env.PAYSTACK_SECRET_KEY || "").trim();
}

export function getPaystackPublicKey(): string {
  return (process.env.PAYSTACK_PUBLIC_KEY || process.env.VITE_PAYSTACK_PUBLIC_KEY || "").trim();
}

export function verifyPaystackSignature(rawBody: string, signature: string | undefined): boolean {
  if (!rawBody || !signature) return false;
  const secrets = [
    process.env.PAYSTACK_SECRET_KEY?.trim(),
    process.env.PAYSTACK_WEBHOOK_SECRET?.trim(),
  ].filter(Boolean) as string[];

  if (secrets.length === 0) return false;

  const actualBuf = Buffer.from(signature.trim(), "utf8");
  for (const secret of secrets) {
    const expectedHex = createHmac("sha512", secret).update(rawBody).digest("hex");
    const expectedBuf = Buffer.from(expectedHex, "utf8");
    if (actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

export async function paystackRequest<T = any>(
  endpoint: string,
  options: { method?: "GET" | "POST" | "DELETE"; body?: Record<string, any> } = {},
): Promise<T> {
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    throw new Error("Paystack is not configured on this server (missing PAYSTACK_SECRET_KEY).");
  }

  const res = await fetch(`https://api.paystack.co${endpoint}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });

  const payload = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || payload?.status === false) {
    const msg = payload?.message || `Paystack API error (${res.status})`;
    const err = new Error(msg) as Error & { statusCode?: number; payload?: any };
    err.statusCode = res.status;
    err.payload = payload;
    throw err;
  }

  return payload.data as T;
}

/**
 * Idempotently credits a verified Paystack deposit to the user's Advertising Wallet.
 */
export async function settlePaystackDeposit(reference: string, gatewayData?: any) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const txRes = await client.query(
      `SELECT * FROM paystack_transactions WHERE reference = $1 FOR UPDATE`,
      [reference],
    );
    const ptx = txRes.rows[0];
    if (!ptx) {
      await client.query("COMMIT");
      return { settled: false, reason: "Transaction reference not found" };
    }
    if (ptx.status === "success" || ptx.status === "approved") {
      await client.query("COMMIT");
      return { settled: true, alreadySettled: true, usdNet: Number(ptx.usd_net), usdGross: Number(ptx.usd_gross) };
    }

    const usdGross = Number(ptx.usd_gross);
    const usdFee = Number(ptx.usd_fee);
    const usdNet = Number(ptx.usd_net);

    await client.query(
      `UPDATE paystack_transactions
       SET status = 'success',
           gateway_response = COALESCE($1::jsonb, gateway_response),
           updated_at = now()
       WHERE id = $2`,
      [gatewayData ? JSON.stringify(gatewayData) : null, ptx.id],
    );

    await client.query(
      `UPDATE users SET advertising_wallet = COALESCE(advertising_wallet, 0) + $1 WHERE id = $2`,
      [usdNet, ptx.user_id],
    );

    const existingMainTx = await client.query(
      `SELECT id FROM transactions WHERE transaction_id = $1 LIMIT 1`,
      [reference],
    );
    const noteText = `Paystack ${ptx.channel_mode === "card_only" ? "Card " : ""}Deposit (${ptx.currency} ${Number(ptx.local_amount).toLocaleString()}): +$${usdNet.toFixed(2)} credited to Advertising Wallet (3% fee: $${usdFee.toFixed(2)}).`;

    if (existingMainTx.rows[0]) {
      await client.query(
        `UPDATE transactions SET status = 'approved', notes = $1 WHERE id = $2`,
        [noteText, existingMainTx.rows[0].id],
      );
    } else {
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, status, transaction_id, bank_name, notes)
         VALUES ($1, 'deposit', $2, 'approved', $3, $4, $5)`,
        [
          ptx.user_id,
          usdGross,
          reference,
          ptx.channel_mode === "card_only" ? "Paystack Card" : "Paystack Checkout",
          noteText,
        ],
      );
    }

    // Record 3% platform fee in admin accounting
    await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [usdFee]).catch(() => {});
    await client.query(`UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`, [usdFee, ptx.user_id]).catch(() => {});
    await client.query(
      `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, 'deposit', $2, $3, $4)`,
      [ptx.user_id, usdGross, usdFee, usdNet],
    ).catch(() => {});
    await client.query(
      `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1, $2)`,
      [usdFee, `Paystack deposit fee (3%) — ref ${reference}`],
    ).catch(() => {});

    await client.query("COMMIT");
    return { settled: true, alreadySettled: false, usdNet, usdGross, usdFee };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Idempotently marks a Paystack transfer withdrawal as successful.
 */
export async function settlePaystackWithdrawalSuccess(reference: string, gatewayData?: any) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const txRes = await client.query(
      `SELECT * FROM paystack_transactions WHERE reference = $1 FOR UPDATE`,
      [reference],
    );
    const ptx = txRes.rows[0];
    if (!ptx) {
      await client.query("COMMIT");
      return { updated: false };
    }
    await client.query(
      `UPDATE paystack_transactions
       SET status = 'success',
           transfer_code = COALESCE($1, transfer_code),
           gateway_response = COALESCE($2::jsonb, gateway_response),
           updated_at = now()
       WHERE id = $3`,
      [gatewayData?.transfer_code || null, gatewayData ? JSON.stringify(gatewayData) : null, ptx.id],
    );
    await client.query(
      `UPDATE transactions SET status = 'approved' WHERE transaction_id = $1 AND type = 'withdrawal'`,
      [reference],
    );
    await client.query("COMMIT");
    return { updated: true };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Idempotently refunds a failed/reversed Paystack withdrawal back to user's Earning Wallet.
 */
export async function refundPaystackWithdrawal(reference: string, reasonStatus: "failed" | "reversed", gatewayData?: any) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const txRes = await client.query(
      `SELECT * FROM paystack_transactions WHERE reference = $1 FOR UPDATE`,
      [reference],
    );
    const ptx = txRes.rows[0];
    if (!ptx) {
      await client.query("COMMIT");
      return { refunded: false };
    }
    if (ptx.status === "failed" || ptx.status === "reversed") {
      await client.query("COMMIT");
      return { refunded: true, alreadyRefunded: true };
    }

    const usdGross = Number(ptx.usd_gross);
    const usdFee = Number(ptx.usd_fee);

    await client.query(
      `UPDATE paystack_transactions
       SET status = $1,
           gateway_response = COALESCE($2::jsonb, gateway_response),
           updated_at = now()
       WHERE id = $3`,
      [reasonStatus, gatewayData ? JSON.stringify(gatewayData) : null, ptx.id],
    );

    await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [usdGross, ptx.user_id]);
    await client.query(`UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`, [usdFee]).catch(() => {});
    await client.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [usdFee, ptx.user_id]).catch(() => {});
    await client.query(
      `UPDATE transactions SET status = 'declined', notes = CONCAT(COALESCE(notes, ''), $1) WHERE transaction_id = $2 AND type = 'withdrawal'`,
      [` [PAYSTACK_${reasonStatus.toUpperCase()}_REFUNDED]`, reference],
    );

    await client.query("COMMIT");
    return { refunded: true, alreadyRefunded: false };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
