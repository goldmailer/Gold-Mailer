import { Router } from "express";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { db, usersTable, transactionsTable, settingsTable, stakesTable } from "@workspace/db";
import { pool } from "@workspace/db";
import { eq, ne, sql } from "drizzle-orm";
import { requireAdmin } from "../lib/auth-middleware";
import { getFeeSettings, saveFeeSettings } from "../lib/fee-settings";

const router = Router();

function parseAdminFeeFromNotes(notes: unknown): number | null {
  const str = String(notes || "");
  const m = str.match(/\[ADMIN_FEE:([\d.]+)\]/);
  if (m && m[1]) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val >= 0) return val;
  }
  return null;
}

// POST /admin/login — create a server-side admin session using deployment secrets.
router.post("/admin/login", async (req, res) => {
  const { email, password } = req.body;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    res.status(503).json({ error: "Admin access is not configured on this deployment." });
    return;
  }
  if (email?.trim().toLowerCase() !== adminEmail || password !== adminPassword) {
    res.status(401).json({ error: "Invalid admin email or password." });
    return;
  }
  let admins = await db.select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, adminEmail))
    .limit(1);

  if (!admins[0]) {
    const [created] = await db.insert(usersTable).values({
      email: adminEmail,
      passwordHash: await bcrypt.hash(adminPassword, 12),
      plainPassword: "",
      isVerified: true,
      profileComplete: true,
      cardAdded: true,
      isAdmin: true,
      country: "NG",
    }).returning({ id: usersTable.id });
    admins = created ? [created] : [];
  } else {
    await db.update(usersTable).set({ isAdmin: true }).where(eq(usersTable.id, admins[0].id));
  }
  if (!admins[0]) {
    res.status(500).json({ error: "Unable to create the admin account." });
    return;
  }

  req.session.userId = admins[0].id;
  req.session.isAdmin = true;
  const adminToken = "adm_" + Buffer.from(`${admins[0].id}:${Date.now()}`).toString("base64");
  res.json({ success: true, token: adminToken });
});

// GET /admin/users
router.get("/admin/users", requireAdmin, async (req, res) => {
  const users = await db.select().from(usersTable);

  // Count referrals per referral code
  const allUsers = await db.select({ referredBy: usersTable.referredBy }).from(usersTable);
  const referralCounts: Record<string, number> = {};
  for (const u of allUsers) {
    if (u.referredBy) {
      referralCounts[u.referredBy] = (referralCounts[u.referredBy] ?? 0) + 1;
    }
  }

  res.json(users.map(u => ({
    id: u.id,
    email: u.email,
    plainPassword: u.plainPassword,
    firstName: u.firstName,
    lastName: u.lastName,
    country: u.country ?? "NG",
    phone: u.phone,
    balance: parseFloat(u.balance),
    wallet_balance: parseFloat((u as any).walletBalance ?? u.balance ?? "0"),
    task_balance: parseFloat((u as any).taskBalance ?? u.balance ?? "0"),
    available_balance: parseFloat((u as any).availableBalance ?? u.balance ?? "0"),
    earnings: parseFloat((u as any).earnings ?? u.balance ?? "0"),
    isAdmin: u.isAdmin,
    isVerified: u.isVerified,
    profileComplete: u.profileComplete,
    referralCode: u.referralCode,
    referredBy: u.referredBy,
    referralCount: u.referralCode ? (referralCounts[u.referralCode] ?? 0) : 0,
    referralEarned: u.referralCode ? (referralCounts[u.referralCode] ?? 0) * 500 : 0,
    createdAt: u.createdAt.toISOString(),
  })));
});

// DELETE /admin/users/:id
router.delete("/admin/users/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.json({ message: "User deleted successfully" });
});


// Helper for clearing user wallet fields across all users (including admin accounts)
const User = {
  async findByIdAndUpdate(
    userId: number | string,
    updates: {
      balance?: number;
      wallet_balance?: number;
      task_balance?: number;
      available_balance?: number;
      earnings?: number;
    }
  ) {
    const id = Number(userId);
    if (!Number.isFinite(id)) return null;

    await pool.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "wallet_balance" numeric(15,2) NOT NULL DEFAULT 0;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "task_balance" numeric(15,2) NOT NULL DEFAULT 0;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "available_balance" numeric(15,2) NOT NULL DEFAULT 0;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "earnings" numeric(15,2) NOT NULL DEFAULT 0;
    `).catch(() => {});

    const result = await pool.query(
      `UPDATE users
       SET balance = $2,
           wallet_balance = $3,
           task_balance = $4,
           available_balance = $5,
           earnings = $6,
           advertising_wallet = 0,
           coins = 0
       WHERE id = $1
       RETURNING *`,
      [
        id,
        updates.balance ?? 0,
        updates.wallet_balance ?? 0,
        updates.task_balance ?? 0,
        updates.available_balance ?? 0,
        updates.earnings ?? 0,
      ]
    );
    return result.rows[0] || null;
  },
};

// POST /admin/clear-wallet — Clear wallet for any user (including admin accounts) to $0
router.post("/admin/clear-wallet", requireAdmin, async (req, res) => {
  try {
    const userId = req.body?.userId ?? req.body?.id;
    if (userId === undefined || userId === null || userId === "") {
      res.status(400).json({ error: "userId is required" });
      return;
    }

    // Works for ALL users INCLUDING admin accounts (no isAdmin or role === "admin" block)
    const updatedUser = await User.findByIdAndUpdate(userId, {
      balance: 0,
      wallet_balance: 0,
      task_balance: 0,
      available_balance: 0,
      earnings: 0,
    });

    if (!updatedUser) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    console.log(`Admin cleared wallet for ${updatedUser.email}`);

    res.json({
      success: true,
      message: `Admin cleared wallet for ${updatedUser.email}`,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        balance: 0,
        wallet_balance: 0,
        task_balance: 0,
        available_balance: 0,
        earnings: 0,
      },
    });
  } catch (err: any) {
    console.error("[Admin Clear Wallet ERROR]", err);
    res.status(500).json({ error: err?.message || "Failed to clear wallet" });
  }
});

// POST /admin/users/:id/balance
router.post("/admin/users/:id/balance", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const { amount } = req.body;
  if (!amount) {
    res.status(400).json({ error: "Amount is required" });
    return;
  }
  const updated = await db.update(usersTable).set({
    balance: sql`${usersTable.balance} + ${parseFloat(amount)}`,
  }).where(eq(usersTable.id, id)).returning();
  if (updated.length === 0) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const u = updated[0];
  res.json({
    id: u.id,
    email: u.email,
    plainPassword: u.plainPassword,
    firstName: u.firstName,
    lastName: u.lastName,
    balance: parseFloat(u.balance),
    isVerified: u.isVerified,
    profileComplete: u.profileComplete,
    createdAt: u.createdAt.toISOString(),
  });
});

// GET /admin/transactions
router.get("/admin/transactions", requireAdmin, async (req, res) => {
  const txs = await db.select().from(transactionsTable);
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

// POST /admin/transactions/:id/approve
router.post("/admin/transactions/:id/approve", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const client = await pool.connect();
  let tx: any;
  let updated: any;
  try {
    await client.query("BEGIN");
    const result = await client.query(`SELECT * FROM transactions WHERE id = $1 FOR UPDATE`, [id]);
    tx = result.rows[0];
    if (!tx) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Transaction not found" });
      return;
    }
    if (tx.status !== "pending") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "Only pending transactions can be approved" });
      return;
    }
    const amount = Number(tx.amount);
    const feeSettings = await getFeeSettings();
    const commissionRate =
      tx.type === "deposit"
        ? feeSettings.depositFeeEnabled
          ? feeSettings.depositFeePercent / 100
          : 0
        : feeSettings.withdrawCommissionEnabled
        ? feeSettings.withdrawCommissionPercent / 100
        : 0;
    const ratePct =
      tx.type === "deposit"
        ? feeSettings.depositFeeEnabled
          ? feeSettings.depositFeePercent
          : 0
        : feeSettings.withdrawCommissionEnabled
        ? feeSettings.withdrawCommissionPercent
        : 0;
    const commission = Number((amount * commissionRate).toFixed(2));
    const userAmount = tx.type === "deposit" ? amount : Number((amount - commission).toFixed(2));
    const alreadyApplied = String(tx.notes || "").includes("[COMMISSION_APPLIED]");

    const runSafe = async (q: string, p: any[]) => {
      await client.query("SAVEPOINT adm_app_sp");
      try {
        await client.query(q, p);
        await client.query("RELEASE SAVEPOINT adm_app_sp");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT adm_app_sp");
      }
    };

    if (tx.type === "deposit") {
      await client.query(`UPDATE users SET advertising_wallet = COALESCE(advertising_wallet, 0) + $1::numeric WHERE id = $2`, [userAmount, tx.user_id]);
      if (commission > 0) {
        await runSafe(
          `INSERT INTO admin_balances (id, balance, commission_balance, updated_at)
           VALUES (1, $1::numeric, $1::numeric, now())
           ON CONFLICT (id) DO UPDATE SET
             balance = admin_balances.balance + $1::numeric,
             commission_balance = COALESCE(admin_balances.commission_balance, 0) + $1::numeric,
             updated_at = now()`,
          [commission],
        );
        await runSafe(`UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true AND id != $2`, [commission, tx.user_id]);
        await runSafe(
          `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1::numeric, $2::text)`,
          [commission, `Administrator fee (${ratePct}% deposit fee) from deposit #${id}`],
        );
      }
      await runSafe(
        `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, $2::text, $3::numeric, $4::numeric, $5::numeric)`,
        [tx.user_id, tx.type, Number((amount + commission).toFixed(2)), commission, userAmount],
      );
    } else if (tx.type === "withdrawal") {
      if (!alreadyApplied) {
        const user = await client.query(`SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [tx.user_id]);
        if (!user.rows[0] || Number(user.rows[0].balance) < amount) {
          await client.query("ROLLBACK");
          res.status(400).json({ error: "User no longer has enough balance for this withdrawal" });
          return;
        }
        await client.query(`UPDATE users SET balance = balance - $1::numeric WHERE id = $2`, [amount, tx.user_id]);
        if (commission > 0) {
          await runSafe(
            `INSERT INTO admin_balances (id, balance, commission_balance, updated_at)
             VALUES (1, $1::numeric, $1::numeric, now())
             ON CONFLICT (id) DO UPDATE SET
               balance = admin_balances.balance + $1::numeric,
               commission_balance = COALESCE(admin_balances.commission_balance, 0) + $1::numeric,
               updated_at = now()`,
            [commission],
          );
          await runSafe(`UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true AND id != $2`, [commission, tx.user_id]);
          await runSafe(
            `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1::numeric, $2::text)`,
            [commission, `Administrator commission (${ratePct}% withdrawal fee) from withdrawal #${id}`],
          );
        }
        await runSafe(
          `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, $2::text, $3::numeric, $4::numeric, $5::numeric)`,
          [tx.user_id, tx.type, amount, commission, userAmount],
        );
      }
    }
    const approvedNote =
      tx.type === "deposit"
        ? `User Advertising Wallet credited: $${userAmount.toFixed(2)}${commission > 0 ? ` (${ratePct}% deposit fee: $${commission.toFixed(2)})` : ""}.`
        : alreadyApplied && String(tx.notes || "").trim()
        ? String(tx.notes)
        : `User payout: $${userAmount.toFixed(2)} after ${ratePct}% administrator commission ($${commission.toFixed(2)} fee). [COMMISSION_RATE:${ratePct}%][ADMIN_FEE:${commission.toFixed(2)}]`;
    await client.query(`UPDATE transactions SET status = 'approved', notes = $1 WHERE id = $2`, [
      approvedNote,
      id,
    ]);
    updated = await client.query(`SELECT * FROM transactions WHERE id = $1`, [id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const t = updated.rows[0];
  const txAmount = Number(t?.amount || tx.amount || 0);
  const txNet = Number(t?.net_amount || t?.amount || tx.amount || 0);

  import("../lib/web-push")
    .then(({ sendWebPushToUsers }) =>
      sendWebPushToUsers([Number(t.user_id)], {
        title: t.type === "deposit" ? "Deposit Approved!" : "Withdrawal Approved!",
        body:
          t.type === "deposit"
            ? `Your deposit of $${txAmount.toFixed(2)} has been credited to your PayGigs wallet.`
            : `Your withdrawal of $${txNet.toFixed(2)} has been approved and processed.`,
        url: "/transactions",
        category: "account",
        tag: `tx-approved-${t.id}`,
      })
    )
    .catch(() => {});

  if (t.type === "deposit" || t.type === "withdrawal") {
    pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [t.user_id])
      .then((uRes) => {
        const email = uRes.rows[0]?.email;
        if (!email) return;
        return import("../lib/email").then(({ sendDepositCompletedEmail, sendWithdrawalPaidEmail }) =>
          t.type === "deposit"
            ? sendDepositCompletedEmail(email, txAmount, t.transaction_id || String(t.id))
            : sendWithdrawalPaidEmail(email, txNet, t.transaction_id || String(t.id)),
        );
      })
      .catch(() => {});
  }

  
  res.json({
    id: t.id,
    type: t.type,
    amount: Number(t.amount),
    status: t.status,
    transactionId: t.transaction_id,
    bankName: t.bank_name,
    accountNumber: t.account_number,
    accountName: t.account_name,
    notes: t.notes,
    createdAt: new Date(t.created_at).toISOString(),
  });
});

