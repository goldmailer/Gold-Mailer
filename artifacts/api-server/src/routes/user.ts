import { Router } from "express";
import bcrypt from "bcryptjs";
import { db, usersTable, transactionsTable } from "@workspace/db";
import { eq, sum, count, and, sql } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";

async function checkHasDeposited(userId: number): Promise<boolean> {
  const result = await db
    .select({ total: count() })
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.userId, userId),
        eq(transactionsTable.type, "deposit"),
        eq(transactionsTable.status, "approved"),
      ),
    );
  return (result[0]?.total ?? 0) > 0;
}

const router = Router();

// POST /user/skip-card — marks card_added=true without actually adding a card (used when card is not required)
router.post("/user/skip-card", requireAuth, async (req, res) => {
  const updated = await db.update(usersTable).set({ cardAdded: true }).where(eq(usersTable.id, req.session.userId!)).returning();
  if (updated.length === 0) { res.status(404).json({ error: "User not found" }); return; }
  const user = updated[0];
  const hasDeposited = await checkHasDeposited(user.id);
  res.json({
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    balance: parseFloat(user.balance),
    coins: Number(user.coins) || 0,
    isVerified: user.isVerified,
    profileComplete: user.profileComplete,
    cardAdded: user.cardAdded,
    country: user.country,
    hasDeposited,
  });
});

// PUT /user/profile
router.put("/user/profile", requireAuth, async (req, res) => {
  const { firstName, lastName, middleName, age, gender, country, phone } = req.body;
  let avatarUrl: string | null = req.body.avatarUrl || null;
  if (avatarUrl && avatarUrl.startsWith("data:")) avatarUrl = null;
  if (avatarUrl && avatarUrl.length > 2000) avatarUrl = null;

  if (!firstName || !lastName) {
    res.status(400).json({ error: "First name and last name are required" });
    return;
  }
  const updated = await db
    .update(usersTable)
    .set({
      firstName,
      lastName,
      middleName: middleName || null,
      age: age ? parseInt(age) : null,
      gender: gender || null,
      avatarUrl: avatarUrl || null,
      country: country || "NG",
      phone: phone || null,
      profileComplete: true,
    })
    .where(eq(usersTable.id, req.session.userId!))
    .returning();
  const user = updated[0];
  const hasDeposited = await checkHasDeposited(user.id);
  res.json({
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    age: user.age,
    gender: user.gender,
    avatarUrl: user.avatarUrl,
    isVerified: user.isVerified,
    profileComplete: user.profileComplete,
    cardAdded: user.cardAdded,
    balance: parseFloat(user.balance),
    coins: Number(user.coins) || 0,
    hasDeposited,
    referralCode: user.referralCode,
    country: user.country ?? "NG",
    phone: user.phone ?? null,
    createdAt: user.createdAt.toISOString(),
  });
});

// POST /user/change-password
router.post("/user/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: "Current and new password are required" });
    return;
  }
  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId!)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const valid = await bcrypt.compare(currentPassword, users[0].passwordHash);
  if (!valid) {
    res.status(400).json({ error: "Current password is incorrect" });
    return;
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await db.update(usersTable).set({ passwordHash, plainPassword: newPassword }).where(eq(usersTable.id, req.session.userId!));
  res.json({ message: "Password changed successfully" });
});

// POST /user/change-email
router.post("/user/change-email", requireAuth, async (req, res) => {
  const { newEmail } = req.body;
  if (!newEmail) {
    res.status(400).json({ error: "New email is required" });
    return;
  }
  const existing = await db.select().from(usersTable).where(eq(usersTable.email, newEmail.toLowerCase())).limit(1);
  if (existing.length > 0) {
    res.status(400).json({ error: "Email already in use" });
    return;
  }
  await db.update(usersTable).set({ email: newEmail.toLowerCase() }).where(eq(usersTable.id, req.session.userId!));
  res.json({ message: "Email updated successfully" });
});

