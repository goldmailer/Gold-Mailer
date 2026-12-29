import { Router } from "express";
import { randomBytes } from "node:crypto";
import { pool } from "@workspace/db";
import { requireAdvertiser, requireAuth } from "../lib/auth-middleware";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";
import { formatCurrencyValue, getCurrencyForCountry } from "../lib/country-currencies";
import { computeCountryMinimums, getRateSafe, roundLocalMinimum } from "../lib/payment-settings";
import {
  getNowpaymentsDepositMinimumUsd,
  getNowpaymentsWithdrawMinimumUsd,
  normalizeNowpaymentsCoin,
} from "../lib/nowpayments";
import { calculatePaystackDepositBreakdown, getFeeSettings } from "../lib/fee-settings";
import {
  PAYSTACK_SUPPORTED_COUNTRIES,
  formatPaystackBankType,
  getAppBaseUrl,
  getPaystackCountryConfig,
  getPaystackPublicKey,
  getPaystackSecretKey,
  isPaystackSupportedCountry,
  normalizeCountryCode,
  paystackRequest,
  paystackRequestRaw,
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
  typeLabel: string;
  currency: string;
  country: string;
  slug?: string;
}

const bankListCache = new Map<string, { banks: CachedBank[]; bankTypes: Array<{ type: string; label: string }>; fetchedAt: number }>();
const BANK_CACHE_TTL_MS = 30 * 60 * 1000;

function doesBankBelongToCountry(bank: any, config: { paystackCountryParam: string; paystackCountryAliases: string[]; currency: string }): boolean {
  if (!bank || !bank.code || !bank.name || bank.active === false || bank.is_deleted === true) {
    return false;
  }
  if (bank.currency) {
    const bankCurr = String(bank.currency).trim().toUpperCase();
    if (bankCurr && bankCurr !== config.currency) return false;
  }
  if (bank.country) {
    const bankCountry = String(bank.country)
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const matchesCountry = config.paystackCountryAliases.some(
      (alias) => alias.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === bankCountry,
    );
    if (!matchesCountry) return false;
  }
  return true;
}

