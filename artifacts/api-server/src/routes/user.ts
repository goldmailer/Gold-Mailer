import { Router } from "express";
import bcrypt from "bcryptjs";
import { db, pool, usersTable, transactionsTable, otpCodesTable } from "@workspace/db";
import { eq, sum, count, and, sql, gt } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";
import { sendVerificationEmail } from "../lib/email";
import {
  getUserEmailPreferences,
  updateUserEmailPreferences,
  verifyUnsubscribeToken,
  applyEmailUnsubscribe,
  type UnsubscribeCategory,
} from "../lib/email-preferences";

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

async function verifyUpdateOtp(email: string, code?: string): Promise<boolean> {
  if (!code) return false;
  const cleanCode = String(code).trim();
  const now = new Date();
  const otps = await db
    .select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.email, email.toLowerCase()),
        eq(otpCodesTable.code, cleanCode),
        eq(otpCodesTable.type, "update_settings"),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now),
      ),
    )
    .limit(1);

  if (otps.length === 0) return false;
  await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, otps[0].id));
  return true;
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

// POST /user/request-update-otp
// Dispatches a 6-digit verification code to the user via Email (Gmail) or WhatsApp Phone
router.post("/user/request-update-otp", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const { channel, targetType, newEmail, newPhone } = req.body;
  const users = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!users[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const u = users[0];
  const targetEmail = (targetType === "email" && newEmail) ? String(newEmail).trim().toLowerCase() : u.email;
  const targetPhone = (newPhone ? String(newPhone).trim() : ((u as any).whatsapp || u.phone || ""));

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(otpCodesTable).values({
    email: u.email,
    code,
    type: "update_settings",
    expiresAt,
  });

  const actionName = targetType === "email" ? "Email Change" : targetType === "password" ? "Password Change" : "Profile Update";

  let sentVia = "Gmail";
  sentVia = "Email (" + u.email.replace(/(.{2})(.*)(?=@)/, (_, a, b) => a + "*".repeat(b.length)) + ")";
  try {
    await sendVerificationEmail(u.email, code);
  } catch (err) {
    console.error("[Email OTP Error]:", err);
  }

  // Also deliver to in-app user inbox so user is never blocked
  try {
    await pool.query(
      `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
      [
        userId,
        `Verification Code for ${actionName}`,
        `Your 6-digit verification code is ${code}. It expires in 10 minutes.`,
        "security"
      ]
    );
  } catch {}

  res.json({
    success: true,
    message: `Verification code sent via ${sentVia}.`,
    channel: channel || "email",
  });
});

// Profile Update Handler (PUT /user/profile, POST /user/profile, PUT/POST /update-profile, PUT/POST /onboarding)
const handleProfileUpdate = async (req: any, res: any) => {
  const userId = req.session.userId!;
  const existing = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!existing[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const currentUser = existing[0];

  const firstName = (req.body.firstName || currentUser.firstName || "").trim();
  const lastName = (req.body.lastName || currentUser.lastName || "").trim();
  const middleName = req.body.middleName !== undefined ? (req.body.middleName ? String(req.body.middleName).trim() : null) : (currentUser.middleName ?? null);
  const { age, gender, country, phone, code } = req.body;

  let avatarUrl: string | null = req.body.avatarUrl !== undefined ? (req.body.avatarUrl || null) : (currentUser.avatarUrl || null);
  if (avatarUrl && avatarUrl.startsWith("data:")) avatarUrl = null;
  if (avatarUrl && avatarUrl.length > 2000) avatarUrl = null;

  // Check if initial onboarding or already verified user
  const isInitialOnboarding = !currentUser.profileComplete;
  const isVerifiedUser = Boolean(currentUser.isVerified || req.session?.verified || req.session?.isVerified);

  // Sensitive field update check: phone change AFTER onboarding is complete
  const isPhoneChanged = phone && currentUser.phone && phone.trim() !== currentUser.phone.trim();
  const requiresVerification = !isInitialOnboarding && !isVerifiedUser && Boolean(isPhoneChanged);

  if (requiresVerification) {
    if (!code) {
      res.status(400).json({
        error: "Verification code is required to update profile. Please request a code via email."
      });
      return;
    }
    const otpValid = await verifyUpdateOtp(currentUser.email, code);
    if (!otpValid) {
      res.status(400).json({ error: "Invalid or expired verification code. Please request a fresh code." });
      return;
    }
  } else if (code) {
    await verifyUpdateOtp(currentUser.email, code);
  }

  const parsedAge = age !== undefined && age !== null && age !== "" ? parseInt(String(age)) : currentUser.age;
  const isNameChanged = (firstName && firstName !== (currentUser.firstName || "").trim()) ||
                        (lastName && lastName !== (currentUser.lastName || "").trim());
  const isAgeChanged = parsedAge !== null && parsedAge !== currentUser.age;

  const updateFields: any = {
    firstName: firstName || currentUser.firstName || "Member",
    lastName: lastName || currentUser.lastName || "",
    middleName,
    age: parsedAge,
    gender: gender !== undefined ? gender : (currentUser.gender || null),
    avatarUrl: avatarUrl || null,
    country: country || currentUser.country || "US",
    phone: phone || currentUser.phone || null,
    profileComplete: req.body.profileComplete !== undefined ? Boolean(req.body.profileComplete) : true,
  };

  if (req.body.bio !== undefined) updateFields.bio = String(req.body.bio || "").trim().slice(0, 2000);
  if (req.body.preferredCurrency !== undefined) updateFields.preferredCurrency = String(req.body.preferredCurrency || "").trim().toUpperCase().slice(0, 6) || null;
  if (req.body.skills !== undefined) updateFields.skills = Array.isArray(req.body.skills) ? JSON.stringify(req.body.skills) : String(req.body.skills || "").trim();
  if (req.body.interests !== undefined) updateFields.interests = Array.isArray(req.body.interests) ? JSON.stringify(req.body.interests) : String(req.body.interests || "").trim();
  if (req.body.hireGoals !== undefined) updateFields.hireGoals = String(req.body.hireGoals || "").trim().slice(0, 500);
  if (req.body.companyName !== undefined) updateFields.companyName = String(req.body.companyName || "").trim().slice(0, 140);
  if (req.body.budgetRange !== undefined) updateFields.budgetRange = String(req.body.budgetRange || "").trim().slice(0, 80);
  if (req.body.hireCategories !== undefined) updateFields.hireCategories = Array.isArray(req.body.hireCategories) ? JSON.stringify(req.body.hireCategories) : String(req.body.hireCategories || "").trim();
  if (req.body.themePreference !== undefined && ["light", "dark", "system"].includes(String(req.body.themePreference))) {
    updateFields.themePreference = String(req.body.themePreference);
  }
  if (req.body.onboardingStep !== undefined && Number.isFinite(Number(req.body.onboardingStep))) {
    updateFields.onboardingStep = Math.max(0, Math.round(Number(req.body.onboardingStep)));
  }
  // Only allow setting accountType during initial onboarding (never mix dashboards later)
  if (
    isInitialOnboarding &&
    (req.body.accountType === "advertiser" ||
      req.body.accountType === "hirer" ||
      req.body.accountType === "earner")
  ) {
    updateFields.accountType = req.body.accountType;
  }

  // Rule: user can edit name and age once every month (30 days) AFTER initial onboarding
  if (!isInitialOnboarding && (isNameChanged || isAgeChanged)) {
    const lastUpdated = (currentUser as any).nameAgeUpdatedAt ? new Date((currentUser as any).nameAgeUpdatedAt).getTime() : 0;
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const elapsed = Date.now() - lastUpdated;
    if (lastUpdated > 0 && elapsed < thirtyDaysMs) {
      const daysLeft = Math.ceil((thirtyDaysMs - elapsed) / (24 * 60 * 60 * 1000));
      res.status(400).json({
        error: `Name and age can only be edited once every month (30 days). You can edit them again in ${daysLeft} day(s).`
      });
      return;
    }
    updateFields.nameAgeUpdatedAt = new Date();
  } else if (isInitialOnboarding) {
    updateFields.nameAgeUpdatedAt = new Date();
  }

  const updated = await db
    .update(usersTable)
    .set(updateFields)
    .where(eq(usersTable.id, userId))
    .returning();

  const user = updated[0];
  const hasDeposited = await checkHasDeposited(user.id);
  const balUsd = parseFloat(user.balance || "0") || 0;
  const advUsd = parseFloat((user as any).advertisingWallet || "0") || 0;
  res.json({
    id: user.id,
    email: user.email,
    accountType:
      (user as any).accountType === "advertiser"
        ? "advertiser"
        : (user as any).accountType === "hirer"
          ? "hirer"
          : "earner",
    preferredCurrency: (user as any).preferredCurrency ?? null,
    bio: (user as any).bio ?? "",
    skills: (user as any).skills ?? null,
    interests: (user as any).interests ?? null,
    hireGoals: (user as any).hireGoals ?? null,
    companyName: (user as any).companyName ?? null,
    budgetRange: (user as any).budgetRange ?? null,
    hireCategories: (user as any).hireCategories ?? null,
    themePreference: (user as any).themePreference ?? "system",
    onboardingStep: Number((user as any).onboardingStep ?? 0),
    freelancerBalance: parseFloat((user as any).freelancerBalance || "0") || 0,
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    age: user.age,
    gender: user.gender,
    avatarUrl: user.avatarUrl,
    isVerified: user.isVerified,
    profileComplete: user.profileComplete,
    cardAdded: user.cardAdded,
    balance: balUsd,
    advertisingWallet: advUsd,
    diamonds: Math.round(balUsd * 1000),
    advertisingDiamonds: Math.round(advUsd * 1000),
    coins: Number(user.coins) || 0,
    hasDeposited,
    referralCode: user.referralCode,
    country: user.country ?? "US",
    phone: user.phone ?? null,
    whatsapp: (user as any).whatsapp ?? user.phone ?? null,
    nameAgeUpdatedAt: (user as any).nameAgeUpdatedAt ? (user as any).nameAgeUpdatedAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  });
};

router.put("/user/profile", requireAuth, handleProfileUpdate);
router.post("/user/profile", requireAuth, handleProfileUpdate);
router.put("/update-profile", requireAuth, handleProfileUpdate);
router.post("/update-profile", requireAuth, handleProfileUpdate);
router.put("/onboarding", requireAuth, handleProfileUpdate);
router.post("/onboarding", requireAuth, handleProfileUpdate);

// POST /user/change-password
router.post("/user/change-password", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const { currentPassword, newPassword, code } = req.body;
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: "Current and new password are required" });
    return;
  }
  if (!code) {
    res.status(400).json({ error: "Verification code is required to change password." });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const user = users[0];

  const otpValid = await verifyUpdateOtp(user.email, code);
  if (!otpValid) {
    res.status(400).json({ error: "Invalid or expired verification code." });
    return;
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    res.status(400).json({ error: "Current password is incorrect" });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await db.update(usersTable).set({ passwordHash, plainPassword: newPassword }).where(eq(usersTable.id, userId));
  res.json({ message: "Password changed successfully" });
});

// POST /user/change-email
router.post("/user/change-email", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const { newEmail, code } = req.body;
  if (!newEmail) {
    res.status(400).json({ error: "New email is required" });
    return;
  }
  if (!code) {
    res.status(400).json({ error: "Verification code is required to change email." });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const user = users[0];

  const otpValid = await verifyUpdateOtp(user.email, code);
  if (!otpValid) {
    res.status(400).json({ error: "Invalid or expired verification code." });
    return;
  }

  const cleanEmail = newEmail.toLowerCase().trim();
  const existing = await db.select().from(usersTable).where(eq(usersTable.email, cleanEmail)).limit(1);
  if (existing.length > 0 && existing[0].id !== userId) {
    res.status(400).json({ error: "Email already in use" });
    return;
  }

  await db.update(usersTable).set({ email: cleanEmail }).where(eq(usersTable.id, userId));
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
  const BONUS_PER_REFERRAL = 0.0015;
  res.json({
    referralCode: code ?? null,
    totalReferrals,
    totalEarned: Number((totalReferrals * BONUS_PER_REFERRAL).toFixed(4)),
    bonusPerReferral: BONUS_PER_REFERRAL,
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
    bonusPerReferral: 0.0015,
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
    whatsapp: (u as any).whatsapp ?? u.phone ?? "",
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
    whatsapp,
  } = req.body;

  const updateData: any = {};
  if (instagram_handle !== undefined) updateData.instagramHandle = String(instagram_handle || "").trim();
  if (facebook_link !== undefined) updateData.facebookLink = String(facebook_link || "").trim();
  if (tiktok_handle !== undefined) updateData.tiktokHandle = String(tiktok_handle || "").trim();
  if (youtube_link !== undefined) updateData.youtubeLink = String(youtube_link || "").trim();
  if (twitter_handle !== undefined) updateData.twitterHandle = String(twitter_handle || "").trim();
  if (telegram_handle !== undefined) updateData.telegramHandle = String(telegram_handle || "").trim();
  if (whatsapp !== undefined) updateData.whatsapp = String(whatsapp || "").trim();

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
      whatsapp: updateData.whatsapp ?? "",
    },
  });
});

// GET /user/email-preferences
router.get("/user/email-preferences", requireAuth, async (req, res) => {
  try {
    const prefs = await getUserEmailPreferences(req.session.userId!);
    res.json({
      ...prefs,
      daily_update: prefs.dailyUpdate,
      new_task_alert: prefs.newTaskAlert,
      new_survey_alert: prefs.newSurveyAlert,
      daily_world_news: prefs.dailyWorldNews,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load email preferences" });
  }
});

// PUT /user/email-preferences
router.put("/user/email-preferences", requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    const prefs = await updateUserEmailPreferences(req.session.userId!, {
      dailyUpdate: b.dailyUpdate ?? b.daily_update,
      newTaskAlert: b.newTaskAlert ?? b.new_task_alert,
      newSurveyAlert: b.newSurveyAlert ?? b.new_survey_alert,
      dailyWorldNews: b.dailyWorldNews ?? b.daily_world_news,
    });
    res.json({
      success: true,
      ...prefs,
      daily_update: prefs.dailyUpdate,
      new_task_alert: prefs.newTaskAlert,
      new_survey_alert: prefs.newSurveyAlert,
      daily_world_news: prefs.dailyWorldNews,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update email preferences" });
  }
});

function parseUnsubscribeCategory(raw: unknown): UnsubscribeCategory {
  const clean = String(raw || "all").trim().toLowerCase();
  if (clean === "surveys" || clean === "tasks" || clean === "news") return clean;
  return "all";
}

// GET /email/unsubscribe — verify token or authenticated session and return user's alert preferences
router.get("/email/unsubscribe", async (req, res) => {
  try {
    const emailParam = String(req.query?.e || req.query?.email || "").trim().toLowerCase();
    const sigParam = String(req.query?.sig || "").trim();

    if (emailParam && sigParam) {
      if (!verifyUnsubscribeToken(emailParam, sigParam)) {
        res.status(403).json({ error: "Invalid or expired unsubscribe link" });
        return;
      }
      const userRes = await pool.query(`SELECT id, email FROM users WHERE LOWER(email) = $1 LIMIT 1`, [emailParam]);
      if (!userRes.rows[0]) {
        res.status(404).json({ error: "Subscriber account not found" });
        return;
      }
      const prefs = await getUserEmailPreferences(Number(userRes.rows[0].id));
      res.json({ valid: true, email: userRes.rows[0].email, preferences: prefs });
      return;
    }

    if (req.session?.userId) {
      const userRes = await pool.query(`SELECT id, email FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
      if (userRes.rows[0]) {
        const prefs = await getUserEmailPreferences(Number(userRes.rows[0].id));
        res.json({ valid: true, email: userRes.rows[0].email, preferences: prefs });
        return;
      }
    }

    res.status(400).json({ error: "Missing unsubscribe token or active session" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load unsubscribe settings" });
  }
});

// POST /email/unsubscribe — apply unsubscribe via HMAC token or authenticated session
router.post("/email/unsubscribe", async (req, res) => {
  try {
    const b = req.body || {};
    const emailParam = String(b.email || b.e || req.query?.e || "").trim().toLowerCase();
    const sigParam = String(b.sig || req.query?.sig || "").trim();
    const category = parseUnsubscribeCategory(b.category || b.cat || req.query?.cat);

    // Explicit preference patch if passed
    const hasExplicitPatch =
      b.newSurveyAlert !== undefined ||
      b.newTaskAlert !== undefined ||
      b.dailyWorldNews !== undefined ||
      b.dailyUpdate !== undefined;

    if (emailParam && sigParam) {
      if (!verifyUnsubscribeToken(emailParam, sigParam)) {
        res.status(403).json({ error: "Invalid or expired unsubscribe signature" });
        return;
      }
      const userRes = await pool.query(`SELECT id, email FROM users WHERE LOWER(email) = $1 LIMIT 1`, [emailParam]);
      if (!userRes.rows[0]) {
        res.status(404).json({ error: "Subscriber not found" });
        return;
      }
      const prefs = hasExplicitPatch
        ? await updateUserEmailPreferences(Number(userRes.rows[0].id), {
            newSurveyAlert: b.newSurveyAlert,
            newTaskAlert: b.newTaskAlert,
            dailyWorldNews: b.dailyWorldNews,
            dailyUpdate: b.dailyUpdate,
          })
        : (await applyEmailUnsubscribe(emailParam, category)).preferences;
      res.json({ success: true, email: userRes.rows[0].email, category, preferences: prefs });
      return;
    }

    if (req.session?.userId) {
      const userRes = await pool.query(`SELECT id, email FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
      if (!userRes.rows[0]) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      const prefs = hasExplicitPatch
        ? await updateUserEmailPreferences(Number(userRes.rows[0].id), {
            newSurveyAlert: b.newSurveyAlert,
            newTaskAlert: b.newTaskAlert,
            dailyWorldNews: b.dailyWorldNews,
            dailyUpdate: b.dailyUpdate,
          })
        : (await applyEmailUnsubscribe(userRes.rows[0].email, category)).preferences;
      res.json({ success: true, email: userRes.rows[0].email, category, preferences: prefs });
      return;
    }

    res.status(401).json({ error: "Sign in or use your email unsubscribe link to update alert preferences" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update subscription" });
  }
});

export default router;
