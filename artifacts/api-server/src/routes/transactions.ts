import { sendDepositNotificationWhatsApp, sendWithdrawalNotificationWhatsApp } from "../lib/whisper360";
import { Router } from "express";
import { db, pool, transactionsTable, usersTable, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";

const router = Router();
const MIN_WITHDRAWAL_USD = 5;
const DEPOSIT_COMMISSION_RATE = 0.03; // 3% deposit fee (e.g. $0.15 on $5.00)
const WITHDRAW_COMMISSION_RATE = 0.30; // 30% commission on every withdrawal to admin balance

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

// POST /transactions/withdraw
router.post("/transactions/withdraw", requireAuth, async (req, res) => {
  const { amount, bankName, accountNumber, accountName } = req.body;
  if (!amount || !bankName || !accountNumber || !accountName) {
    res.status(400).json({ error: "All withdrawal fields are required" });
    return;
  }

  const withdrawAmountUsd = parseFloat(amount);
  if (!Number.isFinite(withdrawAmountUsd) || withdrawAmountUsd < MIN_WITHDRAWAL_USD) {
    res.status(400).json({ error: "Minimum withdrawal amount is $" + MIN_WITHDRAWAL_USD.toFixed(2) + " USD." });
    return;
  }

  const commission = Number((withdrawAmountUsd * WITHDRAW_COMMISSION_RATE).toFixed(2));
  const netPayout = Number((withdrawAmountUsd - commission).toFixed(2));
  const userId = req.session.userId!;

  const client = await pool.connect();
  let t: any;
  try {
    await client.query("BEGIN");
    const userRes = await client.query(`SELECT id, balance, first_name, last_name FROM users WHERE id = $1 FOR UPDATE`, [userId]);
    if (!userRes.rows[0]) {
      await client.query("ROLLBACK");
      res.status(401).json({ error: "User not found" });
      return;
    }
    const registeredName = `${userRes.rows[0].first_name || ""} ${userRes.rows[0].last_name || ""}`.trim();
    if (registeredName) {
      const normAcct = String(accountName).trim().toLowerCase().replace(/\s+/g, " ");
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

    // Deduct withdrawal amount from user balance
    await client.query(`UPDATE users SET balance = balance - $1 WHERE id = $2`, [withdrawAmountUsd, userId]);

    const notes = `User payout: $${netPayout.toFixed(2)} after 30% administrator commission ($${commission.toFixed(2)} fee). [COMMISSION_APPLIED]`;
    const txRes = await client.query(
      `INSERT INTO transactions (user_id, type, amount, bank_name, account_number, account_name, notes, status)
       VALUES ($1, 'withdrawal', $2, $3, $4, $5, $6, 'pending')
       RETURNING *`,
      [userId, withdrawAmountUsd.toFixed(2), bankName, accountNumber, accountName, notes],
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
        bankName,
        accountNumber,
        status: "requested",
        netAmount: netPayout,
        currencySymbol: "$",
        countryHint: userRow[0].country || "US",
      }).catch(err => console.error("[Whisper360] Withdrawal WhatsApp error:", err));
    }
  } catch (err) {
    console.error("[Whisper360] Could not trigger withdrawal notification:", err);
  }

  res.status(201).json({
    id: t.id,
    type: t.type,
    amount: parseFloat(t.amount),
    netAmount: netPayout,
    commission,
    status: t.status,
    transactionId: null,
    bankName: t.bank_name,
    accountNumber: t.account_number,
    accountName: t.account_name,
    notes: t.notes,
    createdAt: new Date(t.created_at).toISOString(),
  });
});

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

// GET /settings/deposit-account
router.get("/settings/deposit-account", async (_req, res) => {
  const defaultNgBank = {
    type: "bank",
    bankName: "Sterling",
    accountNumber: "5294935765",
    routingNumber: "",
    accountName: "MFY/korapay-SPO-CHECKOUT",
  };
  const row = await db.select().from(settingsTable).limit(1);
  if (row.length === 0) {
    res.json({ accounts: { NG: defaultNgBank } });
    return;
  }
  const d = row[0] as any;
  if (d.accounts) {
    res.json({ accounts: { ...d.accounts, NG: d.accounts.NG || defaultNgBank } });
    return;
  }
  if (d.US || d.NG || Object.keys(d).some(k => k.length === 2 || k === "DEFAULT")) {
    res.json({ accounts: { ...d, NG: d.NG || defaultNgBank } });
    return;
  }
  const accounts: Record<string, any> = { NG: defaultNgBank };
  if (d.bankName && d.accountNumber) {
    accounts["NG"] = { type: "bank", bankName: d.bankName, accountNumber: d.accountNumber, routingNumber: d.routingNumber, accountName: d.accountName };
  }
  res.json({ accounts });
});

export default router;