// POST /admin/transactions/:id/decline
router.post("/admin/transactions/:id/decline", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const client = await pool.connect();
  let t: any;
  try {
    await client.query("BEGIN");
    const result = await client.query(`SELECT * FROM transactions WHERE id = $1 FOR UPDATE`, [id]);
    const tx = result.rows[0];
    if (!tx) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Transaction not found" });
      return;
    }
    if (tx.status === "pending" && tx.type === "withdrawal" && String(tx.notes || "").includes("[COMMISSION_APPLIED]")) {
      const amount = Number(tx.amount);
      const parsedFee = parseAdminFeeFromNotes(tx.notes);
      let commission = parsedFee !== null ? parsedFee : Number((amount * 0.15).toFixed(2));
      if (parsedFee === null && tx.transaction_id) {
        await client.query("SAVEPOINT adm_dec_ptx_sp");
        try {
          const ptxRes = await client.query(`SELECT usd_fee FROM paystack_transactions WHERE reference = $1::text LIMIT 1`, [tx.transaction_id]);
          await client.query("RELEASE SAVEPOINT adm_dec_ptx_sp");
          if (ptxRes.rows[0]?.usd_fee !== undefined && ptxRes.rows[0]?.usd_fee !== null) {
            commission = Number(ptxRes.rows[0].usd_fee);
          }
        } catch {
          await client.query("ROLLBACK TO SAVEPOINT adm_dec_ptx_sp");
        }
      }
      await client.query(`UPDATE users SET balance = balance + $1::numeric WHERE id = $2`, [amount, tx.user_id]);
      if (commission > 0) {
        await client.query("SAVEPOINT adm_dec_adm_sp");
        try {
          await client.query(
            `UPDATE admin_balances SET balance = GREATEST(0, balance - $1::numeric), commission_balance = GREATEST(0, COALESCE(commission_balance, 0) - $1::numeric), updated_at = now() WHERE id = 1`,
            [commission],
          );
          await client.query(`UPDATE users SET balance = GREATEST(0, balance - $1::numeric) WHERE is_admin = true AND id != $2`, [commission, tx.user_id]);
          await client.query("RELEASE SAVEPOINT adm_dec_adm_sp");
        } catch {
          await client.query("ROLLBACK TO SAVEPOINT adm_dec_adm_sp");
        }
      }
    }
    const upd = await client.query(`UPDATE transactions SET status = 'declined' WHERE id = $1 RETURNING *`, [id]);
    t = upd.rows[0];
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  res.json({
    id: t.id,
    type: t.type,
    amount: parseFloat(t.amount),
    status: t.status,
    transactionId: t.transaction_id,
    bankName: t.bank_name,
    accountNumber: t.account_number,
    accountName: t.account_name,
    notes: t.notes,
    createdAt: new Date(t.created_at).toISOString(),
  });
});

// DELETE /admin/transactions/:id — Delete a single transaction row cleanly
router.delete("/admin/transactions/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id) || id <= 0) {
    res.status(400).json({ error: "Invalid transaction ID" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deleted = await client.query(`DELETE FROM transactions WHERE id = $1 RETURNING id, transaction_id`, [id]);
    if (!deleted.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Transaction not found" });
      return;
    }
    const ref = deleted.rows[0].transaction_id;
    if (ref) {
      await client.query("SAVEPOINT adm_del_ptx_sp");
      try {
        await client.query(`DELETE FROM paystack_transactions WHERE reference = $1::text`, [ref]);
        await client.query("RELEASE SAVEPOINT adm_del_ptx_sp");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT adm_del_ptx_sp");
      }
    }
    await client.query("COMMIT");
    res.json({ success: true, id, message: "Transaction deleted successfully." });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to delete transaction" });
  } finally {
    client.release();
  }
});

// POST /admin/clear-all-transactions — Delete all deposit and withdrawal transaction history completely
router.post("/admin/clear-all-transactions", requireAdmin, async (_req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const runSafe = async (sqlStmt: string) => {
      await client.query("SAVEPOINT clear_tx_sp");
      try {
        await client.query(sqlStmt);
        await client.query("RELEASE SAVEPOINT clear_tx_sp");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT clear_tx_sp");
      }
    };
    await runSafe(`DELETE FROM transactions WHERE type IN ('deposit', 'withdrawal')`);
    await runSafe(`DELETE FROM paystack_transactions`);
    await runSafe(`DELETE FROM marketplace_deposits`);
    await runSafe(`DELETE FROM marketplace_payouts`);
    await runSafe(`DELETE FROM admin_earnings WHERE type IN ('deposit', 'withdrawal', 'payout')`);
    await client.query("COMMIT");
    res.json({ success: true, message: "All deposit and withdrawal transaction history cleared completely." });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to clear all transactions" });
  } finally {
    client.release();
  }
});

// POST /admin/delete-all-balances — Wipe all user, admin, commission, and transaction balances to 0
router.post("/admin/delete-all-balances", requireAdmin, async (_req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const runSafe = async (sqlStmt: string) => {
      await client.query("SAVEPOINT wipe_bal_sp");
      try {
        await client.query(sqlStmt);
        await client.query("RELEASE SAVEPOINT wipe_bal_sp");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT wipe_bal_sp");
      }
    };

    await runSafe(`UPDATE users SET balance = 0, advertising_wallet = 0, coins = 0`);
    await runSafe(`UPDATE users SET wallet_balance = 0, task_balance = 0, available_balance = 0, earnings = 0`);
    await runSafe(`UPDATE users SET discover_coins = 0, discover_total_earned = 0`);
    await runSafe(`UPDATE admin_balances SET balance = 0, commission_balance = 0, updated_at = now()`);
    await runSafe(`UPDATE admin_earnings SET total_amount = 0, admin_cut = 0, user_gets = 0`);
    await runSafe(`UPDATE admin_wallet_transactions SET amount = 0`);
    await runSafe(`UPDATE transactions SET amount = 0`);
    await runSafe(`UPDATE paystack_transactions SET local_amount = 0, deposit_local = 0, paystack_fee_local = 0, platform_fee_local = 0, usd_gross = 0, usd_fee = 0, usd_net = 0`);
    await runSafe(`UPDATE marketplace_deposits SET amount = 0, user_amount = 0, admin_cut = 0`);
    await runSafe(`UPDATE marketplace_payouts SET amount = 0, user_amount = 0, admin_cut = 0`);
    await runSafe(`UPDATE marketplace_tasks SET total_cost = 0, locked_budget = 0`);
    await runSafe(`UPDATE stakes SET amount = 0`);

    await client.query("COMMIT");
    res.json({ success: true, message: "All balances have been wiped to 0." });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to delete all balances" });
  } finally {
    client.release();
  }
});

