import { Router } from "express";
import { randomBytes } from "node:crypto";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";
import {
  DEPOSIT_FEE_RATE,
  MIN_NGN_AMOUNT,
  PAYSTACK_SUPPORTED_COUNTRIES,
  WITHDRAW_COMMISSION_RATE,
  getAppBaseUrl,
  getMinUsdEquivalent,
  getPaystackCountryConfig,
  getPaystackPublicKey,
  getPaystackSecretKey,
  isPaystackSupportedCountry,
  normalizeCountryCode,
  paystackRequest,
  refundPaystackWithdrawal,
  roundMoney,
  settlePaystackDeposit,
  settlePaystackWithdrawalSuccess,
} from "../lib/paystack";

const router = Router();

interface CachedBank {
  name: string;
  code: string;
  type: string;
  currency: string;
  country: string;
  slug?: string;
}

const bankListCache = new Map<string, { banks: CachedBank[]; fetchedAt: number }>();
const BANK_CACHE_TTL_MS = 30 * 60 * 1000;

function mapLinkedBank(row: any) {
  if (!row?.paystack_recipient_code || !row?.paystack_account_number) return null;
  return {
    bankCode: row.paystack_bank_code,
    bankName: row.paystack_bank_name,
    accountNumber: row.paystack_account_number,
    accountName: row.paystack_account_name,
    recipientCode: row.paystack_recipient_code,
    country: row.paystack_bank_country || row.country || "NG",
    currency: row.paystack_bank_currency || "NGN",
    type: row.paystack_bank_type || "nuban",
    linkedAt: row.paystack_linked_at ? new Date(row.paystack_linked_at).toISOString() : null,
  };
}

// GET /payments/config — Gateway capability & minimum rules for user's country
router.get("/payments/config", async (req, res) => {
  try {
    let userCountry = String(req.query.country || "").trim().toUpperCase();
    if (!userCountry && req.session?.userId) {
      const uRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
      userCountry = normalizeCountryCode(uRes.rows[0]?.country);
    }
    if (!userCountry) userCountry = "NG";

    const { rates } = await fetchLiveExchangeRates();
    const ngnRate = Number(rates?.NGN) > 0 ? Number(rates.NGN) : 1328.78;
    const supported = isPaystackSupportedCountry(userCountry);
    const countryConfig = getPaystackCountryConfig(userCountry);
    const minUsd = getMinUsdEquivalent(rates);
    const localRate = countryConfig ? (Number(rates?.[countryConfig.currency]) || (countryConfig.currency === "NGN" ? ngnRate : 1)) : 1;
    const minLocal = countryConfig
      ? countryConfig.currency === "NGN"
        ? MIN_NGN_AMOUNT
        : Math.ceil(minUsd * localRate)
      : minUsd;

    res.json({
      countryCode: userCountry,
      isPaystackSupported: supported,
      supportedCountries: Object.keys(PAYSTACK_SUPPORTED_COUNTRIES),
      depositGateway: supported ? "paystack" : "paystack_card",
      payoutGateway: supported ? "paystack" : "nowpayments",
      paystackConfigured: Boolean(getPaystackSecretKey()),
      publicKey: getPaystackPublicKey(),
      currency: countryConfig?.currency || "USD",
      currencySymbol: countryConfig?.symbol || "$",
      minDepositNgn: MIN_NGN_AMOUNT,
      minWithdrawNgn: MIN_NGN_AMOUNT,
      minDepositUsd: minUsd,
      minWithdrawUsd: minUsd,
      minDepositLocal: minLocal,
      minWithdrawLocal: minLocal,
      ngnPerUsd: ngnRate,
      localPerUsd: localRate,
      depositFeeRate: DEPOSIT_FEE_RATE,
      withdrawCommissionRate: WITHDRAW_COMMISSION_RATE,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load payment configuration" });
  }
});

// GET /payments/paystack/banks — List banks for a Paystack-supported country
router.get("/payments/paystack/banks", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
    const countryCode = normalizeCountryCode(String(req.query.country || userRes.rows[0]?.country || "NG"));
    const config = getPaystackCountryConfig(countryCode);
    if (!config) {
      res.status(400).json({ error: `Bank linking via Paystack is not supported for country (${countryCode}).` });
      return;
    }

    const cached = bankListCache.get(countryCode);
    if (cached && Date.now() - cached.fetchedAt < BANK_CACHE_TTL_MS && cached.banks.length > 0) {
      res.json({ countryCode, currency: config.currency, banks: cached.banks });
      return;
    }

    const data = await paystackRequest<any[]>(
      `/bank?country=${encodeURIComponent(config.paystackCountryParam)}&use_cursor=false&perPage=200`,
    );
    const seen = new Set<string>();
    const banks: CachedBank[] = [];
    for (const b of Array.isArray(data) ? data : []) {
      if (!b?.code || !b?.name || b.active === false) continue;
      const key = `${b.code}:${b.type || config.recipientType}`;
      if (seen.has(key)) continue;
      seen.add(key);
      banks.push({
        name: String(b.name),
        code: String(b.code),
        type: String(b.type || config.recipientType),
        currency: String(b.currency || config.currency),
        country: countryCode,
        slug: b.slug ? String(b.slug) : undefined,
      });
    }
    banks.sort((a, b) => a.name.localeCompare(b.name));
    bankListCache.set(countryCode, { banks, fetchedAt: Date.now() });

    res.json({ countryCode, currency: config.currency, banks });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || "Unable to fetch bank list from Paystack" });
  }
});

