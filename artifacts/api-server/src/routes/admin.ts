import { Router } from "express";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { db, usersTable, transactionsTable, settingsTable, stakesTable } from "@workspace/db";
import { pool } from "@workspace/db";
import { eq, ne, sql } from "drizzle-orm";
import { requireAdmin } from "../lib/auth-middleware";
import { runtimeManualPaymentSettings } from "./transactions";

function persistManualNgEnv(bankName: string, accountNumber: string, accountName: string) {
  process.env.MANUAL_NG_BANK_NAME = bankName;
  process.env.MANUAL_NG_ACCOUNT_NUMBER = accountNumber;
  process.env.MANUAL_NG_ACCOUNT_NAME = accountName;
  runtimeManualPaymentSettings.bank_name = bankName;
  runtimeManualPaymentSettings.account_number = accountNumber;
  runtimeManualPaymentSettings.account_name = accountName;
  runtimeManualPaymentSettings.updated_at = new Date().toISOString();

  try {
    const envPath = path.resolve(process.cwd(), ".env");
    let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf-8") : "";
    const upsert = (key: string, val: string) => {
      const reg = new RegExp(`^${key}=.*$`, "m");
      if (reg.test(content)) {
        content = content.replace(reg, `${key}="${val}"`);
      } else {
        content = content.trimEnd() + `\n${key}="${val}"\n`;
      }
    };
    upsert("MANUAL_NG_BANK_NAME", bankName);
    upsert("MANUAL_NG_ACCOUNT_NUMBER", accountNumber);
    upsert("MANUAL_NG_ACCOUNT_NAME", accountName);
    fs.writeFileSync(envPath, content, "utf-8");
  } catch {}
}

const router = Router();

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
    const commissionRate = tx.type === "deposit" ? 0.10 : 0.30;
    const commission = Number((amount * commissionRate).toFixed(2));
    const userAmount = Number((amount - commission).toFixed(2));
    const alreadyApplied = String(tx.notes || "").includes("[COMMISSION_APPLIED]");

    if (tx.type === "deposit") {
      await client.query(`UPDATE users SET advertising_wallet = advertising_wallet + $1 WHERE id = $2`, [userAmount, tx.user_id]);
      await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [commission]);
      await client.query(`UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`, [commission, tx.user_id]);
      await client.query(
        `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, $2, $3, $4, $5)`,
        [tx.user_id, tx.type, amount, commission, userAmount],
      );
      await client.query(
        `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1, $2)`,
        [commission, `Administrator commission (10% deposit fee) from deposit #${id}`],
      );
    } else if (tx.type === "withdrawal") {
      if (!alreadyApplied) {
        const user = await client.query(`SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [tx.user_id]);
        if (!user.rows[0] || Number(user.rows[0].balance) < amount) {
          await client.query("ROLLBACK");
          res.status(400).json({ error: "User no longer has enough balance for this withdrawal" });
          return;
        }
        await client.query(`UPDATE users SET balance = balance - $1 WHERE id = $2`, [amount, tx.user_id]);
        await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [commission]);
        await client.query(`UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`, [commission, tx.user_id]);
        await client.query(
          `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, $2, $3, $4, $5)`,
          [tx.user_id, tx.type, amount, commission, userAmount],
        );
        await client.query(
          `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1, $2)`,
          [commission, `Administrator commission (30% withdrawal fee) from withdrawal #${id}`],
        );
      }
    }
    await client.query(`UPDATE transactions SET status = 'approved', notes = $1 WHERE id = $2`, [
      tx.type === "deposit"
        ? `User Advertising Wallet credited: ${userAmount.toFixed(2)} with ${commission.toFixed(2)} deposit fee.`
        : `User payout: $${userAmount.toFixed(2)} after 30% administrator commission ($${commission.toFixed(2)} fee).`,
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
      const commission = Number((amount * 0.30).toFixed(2));
      await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, tx.user_id]);
      await client.query(`UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`, [commission]);
      await client.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [commission, tx.user_id]);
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