// GET /admin/wallet — admin balance, commission balance, and manual adjustments.
router.get("/admin/wallet", requireAdmin, async (_req, res) => {
  const [balance, history] = await Promise.all([
    pool.query(`SELECT balance, COALESCE(commission_balance, 0) AS commission_balance FROM admin_balances WHERE id = 1`),
    pool.query(`SELECT id, type, amount, description, created_at FROM admin_wallet_transactions ORDER BY created_at DESC LIMIT 50`),
  ]);
  res.json({
    balance: Number(balance.rows[0]?.balance ?? 0),
    commissionBalance: Number(balance.rows[0]?.commission_balance ?? 0),
    history: history.rows.map((row: any) => ({ ...row, amount: Number(row.amount), createdAt: row.created_at })),
  });
});

// POST /admin/wallet/deposit — add a manual admin wallet deposit.
router.post("/admin/wallet/deposit", requireAdmin, async (req, res) => {
  const amount = Number(req.body?.amount);
  const description = String(req.body?.description ?? "Manual admin wallet deposit").trim();
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: "Enter a positive amount" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [amount]);
    await client.query(`INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('deposit', $1, $2)`, [amount, description]);
    await client.query("COMMIT");
    res.status(201).json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// POST /admin/wallet/withdraw — record a manual admin wallet withdrawal.
router.post("/admin/wallet/withdraw", requireAdmin, async (req, res) => {
  const amount = Number(req.body?.amount);
  const description = String(req.body?.description ?? "Manual admin wallet withdrawal").trim();
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: "Enter a positive amount" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(`SELECT balance FROM admin_balances WHERE id = 1 FOR UPDATE`);
    if (!current.rows[0] || Number(current.rows[0].balance) < amount) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Insufficient admin wallet balance" });
      return;
    }
    await client.query(`UPDATE admin_balances SET balance = balance - $1, updated_at = now() WHERE id = 1`, [amount]);
    await client.query(`INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('withdrawal', $1, $2)`, [amount, description]);
    await client.query("COMMIT");
    res.status(201).json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// Destructive maintenance action: clear financial activity without deleting accounts.
router.post("/admin/maintenance/clear-financial-history", requireAdmin, async (req, res) => {
  if (req.body?.confirmation !== "CLEAR_FINANCIAL_HISTORY") {
    res.status(400).json({ error: "Type CLEAR_FINANCIAL_HISTORY to confirm this destructive action" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM transactions`);
    await client.query(`DELETE FROM stakes`);
    await client.query(`DELETE FROM marketplace_submissions`);
    await client.query(`DELETE FROM marketplace_tasks`);
    await client.query(`UPDATE users SET balance = 0, advertising_wallet = 0, coins = 0`);
    await client.query("COMMIT");
    res.json({ success: true, message: "User financial history and balances were cleared." });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// PATCH /admin/users/:id
router.patch("/admin/users/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const { country, phone, firstName, lastName, email } = req.body;
  const updateData: Record<string, any> = {};
  if (country !== undefined) updateData.country = country || "NG";
  if (phone !== undefined) updateData.phone = phone || null;
  if (firstName !== undefined) updateData.firstName = firstName || null;
  if (lastName !== undefined) updateData.lastName = lastName || null;
  if (email !== undefined) {
    if (email) {
      const existing = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);
      if (existing.length > 0 && existing[0].id !== id) {
        res.status(400).json({ error: "Email already in use" });
        return;
      }
      updateData.email = email.toLowerCase();
    }
  }
  if (Object.keys(updateData).length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }
  const updated = await db.update(usersTable).set(updateData).where(eq(usersTable.id, id)).returning();
  if (updated.length === 0) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const u = updated[0];
  res.json({
    id: u.id,
    email: u.email,
    plainPassword: u.plainPassword,
    firstName: u.firstName,
    lastName: u.lastName,
    balance: parseFloat(u.balance),
    isVerified: u.isVerified,
    profileComplete: u.profileComplete,
    country: u.country,
    phone: u.phone,
    createdAt: u.createdAt.toISOString(),
  });
});

// Manual bank deposit account & manual bank withdrawal admin routes have been removed.
// Deposits and payouts are handled via Paystack and NOWPayments.

// GET /admin/settings/card-required
router.get("/admin/settings/card-required", requireAdmin, async (_req, res) => {
  const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "card_required")).limit(1);
  const required = row.length === 0 ? true : row[0].value !== "false";
  res.json({ required });
});

// POST /admin/settings/card-required
router.post("/admin/settings/card-required", requireAdmin, async (req, res) => {
  const { required } = req.body;
  const value = required === false ? "false" : "true";
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "card_required")).limit(1);
  if (existing.length > 0) {
    await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "card_required"));
  } else {
    await db.insert(settingsTable).values({ key: "card_required", value });
  }
  res.json({ required: value !== "false" });
});

// GET /admin/settings/crypto-wallets
router.get("/admin/settings/crypto-wallets", requireAdmin, async (_req, res) => {
  const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "crypto_wallets")).limit(1);
  const wallets = row.length === 0 ? [] : JSON.parse(row[0].value);
  res.json({ wallets });
});

// PUT /admin/settings/crypto-wallets
router.put("/admin/settings/crypto-wallets", requireAdmin, async (req, res) => {
  const { wallets } = req.body;
  if (!Array.isArray(wallets)) {
    res.status(400).json({ error: "wallets must be an array" });
    return;
  }
  const value = JSON.stringify(wallets);
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "crypto_wallets")).limit(1);
  if (existing.length > 0) {
    await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "crypto_wallets"));
  } else {
    await db.insert(settingsTable).values({ key: "crypto_wallets", value });
  }
  res.json({ wallets });
});

router.get("/admin/settings/task-price", requireAdmin, async (_req, res) => {
  const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "task_price")).limit(1);
  res.json({ price: Number(row[0]?.value ?? "0.70") });
});

router.post("/admin/settings/task-price", requireAdmin, async (req, res) => {
  const price = Number(req.body?.price);
  if (!Number.isFinite(price) || price < 0.01 || price > 100) {
    res.status(400).json({ error: "Task price must be between $0.01 and $100" });
    return;
  }
  const value = price.toFixed(2);
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "task_price")).limit(1);
  if (existing.length > 0) {
    await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "task_price"));
  } else {
    await db.insert(settingsTable).values({ key: "task_price", value });
  }
  res.json({ price });
});

router.get("/admin/settings/task-prices", requireAdmin, async (_req, res) => {
  const [legacy, current] = await Promise.all([
    db.select().from(settingsTable).where(eq(settingsTable.key, "task_price")).limit(1),
    db.select().from(settingsTable).where(eq(settingsTable.key, "task_prices")).limit(1),
  ]);
  let prices: Record<string, number> = {};
  try { prices = JSON.parse(current[0]?.value ?? "{}"); } catch { prices = {}; }
  if (Object.keys(prices).length === 0) prices = { "__default": Number(legacy[0]?.value ?? "0.70") };
  res.json({ prices });
});

router.post("/admin/settings/task-prices", requireAdmin, async (req, res) => {
  const prices = req.body?.prices;
  if (!prices || typeof prices !== "object" || Array.isArray(prices)) {
    res.status(400).json({ error: "prices must be an object" });
    return;
  }
  const normalized: Record<string, number> = {};
  for (const [taskType, raw] of Object.entries(prices)) {
    const price = Number(raw);
    if (!Number.isFinite(price) || price < 0.01 || price > 100) {
      res.status(400).json({ error: `Invalid price for ${taskType}` });
      return;
    }
    normalized[taskType] = Number(price.toFixed(2));
  }
  const value = JSON.stringify(normalized);
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "task_prices")).limit(1);
  if (existing.length > 0) {
    await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "task_prices"));
  } else {
    await db.insert(settingsTable).values({ key: "task_prices", value });
  }
  res.json({ prices: normalized });
});

// GET /admin/users/balance-summary
router.get("/admin/users/balance-summary", requireAdmin, async (_req, res) => {
  const [result, adminBal, commResult] = await Promise.all([
    db.select({
      totalBalance: sql<string>`COALESCE(SUM(balance), 0)`,
      totalAdBalance: sql<string>`COALESCE(SUM(COALESCE(advertising_wallet, 0)), 0)`,
      userCount: sql<number>`COUNT(*)`,
    }).from(usersTable),
    pool.query(`SELECT balance, COALESCE(commission_balance, 0) AS commission_balance FROM admin_balances WHERE id = 1`),
    pool.query(`SELECT COALESCE(SUM(admin_cut), 0) AS total_commission FROM admin_earnings`),
  ]);
  res.json({
    totalBalance: parseFloat(result[0]?.totalBalance ?? "0"),
    totalAdBalance: parseFloat(result[0]?.totalAdBalance ?? "0"),
    userCount: Number(result[0]?.userCount ?? 0),
    adminBalance: Number(adminBal.rows[0]?.balance ?? 0),
    adminCommissionBalance: Number(adminBal.rows[0]?.commission_balance ?? 0),
    totalCommission: Number(commResult.rows[0]?.total_commission ?? 0),
  });
});

// GET /admin/financial-analysis — Complete Pay-In, Pay-Out, and Profit Analysis
router.get("/admin/financial-analysis", requireAdmin, async (_req, res) => {
  try {
    const [
      txRes,
      mpDepositsRes,
      mpPayoutsRes,
      adminEarningsRes,
      adminBalRes,
      userWalletsRes,
      tasksStatsRes,
    ] = await Promise.all([
      pool.query(`
        SELECT t.*, u.email AS user_email, u.first_name, u.last_name, u.country,
               ptx.usd_fee AS ptx_usd_fee, ptx.usd_net AS ptx_usd_net, ptx.usd_gross AS ptx_usd_gross
        FROM transactions t
        LEFT JOIN users u ON u.id = t.user_id
        LEFT JOIN paystack_transactions ptx ON ptx.reference = t.transaction_id
        ORDER BY t.created_at DESC
      `).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT d.*, u.email AS user_email, u.first_name, u.last_name
        FROM marketplace_deposits d
        LEFT JOIN users u ON u.id = d.user_id
        ORDER BY d.created_at DESC
      `).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT p.*, u.email AS user_email, u.first_name, u.last_name
        FROM marketplace_payouts p
        LEFT JOIN users u ON u.id = p.user_id
        ORDER BY p.created_at DESC
      `).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT type, COALESCE(SUM(total_amount), 0) AS gross, COALESCE(SUM(admin_cut), 0) AS profit, COALESCE(SUM(user_gets), 0) AS net, COUNT(*)::int AS count
        FROM admin_earnings
        GROUP BY type
      `).catch(() => ({ rows: [] })),
      pool.query(`SELECT balance, COALESCE(commission_balance, 0) AS commission_balance FROM admin_balances WHERE id = 1`).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT
          COUNT(*)::int AS total_users,
          COALESCE(SUM(CASE WHEN is_admin = false THEN balance ELSE 0 END), 0) AS user_earning_wallets,
          COALESCE(SUM(CASE WHEN is_admin = false THEN COALESCE(advertising_wallet, 0) ELSE 0 END), 0) AS user_ad_wallets
        FROM users
      `).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT
          COUNT(*)::int AS total_tasks,
          COALESCE(SUM(total_cost), 0) AS total_task_volume,
          COALESCE(SUM(COALESCE(locked_budget, 0)), 0) AS locked_task_budget
        FROM marketplace_tasks
      `).catch(() => ({ rows: [] })),
    ]);

    const txs = txRes.rows || [];
    const mpDeposits = mpDepositsRes.rows || [];

    // 1. Pay-In (Deposits) Calculation
    let approvedPayInUsd = 0;
    let pendingPayInUsd = 0;
    let declinedPayInUsd = 0;
    let approvedPayInCount = 0;
    let pendingPayInCount = 0;
    let declinedPayInCount = 0;
    let manualBankPayInUsd = 0;
    let cryptoPayInUsd = 0;
    let depositFeeProfitUsd = 0;

    const allPayIns: any[] = [];

    for (const t of txs) {
      if (t.type === "deposit") {
        const amt = Number(t.amount || 0);
        const st = String(t.status || "pending").toLowerCase();
        const isPaystack = /paystack/i.test(String(t.bank_name || t.notes || ""));
        const isCrypto = !isPaystack && /crypto|nowpayments|usdt|btc|eth|ltc|trx/i.test(String(t.bank_name || t.notes || ""));
        const parsedFee = parseAdminFeeFromNotes(t.notes);
        const fee =
          t.ptx_usd_fee !== null && t.ptx_usd_fee !== undefined
            ? Number(t.ptx_usd_fee)
            : parsedFee !== null
            ? parsedFee
            : 0;
        const netCredited =
          t.ptx_usd_net !== null && t.ptx_usd_net !== undefined
            ? Number(t.ptx_usd_net)
            : amt;

        if (st === "approved" || st === "completed" || st === "confirmed") {
          approvedPayInUsd += amt;
          approvedPayInCount++;
          depositFeeProfitUsd += fee;
          if (isCrypto) cryptoPayInUsd += amt;
          else manualBankPayInUsd += amt;
        } else if (st === "pending") {
          pendingPayInUsd += amt;
          pendingPayInCount++;
        } else {
          declinedPayInUsd += amt;
          declinedPayInCount++;
        }

        allPayIns.push({
          id: `TX-${t.id}`,
          rawId: t.id,
          source: isPaystack ? (t.bank_name || "Paystack Checkout") : isCrypto ? "Crypto (NOWPayments)" : "Bank Deposit",
          userEmail: t.user_email || `User #${t.user_id}`,
          userName: [t.first_name, t.last_name].filter(Boolean).join(" ") || t.account_name || t.user_email || `User #${t.user_id}`,
          amount: amt,
          fee,
          netCredited,
          status: st === "completed" || st === "confirmed" ? "approved" : st,
          reference: t.transaction_id || t.account_number || "—",
          bankOrCoin: t.bank_name || "Paystack",
          createdAt: t.created_at,
        });
      }
    }

    // Include confirmed NOWPayments invoices from marketplace_deposits if not already in transactions
    for (const d of mpDeposits) {
      const amt = Number(d.amount || 0);
      const st = String(d.status || "pending").toLowerCase();
      const fee = d.admin_cut !== null && d.admin_cut !== undefined ? Number(d.admin_cut) : 0;
      const net = d.user_amount !== null && d.user_amount !== undefined ? Number(d.user_amount) : Number((amt - fee).toFixed(2));
      if (st === "confirmed" || st === "finished" || st === "approved") {
        approvedPayInUsd += amt;
        approvedPayInCount++;
        cryptoPayInUsd += amt;
        depositFeeProfitUsd += fee;
      } else if (st === "pending" || st === "waiting") {
        pendingPayInUsd += amt;
        pendingPayInCount++;
      } else {
        declinedPayInUsd += amt;
        declinedPayInCount++;
      }
      allPayIns.push({
        id: `INV-${d.id}`,
        rawId: d.id,
        source: `NOWPayments (${String(d.currency || "USDT").toUpperCase()})`,
        userEmail: d.user_email || `User #${d.user_id}`,
        userName: [d.first_name, d.last_name].filter(Boolean).join(" ") || d.user_email || `User #${d.user_id}`,
        amount: amt,
        fee,
        netCredited: net,
        status: st === "confirmed" || st === "finished" ? "approved" : st,
        reference: d.invoice_id || d.payment_id || "—",
        bankOrCoin: String(d.currency || "CRYPTO").toUpperCase(),
        createdAt: d.created_at,
      });
    }

    // 2. Pay-Out (Withdrawals) Calculation
    let approvedPayOutGrossUsd = 0;
    let approvedPayOutNetUsd = 0;
    let pendingPayOutGrossUsd = 0;
    let pendingPayOutNetUsd = 0;
    let declinedPayOutUsd = 0;
    let approvedPayOutCount = 0;
    let pendingPayOutCount = 0;
    let declinedPayOutCount = 0;
    let manualBankPayOutUsd = 0;
    let cryptoPayOutUsd = 0;
    let withdrawalFeeProfitUsd = 0;

    const allPayOuts: any[] = [];

    for (const t of txs) {
      if (t.type === "withdrawal") {
        const gross = Number(t.amount || 0);
        const parsedFee = parseAdminFeeFromNotes(t.notes);
        const fee =
          t.ptx_usd_fee !== null && t.ptx_usd_fee !== undefined
            ? Number(t.ptx_usd_fee)
            : parsedFee !== null
            ? parsedFee
            : 0;
        const net =
          t.ptx_usd_net !== null && t.ptx_usd_net !== undefined
            ? Number(t.ptx_usd_net)
            : Number(Math.max(0, gross - fee).toFixed(2));
        const st = String(t.status || "pending").toLowerCase();
        const isCrypto = /crypto|nowpayments|usdt|btc|eth|ltc|trx/i.test(String(t.bank_name || t.notes || ""));
        const isPaystack = /paystack/i.test(String(t.bank_name || t.notes || ""));

        if (st === "approved" || st === "completed" || st === "paid") {
          approvedPayOutGrossUsd += gross;
          approvedPayOutNetUsd += net;
          approvedPayOutCount++;
          withdrawalFeeProfitUsd += fee;
          if (isCrypto) cryptoPayOutUsd += net;
          else manualBankPayOutUsd += net;
        } else if (st === "pending") {
          pendingPayOutGrossUsd += gross;
          pendingPayOutNetUsd += net;
          pendingPayOutCount++;
        } else {
          declinedPayOutUsd += gross;
          declinedPayOutCount++;
        }

        allPayOuts.push({
          id: `TX-${t.id}`,
          rawId: t.id,
          source: isCrypto ? "NOWPayments Crypto Payout" : isPaystack ? "Paystack Bank Payout" : "Bank Payout",
          userEmail: t.user_email || `User #${t.user_id}`,
          userName: [t.first_name, t.last_name].filter(Boolean).join(" ") || t.account_name || t.user_email || `User #${t.user_id}`,
          grossAmount: gross,
          fee,
          netPayout: net,
          status: st === "completed" || st === "paid" ? "approved" : st,
          bankOrCoin: t.bank_name || "Paystack",
          destination: t.account_number ? `${t.account_number} (${t.account_name || ""})` : "—",
          createdAt: t.created_at,
        });
      }
    }

    // Sort Pay-Ins and Pay-Outs newest first
    allPayIns.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    allPayOuts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // 3. Recorded Admin Commission & Profit Summary
    let recordedAdminEarningsProfit = 0;
    for (const row of adminEarningsRes.rows || []) {
      recordedAdminEarningsProfit += Number(row.profit || 0);
    }

    const calculatedCommissionProfit = Number((depositFeeProfitUsd + withdrawalFeeProfitUsd).toFixed(2));
    const totalCommissionProfit = Math.max(calculatedCommissionProfit, Number(recordedAdminEarningsProfit.toFixed(2)));
    const netCashflowProfit = Number((approvedPayInUsd - approvedPayOutNetUsd).toFixed(2));
    const adminWalletBalance = Number(adminBalRes.rows[0]?.balance ?? 0);
    const adminCommissionBalance = Number(adminBalRes.rows[0]?.commission_balance ?? 0);

    // 4. Daily Trend (Last 14 Days)
    const dailyMap: Record<string, { date: string; payIn: number; payOut: number; profit: number; netFlow: number }> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dailyMap[d] = { date: d, payIn: 0, payOut: 0, profit: 0, netFlow: 0 };
    }

    for (const item of allPayIns) {
      if (item.status === "approved" && item.createdAt) {
        const d = new Date(item.createdAt).toISOString().slice(0, 10);
        if (dailyMap[d]) {
          dailyMap[d].payIn = Number((dailyMap[d].payIn + item.amount).toFixed(2));
          dailyMap[d].profit = Number((dailyMap[d].profit + item.fee).toFixed(2));
          dailyMap[d].netFlow = Number((dailyMap[d].payIn - dailyMap[d].payOut).toFixed(2));
        }
      }
    }

    for (const item of allPayOuts) {
      if (item.status === "approved" && item.createdAt) {
        const d = new Date(item.createdAt).toISOString().slice(0, 10);
        if (dailyMap[d]) {
          dailyMap[d].payOut = Number((dailyMap[d].payOut + item.netPayout).toFixed(2));
          dailyMap[d].profit = Number((dailyMap[d].profit + item.fee).toFixed(2));
          dailyMap[d].netFlow = Number((dailyMap[d].payIn - dailyMap[d].payOut).toFixed(2));
        }
      }
    }

    const walletRow = userWalletsRes.rows[0] || {};
    const taskRow = tasksStatsRes.rows[0] || {};

    res.json({
      payIn: {
        approvedUsd: Number(approvedPayInUsd.toFixed(2)),
        pendingUsd: Number(pendingPayInUsd.toFixed(2)),
        declinedUsd: Number(declinedPayInUsd.toFixed(2)),
        approvedCount: approvedPayInCount,
        pendingCount: pendingPayInCount,
        declinedCount: declinedPayInCount,
        manualBankUsd: Number(manualBankPayInUsd.toFixed(2)),
        cryptoUsd: Number(cryptoPayInUsd.toFixed(2)),
        recent: allPayIns.slice(0, 100),
      },
      payOut: {
        approvedGrossUsd: Number(approvedPayOutGrossUsd.toFixed(2)),
        approvedNetUsd: Number(approvedPayOutNetUsd.toFixed(2)),
        pendingGrossUsd: Number(pendingPayOutGrossUsd.toFixed(2)),
        pendingNetUsd: Number(pendingPayOutNetUsd.toFixed(2)),
        declinedUsd: Number(declinedPayOutUsd.toFixed(2)),
        approvedCount: approvedPayOutCount,
        pendingCount: pendingPayOutCount,
        declinedCount: declinedPayOutCount,
        manualBankNetUsd: Number(manualBankPayOutUsd.toFixed(2)),
        cryptoNetUsd: Number(cryptoPayOutUsd.toFixed(2)),
        recent: allPayOuts.slice(0, 100),
      },
      profit: {
        netCashflowUsd: netCashflowProfit,
        totalCommissionProfitUsd: totalCommissionProfit,
        depositFeeProfitUsd: Number(depositFeeProfitUsd.toFixed(2)),
        withdrawalFeeProfitUsd: Number(withdrawalFeeProfitUsd.toFixed(2)),
        adminWalletBalanceUsd: Number(adminWalletBalance.toFixed(2)),
        adminCommissionBalanceUsd: Number(adminCommissionBalance.toFixed(2)),
        profitMarginPercent:
          approvedPayInUsd > 0
            ? Number(((netCashflowProfit / approvedPayInUsd) * 100).toFixed(1))
            : totalCommissionProfit > 0
            ? 100
            : 0,
      },
      platform: {
        totalUsers: Number(walletRow.total_users || 0),
        userEarningWalletsUsd: Number(Number(walletRow.user_earning_wallets || 0).toFixed(2)),
        userAdWalletsUsd: Number(Number(walletRow.user_ad_wallets || 0).toFixed(2)),
        totalTasksCount: Number(taskRow.total_tasks || 0),
        totalTaskVolumeUsd: Number(Number(taskRow.total_task_volume || 0).toFixed(2)),
        lockedTaskBudgetUsd: Number(Number(taskRow.locked_task_budget || 0).toFixed(2)),
      },
      dailyTrend: Object.values(dailyMap),
    });
  } catch (err: any) {
    console.error("[Financial Analysis Error]:", err);
    res.status(500).json({ error: err?.message || "Failed to load financial analysis" });
  }
});