// POST /payments/paystack/resolve-account — Verify account number & retrieve holder name via Paystack
router.post("/payments/paystack/resolve-account", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
    const countryCode = normalizeCountryCode(req.body?.country || userRes.rows[0]?.country || "NG");
    const config = getPaystackCountryConfig(countryCode);
    if (!config) {
      res.status(400).json({ error: `Bank verification is only available for Paystack-supported countries.` });
      return;
    }

    const bankCode = String(req.body?.bankCode || "").trim();
    const accountNumber = String(req.body?.accountNumber || "").replace(/\s+/g, "").trim();
    const bankType = String(req.body?.bankType || config.recipientType).trim();

    if (!bankCode || !accountNumber) {
      res.status(400).json({ error: "Bank and account number are required." });
      return;
    }
    if (countryCode === "NG" && !/^\d{10}$/.test(accountNumber)) {
      res.status(400).json({ error: "Nigeria bank account numbers must be 10 digits." });
      return;
    }

    if (!config.supportsAccountResolution || bankType === "mobile_money") {
      res.json({
        resolutionSupported: false,
        accountNumber,
        bankCode,
        message: "Enter the exact registered account holder name to complete linking.",
      });
      return;
    }

    const resolved = await paystackRequest<{ account_number: string; account_name: string; bank_id?: number }>(
      `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
    );

    res.json({
      resolutionSupported: true,
      accountNumber: resolved.account_number || accountNumber,
      accountName: resolved.account_name,
      bankCode,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Could not verify this bank account number." });
  }
});

// GET /payments/paystack/linked-bank — Get current user's linked Paystack bank
router.get("/payments/paystack/linked-bank", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT country, paystack_bank_code, paystack_bank_name, paystack_account_number,
              paystack_account_name, paystack_recipient_code, paystack_bank_country,
              paystack_bank_currency, paystack_bank_type, paystack_linked_at
       FROM users WHERE id = $1 LIMIT 1`,
      [req.session.userId],
    );
    res.json({ linkedBank: mapLinkedBank(result.rows[0]) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load linked bank" });
  }
});