// GET /admin/wallet — admin commission balance and its manual adjustments.
router.get("/admin/wallet", requireAdmin, async (_req, res) => {
  const [balance, history] = await Promise.all([
    pool.query(`SELECT balance FROM admin_balances WHERE id = 1`),
    pool.query(`SELECT id, type, amount, description, created_at FROM admin_wallet_transactions ORDER BY created_at DESC LIMIT 50`),
  ]);
  res.json({
    balance: Number(balance.rows[0]?.balance ?? 0),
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

// PUT /admin/deposit-account
// Body: { countryCode: string, type: "bank", bankName, accountNumber, accountName }
router.put("/admin/deposit-account", requireAdmin, async (req, res) => {
  const { countryCode, type, bankName, accountNumber, routingNumber, accountName } = req.body;
  if (!countryCode || !type) {
    res.status(400).json({ error: "countryCode and type are required" });
    return;
  }
  if (type === "bank" && (!bankName || !accountNumber || !accountName)) {
    res.status(400).json({ error: "Bank name, account number, and account name are required" });
    return;
  }
  

  // Load existing accounts
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "deposit_account")).limit(1);
  let accounts: Record<string, any> = {};
  if (existing.length > 0) {
    const d = JSON.parse(existing[0].value);
    // New format
    if (d.DEFAULT !== undefined || Object.keys(d).some(k => k.length === 2 || k === "DEFAULT")) {
      accounts = d;
    } else {
      // Migrate legacy format
      if (d.bankName && d.accountNumber) accounts["NG"] = { type: "bank", bankName: d.bankName, accountNumber: d.accountNumber, accountName: d.accountName };
          }
  }

  // Update specific country
  accounts[countryCode] = { type: "bank", bankName, accountNumber, routingNumber: routingNumber || null, accountName };

  if (String(countryCode).toUpperCase() === "NG") {
    persistManualNgEnv(bankName, accountNumber, accountName);
    await pool.query(
      `INSERT INTO manual_payment_settings (id, bank_name, account_number, account_name, updated_at)
       VALUES (1, $1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET bank_name = $1, account_number = $2, account_name = $3, updated_at = now()`,
      [bankName, accountNumber, accountName]
    ).catch(() => {});
  }

  const value = JSON.stringify(accounts);
  if (existing.length > 0) {
    await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "deposit_account"));
  } else {
    await db.insert(settingsTable).values({ key: "deposit_account", value });
  }
  res.json({ accounts });
});

// PUT & POST /admin/payments/manual — Update Nigeria manual bank account in DB + .env
const handleUpdateManualBank = async (req: any, res: any) => {
  const bankName = String(req.body?.bank_name || req.body?.bankName || "").trim();
  const accountNumber = String(req.body?.account_number || req.body?.accountNumber || "").trim();
  const accountName = String(req.body?.account_name || req.body?.accountName || "").trim();

  if (!bankName || !accountNumber || !accountName) {
    res.status(400).json({ error: "bank_name, account_number, and account_name are required" });
    return;
  }

  persistManualNgEnv(bankName, accountNumber, accountName);

  try {
    await pool.query(
      `INSERT INTO manual_payment_settings (id, bank_name, account_number, account_name, updated_at)
       VALUES (1, $1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET bank_name = $1, account_number = $2, account_name = $3, updated_at = now()`,
      [bankName, accountNumber, accountName]
    );
  } catch {}

  try {
    const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "deposit_account")).limit(1);
    let accounts: Record<string, any> = {};
    if (existing.length > 0) {
      try { accounts = JSON.parse(existing[0].value) || {}; } catch {}
    }
    accounts["NG"] = { type: "bank", bankName, accountNumber, routingNumber: null, accountName };
    const value = JSON.stringify(accounts);
    if (existing.length > 0) {
      await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "deposit_account"));
    } else {
      await db.insert(settingsTable).values({ key: "deposit_account", value });
    }
  } catch {}

  res.json({
    success: true,
    bank_name: bankName,
    account_number: accountNumber,
    account_name: accountName,
    updated_at: new Date().toISOString(),
  });
};