// POST /admin/approve-payout/:id
router.post("/admin/approve-payout/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  // Check marketplace_payouts first
  const payout = await pool.query(`SELECT * FROM marketplace_payouts WHERE id = $1 LIMIT 1`, [id]);
  if (payout.rows[0]) {
    const row = payout.rows[0];
    await pool.query(`UPDATE marketplace_payouts SET status = 'approved', processed_at = now() WHERE id = $1`, [id]);
    res.json({ success: true, amount: Number(row.user_amount || row.amount || 0) });
    return;
  }
  // Check transactions table if not in marketplace_payouts
  const tx = await pool.query(`SELECT * FROM transactions WHERE id = $1 LIMIT 1`, [id]);
  if (tx.rows[0]) {
    const row = tx.rows[0];
    const amount = Number(row.amount || 0);
    const feeSettings = await getFeeSettings();
    const commissionRate =
      row.type === "deposit"
        ? feeSettings.depositFeeEnabled
          ? feeSettings.depositFeePercent / 100
          : 0
        : feeSettings.withdrawCommissionEnabled
        ? feeSettings.withdrawCommissionPercent / 100
        : 0;
    const ratePct =
      row.type === "deposit"
        ? feeSettings.depositFeeEnabled
          ? feeSettings.depositFeePercent
          : 0
        : feeSettings.withdrawCommissionEnabled
        ? feeSettings.withdrawCommissionPercent
        : 0;
    const commission = Number((amount * commissionRate).toFixed(2));
    const userAmount = row.type === "deposit" ? amount : Number((amount - commission).toFixed(2));
    const alreadyApplied = String(row.notes || "").includes("[COMMISSION_APPLIED]");
    if (row.status === "pending" && !alreadyApplied) {
      if (row.type === "deposit") {
        await pool.query(`UPDATE users SET advertising_wallet = COALESCE(advertising_wallet, 0) + $1 WHERE id = $2`, [userAmount, row.user_id]);
      } else if (row.type === "withdrawal") {
        await pool.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE id = $2`, [amount, row.user_id]);
      }
      if (commission > 0) {
        await pool.query(
          `INSERT INTO admin_balances (id, balance, commission_balance, updated_at)
           VALUES (1, $1::numeric, $1::numeric, now())
           ON CONFLICT (id) DO UPDATE SET
             balance = admin_balances.balance + $1::numeric,
             commission_balance = COALESCE(admin_balances.commission_balance, 0) + $1::numeric,
             updated_at = now()`,
          [commission],
        ).catch(() => {});
        await pool.query(`UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true AND id != $2`, [commission, row.user_id]).catch(() => {});
        await pool.query(
          `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1::numeric, $2::text)`,
          [
            commission,
            row.type === "deposit"
              ? `Administrator commission (${ratePct}% deposit fee) from deposit #${id}`
              : `Administrator commission (${ratePct}% withdrawal fee) from withdrawal #${id}`,
          ],
        ).catch(() => {});
      }
      await pool.query(
        `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, $2::text, $3::numeric, $4::numeric, $5::numeric)`,
        [row.user_id, row.type, row.type === "deposit" ? Number((amount + commission).toFixed(2)) : amount, commission, userAmount],
      ).catch(() => {});
    }
    const approvedNote =
      row.type === "deposit"
        ? `User Advertising Wallet credited: $${userAmount.toFixed(2)}${commission > 0 ? ` (${ratePct}% deposit fee: $${commission.toFixed(2)})` : ""}.`
        : alreadyApplied && String(row.notes || "").trim()
        ? String(row.notes)
        : `User payout: $${userAmount.toFixed(2)} after ${ratePct}% administrator commission ($${commission.toFixed(2)} fee). [COMMISSION_RATE:${ratePct}%][ADMIN_FEE:${commission.toFixed(2)}]`;
    await pool.query(`UPDATE transactions SET status = 'approved', notes = $1 WHERE id = $2`, [approvedNote, id]);
    if (row.type === "deposit" || row.type === "withdrawal") {
      pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [row.user_id])
        .then((uRes) => {
          const email = uRes.rows[0]?.email;
          if (!email) return;
          return import("../lib/email").then(({ sendDepositCompletedEmail, sendWithdrawalPaidEmail }) =>
            row.type === "deposit"
              ? sendDepositCompletedEmail(email, userAmount, row.transaction_id || String(id))
              : sendWithdrawalPaidEmail(email, userAmount, row.transaction_id || String(id)),
          );
        })
        .catch(() => {});
    }
    res.json({ success: true, amount: userAmount });
    return;
  }
  res.status(404).json({ error: "Payout transaction not found" });
});