async function fetchAllPaystackBanksForCountry(config: NonNullable<ReturnType<typeof getPaystackCountryConfig>>) {
  const seen = new Set<string>();
  const banks: CachedBank[] = [];

  const collectPages = async (baseQuery: string, fallbackType: string) => {
    let nextCursor: string | null = null;
    let page = 0;
    while (page < 12) {
      page++;
      const cursorParam: string = nextCursor ? `&next=${encodeURIComponent(nextCursor)}` : "";
      const resp: { data: any[]; meta?: { next?: string | null } } = await paystackRequestRaw<any[]>(
        `/bank?${baseQuery}&use_cursor=true&perPage=100${cursorParam}`,
      );
      const list = Array.isArray(resp.data) ? resp.data : [];
      for (const b of list) {
        if (!doesBankBelongToCountry(b, config)) continue;
        const resolvedType = String(b.type || fallbackType || config.recipientType).trim().toLowerCase();
        const code = String(b.code).trim();
        const key = `${code}:${resolvedType}`;
        if (seen.has(key)) continue;
        seen.add(key);
        banks.push({
          name: String(b.name).trim(),
          code,
          type: resolvedType,
          typeLabel: formatPaystackBankType(resolvedType),
          currency: String(b.currency || config.currency).trim().toUpperCase(),
          country: config.countryCode,
          slug: b.slug ? String(b.slug) : undefined,
        });
      }
      if (!resp.meta?.next || list.length === 0) break;
      nextCursor = String(resp.meta.next);
    }
  };

  // Fetch default list + every supported bank/wallet type for this African country
  const queries: Array<{ query: string; fallbackType: string }> = [
    {
      query: `country=${encodeURIComponent(config.paystackCountryParam)}&currency=${encodeURIComponent(config.currency)}`,
      fallbackType: config.recipientType,
    },
    ...config.bankTypes.map((t) => ({
      query: `country=${encodeURIComponent(config.paystackCountryParam)}&currency=${encodeURIComponent(config.currency)}&type=${encodeURIComponent(t)}`,
      fallbackType: t,
    })),
  ];

  const results = await Promise.allSettled(
    queries.map((q) => collectPages(q.query, q.fallbackType)),
  );

  // If every single Paystack call failed, surface the error
  if (banks.length === 0 && results.every((r) => r.status === "rejected")) {
    const firstErr = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
    throw firstErr || new Error("Unable to fetch bank list from Paystack");
  }

  banks.sort((a, b) => a.name.localeCompare(b.name));

  const typeMap = new Map<string, string>();
  for (const b of banks) {
    if (!typeMap.has(b.type)) typeMap.set(b.type, b.typeLabel);
  }
  const bankTypes = Array.from(typeMap.entries()).map(([type, label]) => ({ type, label }));

  return { banks, bankTypes };
}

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
    let userCountry = "";
    if (req.session?.userId) {
      const uRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
      userCountry = normalizeCountryCode(uRes.rows[0]?.country);
    }
    if (!userCountry) {
      userCountry = normalizeCountryCode(String(req.query.country || ""));
    }

    const { rates } = await fetchLiveExchangeRates();
    const supported = isPaystackSupportedCountry(userCountry);
    const countryConfig = getPaystackCountryConfig(userCountry);
    const {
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
    } = await computeCountryMinimums(userCountry, rates);

    const [npDepMin, npWdMin] = await Promise.all([
      getNowpaymentsDepositMinimumUsd("usdttrc20"),
      getNowpaymentsWithdrawMinimumUsd("usdttrc20"),
    ]);
    const nowpaymentsMinDepositLocal = roundLocalMinimum(
      npDepMin.minDepositUsd * localRate,
      countryInfo.currencyCode,
      localRate,
    );
    const nowpaymentsMinWithdrawLocal = roundLocalMinimum(
      npWdMin.minWithdrawGrossUsd * localRate,
      countryInfo.currencyCode,
      localRate,
    );

    const feeSettings = await getFeeSettings();
    const depositFeeRate = feeSettings.depositFeeEnabled ? feeSettings.depositFeePercent / 100 : 0;
    const withdrawCommissionRate = feeSettings.withdrawCommissionEnabled ? feeSettings.withdrawCommissionPercent / 100 : 0;

    res.json({
      countryCode: countryInfo.countryCode || userCountry || "NG",
      countryName: countryInfo.countryName || countryConfig?.name || userCountry,
      isPaystackSupported: supported,
      supportedCountries: Object.keys(PAYSTACK_SUPPORTED_COUNTRIES),
      depositGateway: supported ? "paystack" : "paystack_card",
      payoutGateway: supported ? "paystack" : "nowpayments",
      nowpaymentsDepositEnabled: true,
      nowpaymentsPayoutEnabled: true,
      nowpaymentsConfigured: Boolean(process.env.NOWPAYMENTS_API_KEY?.trim()),
      paystackConfigured: Boolean(getPaystackSecretKey()),
      publicKey: getPaystackPublicKey(),
      currency: countryInfo.currencyCode,
      currencySymbol: countryInfo.currencySymbol,
      minDepositNgn:
        appliedDepositCurrency === "NGN"
          ? appliedDepositAmount
          : Math.round(minDepositUsd * ngnRate),
      minWithdrawNgn:
        appliedWithdrawCurrency === "NGN"
          ? appliedWithdrawAmount
          : Math.round(minWithdrawUsd * ngnRate),
      minDepositUsd,
      minWithdrawUsd,
      minDepositLocal,
      minWithdrawLocal,
      nowpaymentsMinDepositUsd: npDepMin.minDepositUsd,
      nowpaymentsMinDepositLocal,
      nowpaymentsMinWithdrawUsd: npWdMin.minWithdrawGrossUsd,
      nowpaymentsMinWithdrawNetUsd: npWdMin.minWithdrawNetUsd,
      nowpaymentsMinWithdrawLocal,
      minDepositSetting: {
        amount: appliedDepositAmount,
        currency: appliedDepositCurrency,
        scope: appliedRuleScope,
      },
      minWithdrawSetting: {
        amount: appliedWithdrawAmount,
        currency: appliedWithdrawCurrency,
        scope: appliedRuleScope,
      },
      ngnPerUsd: ngnRate,
      localPerUsd: localRate,
      depositFeeEnabled: feeSettings.depositFeeEnabled,
      depositFeePercent: feeSettings.depositFeePercent,
      depositFeeRate,
      withdrawCommissionEnabled: feeSettings.withdrawCommissionEnabled,
      withdrawCommissionPercent: feeSettings.withdrawCommissionPercent,
      withdrawCommissionRate,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load payment configuration" });
  }
});

