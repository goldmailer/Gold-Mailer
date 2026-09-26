import { Router } from "express";
import { db, transactionsTable, usersTable, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";

const router = Router();
const MIN_WITHDRAWAL_USD = 1;

// POST /transactions/deposit
router.post("/transactions/deposit", requireAuth, async (req, res) => {
  const { amount, transactionId } = req.body;
  if (!amount || !transactionId) {
    res.status(400).json({ error: "Amount and transaction ID are required" });
    return;
  }

  const inserted = await db.insert(transactionsTable).values({
    userId: req.session.userId!,
    type: "deposit",
    amount: parseFloat(amount).toString(),
    transactionId,
    status: "pending",
  }).returning();

  const t = inserted[0];
  res.status(201).json({
    id: t.id,
    type: t.type,
    amount: parseFloat(t.amount),
    status: t.status,
    transactionId: t.transactionId,
    bankName: null,
    accountNumber: null,
    accountName: null,
    notes: null,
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

  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId!)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  const withdrawAmountUsd = parseFloat(amount);
  if (!Number.isFinite(withdrawAmountUsd) || withdrawAmountUsd < MIN_WITHDRAWAL_USD) {
    res.status(400).json({ error: "Minimum withdrawal amount is $" + MIN_WITHDRAWAL_USD.toFixed(2) + " USD." });
    return;
  }

  const balanceUsd = parseFloat(users[0].balance);
  if (balanceUsd < withdrawAmountUsd) {
    res.status(400).json({ error: "Insufficient balance" });
    return;
  }

  const inserted = await db.insert(transactionsTable).values({
    userId: req.session.userId!,
    type: "withdrawal",
    amount: withdrawAmountUsd.toFixed(2),
    bankName,
    accountNumber,
    accountName,
    status: "pending",
  }).returning();

  const t = inserted[0];
  res.status(201).json({
    id: t.id,
    type: t.type,
    amount: parseFloat(t.amount),
    status: t.status,
    transactionId: null,
    bankName: t.bankName,
    accountNumber: t.accountNumber,
    accountName: t.accountName,
    notes: null,
    createdAt: t.createdAt.toISOString(),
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