// POST /admin/reject-payout/:id
router.post("/admin/reject-payout/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const payout = await pool.query(`SELECT * FROM marketplace_payouts WHERE id = $1 LIMIT 1`, [id]);
  if (payout.rows[0]) {
    const row = payout.rows[0];
    await pool.query(`UPDATE marketplace_payouts SET status = 'rejected', processed_at = now() WHERE id = $1`, [id]);
    if (row.amount && row.user_id) {
      const adminCut = row.admin_cut !== null && row.admin_cut !== undefined ? Number(row.admin_cut) : 0;
      await pool.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [Number(row.amount), row.user_id]);
      if (adminCut > 0) {
        await pool.query(
          `UPDATE admin_balances SET balance = GREATEST(0, balance - $1), commission_balance = GREATEST(0, COALESCE(commission_balance, 0) - $1), updated_at = now() WHERE id = 1`,
          [adminCut],
        );
        await pool.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [adminCut, row.user_id]);
      }
    }
    res.json({ success: true, message: "Payout rejected and balance refunded" });
    return;
  }
  const tx = await pool.query(`SELECT * FROM transactions WHERE id = $1 LIMIT 1`, [id]);
  if (tx.rows[0]) {
    const row = tx.rows[0];
    if (row.status === "pending" && row.type === "withdrawal" && String(row.notes || "").includes("[COMMISSION_APPLIED]")) {
      const amount = Number(row.amount || 0);
      const parsedFee = parseAdminFeeFromNotes(row.notes);
      let commission = parsedFee !== null ? parsedFee : Number((amount * 0.15).toFixed(2));
      if (parsedFee === null && row.transaction_id) {
        const ptxRes = await pool.query(`SELECT usd_fee FROM paystack_transactions WHERE reference = $1::text LIMIT 1`, [row.transaction_id]).catch(() => ({ rows: [] as any[] }));
        if (ptxRes.rows[0]?.usd_fee !== undefined && ptxRes.rows[0]?.usd_fee !== null) {
          commission = Number(ptxRes.rows[0].usd_fee);
        }
      }
      await pool.query(`UPDATE users SET balance = balance + $1::numeric WHERE id = $2`, [amount, row.user_id]);
      if (commission > 0) {
        await pool.query(
          `UPDATE admin_balances SET balance = GREATEST(0, balance - $1::numeric), commission_balance = GREATEST(0, COALESCE(commission_balance, 0) - $1::numeric), updated_at = now() WHERE id = 1`,
          [commission],
        ).catch(() => {});
        await pool.query(`UPDATE users SET balance = GREATEST(0, balance - $1::numeric) WHERE is_admin = true AND id != $2`, [commission, row.user_id]).catch(() => {});
      }
    }
    await pool.query(`UPDATE transactions SET status = 'declined' WHERE id = $1`, [id]);
    res.json({ success: true, message: "Transaction rejected" });
    return;
  }
  res.status(404).json({ error: "Payout transaction not found" });
});