// POST /payments/paystack/link-bank — Verify bank account & create Paystack transfer recipient
router.post("/payments/paystack/link-bank", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(`SELECT id, country, first_name, last_name FROM users WHERE id = $1 LIMIT 1`, [
      req.session.userId,
    ]);
    const user = userRes.rows[0];
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const countryCode = normalizeCountryCode(req.body?.country || user.country || "NG");
    const config = getPaystackCountryConfig(countryCode);
    if (!config) {
      res.status(400).json({ error: "Bank linking is only available for Paystack-supported countries." });
      return;
    }

    const bankCode = String(req.body?.bankCode || "").trim();
    const bankName = String(req.body?.bankName || "").trim();
    const accountNumber = String(req.body?.accountNumber || "").replace(/\s+/g, "").trim();
    const rawAccountName = String(req.body?.accountName || "").trim();
    const allowedRecipientTypes = new Set(["nuban", "ghipss", "mobile_money", "basa", "kepss"]);
    const rawType = String(req.body?.bankType || config.recipientType).trim().toLowerCase();
    const recipientType = allowedRecipientTypes.has(rawType) ? rawType : config.recipientType;

    if (!bankCode || !bankName || !accountNumber) {
      res.status(400).json({ error: "Bank name, bank code, and account number are required." });
      return;
    }
    if (countryCode === "NG" && !/^\d{10}$/.test(accountNumber)) {
      res.status(400).json({ error: "Nigeria bank account numbers must be exactly 10 digits." });
      return;
    }

    let verifiedAccountName = rawAccountName;
    if (config.supportsAccountResolution && recipientType !== "mobile_money") {
      const resolved = await paystackRequest<{ account_number: string; account_name: string }>(
        `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
      );
      if (!resolved?.account_name) {
        res.status(400).json({ error: "Paystack could not verify the account holder name." });
        return;
      }
      verifiedAccountName = resolved.account_name.trim();
    } else if (!verifiedAccountName) {
      verifiedAccountName = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
      if (!verifiedAccountName) {
        res.status(400).json({ error: "Account holder name is required." });
        return;
      }
    }

    const recipient = await paystackRequest<{ recipient_code: string; details?: any }>(`/transferrecipient`, {
      method: "POST",
      body: {
        type: recipientType,
        name: verifiedAccountName,
        account_number: accountNumber,
        bank_code: bankCode,
        currency: config.currency,
      },
    });

    if (!recipient?.recipient_code) {
      res.status(502).json({ error: "Paystack did not return a transfer recipient code." });
      return;
    }

    const updated = await pool.query(
      `UPDATE users
       SET paystack_bank_code = $1,
           paystack_bank_name = $2,
           paystack_account_number = $3,
           paystack_account_name = $4,
           paystack_recipient_code = $5,
           paystack_bank_country = $6,
           paystack_bank_currency = $7,
           paystack_bank_type = $8,
           paystack_linked_at = now()
       WHERE id = $9
       RETURNING country, paystack_bank_code, paystack_bank_name, paystack_account_number,
                 paystack_account_name, paystack_recipient_code, paystack_bank_country,
                 paystack_bank_currency, paystack_bank_type, paystack_linked_at`,
      [
        bankCode,
        bankName,
        accountNumber,
        verifiedAccountName,
        recipient.recipient_code,
        countryCode,
        config.currency,
        recipientType,
        req.session.userId,
      ],
    );

    res.json({
      success: true,
      message: "Bank account verified and linked via Paystack.",
      linkedBank: mapLinkedBank(updated.rows[0]),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to link bank account via Paystack." });
  }
});

// DELETE /payments/paystack/linked-bank — Unlink user's bank account
router.delete("/payments/paystack/linked-bank", requireAuth, async (req, res) => {
  try {
    await pool.query(
      `UPDATE users
       SET paystack_bank_code = NULL,
           paystack_bank_name = NULL,
           paystack_account_number = NULL,
           paystack_account_name = NULL,
           paystack_recipient_code = NULL,
           paystack_bank_country = NULL,
           paystack_bank_currency = NULL,
           paystack_bank_type = NULL,
           paystack_linked_at = NULL
       WHERE id = $1`,
      [req.session.userId],
    );
    res.json({ success: true, linkedBank: null });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unlink bank account" });
  }
});

// POST /payments/paystack/deposit — Initialize Paystack checkout
// - Supported countries: all Paystack channels (card, bank, ussd, bank_transfer, mobile_money)
// - Unsupported countries: card-only channel (`channels: ["card"]`)
// - Minimum deposit: ₦1,000 (or USD/local equivalent at live FX rate)
router.post("/payments/paystack/deposit", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(`SELECT id, email, country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
    const user = userRes.rows[0];
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      res.status(400).json({ error: "Please enter a valid deposit amount." });
      return;
    }

    const { rates } = await fetchLiveExchangeRates();
    const ngnRate = Number(rates?.NGN) > 0 ? Number(rates.NGN) : 1328.78;
    const minUsd = getMinUsdEquivalent(rates);

    const countryCode = normalizeCountryCode(user.country);
    const isSupported = isPaystackSupportedCountry(countryCode);
    const countryConfig = getPaystackCountryConfig(countryCode);

    const inputCurrency = String(
      req.body?.inputCurrency || (isSupported && countryConfig ? countryConfig.currency : "USD"),
    )
      .trim()
      .toUpperCase();

    let chargeCurrency = isSupported && countryConfig ? countryConfig.currency : "USD";
    let localAmount = rawAmount;
    let usdGross = rawAmount;
    let exchangeRate = 1;

    if (isSupported && countryConfig) {
      const localRate =
        countryConfig.currency === "NGN"
          ? ngnRate
          : Number(rates?.[countryConfig.currency]) > 0
            ? Number(rates[countryConfig.currency])
            : 1;
      exchangeRate = localRate;

      if (inputCurrency === "USD") {
        usdGross = roundMoney(rawAmount);
        localAmount = Number((usdGross * localRate).toFixed(2));
      } else {
        localAmount = Number(rawAmount.toFixed(2));
        usdGross = roundMoney(localAmount / localRate);
      }

      if (countryCode === "NG") {
        if (localAmount < MIN_NGN_AMOUNT) {
          res.status(400).json({ error: `Minimum deposit is ₦${MIN_NGN_AMOUNT.toLocaleString()}.` });
          return;
        }
      } else {
        const ngnEquiv = usdGross * ngnRate;
        if (ngnEquiv + 1 < MIN_NGN_AMOUNT) {
          res.status(400).json({
            error: `Minimum deposit is equivalent to ₦${MIN_NGN_AMOUNT.toLocaleString()} (~$${minUsd.toFixed(2)} USD).`,
          });
          return;
        }
      }
    } else {
      // Unsupported country -> Paystack Card-only deposit
      usdGross = roundMoney(rawAmount);
      const ngnEquiv = usdGross * ngnRate;
      if (usdGross < minUsd && ngnEquiv + 1 < MIN_NGN_AMOUNT) {
        res.status(400).json({
          error: `Minimum card deposit is $${minUsd.toFixed(2)} USD (equivalent to ₦${MIN_NGN_AMOUNT.toLocaleString()}).`,
        });
        return;
      }
      chargeCurrency = "USD";
      localAmount = usdGross;
      exchangeRate = 1;
    }

    const usdFee = roundMoney(usdGross * DEPOSIT_FEE_RATE);
    const usdNet = roundMoney(usdGross - usdFee);
    const channels = isSupported && countryConfig ? countryConfig.channels : ["card"];
    const channelMode = isSupported ? "standard" : "card_only";
    const reference = `TN_DEP_${user.id}_${Date.now()}_${randomBytes(3).toString("hex").toUpperCase()}`;
    const callbackUrl = `${getAppBaseUrl(req)}/deposit?gateway=paystack`;

    const initializeWithCurrency = async (curr: string, amt: number) => {
      return paystackRequest<{ authorization_url: string; access_code: string; reference: string }>(
        `/transaction/initialize`,
        {
          method: "POST",
          body: {
            email: user.email,
            amount: Math.round(amt * 100),
            currency: curr,
            reference,
            callback_url: callbackUrl,
            channels,
            metadata: {
              userId: user.id,
              purpose: "advertising_wallet_deposit",
              countryCode,
              channelMode,
              usdGross,
              usdFee,
              usdNet,
            },
          },
        },
      );
    };

    let initData: { authorization_url: string; access_code: string; reference: string };
    try {
      initData = await initializeWithCurrency(chargeCurrency, localAmount);
    } catch (initErr: any) {
      // If merchant Paystack account does not have USD international settlement enabled yet,
      // fall back to NGN equivalent with card-only channel enabled so global cards still pay seamlessly.
      if (chargeCurrency === "USD" && /currency|not supported/i.test(String(initErr?.message || ""))) {
        chargeCurrency = "NGN";
        exchangeRate = ngnRate;
        localAmount = Math.max(MIN_NGN_AMOUNT, Number((usdGross * ngnRate).toFixed(2)));
        initData = await initializeWithCurrency("NGN", localAmount);
      } else {
        throw initErr;
      }
    }

    await pool.query(
      `INSERT INTO paystack_transactions
         (user_id, type, reference, channel_mode, country_code, currency, local_amount, usd_gross, usd_fee, usd_net, exchange_rate, status)
       VALUES ($1, 'deposit', $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending')`,
      [user.id, reference, channelMode, countryCode, chargeCurrency, localAmount, usdGross, usdFee, usdNet, exchangeRate],
    );

    res.json({
      authorizationUrl: initData.authorization_url,
      accessCode: initData.access_code,
      reference: initData.reference || reference,
      currency: chargeCurrency,
      localAmount,
      usdGross,
      usdFee,
      usdNet,
      cardOnly: !isSupported,
      channels,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to start Paystack checkout" });
  }
});

// Verify Paystack deposit by reference (called on redirect callback)
const handleVerifyDeposit = async (req: any, res: any) => {
  try {
    const reference = String(req.params?.reference || req.body?.reference || req.query?.reference || "").trim();
    if (!reference) {
      res.status(400).json({ error: "Payment reference is required." });
      return;
    }

    const existing = await pool.query(`SELECT * FROM paystack_transactions WHERE reference = $1 LIMIT 1`, [reference]);
    const ptx = existing.rows[0];
    if (!ptx) {
      res.status(404).json({ error: "Deposit reference not found." });
      return;
    }
    if (ptx.user_id !== req.session.userId && !req.session.isAdmin) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (ptx.status === "success" || ptx.status === "approved") {
      res.json({
        success: true,
        alreadySettled: true,
        usdNet: Number(ptx.usd_net),
        usdGross: Number(ptx.usd_gross),
        reference,
      });
      return;
    }

    const verified = await paystackRequest<any>(`/transaction/verify/${encodeURIComponent(reference)}`);
    if (verified?.status !== "success") {
      res.status(400).json({
        success: false,
        status: verified?.status || "pending",
        error: `Payment is not completed yet (status: ${verified?.status || "pending"}).`,
      });
      return;
    }

    const expectedMinor = Math.round(Number(ptx.local_amount) * 100);
    const paidMinor = Number(verified.amount || 0);
    if (paidMinor + 100 < expectedMinor) {
      res.status(400).json({ error: "Paid amount is lower than expected deposit amount." });
      return;
    }

    const settled = await settlePaystackDeposit(reference, verified);
    res.json({
      success: true,
      ...settled,
      reference,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to verify Paystack payment" });
  }
};

router.post("/payments/paystack/verify", requireAuth, handleVerifyDeposit);
router.get("/payments/paystack/verify/:reference", requireAuth, handleVerifyDeposit);

// POST /payments/paystack/withdraw — Instant bank payout via Paystack Transfers (supported countries only)
router.post("/payments/paystack/withdraw", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(
      `SELECT id, email, country, balance, paystack_recipient_code, paystack_bank_name,
              paystack_account_number, paystack_account_name, paystack_bank_country, paystack_bank_currency
       FROM users WHERE id = $1 LIMIT 1`,
      [req.session.userId],
    );
    const user = userRes.rows[0];
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const countryCode = normalizeCountryCode(user.country);
    const config = getPaystackCountryConfig(countryCode);
    if (!config) {
      res.status(400).json({
        error: "Paystack bank payouts are only available in supported countries. Please use NOWPayments crypto payout.",
      });
      return;
    }

    if (!user.paystack_recipient_code || !user.paystack_account_number) {
      res.status(400).json({ error: "Please link your bank account via Paystack before withdrawing." });
      return;
    }

    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      res.status(400).json({ error: "Please enter a valid withdrawal amount." });
      return;
    }

    const { rates } = await fetchLiveExchangeRates();
    const ngnRate = Number(rates?.NGN) > 0 ? Number(rates.NGN) : 1328.78;
    const minUsd = getMinUsdEquivalent(rates);
    const payoutCurrency = user.paystack_bank_currency || config.currency;
    const localRate =
      payoutCurrency === "NGN"
        ? ngnRate
        : Number(rates?.[payoutCurrency]) > 0
          ? Number(rates[payoutCurrency])
          : 1;

    const inputCurrency = String(req.body?.inputCurrency || "USD").trim().toUpperCase();
    let usdGross = rawAmount;
    let localGross = rawAmount;

    if (inputCurrency === "USD") {
      usdGross = roundMoney(rawAmount);
      localGross = Number((usdGross * localRate).toFixed(2));
    } else {
      localGross = Number(rawAmount.toFixed(2));
      usdGross = roundMoney(localGross / localRate);
    }

    if (payoutCurrency === "NGN") {
      if (localGross + 0.5 < MIN_NGN_AMOUNT) {
        res.status(400).json({
          error: `Minimum withdrawal is ₦${MIN_NGN_AMOUNT.toLocaleString()} (≈ $${minUsd.toFixed(2)} USD).`,
        });
        return;
      }
    } else if (usdGross * ngnRate + 1 < MIN_NGN_AMOUNT) {
      res.status(400).json({
        error: `Minimum withdrawal is equivalent to ₦${MIN_NGN_AMOUNT.toLocaleString()} (≈ $${minUsd.toFixed(2)} USD).`,
      });
      return;
    }

    const usdFee = roundMoney(usdGross * WITHDRAW_COMMISSION_RATE);
    const usdNet = roundMoney(usdGross - usdFee);
    const localNet = Number((usdNet * localRate).toFixed(2));
    const minorUnits = Math.round(localNet * 100);
    if (minorUnits < 100) {
      res.status(400).json({ error: "Net payout amount is too small to transfer." });
      return;
    }

    const reference = `tn_wd_${user.id}_${Date.now()}_${randomBytes(3).toString("hex")}`.toLowerCase();

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query(`SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [user.id]);
      const currentBal = Number(locked.rows[0]?.balance || 0);
      if (currentBal < usdGross) {
        await client.query("ROLLBACK");
        res.status(400).json({ error: "Insufficient Earning Wallet balance." });
        return;
      }

      await client.query(`UPDATE users SET balance = balance - $1 WHERE id = $2`, [usdGross, user.id]);

      await client.query(
        `INSERT INTO paystack_transactions
           (user_id, type, reference, recipient_code, channel_mode, country_code, currency, local_amount, usd_gross, usd_fee, usd_net, exchange_rate, status)
         VALUES ($1, 'withdrawal', $2, $3, 'transfer', $4, $5, $6, $7, $8, $9, $10, 'processing')`,
        [
          user.id,
          reference,
          user.paystack_recipient_code,
          countryCode,
          payoutCurrency,
          localNet,
          usdGross,
          usdFee,
          usdNet,
          localRate,
        ],
      );

      const txNotes = `Paystack Payout (${payoutCurrency} ${localNet.toLocaleString()}): $${usdNet.toFixed(2)} net after 30% commission ($${usdFee.toFixed(2)} fee). [COMMISSION_APPLIED]`;
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, status, transaction_id, bank_name, account_number, account_name, notes)
         VALUES ($1, 'withdrawal', $2, 'pending', $3, $4, $5, $6, $7)`,
        [
          user.id,
          usdGross,
          reference,
          `Paystack · ${user.paystack_bank_name}`,
          user.paystack_account_number,
          user.paystack_account_name,
          txNotes,
        ],
      );

      await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [usdFee]).catch(() => {});
      await client.query(`UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`, [usdFee, user.id]).catch(() => {});
      await client.query(
        `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, 'withdrawal', $2, $3, $4)`,
        [user.id, usdGross, usdFee, usdNet],
      ).catch(() => {});
      await client.query(
        `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1, $2)`,
        [usdFee, `Paystack withdrawal commission (30%) — ref ${reference}`],
      ).catch(() => {});

      await client.query("COMMIT");
    } catch (dbErr) {
      await client.query("ROLLBACK");
      throw dbErr;
    } finally {
      client.release();
    }

    // Call Paystack Transfer API outside SQL lock
    try {
      const transfer = await paystackRequest<any>(`/transfer`, {
        method: "POST",
        body: {
          source: "balance",
          amount: minorUnits,
          recipient: user.paystack_recipient_code,
          currency: payoutCurrency,
          reference,
          reason: "TaskNest Earning Wallet Payout",
        },
      });

      const transferStatus = String(transfer?.status || "pending").toLowerCase();
      if (transferStatus === "success") {
        await settlePaystackWithdrawalSuccess(reference, transfer);
      } else {
        await pool.query(
          `UPDATE paystack_transactions SET transfer_code = $1, gateway_response = $2::jsonb, updated_at = now() WHERE reference = $3`,
          [transfer?.transfer_code || null, JSON.stringify(transfer), reference],
        );
      }

      res.status(201).json({
        success: true,
        reference,
        transferCode: transfer?.transfer_code || null,
        status: transferStatus === "success" ? "approved" : "pending",
        currency: payoutCurrency,
        localNet,
        usdGross,
        usdFee,
        usdNet,
        message:
          transferStatus === "success"
            ? `Payout of ${payoutCurrency} ${localNet.toLocaleString()} sent to ${user.paystack_bank_name} (${user.paystack_account_number}).`
            : `Paystack transfer initiated (${payoutCurrency} ${localNet.toLocaleString()}) to ${user.paystack_bank_name}.`,
      });
    } catch (paystackErr: any) {
      await refundPaystackWithdrawal(reference, "failed", { error: paystackErr?.message });
      res.status(400).json({
        error: paystackErr?.message || "Paystack transfer could not be completed. Your wallet balance has been refunded.",
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to process Paystack payout" });
  }
});

export default router;
