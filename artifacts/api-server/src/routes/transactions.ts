import { Router } from "express";
import { db, transactionsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";

const router = Router();

// Manual bank deposits & withdrawals have been removed in favor of Paystack & NOWPayments.
router.post("/transactions/deposit", requireAuth, (_req, res) => {
  res.status(410).json({
    error: "Manual bank deposits are no longer supported. Please use Paystack Checkout on the Deposit page.",
  });
});

router.post(["/transactions/withdraw", "/withdraw/manual"], requireAuth, (_req, res) => {
  res.status(410).json({
    error: "Manual bank withdrawals have been removed. Please link your bank and withdraw via Paystack or NOWPayments.",
  });
});

router.get("/payments/manual/settings", (_req, res) => {
  res.status(410).json({ error: "Manual bank payments have been removed." });
});

router.get("/settings/deposit-account", (_req, res) => {
  res.json({ accounts: {} });
});

// GET /transactions — User's wallet transaction history
router.get("/transactions", requireAuth, async (req, res) => {
  const txs = await db
    .select()
    .from(transactionsTable)
    .where(eq(transactionsTable.userId, req.session.userId!))
    .orderBy(desc(transactionsTable.createdAt));

  res.json(
    txs.map((t) => ({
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
    })),
  );
});

export default router;