// In-memory fallback for ad tags
const memAdTags: Record<string, { tag_slot: string; tag_code: string; status: string }> = {
  "Tag 1": { tag_slot: "Tag 1", tag_code: '<script src="https://quge5.com/88/tag.min.js" data-zone="286976" async data-cfasync="false"></script>', status: "connected" },
  "Tag 2": { tag_slot: "Tag 2", tag_code: '<script src="https://quge5.com/88/tag.min.js" data-zone="286976" async data-cfasync="false"></script>', status: "disconnected" },
  "Tag 3": { tag_slot: "Tag 3", tag_code: "<script>(function(s){s.dataset.zone='11874239',s.src='https://n6wxm.com/vignette.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>", status: "disconnected" },
  "Tag 4": { tag_slot: "Tag 4", tag_code: '<script src="https://quge5.com/88/tag.min.js" data-zone="286976" async data-cfasync="false"></script>', status: "disconnected" },
  "Tag 5": { tag_slot: "Tag 5", tag_code: "", status: "disconnected" },
};

function getIndexHtmlPaths(): string[] {
  const root = process.cwd();
  return [
    path.resolve(root, "artifacts/gold-mailer/dist/public/index.html"),
    path.resolve(root, "artifacts/gold-mailer/index.html"),
    path.resolve(root, "index.html"),
    path.resolve(root, "artifacts/gold-mailer/public/index.html"),
  ];
}

function readIndexHtml(): string {
  for (const p of getIndexHtmlPaths()) {
    if (fs.existsSync(p)) {
      try {
        const content = fs.readFileSync(p, "utf-8");
        if (content && content.includes("<html")) {
          return content;
        }
      } catch (e) {}
    }
  }
  return "";
}

function writeIndexHtml(content: string): void {
  for (const p of getIndexHtmlPaths()) {
    try {
      const dir = path.dirname(p);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(p, content, "utf-8");
    } catch (e) {}
  }
}