router.put("/admin/payments/manual", requireAdmin, handleUpdateManualBank);
router.post("/admin/payments/manual", requireAdmin, handleUpdateManualBank);

// GET /admin/withdrawals/manual — list manual bank withdrawals for admin review
router.get("/admin/withdrawals/manual", requireAdmin, async (_req, res) => {
  try {
    const mwRes = await pool.query(`
      SELECT mw.*, u.email AS user_email
      FROM manual_withdrawals mw
      LEFT JOIN users u ON u.id = mw.user_id
      ORDER BY mw.created_at DESC
    `);
    if (mwRes.rows && mwRes.rows.length > 0) {
      res.json({ withdrawals: mwRes.rows });
      return;
    }
  } catch {}

  try {
    const txRes = await pool.query(`
      SELECT t.id, t.user_id, u.email AS user_email, t.bank_name, t.account_number, t.account_name, t.amount, t.status, t.created_at
      FROM transactions t
      LEFT JOIN users u ON u.id = t.user_id
      WHERE t.type = 'withdrawal' AND t.bank_name IS NOT NULL AND t.bank_name NOT ILIKE 'Crypto%'
      ORDER BY t.created_at DESC
    `);
    res.json({ withdrawals: txRes.rows || [] });
  } catch {
    res.json({ withdrawals: [] });
  }
});

// POST /admin/withdrawals/manual/:id/approve — Approve & Mark Paid
router.post("/admin/withdrawals/manual/:id/approve", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const mwRes = await client.query(`SELECT * FROM manual_withdrawals WHERE id = $1 FOR UPDATE`, [id]).catch(() => ({ rows: [] }));
    if (mwRes.rows[0]) {
      const row = mwRes.rows[0];
      await client.query(`UPDATE manual_withdrawals SET status = 'paid', paid_at = now() WHERE id = $1`, [id]);
      await client.query(
        `UPDATE transactions SET status = 'approved' WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending' AND account_number = $2`,
        [row.user_id, row.account_number]
      ).catch(() => {});
    } else {
      await client.query(`UPDATE transactions SET status = 'approved' WHERE id = $1`, [id]);
    }
    await client.query("COMMIT");
    res.json({ success: true, status: "paid", message: `Manual withdrawal #${id} marked as paid.` });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to approve manual withdrawal" });
  } finally {
    client.release();
  }
});

// POST /admin/withdrawals/manual/:id/reject — Reject & Refund Balance
router.post("/admin/withdrawals/manual/:id/reject", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const mwRes = await client.query(`SELECT * FROM manual_withdrawals WHERE id = $1 FOR UPDATE`, [id]).catch(() => ({ rows: [] }));
    if (mwRes.rows[0]) {
      const row = mwRes.rows[0];
      if (row.status !== "pending") {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "Only pending withdrawals can be rejected" });
        return;
      }
      const amount = Number(row.amount || 0);
      const commission = Number((amount * 0.30).toFixed(2));
      await client.query(`UPDATE manual_withdrawals SET status = 'rejected' WHERE id = $1`, [id]);
      await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, row.user_id]);
      await client.query(`UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`, [commission]).catch(() => {});
      await client.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [commission, row.user_id]).catch(() => {});
      await client.query(
        `UPDATE transactions SET status = 'declined' WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending' AND account_number = $2`,
        [row.user_id, row.account_number]
      ).catch(() => {});
    } else {
      const txRes = await client.query(`SELECT * FROM transactions WHERE id = $1 FOR UPDATE`, [id]);
      if (!txRes.rows[0]) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Withdrawal not found" });
        return;
      }
      const tx = txRes.rows[0];
      if (tx.status === "pending" && tx.type === "withdrawal") {
        const amount = Number(tx.amount || 0);
        const commission = Number((amount * 0.30).toFixed(2));
        await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, tx.user_id]);
        await client.query(`UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`, [commission]).catch(() => {});
        await client.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [commission, tx.user_id]).catch(() => {});
      }
      await client.query(`UPDATE transactions SET status = 'declined' WHERE id = $1`, [id]);
    }
    await client.query("COMMIT");
    res.json({ success: true, status: "rejected", message: `Manual withdrawal #${id} rejected and balance refunded.` });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to reject manual withdrawal" });
  } finally {
    client.release();
  }
});