// GET /payments/nowpayments/minimums — Live NOWPayments normal deposit & payout minimums in user's own currency
router.get("/payments/nowpayments/minimums", async (req, res) => {
  try {
    let userCountry = "";
    if (req.session?.userId) {
      const uRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
      userCountry = normalizeCountryCode(uRes.rows[0]?.country);
    }
    if (!userCountry) {
      userCountry = normalizeCountryCode(String(req.query.country || ""));
    }

    const coin = normalizeNowpaymentsCoin(String(req.query.currency || "usdttrc20"));
    const [{ rates }, depMin, wdMin] = await Promise.all([
      fetchLiveExchangeRates(),
      getNowpaymentsDepositMinimumUsd(coin),
      getNowpaymentsWithdrawMinimumUsd(coin),
    ]);

    const countryInfo = getCurrencyForCountry(userCountry);
    const localRate = getRateSafe(rates, countryInfo.currencyCode);
    const minDepositLocal = roundLocalMinimum(depMin.minDepositUsd * localRate, countryInfo.currencyCode, localRate);
    const minWithdrawLocal = roundLocalMinimum(wdMin.minWithdrawGrossUsd * localRate, countryInfo.currencyCode, localRate);

    res.json({
      currency: coin,
      countryCode: countryInfo.countryCode,
      userCurrency: countryInfo.currencyCode,
      userSymbol: countryInfo.currencySymbol,
      localPerUsd: localRate,
      minDepositUsd: depMin.minDepositUsd,
      minDepositLocal,
      minDepositLocalFormatted: formatCurrencyValue(minDepositLocal, countryInfo.currencySymbol, countryInfo.currencyCode, localRate),
      minDepositCrypto: depMin.minDepositCrypto,
      depositSource: depMin.source,
      minWithdrawNetUsd: wdMin.minWithdrawNetUsd,
      minWithdrawUsd: wdMin.minWithdrawGrossUsd,
      minWithdrawLocal,
      minWithdrawLocalFormatted: formatCurrencyValue(minWithdrawLocal, countryInfo.currencySymbol, countryInfo.currencyCode, localRate),
      minWithdrawCrypto: wdMin.minWithdrawCrypto,
      withdrawSource: wdMin.source,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to fetch NOWPayments minimums" });
  }
});

// GET /payments/paystack/banks — List ALL banks & bank types for the user's OWN Paystack-supported African country ONLY
router.get("/payments/paystack/banks", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
    const userCountryCode = normalizeCountryCode(userRes.rows[0]?.country);
    const requestedCountry = req.query.country ? normalizeCountryCode(String(req.query.country)) : userCountryCode;
    if (requestedCountry !== userCountryCode) {
      res.status(403).json({
        error: `You can only view and link banks for your registered country (${userCountryCode}).`,
      });
      return;
    }

    const config = getPaystackCountryConfig(userCountryCode);
    if (!config) {
      res.status(400).json({
        error: `Paystack bank linking is only available for supported African countries (${Object.keys(PAYSTACK_SUPPORTED_COUNTRIES).join(", ")}).`,
      });
      return;
    }

    const cached = bankListCache.get(userCountryCode);
    if (cached && Date.now() - cached.fetchedAt < BANK_CACHE_TTL_MS && cached.banks.length > 0) {
      res.json({
        countryCode: userCountryCode,
        countryName: config.name,
        currency: config.currency,
        bankTypes: cached.bankTypes,
        banks: cached.banks,
      });
      return;
    }

    const { banks, bankTypes } = await fetchAllPaystackBanksForCountry(config);
    bankListCache.set(userCountryCode, { banks, bankTypes, fetchedAt: Date.now() });

    res.json({
      countryCode: userCountryCode,
      countryName: config.name,
      currency: config.currency,
      bankTypes,
      banks,
    });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || "Unable to fetch bank list from Paystack" });
  }
});