// GET /user/dashboard
router.get("/user/dashboard", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const users = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const user = users[0];

  const allTxs = await db.select().from(transactionsTable).where(eq(transactionsTable.userId, userId));
  const pendingDeposits = allTxs.filter(t => t.type === "deposit" && t.status === "pending").length;
  const pendingWithdrawals = allTxs.filter(t => t.type === "withdrawal" && t.status === "pending").length;
  const totalDeposited = allTxs
    .filter(t => t.type === "deposit" && t.status === "approved")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);
  const totalWithdrawn = allTxs
    .filter(t => t.type === "withdrawal" && t.status === "approved")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  res.json({
    balance: parseFloat(user.balance),
    advertisingWallet: parseFloat((user as any).advertisingWallet || "0"),
    coins: Number(user.coins) || 0,
    totalStaked: 0,
    totalProfit: 0,
    activeStakes: 0,
    completedStakes: 0,
    dailyRewardAvailable: false,
    pendingDeposits,
    pendingWithdrawals,
    totalDeposited,
    totalWithdrawn,
  });
});

router.get("/user/referral", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const users = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const user = users[0];
  const code = user.referralCode;

  let totalReferrals = 0;
  if (code) {
    const rows = await db
      .select({ cnt: count() })
      .from(usersTable)
      .where(eq(usersTable.referredBy, code));
    totalReferrals = Number(rows[0]?.cnt ?? 0);
  }

  const BONUS_PER_REFERRAL = 0.5;
  res.json({
    referralCode: code ?? null,
    totalReferrals,
    totalEarned: totalReferrals * BONUS_PER_REFERRAL,
  });
});

// GET /user/referrals
router.get("/user/referrals", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const me = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (me.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const code = me[0].referralCode;

  let referrals: Array<{ email: string; joinedAt: string }> = [];
  if (code) {
    const rows = await db
      .select({ email: usersTable.email, createdAt: usersTable.createdAt })
      .from(usersTable)
      .where(eq(usersTable.referredBy, code));
    referrals = rows.map(r => ({
      email: r.email,
      joinedAt: r.createdAt.toISOString(),
    }));
  }

  res.json({
    referralCode: code ?? null,
    referrals,
    totalReferrals: referrals.length,
  });
});

// GET /user/earnings
router.get("/user/earnings", async (req, res) => {
  const userId = req.session?.userId;
  let balance = 0;
  if (userId) {
    const u = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (u[0]) {
      balance = parseFloat(u[0].balance) || 0;
    }
  }
  res.json({
    balance,
    todayEarnings: 0,
    totalEarnings: balance,
    referralEarnings: 0,
    history: [],
  });
});

// GET /user/tasks
router.get("/user/tasks", async (_req, res) => {
  res.json([]);
});


// GET /user/socials
router.get("/user/socials", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const user = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const u = user[0];
  res.json({
    instagram_handle: u.instagramHandle ?? "",
    facebook_link: u.facebookLink ?? "",
    tiktok_handle: u.tiktokHandle ?? "",
    youtube_link: u.youtubeLink ?? "",
    twitter_handle: u.twitterHandle ?? "",
    telegram_handle: u.telegramHandle ?? "",
  });
});

// POST /user/socials
router.post("/user/socials", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const {
    instagram_handle,
    facebook_link,
    tiktok_handle,
    youtube_link,
    twitter_handle,
    telegram_handle,
  } = req.body;

  const updateData: any = {};
  if (instagram_handle !== undefined) updateData.instagramHandle = String(instagram_handle || "").trim();
  if (facebook_link !== undefined) updateData.facebookLink = String(facebook_link || "").trim();
  if (tiktok_handle !== undefined) updateData.tiktokHandle = String(tiktok_handle || "").trim();
  if (youtube_link !== undefined) updateData.youtubeLink = String(youtube_link || "").trim();
  if (twitter_handle !== undefined) updateData.twitterHandle = String(twitter_handle || "").trim();
  if (telegram_handle !== undefined) updateData.telegramHandle = String(telegram_handle || "").trim();

  await db.update(usersTable).set(updateData).where(eq(usersTable.id, userId));

  res.json({
    success: true,
    message: "Social accounts updated successfully",
    socials: {
      instagram_handle: updateData.instagramHandle ?? "",
      facebook_link: updateData.facebookLink ?? "",
      tiktok_handle: updateData.tiktokHandle ?? "",
      youtube_link: updateData.youtubeLink ?? "",
      twitter_handle: updateData.twitterHandle ?? "",
      telegram_handle: updateData.telegramHandle ?? "",
    },
  });
});

export default router;