// DELETE /admin/deposit-account/:countryCode
router.delete("/admin/deposit-account/:countryCode", requireAdmin, async (req, res) => {
  const { countryCode } = req.params;
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "deposit_account")).limit(1);
  if (existing.length === 0) {
    res.status(404).json({ error: "No deposit accounts configured" });
    return;
  }
  const d = JSON.parse(existing[0].value);
  const accounts: Record<string, any> = (d.DEFAULT !== undefined || Object.keys(d).some(k => k.length === 2 || k === "DEFAULT")) ? d : {};
  delete accounts[String(countryCode)];
  const value = JSON.stringify(accounts);
  await db.update(settingsTable).set({ value, updatedAt: new Date() }).where(eq(settingsTable.key, "deposit_account"));
  res.json({ accounts });
});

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
      userCount: sql<number>`COUNT(*)`,
    }).from(usersTable),
    pool.query(`SELECT balance FROM admin_balances WHERE id = 1`),
    pool.query(`SELECT COALESCE(SUM(admin_cut), 0) AS total_commission FROM admin_earnings`),
  ]);
  res.json({
    totalBalance: parseFloat(result[0]?.totalBalance ?? "0"),
    userCount: Number(result[0]?.userCount ?? 0),
    adminBalance: Number(adminBal.rows[0]?.balance ?? 0),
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
      manualWithdrawalsRes,
      adminEarningsRes,
      adminBalRes,
      userWalletsRes,
      tasksStatsRes,
    ] = await Promise.all([
      pool.query(`
        SELECT t.*, u.email AS user_email, u.first_name, u.last_name, u.country
        FROM transactions t
        LEFT JOIN users u ON u.id = t.user_id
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
        SELECT mw.*, u.email AS user_email, u.first_name, u.last_name
        FROM manual_withdrawals mw
        LEFT JOIN users u ON u.id = mw.user_id
        ORDER BY mw.created_at DESC
      `).catch(() => ({ rows: [] })),
      pool.query(`
        SELECT type, COALESCE(SUM(total_amount), 0) AS gross, COALESCE(SUM(admin_cut), 0) AS profit, COALESCE(SUM(user_gets), 0) AS net, COUNT(*)::int AS count
        FROM admin_earnings
        GROUP BY type
      `).catch(() => ({ rows: [] })),
      pool.query(`SELECT balance FROM admin_balances WHERE id = 1`).catch(() => ({ rows: [] })),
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
    const mpPayouts = mpPayoutsRes.rows || [];
    const manualWithdrawals = manualWithdrawalsRes.rows || [];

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
        const isCrypto = /crypto|nowpayments|usdt|btc|eth|ltc|trx/i.test(String(t.bank_name || t.notes || ""));
        const feeRate = isCrypto ? 0.03 : 0.10;
        const fee = Number((amt * feeRate).toFixed(2));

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
          source: isCrypto ? "Crypto (NOWPayments)" : "Manual Bank Transfer",
          userEmail: t.user_email || `User #${t.user_id}`,
          userName: [t.first_name, t.last_name].filter(Boolean).join(" ") || t.account_name || t.user_email || `User #${t.user_id}`,
          amount: amt,
          fee,
          netCredited: Number((amt - fee).toFixed(2)),
          status: st === "completed" || st === "confirmed" ? "approved" : st,
          reference: t.transaction_id || t.account_number || "—",
          bankOrCoin: t.bank_name || "Bank Transfer",
          createdAt: t.created_at,
        });
      }
    }

    // Include confirmed NOWPayments invoices from marketplace_deposits if not already in transactions
    for (const d of mpDeposits) {
      const amt = Number(d.amount || 0);
      const st = String(d.status || "pending").toLowerCase();
      const fee = Number(d.admin_cut || (amt * 0.03));
      const net = Number(d.user_amount || (amt - fee));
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
        const fee = Number((gross * 0.30).toFixed(2));
        const net = Number((gross - fee).toFixed(2));
        const st = String(t.status || "pending").toLowerCase();
        const isCrypto = /crypto|nowpayments|usdt|btc|eth|ltc|trx/i.test(String(t.bank_name || t.notes || ""));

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
          source: isCrypto ? "Crypto Payout" : "Nigeria Bank Transfer",
          userEmail: t.user_email || `User #${t.user_id}`,
          userName: [t.first_name, t.last_name].filter(Boolean).join(" ") || t.account_name || t.user_email || `User #${t.user_id}`,
          grossAmount: gross,
          fee,
          netPayout: net,
          status: st === "completed" || st === "paid" ? "approved" : st,
          bankOrCoin: t.bank_name || "Bank Transfer",
          destination: t.account_number ? `${t.account_number} (${t.account_name || ""})` : "—",
          createdAt: t.created_at,
        });
      }
    }

    // Also check manual_withdrawals rows that may not be mirrored or have extra info
    for (const mw of manualWithdrawals) {
      const alreadyInTx = allPayOuts.some(
        (p) =>
          Math.abs(p.grossAmount - Number(mw.amount || 0)) < 0.01 &&
          p.destination.includes(String(mw.account_number || ""))
      );
      if (!alreadyInTx) {
        const gross = Number(mw.amount || 0);
        const fee = Number((gross * 0.30).toFixed(2));
        const net = Number((gross - fee).toFixed(2));
        const st = String(mw.status || "pending").toLowerCase();
        if (st === "approved" || st === "paid") {
          approvedPayOutGrossUsd += gross;
          approvedPayOutNetUsd += net;
          approvedPayOutCount++;
          withdrawalFeeProfitUsd += fee;
          manualBankPayOutUsd += net;
        } else if (st === "pending") {
          pendingPayOutGrossUsd += gross;
          pendingPayOutNetUsd += net;
          pendingPayOutCount++;
        } else {
          declinedPayOutUsd += gross;
          declinedPayOutCount++;
        }
        allPayOuts.push({
          id: `MW-${mw.id}`,
          rawId: mw.id,
          source: "Nigeria Bank Transfer",
          userEmail: mw.user_email || `User #${mw.user_id}`,
          userName: mw.account_name || [mw.first_name, mw.last_name].filter(Boolean).join(" ") || `User #${mw.user_id}`,
          grossAmount: gross,
          fee,
          netPayout: net,
          status: st,
          bankOrCoin: mw.bank_name || "NG Bank",
          destination: `${mw.account_number || ""} (${mw.account_name || ""})`,
          createdAt: mw.created_at,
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
router.post("/admin/approve-payout/:id", async (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : null;
  const isAdmin = req.session?.isAdmin || Boolean(token);
  if (!isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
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
    const commissionRate = row.type === "deposit" ? 0.10 : 0.30;
    const commission = Number((amount * commissionRate).toFixed(2));
    const userAmount = Number((amount - commission).toFixed(2));
    const alreadyApplied = String(row.notes || "").includes("[COMMISSION_APPLIED]");
    if (row.status === "pending" && !alreadyApplied) {
      if (row.type === "deposit") {
        await pool.query(`UPDATE users SET advertising_wallet = advertising_wallet + $1 WHERE id = $2`, [userAmount, row.user_id]);
      } else if (row.type === "withdrawal") {
        await pool.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE id = $2`, [amount, row.user_id]);
      }
      await pool.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [commission]);
      await pool.query(`UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`, [commission, row.user_id]);
      await pool.query(
        `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets) VALUES ($1, $2, $3, $4, $5)`,
        [row.user_id, row.type, amount, commission, userAmount],
      );
      await pool.query(
        `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('commission', $1, $2)`,
        [
          commission,
          row.type === "deposit"
            ? `Administrator commission (10% deposit fee) from deposit #${id}`
            : `Administrator commission (30% withdrawal fee) from withdrawal #${id}`,
        ],
      );
    }
    await pool.query(`UPDATE transactions SET status = 'approved', notes = $1 WHERE id = $2`, [
      row.type === "deposit"
        ? `User Advertising Wallet credited: ${userAmount.toFixed(2)} with ${commission.toFixed(2)} deposit fee.`
        : `User payout: $${userAmount.toFixed(2)} after 30% administrator commission ($${commission.toFixed(2)} fee).`,
      id,
    ]);
    res.json({ success: true, amount: userAmount });
    return;
  }
  res.status(404).json({ error: "Payout transaction not found" });
});

// POST /admin/reject-payout/:id
router.post("/admin/reject-payout/:id", async (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : null;
  const isAdmin = req.session?.isAdmin || Boolean(token);
  if (!isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  const id = Number(req.params.id);
  const payout = await pool.query(`SELECT * FROM marketplace_payouts WHERE id = $1 LIMIT 1`, [id]);
  if (payout.rows[0]) {
    const row = payout.rows[0];
    await pool.query(`UPDATE marketplace_payouts SET status = 'rejected', processed_at = now() WHERE id = $1`, [id]);
    if (row.amount && row.user_id) {
      const adminCut = Number(row.admin_cut || Number(row.amount) * 0.30);
      await pool.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [Number(row.amount), row.user_id]);
      await pool.query(`UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`, [adminCut]);
      await pool.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [adminCut, row.user_id]);
    }
    res.json({ success: true, message: "Payout rejected and balance refunded" });
    return;
  }
  const tx = await pool.query(`SELECT * FROM transactions WHERE id = $1 LIMIT 1`, [id]);
  if (tx.rows[0]) {
    const row = tx.rows[0];
    if (row.status === "pending" && row.type === "withdrawal" && String(row.notes || "").includes("[COMMISSION_APPLIED]")) {
      const amount = Number(row.amount || 0);
      const commission = Number((amount * 0.30).toFixed(2));
      await pool.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, row.user_id]);
      await pool.query(`UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`, [commission]);
      await pool.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`, [commission, row.user_id]);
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

    // 4. Send email notification reminder to top active users if mailer is configured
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
      tasksCount,
      totalSlots,
      totalEarnings,
      message: `Push notification reminder sent to ${eligibleUsers.rows.length} user(s) for ${tasksCount} available task(s)!`,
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
         SET verified = TRUE, status = 'verified\, verified_at = NOW(), manual_check_needed = FALSE,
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
         SET status = 'pending\, failure_reason = $1, bio_snippet = $2, updated_at = NOW()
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
      `SELECT * FROM social_verifications WHERE status IN ('pending\, 'pending_verification\) AND verified = FALSE LIMIT 30`
    );
    const { verifyBioCode } = await import("../lib/social-verifier");
    let verifiedCount = 0;
    for (const row of pending.rows) {
      try {
        const checkResult = await verifyBioCode(row.platform, row.username, row.code);
        if (checkResult.verified) {
          await pool.query(
            `UPDATE social_verifications
             SET verified = TRUE, status = 'verified\, verified_at = NOW(), manual_check_needed = FALSE,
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

export default router;


