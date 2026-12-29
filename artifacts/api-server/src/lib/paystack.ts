import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "@workspace/db";

export interface PaystackCountryConfig {
  countryCode: string;
  name: string;
  currency: string;
  symbol: string;
  recipientType: string;
  bankTypes: string[];
  paystackCountryParam: string;
  paystackCountryAliases: string[];
  channels: string[];
  accountNumberLength?: number;
  supportsAccountResolution: boolean;
}

export const PAYSTACK_BANK_TYPE_LABELS: Record<string, string> = {
  nuban: "Bank Account (NUBAN)",
  ghipss: "Bank Account (GHIPSS)",
  basa: "Bank Account (BASA)",
  kepss: "Bank Account (KEPSS)",
  mobile_money: "Mobile Money",
  mobile_money_business: "Mobile Money Business (Paybill / Till)",
  bank: "Bank Account",
  eft: "EFT Bank",
};

export function formatPaystackBankType(type?: string | null): string {
  const key = String(type || "").trim().toLowerCase();
  if (!key) return "Bank Account";
  if (PAYSTACK_BANK_TYPE_LABELS[key]) return PAYSTACK_BANK_TYPE_LABELS[key];
  return key
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export const PAYSTACK_SUPPORTED_COUNTRIES: Record<string, PaystackCountryConfig> = {
  NG: {
    countryCode: "NG",
    name: "Nigeria",
    currency: "NGN",
    symbol: "₦",
    recipientType: "nuban",
    bankTypes: ["nuban", "mobile_money"],
    paystackCountryParam: "nigeria",
    paystackCountryAliases: ["nigeria", "ng"],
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
    bankTypes: ["ghipss", "mobile_money"],
    paystackCountryParam: "ghana",
    paystackCountryAliases: ["ghana", "gh"],
    channels: ["card", "bank", "bank_transfer", "mobile_money"],
    supportsAccountResolution: true,
  },
  ZA: {
    countryCode: "ZA",
    name: "South Africa",
    currency: "ZAR",
    symbol: "R",
    recipientType: "basa",
    bankTypes: ["basa"],
    paystackCountryParam: "south africa",
    paystackCountryAliases: ["south africa", "za"],
    channels: ["card", "bank", "eft"],
    supportsAccountResolution: false,
  },
  KE: {
    countryCode: "KE",
    name: "Kenya",
    currency: "KES",
    symbol: "KSh",
    recipientType: "kepss",
    bankTypes: ["kepss", "mobile_money", "mobile_money_business"],
    paystackCountryParam: "kenya",
    paystackCountryAliases: ["kenya", "ke"],
    channels: ["card", "bank", "pesalink", "mobile_money"],
    supportsAccountResolution: false,
  },
  CI: {
    countryCode: "CI",
    name: "Côte d'Ivoire",
    currency: "XOF",
    symbol: "CFA",
    recipientType: "mobile_money",
    bankTypes: ["mobile_money", "bank"],
    paystackCountryParam: "cote d'ivoire",
    paystackCountryAliases: ["cote d'ivoire", "côte d'ivoire", "ivory coast", "ci"],
    channels: ["card", "bank", "mobile_money"],
    supportsAccountResolution: false,
  },
  EG: {
    countryCode: "EG",
    name: "Egypt",
    currency: "EGP",
    symbol: "E£",
    recipientType: "nuban",
    bankTypes: ["nuban", "bank"],
    paystackCountryParam: "egypt",
    paystackCountryAliases: ["egypt", "eg"],
    channels: ["card", "bank"],
    supportsAccountResolution: false,
  },
};

export const MIN_NGN_AMOUNT = 500; // Minimum ₦500 for deposits and withdrawals
export const DEPOSIT_FEE_RATE = 0; // Default 0% platform deposit fee (configurable in Admin)
export const WITHDRAW_COMMISSION_RATE = 0.15; // Default 15% withdrawal commission (configurable in Admin)

export function normalizeCountryCode(country?: string | null): string {
  const raw = String(country || "").trim();
  if (!raw) return "NG";
  const upper = raw.toUpperCase();
  if (PAYSTACK_SUPPORTED_COUNTRIES[upper]) return upper;
  const lower = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const cfg of Object.values(PAYSTACK_SUPPORTED_COUNTRIES)) {
    if (
      cfg.paystackCountryAliases.some(
        (a) => a.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === lower,
      )
    ) {
      return cfg.countryCode;
    }
  }
  return upper;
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

export async function paystackRequestRaw<T = any>(
  endpoint: string,
  options: { method?: "GET" | "POST" | "DELETE"; body?: Record<string, any> } = {},
): Promise<{ data: T; meta?: any }> {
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

  return { data: payload.data as T, meta: payload.meta };
}

export async function paystackRequest<T = any>(
  endpoint: string,
  options: { method?: "GET" | "POST" | "DELETE"; body?: Record<string, any> } = {},
): Promise<T> {
  const { data } = await paystackRequestRaw<T>(endpoint, options);
  return data;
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
    const depositLocalAmt = ptx.deposit_local !== null && ptx.deposit_local !== undefined
      ? Number(ptx.deposit_local)
      : Number(ptx.local_amount || 0);
    const paystackFeeLocalAmt = Number(ptx.paystack_fee_local || 0);
    const platformFeeLocalAmt = Number(ptx.platform_fee_local || 0);
    const noteText =
      `Paystack ${ptx.channel_mode === "card_only" ? "Card " : ""}Deposit: ${ptx.currency} ${depositLocalAmt.toLocaleString()} credited to Advertising Wallet` +
      ` (Total Paid: ${ptx.currency} ${Number(ptx.local_amount).toLocaleString()}, Paystack Fee: ${ptx.currency} ${paystackFeeLocalAmt.toLocaleString()}` +
      `${platformFeeLocalAmt > 0 ? `, Platform Fee: ${ptx.currency} ${platformFeeLocalAmt.toLocaleString()}` : ""}).`;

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
          usdNet,
          reference,
          ptx.channel_mode === "card_only" ? "Paystack Card" : "Paystack Checkout",
          noteText,
        ],
      );
    }

    // Only credit admin accounting when platform deposit fee is enabled (> 0)
    if (usdFee > 0) {
      const runSafe = async (q: string, p: any[]) => {
        await client.query("SAVEPOINT ptx_dep_adm_sp");
        try {
          await client.query(q, p);
          await client.query("RELEASE SAVEPOINT ptx_dep_adm_sp");
        } catch {
          await client.query("ROLLBACK TO SAVEPOINT ptx_dep_adm_sp");
        }
      };
      await runSafe(
        `INSERT INTO admin_balances (id, balance, commission_balance, updated_at)
         VALUES (1, $1::numeric, $1::numeric, now())
         ON CONFLICT (id) DO UPDATE SET
           balance = admin_balances.balance + $1::numeric,
           commission_balance = COALESCE(admin_balances.commission_balance, 0) + $1::numeric,
           updated_at = now()`,
        [usdFee],
      );
      await runSafe(`UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true AND id != $2`, [usdFee, ptx.user_id]);
      await runSafe(
        `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, 'deposit', $2::numeric, $3::numeric, $4::numeric)`,
        [ptx.user_id, usdGross, usdFee, usdNet],
      );
      await runSafe(
        `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1::numeric, $2::text)`,
        [usdFee, `Paystack deposit platform fee — ref ${reference}`],
      );
    }

    await client.query("COMMIT");
    pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [ptx.user_id])
      .then((uRes) => {
        const email = uRes.rows[0]?.email;
        if (!email) return;
        return import("./email").then(({ sendDepositCompletedEmail }) =>
          sendDepositCompletedEmail(email, usdNet, reference),
        );
      })
      .catch(() => {});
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
           transfer_code = COALESCE($1::text, transfer_code),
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
    pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [ptx.user_id])
      .then((uRes) => {
        const email = uRes.rows[0]?.email;
        if (!email) return;
        return import("./email").then(({ sendWithdrawalPaidEmail }) =>
          sendWithdrawalPaidEmail(email, Number(ptx.usd_net || ptx.usd_gross || 0), reference),
        );
      })
      .catch(() => {});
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
       SET status = $1::text,
           gateway_response = COALESCE($2::jsonb, gateway_response),
           updated_at = now()
       WHERE id = $3`,
      [reasonStatus, gatewayData ? JSON.stringify(gatewayData) : null, ptx.id],
    );

    await client.query(`UPDATE users SET balance = balance + $1::numeric WHERE id = $2`, [usdGross, ptx.user_id]);
    if (usdFee > 0) {
      const runSafe = async (q: string, p: any[]) => {
        await client.query("SAVEPOINT ptx_ref_adm_sp");
        try {
          await client.query(q, p);
          await client.query("RELEASE SAVEPOINT ptx_ref_adm_sp");
        } catch {
          await client.query("ROLLBACK TO SAVEPOINT ptx_ref_adm_sp");
        }
      };
      await runSafe(
        `UPDATE admin_balances SET balance = GREATEST(0, balance - $1::numeric), commission_balance = GREATEST(0, COALESCE(commission_balance, 0) - $1::numeric), updated_at = now() WHERE id = 1`,
        [usdFee],
      );
      await runSafe(`UPDATE users SET balance = GREATEST(0, balance - $1::numeric) WHERE is_admin = true AND id != $2`, [usdFee, ptx.user_id]);
    }
    await client.query(
      `UPDATE transactions SET status = 'declined', notes = COALESCE(notes, '') || $1::text WHERE transaction_id = $2::text AND type = 'withdrawal'`,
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
