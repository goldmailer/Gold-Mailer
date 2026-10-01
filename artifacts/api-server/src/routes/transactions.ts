import { sendDepositNotificationWhatsApp, sendWithdrawalNotificationWhatsApp } from "../lib/whisper360";
import { Router } from "express";
import { db, pool, transactionsTable, usersTable, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";

const router = Router();
const MIN_WITHDRAWAL_USD = 5;
const DEPOSIT_COMMISSION_RATE = 0.03; // 3% deposit fee (e.g. $0.15 on $5.00)
const WITHDRAW_COMMISSION_RATE = 0.30; // 30% commission on every withdrawal to admin balance

// Shared runtime fallback store for manual payment settings
export const runtimeManualPaymentSettings = {
  bank_name: process.env.MANUAL_NG_BANK_NAME || "Sterling",
  account_number: process.env.MANUAL_NG_ACCOUNT_NUMBER || "5294935765",
  account_name: process.env.MANUAL_NG_ACCOUNT_NAME || "MFY/korapay-SPO-CHECKOUT",
  updated_at: new Date().toISOString(),
};

// POST /transactions/deposit
router.post("/transactions/deposit", requireAuth, async (req, res) => {
  const { amount, transactionId: rawTxId, txId, proofImage } = req.body;
  const transactionId = rawTxId || txId;
  if (!amount || !transactionId) {
    res.status(400).json({ error: "Amount and transaction ID are required" });
    return;
  }

  const depositAmountUsd = parseFloat(amount);
  if (!Number.isFinite(depositAmountUsd) || depositAmountUsd <= 0) {
    res.status(400).json({ error: "Valid deposit amount is required" });
    return;
  }

  const commission = Number((depositAmountUsd * DEPOSIT_COMMISSION_RATE).toFixed(2));
  const netCredit = Number((depositAmountUsd - commission).toFixed(2));

  const inserted = await db.insert(transactionsTable).values({
    userId: req.session.userId!,
    type: "deposit",
    amount: depositAmountUsd.toFixed(2),
    transactionId,
    notes: `Pending approval: ${depositAmountUsd.toFixed(2)} deposit with ${commission.toFixed(2)} deposit fee (total: ${(depositAmountUsd + commission).toFixed(2)}). Net credited: ${depositAmountUsd.toFixed(2)}.${proofImage && typeof proofImage === "string" ? " [PROOF_IMAGE:" + proofImage + "]" : ""}`,
    status: "pending",
  }).returning();

  const t = inserted[0];

  // Dispatch WhatsApp notification to user via Whisper360
  try {
    const userRow = await db.select({ phone: usersTable.phone, firstName: usersTable.firstName, country: usersTable.country }).from(usersTable).where(eq(usersTable.id, req.session.userId!)).limit(1);
    if (userRow[0]?.phone) {
      sendDepositNotificationWhatsApp(userRow[0].phone, {
        firstName: userRow[0].firstName || undefined,
        amount: depositAmountUsd,
        txId: String(transactionId),
        status: "submitted",
        currencySymbol: "$",
        netAmount: netCredit,
        countryHint: userRow[0].country || "NG",
      }).catch(err => console.error("[Whisper360] Deposit WhatsApp error:", err));
    }
  } catch (err) {
    console.error("[Whisper360] Could not trigger deposit notification:", err);
  }

  res.status(201).json({
    id: t.id,
    type: t.type,
    amount: parseFloat(t.amount),
    netAmount: netCredit,
    commission,
    status: t.status,
    transactionId: t.transactionId,
    bankName: null,
    accountNumber: null,
    accountName: null,
    notes: t.notes,
    createdAt: t.createdAt.toISOString(),
  });
});

// POST /transactions/withdraw & POST /withdraw/manual (Nigeria Manual Bank Withdrawal)
const handleManualWithdraw = async (req: any, res: any) => {
  const { amount, bankName, bank_name, accountNumber, account_number, accountName, account_name } = req.body;
  const resolvedBank = bankName || bank_name;
  const resolvedAcctNum = accountNumber || account_number;
  const resolvedAcctName = accountName || account_name;

  if (!amount || !resolvedBank || !resolvedAcctNum || !resolvedAcctName) {
    res.status(400).json({ error: "All withdrawal fields are required" });
    return;
  }

  const withdrawAmountUsd = parseFloat(amount);
  if (!Number.isFinite(withdrawAmountUsd) || withdrawAmountUsd < MIN_WITHDRAWAL_USD) {
    res.status(400).json({ error: "Minimum withdrawal for manual bank is $" + MIN_WITHDRAWAL_USD.toFixed(2) + " USD." });
    return;
  }

  const commission = Number((withdrawAmountUsd * WITHDRAW_COMMISSION_RATE).toFixed(2));
  const netPayout = Number((withdrawAmountUsd - commission).toFixed(2));
  const userId = req.session.userId!;

  const client = await pool.connect();
  let t: any;
  try {
    await client.query("BEGIN");

    // Security check: User can have only 1 pending manual withdrawal at a time
    const pendingManual = await client.query(
      `SELECT id FROM manual_withdrawals WHERE user_id = $1 AND status = 'pending' LIMIT 1`,
      [userId]
    ).catch(() => ({ rows: [] }));
    const pendingTx = await client.query(
      `SELECT id FROM transactions WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending' LIMIT 1`,
      [userId]
    ).catch(() => ({ rows: [] }));

    if (pendingManual.rows.length > 0 || pendingTx.rows.length > 0) {
      await client.query("ROLLBACK");
      res.status(409).json({
        error: "You already have a pending manual withdrawal. Only 1 pending manual withdrawal is allowed at a time.",
      });
      return;
    }

    const userRes = await client.query(`SELECT id, balance, first_name, last_name FROM users WHERE id = $1 FOR UPDATE`, [userId]);
    if (!userRes.rows[0]) {
      await client.query("ROLLBACK");
      res.status(401).json({ error: "User not found" });
      return;
    }
    const registeredName = `${userRes.rows[0].first_name || ""} ${userRes.rows[0].last_name || ""}`.trim();
    if (registeredName) {
      const normAcct = String(resolvedAcctName).trim().toLowerCase().replace(/\s+/g, " ");
      const normReg = registeredName.toLowerCase().replace(/\s+/g, " ");
      const regWords = normReg.split(" ").filter(Boolean);
      const acctWords = normAcct.split(" ").filter(Boolean);
      const matches = regWords.some(w => acctWords.some(a => a.includes(w) || w.includes(a)));
      if (!matches) {
        await client.query("ROLLBACK");
        res.status(400).json({
          error: `Bank account name must match your registered profile name (${registeredName}). Name mismatch is not allowed.`
        });
        return;
      }
    }

    const balanceUsd = parseFloat(userRes.rows[0].balance);
    if (balanceUsd < withdrawAmountUsd) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Insufficient balance" });
      return;
    }

    // Deduct withdrawal amount from user balance immediately
    await client.query(`UPDATE users SET balance = balance - $1 WHERE id = $2`, [withdrawAmountUsd, userId]);

    // Insert into manual_withdrawals
    await client.query(
      `INSERT INTO manual_withdrawals (user_id, bank_name, account_number, account_name, amount, status, created_at)
       VALUES ($1, $2, $3, $4, $5, 'pending', now())`,
      [userId, resolvedBank, resolvedAcctNum, resolvedAcctName, withdrawAmountUsd.toFixed(2)]
    ).catch(() => {});

    const notes = `User payout: $${netPayout.toFixed(2)} after 30% administrator commission ($${commission.toFixed(2)} fee). [COMMISSION_APPLIED]`;
    const txRes = await client.query(
      `INSERT INTO transactions (user_id, type, amount, bank_name, account_number, account_name, notes, status)
       VALUES ($1, 'withdrawal', $2, $3, $4, $5, $6, 'pending')
       RETURNING *`,
      [userId, withdrawAmountUsd.toFixed(2), resolvedBank, resolvedAcctNum, resolvedAcctName, notes],
    );
    t = txRes.rows[0];

    // Credit 30% administrator commission to admin balance
    await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [commission]);
    await client.query(`UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`, [commission, userId]);
    await client.query(
      `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, 'withdrawal', $2, $3, $4)`,
      [userId, withdrawAmountUsd, commission, netPayout],
    );
    await client.query(
      `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1, $2)`,
      [commission, `Administrator commission (30% withdrawal fee) from withdrawal #${t.id}`],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  // Dispatch WhatsApp notification for withdrawal
  try {
    const userRow = await db.select({ phone: usersTable.phone, firstName: usersTable.firstName, country: usersTable.country }).from(usersTable).where(eq(usersTable.id, req.session.userId!)).limit(1);
    if (userRow[0]?.phone) {
      sendWithdrawalNotificationWhatsApp(userRow[0].phone, {
        firstName: userRow[0].firstName || undefined,
        amount: withdrawAmountUsd,
        bankName: resolvedBank,
        accountNumber: resolvedAcctNum,
        status: "requested",
        netAmount: netPayout,
        currencySymbol: "$",
        countryHint: userRow[0].country || "NG",
      }).catch(err => console.error("[Whisper360] Withdrawal WhatsApp error:", err));
    }
  } catch (err) {
    console.error("[Whisper360] Could not trigger withdrawal notification:", err);
  }

  res.status(201).json({
    id: t.id,
    type: t.type || "withdrawal",
    amount: parseFloat(t.amount || String(withdrawAmountUsd)),
    netAmount: netPayout,
    commission,
    status: t.status || "pending",
    transactionId: null,
    bankName: t.bank_name || resolvedBank,
    accountNumber: t.account_number || resolvedAcctNum,
    accountName: t.account_name || resolvedAcctName,
    notes: t.notes,
    message: "Request received. You will be credited within 24 hours. Contact support if delay.",
    createdAt: t.created_at ? new Date(t.created_at).toISOString() : new Date().toISOString(),
  });
};

router.post("/transactions/withdraw", requireAuth, handleManualWithdraw);
router.post("/withdraw/manual", requireAuth, handleManualWithdraw);

// GET /transactions
router.get("/transactions", requireAuth, async (req, res) => {
  const txs = await db.select().from(transactionsTable).where(eq(transactionsTable.userId, req.session.userId!));
  res.json(txs.map(t => ({
    id: t.id,
    type: t.type,
    amount: parseFloat(t.amount),
    status: t.status,
    transactionId: t.transactionId,
    bankName: t.bankName,
    accountNumber: t.accountNumber,
    accountName: t.accountName,
    notes: t.notes,
    createdAt: t.createdAt.toISOString(),
  })));
});

// Helper to resolve current manual bank account from DB -> settings -> env -> runtime fallback
export async function getActiveManualBankSettings() {
  try {
    const manualRes = await pool.query(`SELECT * FROM manual_payment_settings ORDER BY id ASC LIMIT 1`);
    if (manualRes.rows && manualRes.rows[0] && manualRes.rows[0].bank_name) {
      return {
        bank_name: manualRes.rows[0].bank_name,
        account_number: manualRes.rows[0].account_number,
        account_name: manualRes.rows[0].account_name,
        bankName: manualRes.rows[0].bank_name,
        accountNumber: manualRes.rows[0].account_number,
        accountName: manualRes.rows[0].account_name,
        updated_at: manualRes.rows[0].updated_at || new Date().toISOString(),
      };
    }
  } catch {}

  try {
    const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "deposit_account")).limit(1);
    if (existing.length > 0) {
      const parsed = JSON.parse(existing[0].value);
      const ng = parsed?.NG || parsed;
      if (ng?.bankName && ng?.accountNumber) {
        return {
          bank_name: ng.bankName,
          account_number: ng.accountNumber,
          account_name: ng.accountName || runtimeManualPaymentSettings.account_name,
          bankName: ng.bankName,
          accountNumber: ng.accountNumber,
          accountName: ng.accountName || runtimeManualPaymentSettings.account_name,
          updated_at: existing[0].updatedAt?.toISOString() || new Date().toISOString(),
        };
      }
    }
  } catch {}

  return {
    bank_name: process.env.MANUAL_NG_BANK_NAME || runtimeManualPaymentSettings.bank_name,
    account_number: process.env.MANUAL_NG_ACCOUNT_NUMBER || runtimeManualPaymentSettings.account_number,
    account_name: process.env.MANUAL_NG_ACCOUNT_NAME || runtimeManualPaymentSettings.account_name,
    bankName: process.env.MANUAL_NG_BANK_NAME || runtimeManualPaymentSettings.bank_name,
    accountNumber: process.env.MANUAL_NG_ACCOUNT_NUMBER || runtimeManualPaymentSettings.account_number,
    accountName: process.env.MANUAL_NG_ACCOUNT_NAME || runtimeManualPaymentSettings.account_name,
    updated_at: runtimeManualPaymentSettings.updated_at,
  };
}

// GET /payments/manual/settings — public/authenticated endpoint for Deposit page
router.get("/payments/manual/settings", async (_req, res) => {
  const settings = await getActiveManualBankSettings();
  res.json(settings);
});

// GET /settings/deposit-account
router.get("/settings/deposit-account", async (_req, res) => {
  const activeNg = await getActiveManualBankSettings();
  const defaultNgBank = {
    type: "bank",
    bankName: activeNg.bank_name,
    accountNumber: activeNg.account_number,
    routingNumber: "",
    accountName: activeNg.account_name,
  };
  const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "deposit_account")).limit(1);
  if (row.length === 0) {
    res.json({ accounts: { NG: defaultNgBank } });
    return;
  }
  try {
    const d = JSON.parse(row[0].value);
    res.json({ accounts: { ...d, NG: defaultNgBank } });
  } catch {
    res.json({ accounts: { NG: defaultNgBank } });
  }
});

export default router;
