import { Router } from "express";
import { and, count, eq, sum } from "drizzle-orm";
import { db, transactionsTable, usersTable } from "@workspace/db";

const router = Router();

// GET /public/stats — public homepage metrics based on approved records.
router.get("/public/stats", async (_req, res) => {
  const [userResult, payoutResult] = await Promise.all([
    db
      .select({ total: count() })
      .from(usersTable)
      .where(eq(usersTable.isAdmin, false)),
    db
      .select({ total: count(), amount: sum(transactionsTable.amount) })
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.type, "withdrawal"),
          eq(transactionsTable.status, "approved"),
        ),
      ),
  ]);

  res.json({
    users: Number(userResult[0]?.total ?? 0),
    payouts: Number(payoutResult[0]?.total ?? 0),
    payoutAmount: Number(payoutResult[0]?.amount ?? 0),
  });
});

// GET /public/profile/:userId — Public profile with verified linked social accounts
router.get("/public/profile/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  if (!userId || isNaN(userId)) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  try {
    const user = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user[0]) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const u = user[0];
    const { pool } = await import("@workspace/db");
    const socials = await pool.query(
      `SELECT id, platform, custom_platform_name, username, profile_url, status, verified, bio_snippet, verified_at
       FROM social_verifications
       WHERE user_id = $1 AND verified = TRUE
       ORDER BY created_at ASC`,
      [userId]
    );

    res.json({
      success: true,
      user: {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName ? `${u.lastName[0]}.` : "",
        isVerified: u.isVerified,
        country: u.country,
        avatarUrl: u.avatarUrl,
      },
      linkedAccounts: socials.rows,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to load public profile" });
  }
});

export default router;