// POST /payments/paystack/resolve-account — Verify account number & retrieve holder name via Paystack (user's own supported country only)
router.post("/payments/paystack/resolve-account", requireAuth, async (req, res) => {
  try {
    const userRes = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
    const countryCode = normalizeCountryCode(userRes.rows[0]?.country);
    const config = getPaystackCountryConfig(countryCode);
    if (!config) {
      res.status(400).json({ error: `Bank verification is only available for Paystack-supported African countries.` });
      return;
    }

    const bankCode = String(req.body?.bankCode || "").trim();
    const accountNumber = String(req.body?.accountNumber || "").replace(/\s+/g, "").trim();
    const bankType = String(req.body?.bankType || config.recipientType).trim().toLowerCase();

    if (!bankCode || !accountNumber) {
      res.status(400).json({ error: "Bank and account number are required." });
      return;
    }
    if (countryCode === "NG" && bankType === "nuban" && !/^\d{10}$/.test(accountNumber)) {
      res.status(400).json({ error: "Nigeria NUBAN bank account numbers must be 10 digits." });
      return;
    }

    if (!config.supportsAccountResolution || bankType === "mobile_money" || bankType === "mobile_money_business") {
      res.json({
        resolutionSupported: false,
        accountNumber,
        bankCode,
        message: "Enter the exact registered account holder name to complete linking.",
      });
      return;
    }

    try {
      const resolved = await paystackRequest<{ account_number: string; account_name: string; bank_id?: number }>(
        `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
      );
      res.json({
        resolutionSupported: true,
        accountNumber: resolved.account_number || accountNumber,
        accountName: resolved.account_name,
        bankCode,
      });
    } catch (resolveErr: any) {
      // If Paystack cannot resolve a specific non-standard institution type, fall back cleanly if non-NG nuban
      res.status(400).json({ error: resolveErr?.message || "Could not verify this bank account number." });
    }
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
    const row = result.rows[0];
    const userCountry = normalizeCountryCode(row?.country);
    const linkedBank = mapLinkedBank(row);
    if (
      !linkedBank ||
      !isPaystackSupportedCountry(userCountry) ||
      (linkedBank.country && normalizeCountryCode(linkedBank.country) !== userCountry)
    ) {
      res.json({ linkedBank: null });
      return;
    }
    res.json({ linkedBank });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load linked bank" });
  }
});

// POST /payments/paystack/link-bank — Verify bank account & create Paystack transfer recipient (strictly user's own supported country)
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

    const countryCode = normalizeCountryCode(user.country);
    const config = getPaystackCountryConfig(countryCode);
    if (!config) {
      res.status(400).json({ error: "Bank linking is only available for Paystack-supported African countries." });
      return;
    }

    const bankCode = String(req.body?.bankCode || "").trim();
    const bankName = String(req.body?.bankName || "").trim();
    const accountNumber = String(req.body?.accountNumber || "").replace(/\s+/g, "").trim();
    const rawAccountName = String(req.body?.accountName || "").trim();
    const allowedRecipientTypes = new Set([
      "nuban",
      "ghipss",
      "mobile_money",
      "mobile_money_business",
      "basa",
      "kepss",
      "bank",
    ]);
    const rawType = String(req.body?.bankType || config.recipientType).trim().toLowerCase();
    const recipientType = allowedRecipientTypes.has(rawType) ? rawType : config.recipientType;

    // Ensure the selected bank actually belongs to the user's supported country
    let cached = bankListCache.get(countryCode);
    if (!cached) {
      try {
        const fetched = await fetchAllPaystackBanksForCountry(config);
        bankListCache.set(countryCode, { ...fetched, fetchedAt: Date.now() });
        cached = bankListCache.get(countryCode);
      } catch {}
    }
    const matchedBank = cached?.banks.find(
      (b) => b.code === bankCode && (b.type === recipientType || !req.body?.bankType),
    );
    if (cached && cached.banks.length > 0 && !matchedBank) {
      res.status(400).json({
        error: `Selected bank does not belong to your registered country (${config.name}).`,
      });
      return;
    }

    if (!bankCode || !bankName || !accountNumber) {
      res.status(400).json({ error: "Bank name, bank code, and account number are required." });
      return;
    }
    if (countryCode === "NG" && recipientType === "nuban" && !/^\d{10}$/.test(accountNumber)) {
      res.status(400).json({ error: "Nigeria NUBAN bank account numbers must be exactly 10 digits." });
      return;
    }

    let verifiedAccountName = rawAccountName;
    if (config.supportsAccountResolution && recipientType !== "mobile_money" && recipientType !== "mobile_money_business") {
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

    const effectiveType = matchedBank?.type || recipientType;
    const recipient = await paystackRequest<{ recipient_code: string; details?: any }>(`/transferrecipient`, {
      method: "POST",
      body: {
        type: effectiveType,
        name: verifiedAccountName,
        account_number: accountNumber,
        bank_code: bankCode,
        currency: matchedBank?.currency || config.currency,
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
        matchedBank?.name || bankName,
        accountNumber,
        verifiedAccountName,
        recipient.recipient_code,
        countryCode,
        matchedBank?.currency || config.currency,
        effectiveType,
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
router.post("/payments/paystack/deposit", requireAdvertiser, async (req, res) => {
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
    const countryCode = normalizeCountryCode(user.country);
    const isSupported = isPaystackSupportedCountry(countryCode);
    const countryConfig = getPaystackCountryConfig(countryCode);
    const {
      countryInfo,
      ngnRate,
      localRate,
      minDepositUsd,
      minDepositLocal,
      appliedDepositCurrency,
    } = await computeCountryMinimums(countryCode, rates);

    const inputCurrency = String(req.body?.inputCurrency || countryInfo.currencyCode)
      .trim()
      .toUpperCase();
    const inputRate = getRateSafe(rates, inputCurrency);

    // User's typed amount IS the exact deposit amount credited to their wallet.
    const usdNet =
      inputCurrency === "USD"
        ? Number(rawAmount.toFixed(6))
        : Number((rawAmount / inputRate).toFixed(6));

    const userLocalAmount =
      inputCurrency === countryInfo.currencyCode
        ? Number(rawAmount.toFixed(2))
        : Number((usdNet * localRate).toFixed(2));

    const belowMin =
      countryInfo.currencyCode === appliedDepositCurrency
        ? userLocalAmount + 0.001 < minDepositLocal
        : userLocalAmount + 0.001 < minDepositLocal && usdNet + 0.005 < minDepositUsd;

    if (belowMin) {
      res.status(400).json({
        error: `Minimum deposit is ${formatCurrencyValue(minDepositLocal, countryInfo.currencySymbol, countryInfo.currencyCode, localRate)} ${countryInfo.currencyCode}.`,
      });
      return;
    }

    const feeSettings = await getFeeSettings();
    let chargeCurrency = isSupported && countryConfig ? countryConfig.currency : "USD";
    let exchangeRate = isSupported && countryConfig ? localRate : 1;
    let depositAmountInChargeCurrency =
      isSupported && countryConfig
        ? userLocalAmount
        : Number(usdNet.toFixed(2));

    let breakdown = calculatePaystackDepositBreakdown({
      depositAmount: depositAmountInChargeCurrency,
      chargeCurrency,
      ngnRate,
      chargeCurrencyRate: exchangeRate,
      depositFeeEnabled: feeSettings.depositFeeEnabled,
      depositFeePercent: feeSettings.depositFeePercent,
    });

    let chargeAmount = breakdown.totalToPay;
    let usdFee =
      chargeCurrency === "USD"
        ? roundMoney(breakdown.platformFee)
        : roundMoney(breakdown.platformFee / exchangeRate);
    let usdGross =
      chargeCurrency === "USD"
        ? roundMoney(chargeAmount)
        : roundMoney(chargeAmount / exchangeRate);

    const channels = isSupported && countryConfig ? countryConfig.channels : ["card"];
    const channelMode = isSupported ? "standard" : "card_only";
    const reference = `TN_DEP_${user.id}_${Date.now()}_${randomBytes(3).toString("hex").toUpperCase()}`;
    const callbackUrl = `${getAppBaseUrl(req)}/deposit?gateway=paystack`;

    const initializeWithCurrency = async (
      curr: string,
      amt: number,
      metaBreakdown: typeof breakdown,
      customChannels?: string[] | null,
    ) => {
      const bodyPayload: Record<string, any> = {
        email: user.email,
        amount: Math.round(amt * 100),
        currency: curr,
        reference,
        callback_url: callbackUrl,
        metadata: {
          userId: user.id,
          purpose: "advertising_wallet_deposit",
          countryCode,
          channelMode,
          displayCurrency: countryInfo.currencyCode,
          depositAmount: userLocalAmount,
          paystackFee: metaBreakdown.paystackFee,
          platformFee: metaBreakdown.platformFee,
          totalToPay: metaBreakdown.totalToPay,
          usdGross,
          usdFee,
          usdNet,
        },
      };
      if (customChannels && customChannels.length > 0) {
        bodyPayload.channels = customChannels;
      }
      return paystackRequest<{ authorization_url: string; access_code: string; reference: string }>(
        `/transaction/initialize`,
        {
          method: "POST",
          body: bodyPayload,
        },
      );
    };

    let initData: { authorization_url: string; access_code: string; reference: string };
    try {
      initData = await initializeWithCurrency(chargeCurrency, chargeAmount, breakdown, channels);
    } catch (initErr: any) {
      const errMsg = String(initErr?.message || "");
      if (isSupported && /channel/i.test(errMsg)) {
        initData = await initializeWithCurrency(chargeCurrency, chargeAmount, breakdown, null);
      } else if (chargeCurrency === "USD" && /currency|not supported/i.test(errMsg)) {
        chargeCurrency = "NGN";
        exchangeRate = ngnRate;
        const ngnDeposit = Math.max(100, Number((usdNet * ngnRate).toFixed(2)));
        breakdown = calculatePaystackDepositBreakdown({
          depositAmount: ngnDeposit,
          chargeCurrency: "NGN",
          ngnRate,
          chargeCurrencyRate: ngnRate,
          depositFeeEnabled: feeSettings.depositFeeEnabled,
          depositFeePercent: feeSettings.depositFeePercent,
        });
        chargeAmount = breakdown.totalToPay;
        usdFee = roundMoney(breakdown.platformFee / ngnRate);
        usdGross = roundMoney(chargeAmount / ngnRate);
        initData = await initializeWithCurrency("NGN", chargeAmount, breakdown, channels);
      } else {
        throw initErr;
      }
    }

    await pool.query(
      `INSERT INTO paystack_transactions
         (user_id, type, reference, channel_mode, country_code, currency, local_amount, deposit_local, paystack_fee_local, platform_fee_local, usd_gross, usd_fee, usd_net, exchange_rate, status)
       VALUES ($1, 'deposit', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'pending')`,
      [
        user.id,
        reference,
        channelMode,
        countryCode,
        chargeCurrency,
        chargeAmount,
        breakdown.depositAmount,
        breakdown.paystackFee,
        breakdown.platformFee,
        usdGross,
        usdFee,
        usdNet,
        exchangeRate,
      ],
    );

    res.json({
      authorizationUrl: initData.authorization_url,
      accessCode: initData.access_code,
      reference: initData.reference || reference,
      currency: chargeCurrency,
      localAmount: chargeAmount,
      depositAmount: breakdown.depositAmount,
      paystackFee: breakdown.paystackFee,
      platformFee: breakdown.platformFee,
      platformFeePercent: breakdown.platformFeePercent,
      totalFee: breakdown.totalFee,
      totalToPay: breakdown.totalToPay,
      displayCurrency: countryInfo.currencyCode,
      displaySymbol: countryInfo.currencySymbol,
      displayAmount: userLocalAmount,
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

    const { rates } = await fetchLiveExchangeRates();
    const countryInfo = getCurrencyForCountry(ptx.country_code);
    const localRate = getRateSafe(rates, countryInfo.currencyCode);
    const usdNet = Number(ptx.usd_net || 0);
    const displayNet =
      ptx.deposit_local !== null && ptx.deposit_local !== undefined && ptx.currency === countryInfo.currencyCode
        ? Number(ptx.deposit_local)
        : Number((usdNet * localRate).toFixed(2));

    if (ptx.status === "success" || ptx.status === "approved") {
      res.json({
        success: true,
        alreadySettled: true,
        usdNet,
        usdGross: Number(ptx.usd_gross),
        displayCurrency: countryInfo.currencyCode,
        displaySymbol: countryInfo.currencySymbol,
        displayNet,
        displayNetFormatted: formatCurrencyValue(displayNet, countryInfo.currencySymbol, countryInfo.currencyCode, localRate),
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
      displayCurrency: countryInfo.currencyCode,
      displaySymbol: countryInfo.currencySymbol,
      displayNet,
      displayNetFormatted: formatCurrencyValue(displayNet, countryInfo.currencySymbol, countryInfo.currencyCode, localRate),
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

    if (
      user.paystack_bank_country &&
      normalizeCountryCode(user.paystack_bank_country) !== countryCode
    ) {
      res.status(400).json({
        error: `Your linked bank belongs to ${user.paystack_bank_country}, which does not match your current country (${config.name}). Please re-link a ${config.name} bank account.`,
      });
      return;
    }

    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      res.status(400).json({ error: "Please enter a valid withdrawal amount." });
      return;
    }

    const { rates } = await fetchLiveExchangeRates();
    const {
      countryInfo,
      minWithdrawUsd,
      minWithdrawLocal,
      appliedWithdrawCurrency,
    } = await computeCountryMinimums(countryCode, rates);

    const payoutCurrency = user.paystack_bank_currency || config.currency || countryInfo.currencyCode;
    const payoutRate = getRateSafe(rates, payoutCurrency);
    const inputCurrency = String(req.body?.inputCurrency || payoutCurrency).trim().toUpperCase();
    const inputRate = getRateSafe(rates, inputCurrency);

    let usdGross =
      inputCurrency === "USD" ? roundMoney(rawAmount) : roundMoney(rawAmount / inputRate);
    let localGross =
      inputCurrency === payoutCurrency
        ? Number(rawAmount.toFixed(2))
        : Number((usdGross * payoutRate).toFixed(2));

    const belowMin =
      payoutCurrency === appliedWithdrawCurrency
        ? localGross + 0.001 < minWithdrawLocal
        : localGross + 0.001 < minWithdrawLocal && usdGross + 0.005 < minWithdrawUsd;

    if (belowMin) {
      res.status(400).json({
        error: `Minimum withdrawal is ${formatCurrencyValue(minWithdrawLocal, countryInfo.currencySymbol, payoutCurrency, payoutRate)} ${payoutCurrency}.`,
      });
      return;
    }

    const feeSettings = await getFeeSettings();
    const effectiveCommissionRate = feeSettings.withdrawCommissionEnabled
      ? feeSettings.withdrawCommissionPercent / 100
      : 0;
    const effectiveCommissionPercent = feeSettings.withdrawCommissionEnabled
      ? feeSettings.withdrawCommissionPercent
      : 0;

    let localFee = effectiveCommissionRate > 0 ? Number((localGross * effectiveCommissionRate).toFixed(2)) : 0;
    let localNet = Number((localGross - localFee).toFixed(2));
    let usdFee = roundMoney(localFee / payoutRate);
    let usdNet = roundMoney(localNet / payoutRate);
    let minorUnits = Math.round(localNet * 100);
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
      if (usdGross > currentBal) {
        if (usdGross - currentBal <= 0.02 && currentBal > 0) {
          usdGross = roundMoney(currentBal);
          localGross = Number((usdGross * payoutRate).toFixed(2));
          localFee = effectiveCommissionRate > 0 ? Number((localGross * effectiveCommissionRate).toFixed(2)) : 0;
          localNet = Number((localGross - localFee).toFixed(2));
          usdFee = roundMoney(localFee / payoutRate);
          usdNet = roundMoney(localNet / payoutRate);
          minorUnits = Math.round(localNet * 100);
        } else {
          await client.query("ROLLBACK");
          res.status(400).json({ error: "Insufficient Earning Wallet balance." });
          return;
        }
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
          payoutRate,
        ],
      );

      const formattedNet = formatCurrencyValue(localNet, countryInfo.currencySymbol, payoutCurrency, payoutRate);
      const formattedFee = formatCurrencyValue(localFee, countryInfo.currencySymbol, payoutCurrency, payoutRate);
      const txNotes =
        effectiveCommissionPercent > 0
          ? `Paystack Payout (${formattedNet} ${payoutCurrency}): ${formattedNet} net after ${effectiveCommissionPercent}% commission (${formattedFee} fee). [COMMISSION_RATE:${effectiveCommissionPercent}%][ADMIN_FEE:${usdFee.toFixed(2)}][COMMISSION_APPLIED]`
          : `Paystack Payout (${formattedNet} ${payoutCurrency}): ${formattedNet} net (0% commission). [COMMISSION_RATE:0%][ADMIN_FEE:0.00][COMMISSION_APPLIED]`;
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

      if (usdFee > 0) {
        const runSafe = async (q: string, p: any[]) => {
          await client.query("SAVEPOINT ptx_wd_adm_sp");
          try {
            await client.query(q, p);
            await client.query("RELEASE SAVEPOINT ptx_wd_adm_sp");
          } catch {
            await client.query("ROLLBACK TO SAVEPOINT ptx_wd_adm_sp");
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
        await runSafe(`UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true AND id != $2`, [usdFee, user.id]);
        await runSafe(
          `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, 'withdrawal', $2::numeric, $3::numeric, $4::numeric)`,
          [user.id, usdGross, usdFee, usdNet],
        );
        await runSafe(
          `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1::numeric, $2::text)`,
          [usdFee, `Paystack withdrawal commission (${effectiveCommissionPercent}%) — ref ${reference}`],
        );
      }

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
          `UPDATE paystack_transactions SET transfer_code = $1::text, gateway_response = $2::jsonb, updated_at = now() WHERE reference = $3::text`,
          [transfer?.transfer_code || null, JSON.stringify(transfer), reference],
        );
      }

      const formattedNet = formatCurrencyValue(localNet, countryInfo.currencySymbol, payoutCurrency, payoutRate);
      res.status(201).json({
        success: true,
        reference,
        transferCode: transfer?.transfer_code || null,
        status: transferStatus === "success" ? "approved" : "pending",
        currency: payoutCurrency,
        currencySymbol: countryInfo.currencySymbol,
        localNet,
        netLocal: localNet,
        adminFeeLocal: localFee,
        commissionEnabled: feeSettings.withdrawCommissionEnabled,
        commissionPercent: effectiveCommissionPercent,
        usdGross,
        usdFee,
        usdNet,
        message:
          transferStatus === "success"
            ? `Payout of ${formattedNet} ${payoutCurrency} sent to ${user.paystack_bank_name} (${user.paystack_account_number}).`
            : `Paystack transfer initiated (${formattedNet} ${payoutCurrency}) to ${user.paystack_bank_name}.`,
      });
    } catch (paystackErr: any) {
      try {
        await refundPaystackWithdrawal(reference, "failed", { error: paystackErr?.message });
      } catch (refundErr) {
        console.error("[Paystack Withdraw Refund Error]:", refundErr);
      }
      res.status(400).json({
        error: paystackErr?.message || "Paystack transfer could not be completed. Your wallet balance has been refunded.",
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to process Paystack payout" });
  }
});

export default router;