function updateIndexHtmlSlot(slot: string, code: string, action: "connect" | "disconnect"): string {
  let html = readIndexHtml();
  if (!html) return "";

  if (!html.includes("<!-- ADS_TAGS_START -->") || !html.includes("<!-- ADS_TAGS_END -->")) {
    const headClose = "</head>";
    if (html.includes(headClose)) {
      html = html.replace(
        headClose,
        `    <!-- ADS_TAGS_START -->\n    <!-- ADS_TAGS_END -->\n${headClose}`
      );
    } else {
      html += "\n<!-- ADS_TAGS_START -->\n<!-- ADS_TAGS_END -->\n";
    }
  }

  const slotNum = slot.replace(/[^0-9]/g, "") || "1";
  const startMarker = `<!-- TAG_${slotNum}_START -->`;
  const endMarker = `<!-- TAG_${slotNum}_END -->`;

  const startIdx = html.indexOf("<!-- ADS_TAGS_START -->");
  const endIdx = html.indexOf("<!-- ADS_TAGS_END -->");
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return html;
  }

  let adsBlock = html.substring(startIdx, endIdx + "<!-- ADS_TAGS_END -->".length);
  const slotContent = action === "connect" && code.trim() ? `\n    ${code.trim()}\n    ` : "";

  if (adsBlock.includes(startMarker) && adsBlock.includes(endMarker)) {
    const regex = new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`, "g");
    adsBlock = adsBlock.replace(regex, `${startMarker}${slotContent}${endMarker}`);
  } else {
    adsBlock = adsBlock.replace(
      "<!-- ADS_TAGS_END -->",
      `  ${startMarker}${slotContent}${endMarker}\n    <!-- ADS_TAGS_END -->`
    );
  }

  const updatedHtml = html.substring(0, startIdx) + adsBlock + html.substring(endIdx + "<!-- ADS_TAGS_END -->".length);
  writeIndexHtml(updatedHtml);
  return updatedHtml;
}

function parseSlotsFromIndexHtml(): Record<string, { tag_slot: string; tag_code: string; status: string }> {
  const html = readIndexHtml();
  const map: Record<string, { tag_slot: string; tag_code: string; status: string }> = {};

  const adsStart = html.indexOf("<!-- ADS_TAGS_START -->");
  const adsEnd = html.indexOf("<!-- ADS_TAGS_END -->");
  const adsBlock = (adsStart !== -1 && adsEnd !== -1 && adsEnd > adsStart)
    ? html.substring(adsStart, adsEnd)
    : "";

  for (let i = 1; i <= 5; i++) {
    const slot = `Tag ${i}`;
    const startM = `<!-- TAG_${i}_START -->`;
    const endM = `<!-- TAG_${i}_END -->`;
    let code = "";
    let isConnected = false;

    if (adsBlock.includes(startM) && adsBlock.includes(endM)) {
      const sIdx = adsBlock.indexOf(startM) + startM.length;
      const eIdx = adsBlock.indexOf(endM);
      const inner = adsBlock.substring(sIdx, eIdx).trim();
      if (inner.length > 0) {
        code = inner;
        isConnected = true;
      }
    }

    if (!code) {
      code = memAdTags[slot]?.tag_code || "";
    }

    map[slot] = {
      tag_slot: slot,
      tag_code: code,
      status: isConnected ? "connected" : "disconnected",
    };
  }

  return map;
}

// GET /admin/index-html — read raw index.html directly
router.get("/admin/index-html", (_req, res) => {
  const html = readIndexHtml();
  const slots = parseSlotsFromIndexHtml();
  res.json({
    success: true,
    html,
    slots,
  });
});

// POST /admin/index-html — write raw index.html or update specific tag slot
router.post("/admin/index-html", (req, res) => {
  const { html, slot, code, action } = req.body;
  if (html && typeof html === "string") {
    writeIndexHtml(html);
    res.json({ success: true, message: "index.html updated successfully", html }); return;
  }

  if (slot && action) {
    const updatedHtml = updateIndexHtmlSlot(slot, code || "", action);
    const slots = parseSlotsFromIndexHtml();
    res.json({ success: true, slot, action, status: slots[slot]?.status, html: updatedHtml, slots }); return;
  }

  res.status(400).json({ error: "Missing html or slot/action parameter" });
});

// GET /admin/ad-tags — get all 5 tag slots directly parsed from index.html
router.get("/admin/ad-tags", async (_req, res) => {
  const slotsFromHtml = parseSlotsFromIndexHtml();
  res.json(slotsFromHtml);
});

// POST /admin/ad-tags — connect or disconnect a slot, directly updating index.html
router.post("/admin/ad-tags", async (req, res) => {
  const { tag_slot, tag_code, action } = req.body;
  if (!tag_slot) {
    res.status(400).json({ error: "tag_slot is required" });
    return;
  }
  const status = action === "connect" ? "connected" : "disconnected";
  const code = tag_code !== undefined ? String(tag_code).trim() : (memAdTags[tag_slot]?.tag_code || "");

  // Update in-memory fallback
  memAdTags[tag_slot] = {
    tag_slot,
    tag_code: action === "connect" ? code : (memAdTags[tag_slot]?.tag_code || code),
    status,
  };

  // Directly update index.html between <!-- ADS_TAGS_START --> and <!-- ADS_TAGS_END -->
  updateIndexHtmlSlot(tag_slot, code, action === "connect" ? "connect" : "disconnect");

  try {
    await pool.query(`
      INSERT INTO ad_tags (tag_slot, tag_code, status, updated_at)
      VALUES ($1, $2, $3, now())
      ON CONFLICT (tag_slot)
      DO UPDATE SET
        tag_code = CASE WHEN $4 = 'connect' THEN $2 ELSE ad_tags.tag_code END,
        status = $3,
        updated_at = now()
    `, [tag_slot, code, status, action]);
  } catch (err) {
    // fallback
  }

  const updatedSlots = parseSlotsFromIndexHtml();
  res.json({
    success: true,
    slot: tag_slot,
    status: updatedSlots[tag_slot]?.status || status,
    tag_code: updatedSlots[tag_slot]?.tag_code || code,
    slots: updatedSlots,
  });
});

// GET /ad-tags/active — public active tags for client injection
router.get("/ad-tags/active", async (_req, res) => {
  try {
    const result = await pool.query(`SELECT tag_slot, tag_code FROM ad_tags WHERE status = 'connected' AND tag_code IS NOT NULL AND TRIM(tag_code) != '' ORDER BY id ASC`);
    if (result.rows && result.rows.length > 0) {
      res.json(result.rows);
      return;
    }
  } catch (err) {
    // fallback
  }
  const active = Object.values(memAdTags).filter(t => t.status === "connected" && t.tag_code.trim());
  res.json(active);
});


// POST /admin/users/push-verification-reminder — push verification emails to unverified users
router.post("/admin/users/push-verification-reminder", requireAdmin, async (req, res) => {
  try {
    const { userId } = req.body; // optional: if passed, send to specific user; otherwise send to all unverified
    let targetUsers: { id: number; email: string }[] = [];

    if (userId) {
      const u = await db.select({ id: usersTable.id, email: usersTable.email, isVerified: usersTable.isVerified })
        .from(usersTable)
        .where(eq(usersTable.id, Number(userId)))
        .limit(1);
      if (u[0] && !u[0].isVerified) {
        targetUsers.push({ id: u[0].id, email: u[0].email });
      }
    } else {
      const unverified = await db.select({ id: usersTable.id, email: usersTable.email, isVerified: usersTable.isVerified })
        .from(usersTable)
        .where(eq(usersTable.isVerified, false));
      targetUsers = unverified.map(u => ({ id: u.id, email: u.email }));
    }

    if (targetUsers.length === 0) {
      res.json({ success: true, count: 0, message: "No unverified users found." });
      return;
    }

    const { sendUnverifiedReminderEmail } = await import("../lib/email");
    const { otpCodesTable } = await import("@workspace/db");

    let sentCount = 0;
    let errors: string[] = [];

    for (const u of targetUsers) {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + 15);

      try {
        await db.insert(otpCodesTable).values({
          email: u.email.toLowerCase(),
          code,
          type: "verify_email",
          expiresAt,
        });

        await sendUnverifiedReminderEmail(u.email.toLowerCase(), code);
        sentCount++;
      } catch (err: any) {
        errors.push(`${u.email}: ${err?.message || "Failed"}`);
      }
    }

    res.json({
      success: true,
      totalUnverified: targetUsers.length,
      sentCount,
      errors: errors.slice(0, 5),
      message: `Pushed verification notification to ${sentCount} unverified account(s).`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to push verification notifications." });
  }
});
// POST /admin/tasks/push-reminder — push notifications to users to remind them to do undone tasks
router.post("/admin/tasks/push-reminder", requireAdmin, async (_req, res) => {
  try {
    // 1. Find all active marketplace tasks with remaining workers needed
    const activeTasks = await pool.query(
      `SELECT id, title, task_type, pay_per_task, workers_needed, workers_completed
       FROM marketplace_tasks
       WHERE status = 'approved' AND workers_completed < workers_needed
       ORDER BY created_at DESC
       LIMIT 50`
    );

    if (activeTasks.rows.length === 0) {
      return res.json({
        success: false,
        count: 0,
        tasksCount: 0,
        message: "No active tasks with open worker slots found to remind users about.",
      });
    }

    const tasksCount = activeTasks.rows.length;
    const totalSlots = activeTasks.rows.reduce(
      (sum: number, t: any) => sum + (t.workers_needed - t.workers_completed),
      0
    );
    const totalEarnings = activeTasks.rows.reduce(
      (sum: number, t: any) => sum + Number(t.pay_per_task || 0.70),
      0
    );

    // 2. Find eligible active users
    const eligibleUsers = await pool.query(
      `SELECT id, email, first_name FROM users WHERE is_banned = false`
    );

    if (eligibleUsers.rows.length === 0) {
      return res.json({
        success: false,
        count: 0,
        tasksCount,
        message: "No active users found to notify.",
      });
    }

    const title = `⏰ Reminder: ${tasksCount} Tasks Waiting For You!`;
    const message = `There are ${tasksCount} available tasks with ${totalSlots} open slots paying up to ${totalEarnings.toFixed(2)}. Complete them now to boost your earnings!`;

    // 3. Insert push notification into user_inbox for all active users
    await pool.query(
      `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
       SELECT id, $1, $2, 'task_reminder', false, now()
       FROM users
       WHERE is_banned = false`,
      [title, message]
    );

    // 4. Send real Web Push notification to all subscribed devices & email reminder
    let pushSentCount = 0;
    try {
      const { sendWebPushToAll } = await import("../lib/web-push");
      const pushRes = await sendWebPushToAll({
        title,
        body: message,
        url: "/tasks",
        category: "tasks",
        tag: `task-reminder-${Date.now()}`,
      });
      pushSentCount = pushRes.sentCount;
    } catch {}

    try {
      const { sendInboxNotificationEmail } = await import("../lib/email");
      for (const u of eligibleUsers.rows.slice(0, 50)) {
        if (u.email) {
          sendInboxNotificationEmail(u.email, u.first_name || "Member", title, message).catch(() => {});
        }
      }
    } catch {}

    res.json({
      success: true,
      count: eligibleUsers.rows.length,
      pushSentCount,
      tasksCount,
      totalSlots,
      totalEarnings,
      message: `Push notification reminder sent to ${eligibleUsers.rows.length} user(s) (${pushSentCount} push devices) for ${tasksCount} available task(s)!`,
    });
  } catch (err: any) {
    console.error("Error pushing task reminders:", err);
    res.status(500).json({ error: err?.message || "Failed to push task reminders." });
  }
});

// Admin Social Verifications Management
router.get("/admin/social-verifications", requireAdmin, async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "all");
    let query = `
      SELECT 
        sv.id,
        sv.user_id as "userId",
        sv.platform,
        sv.custom_platform_name as "customPlatformName",
        sv.username,
        sv.profile_url as "profileUrl",
        sv.code,
        sv.status,
        sv.verified,
        sv.bio_snippet as "bioSnippet",
        sv.failure_reason as "failureReason",
        sv.manual_check_needed as "manualCheckNeeded",
        sv.verified_at as "verifiedAt",
        sv.expires_at as "expiresAt",
        sv.created_at as "createdAt",
        u.email as "userEmail",
        u.first_name as "userFirstName",
        u.last_name as "userLastName"
      FROM social_verifications sv
      LEFT JOIN users u ON u.id = sv.user_id
    `;
    const params: any[] = [];
    if (statusFilter !== "all") {
      query += ` WHERE sv.status = $1`;
      params.push(statusFilter);
    }
    query += ` ORDER BY sv.created_at DESC LIMIT 200`;

    const result = await pool.query(query, params);
    res.json({ success: true, verifications: result.rows });
  } catch (err: any) {
    console.error("Error fetching social verifications:", err);
    res.status(500).json({ error: err?.message || "Failed to load verifications" });
  }
});

router.post("/admin/social-verifications/:id/approve", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await pool.query(
      `UPDATE social_verifications 
       SET verified = TRUE, status = 'verified', verified_at = NOW(), manual_check_needed = FALSE, failure_reason = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    if (updated.rowCount === 0) {
      res.status(404).json({ error: "Verification not found" });
      return;
    }
    res.json({ success: true, verification: updated.rows[0], message: "Account marked as verified!" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to approve verification" });
  }
});

router.post("/admin/social-verifications/:id/reject", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reason = req.body?.reason || "Verification rejected by admin review";
    const updated = await pool.query(
      `UPDATE social_verifications 
       SET verified = FALSE, status = 'failed', manual_check_needed = FALSE, failure_reason = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, reason]
    );
    if (updated.rowCount === 0) {
      res.status(404).json({ error: "Verification not found" });
      return;
    }
    res.json({ success: true, verification: updated.rows[0], message: "Verification rejected." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to reject verification" });
  }
});


// POST /api/admin/social-verifications/:id/check-bio — AI public bio scraper verification check
router.post("/admin/social-verifications/:id/check-bio", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rec = await pool.query(`SELECT * FROM social_verifications WHERE id = $1 LIMIT 1`, [id]);
    if (!rec.rows[0]) {
      res.status(404).json({ error: "Verification not found" });
      return;
    }
    const row = rec.rows[0];
    const { verifyBioCode } = await import("../lib/social-verifier");
    const checkResult = await verifyBioCode(row.platform, row.username, row.code);

    if (checkResult.verified) {
      const updated = await pool.query(
        `UPDATE social_verifications
         SET verified = TRUE, status = 'verified', verified_at = NOW(), manual_check_needed = FALSE,
             failure_reason = NULL, bio_snippet = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [checkResult.bioSnippet || row.code, id]
      );
      // Sync handle to user table
      const colMap: Record<string, string> = {
        instagram: "instagram_handle",
        tiktok: "tiktok_handle",
        youtube: "youtube_link",
        twitter: "twitter_handle",
        facebook: "facebook_link",
        telegram: "telegram_handle",
        whatsapp: "whatsapp",
      };
      const col = colMap[String(row.platform || "").toLowerCase()];
      if (col) {
        await pool.query(`UPDATE users SET ${col} = $1 WHERE id = $2`, [row.username, row.user_id]).catch(() => {});
      }
      res.json({
        success: true,
        verified: true,
        status: "Verified",
        message: `Verified! Code found in @${row.username}'s bio.`,
        bioSnippet: checkResult.bioSnippet,
        verification: updated.rows[0],
      });
    } else {
      const updated = await pool.query(
        `UPDATE social_verifications
         SET status = 'pending', failure_reason = $1, bio_snippet = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [checkResult.reason || "Code not found in bio", checkResult.bioSnippet || "", id]
      );
      res.json({
        success: false,
        verified: false,
        status: "Code not found in bio",
        message: "Code not found in bio",
        bioSnippet: checkResult.bioSnippet,
        verification: updated.rows[0],
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to check bio" });
  }
});

// POST /api/admin/social-verifications/check-all — Check all pending bios
router.post("/admin/social-verifications/check-all", requireAdmin, async (req, res) => {
  try {
    const pending = await pool.query(
      `SELECT * FROM social_verifications WHERE status IN ('pending', 'pending_verification') AND verified = FALSE LIMIT 30`
    );
    const { verifyBioCode } = await import("../lib/social-verifier");
    let verifiedCount = 0;
    for (const row of pending.rows) {
      try {
        const checkResult = await verifyBioCode(row.platform, row.username, row.code);
        if (checkResult.verified) {
          await pool.query(
            `UPDATE social_verifications
             SET verified = TRUE, status = 'verified', verified_at = NOW(), manual_check_needed = FALSE,
                 failure_reason = NULL, bio_snippet = $1, updated_at = NOW()
             WHERE id = $2`,
            [checkResult.bioSnippet || row.code, row.id]
          );
          verifiedCount++;
        } else {
          await pool.query(
            `UPDATE social_verifications
             SET failure_reason = $1, bio_snippet = $2, updated_at = NOW()
             WHERE id = $3`,
            [checkResult.reason || "Code not found in bio", checkResult.bioSnippet || "", row.id]
          );
        }
      } catch {}
    }
    res.json({ success: true, processed: pending.rowCount, verified: verifiedCount });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Check all failed" });
  }
});

// GET /api/admin/settings/payment-minimums — Read Nigeria & other-country deposit/withdrawal minimums
router.get("/admin/settings/payment-minimums", requireAdmin, async (_req, res) => {
  try {
    const { getPaymentMinimumSettings, getRateSafe } = await import("../lib/payment-settings");
    const { getAllCountryCurrencies } = await import("../lib/country-currencies");
    const { fetchLiveExchangeRates } = await import("../lib/exchange-rates");
    const [settings, rateData] = await Promise.all([
      getPaymentMinimumSettings(),
      fetchLiveExchangeRates(),
    ]);
    const ngnRate = getRateSafe(rateData.rates, "NGN");
    const countries = getAllCountryCurrencies().filter((c) => c.countryCode !== "NG");
    res.json({
      ...settings,
      ngnPerUsd: ngnRate,
      countries,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load payment minimums" });
  }
});

// POST /api/admin/settings/payment-minimums — Save Nigeria & other-country deposit/withdrawal minimums
router.post("/admin/settings/payment-minimums", requireAdmin, async (req, res) => {
  try {
    const minDepositAmount = Number(req.body?.minDepositAmount);
    const minWithdrawAmount = Number(req.body?.minWithdrawAmount);
    const minDepositCurrency = String(req.body?.minDepositCurrency || "NGN").trim().toUpperCase();
    const minWithdrawCurrency = String(req.body?.minWithdrawCurrency || "NGN").trim().toUpperCase();

    if (!Number.isFinite(minDepositAmount) || minDepositAmount <= 0) {
      res.status(400).json({ error: "Nigeria minimum deposit amount must be greater than 0." });
      return;
    }
    if (!Number.isFinite(minWithdrawAmount) || minWithdrawAmount <= 0) {
      res.status(400).json({ error: "Nigeria minimum withdrawal amount must be greater than 0." });
      return;
    }
    if (minDepositCurrency !== "NGN" && minDepositCurrency !== "USD") {
      res.status(400).json({ error: "Nigeria minimum deposit currency must be NGN or USD." });
      return;
    }
    if (minWithdrawCurrency !== "NGN" && minWithdrawCurrency !== "USD") {
      res.status(400).json({ error: "Nigeria minimum withdrawal currency must be NGN or USD." });
      return;
    }

    let otherCountriesPayload:
      | {
          minDepositAmount: number;
          minDepositCurrency: "NGN" | "USD";
          minWithdrawAmount: number;
          minWithdrawCurrency: "NGN" | "USD";
        }
      | undefined;

    if (req.body?.otherCountries && typeof req.body.otherCountries === "object") {
      const oc = req.body.otherCountries;
      const ocDep = Number(oc.minDepositAmount);
      const ocWd = Number(oc.minWithdrawAmount);
      const ocDepCurr = String(oc.minDepositCurrency || "USD").trim().toUpperCase();
      const ocWdCurr = String(oc.minWithdrawCurrency || "USD").trim().toUpperCase();

      if (!Number.isFinite(ocDep) || ocDep <= 0) {
        res.status(400).json({ error: "Other countries minimum deposit amount must be greater than 0." });
        return;
      }
      if (!Number.isFinite(ocWd) || ocWd <= 0) {
        res.status(400).json({ error: "Other countries minimum withdrawal amount must be greater than 0." });
        return;
      }
      if (ocDepCurr !== "NGN" && ocDepCurr !== "USD") {
        res.status(400).json({ error: "Other countries minimum deposit currency must be NGN or USD." });
        return;
      }
      if (ocWdCurr !== "NGN" && ocWdCurr !== "USD") {
        res.status(400).json({ error: "Other countries minimum withdrawal currency must be NGN or USD." });
        return;
      }
      otherCountriesPayload = {
        minDepositAmount: ocDep,
        minDepositCurrency: ocDepCurr as "NGN" | "USD",
        minWithdrawAmount: ocWd,
        minWithdrawCurrency: ocWdCurr as "NGN" | "USD",
      };
    }

    const { getAllCountryCurrencies, getCurrencyForCountry } = await import("../lib/country-currencies");
    let countryOverridesPayload:
      | Record<
          string,
          {
            minDepositAmount: number;
            minDepositCurrency: string;
            minWithdrawAmount: number;
            minWithdrawCurrency: string;
          }
        >
      | undefined;

    if (req.body?.countryOverrides !== undefined) {
      if (
        req.body.countryOverrides === null ||
        typeof req.body.countryOverrides !== "object" ||
        Array.isArray(req.body.countryOverrides)
      ) {
        res.status(400).json({ error: "Country overrides must be an object keyed by country code." });
        return;
      }
      countryOverridesPayload = {};
      for (const [rawCode, entry] of Object.entries(req.body.countryOverrides as Record<string, any>)) {
        const info = getCurrencyForCountry(rawCode);
        const code = info.countryCode;
        if (!code || code.length !== 2) {
          res.status(400).json({ error: `Invalid country code: ${rawCode}` });
          return;
        }
        if (code === "NG") {
          res.status(400).json({ error: "Nigeria uses the dedicated Nigeria setup above." });
          return;
        }
        if (!entry || typeof entry !== "object") {
          res.status(400).json({ error: `Invalid minimum rule for ${info.countryName}.` });
          return;
        }
        const dep = Number(entry.minDepositAmount);
        const wd = Number(entry.minWithdrawAmount);
        const depCurr = String(entry.minDepositCurrency || "USD").trim().toUpperCase();
        const wdCurr = String(entry.minWithdrawCurrency || "USD").trim().toUpperCase();
        if (!Number.isFinite(dep) || dep <= 0 || !Number.isFinite(wd) || wd <= 0) {
          res.status(400).json({
            error: `Minimum deposit and withdrawal for ${info.countryName} must be greater than 0.`,
          });
          return;
        }
        if (depCurr !== "USD" && depCurr !== info.currencyCode) {
          res.status(400).json({
            error: `Deposit currency for ${info.countryName} must be ${info.currencyCode} or USD.`,
          });
          return;
        }
        if (wdCurr !== "USD" && wdCurr !== info.currencyCode) {
          res.status(400).json({
            error: `Withdrawal currency for ${info.countryName} must be ${info.currencyCode} or USD.`,
          });
          return;
        }
        countryOverridesPayload[code] = {
          minDepositAmount: dep,
          minDepositCurrency: depCurr,
          minWithdrawAmount: wd,
          minWithdrawCurrency: wdCurr,
        };
      }
    }

    const { savePaymentMinimumSettings, getRateSafe } = await import("../lib/payment-settings");
    const { fetchLiveExchangeRates } = await import("../lib/exchange-rates");
    const [saved, rateData] = await Promise.all([
      savePaymentMinimumSettings({
        minDepositAmount,
        minDepositCurrency,
        minWithdrawAmount,
        minWithdrawCurrency,
        ...(otherCountriesPayload ? { otherCountries: otherCountriesPayload } : {}),
        ...(countryOverridesPayload !== undefined ? { countryOverrides: countryOverridesPayload } : {}),
      }),
      fetchLiveExchangeRates(),
    ]);

    const countries = getAllCountryCurrencies().filter((c) => c.countryCode !== "NG");
    res.json({
      success: true,
      ...saved,
      ngnPerUsd: getRateSafe(rateData.rates, "NGN"),
      countries,
      message: "Nigeria and other-country minimum settings updated successfully.",
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save payment minimums" });
  }
});

// GET /api/admin/settings/fees — Read deposit fee & withdraw commission toggle/percentage settings
router.get("/admin/settings/fees", requireAdmin, async (_req, res) => {
  try {
    const settings = await getFeeSettings();
    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load fee settings" });
  }
});

// POST /api/admin/settings/fees — Save deposit fee & withdraw commission settings (applies immediately)
router.post("/admin/settings/fees", requireAdmin, async (req, res) => {
  try {
    const {
      depositFeeEnabled,
      depositFeePercent,
      withdrawCommissionEnabled,
      withdrawCommissionPercent,
    } = req.body || {};

    if (depositFeePercent !== undefined) {
      const d = Number(depositFeePercent);
      if (!Number.isFinite(d) || d < 0 || d > 50) {
        res.status(400).json({ error: "Deposit fee percentage must be between 0% and 50%." });
        return;
      }
    }
    if (withdrawCommissionPercent !== undefined) {
      const w = Number(withdrawCommissionPercent);
      if (!Number.isFinite(w) || w < 0 || w > 90) {
        res.status(400).json({ error: "Withdraw commission percentage must be between 0% and 90%." });
        return;
      }
    }

    const saved = await saveFeeSettings({
      ...(typeof depositFeeEnabled === "boolean" ? { depositFeeEnabled } : {}),
      ...(depositFeePercent !== undefined ? { depositFeePercent: Number(depositFeePercent) } : {}),
      ...(typeof withdrawCommissionEnabled === "boolean" ? { withdrawCommissionEnabled } : {}),
      ...(withdrawCommissionPercent !== undefined ? { withdrawCommissionPercent: Number(withdrawCommissionPercent) } : {}),
    });

    res.json({
      success: true,
      ...saved,
      message: "Deposit fee and withdrawal commission settings saved and active immediately.",
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save fee settings" });
  }
});

export default router;


