import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db, usersTable, otpCodesTable, transactionsTable, pool, ensureUsersSchema } from "@workspace/db";
import { eq, and, gt, count, inArray, sql, or } from "drizzle-orm";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendAdminNewSignupEmail,
  sendUserAccountVerifiedEmail,
} from "../lib/email";
import { requireAuth } from "../lib/auth-middleware";
import { routeNotification } from "../lib/notification-router";
import { autoFollowAdmin } from "./social-block-report";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";
import { checkEmailQuality, checkIpQuality, extractClientIp } from "../lib/ipqs";

function buildUserResponse(user: any, hasDeposited: boolean, freelancerMeta?: { id: number; slug: string } | null) {
  const accountType = (user.accountType || user.account_type) === "advertiser" ? "advertiser" : "earner";
  const balanceUsd = parseFloat(user.balance || "0") || 0;
  const advUsd = parseFloat(user.advertisingWallet || user.advertising_wallet || "0") || 0;
  return {
    id: user.id,
    email: user.email,
    accountType,
    preferredCurrency: user.preferredCurrency || user.preferred_currency || null,
    skills: user.skills || null,
    interests: user.interests || null,
    hireGoals: user.hireGoals || user.hire_goals || null,
    companyName: user.companyName || user.company_name || null,
    budgetRange: user.budgetRange || user.budget_range || null,
    hireCategories: user.hireCategories || user.hire_categories || null,
    freelancerBalance: parseFloat(user.freelancerBalance || user.freelancer_balance || "0") || 0,
    themePreference: user.themePreference || user.theme_preference || "system",
    onboardingStep: Number(user.onboardingStep ?? user.onboarding_step ?? 0),
    hasFreelancerProfile: Boolean(freelancerMeta?.id),
    freelancerProfileId: freelancerMeta?.id ?? null,
    freelancerSlug: freelancerMeta?.slug ?? null,
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    username: user.username || (user.id ? `user_${user.id}` : "user"),
    bio: user.bio || "",
    needsUsernameConfirm: Boolean(user.needsUsernameConfirm),
    age: user.age,
    gender: user.gender,
    avatarUrl: user.avatarUrl,
    isVerified: user.isVerified,
    profileComplete: user.profileComplete,
    cardAdded: user.cardAdded,
    balance: balanceUsd,
    advertisingWallet: advUsd,
    diamonds: Math.round(balanceUsd * 1000),
    advertisingDiamonds: Math.round(advUsd * 1000),
    coins: Number(user.coins) || 0,
    hasDeposited,
    referralCode: user.referralCode,
    country: user.country ?? "NG",
    phone: user.phone ?? null,
    kycStatus: user.kycStatus ?? "none",
    isAdmin: Boolean(user.isAdmin),
    signupMethod: user.signupMethod ?? "email",
    goldmailerId: user.goldmailerId ?? null,
    goldmailerEmail: user.goldmailerEmail ?? null,
    hasGoldmailerAccount: Boolean(user.hasGoldmailerAccount),
    instagramHandle: user.instagramHandle ?? null,
    facebookLink: user.facebookLink ?? null,
    tiktokHandle: user.tiktokHandle ?? null,
    youtubeLink: user.youtubeLink ?? null,
    twitterHandle: user.twitterHandle ?? null,
    telegramHandle: user.telegramHandle ?? null,
    whatsapp: user.whatsapp ?? null,
    linkedBank: (user.paystackRecipientCode || user.paystack_recipient_code)
      ? {
          bankCode: user.paystackBankCode || user.paystack_bank_code,
          bankName: user.paystackBankName || user.paystack_bank_name,
          accountNumber: user.paystackAccountNumber || user.paystack_account_number,
          accountName: user.paystackAccountName || user.paystack_account_name,
          recipientCode: user.paystackRecipientCode || user.paystack_recipient_code,
          country: user.paystackBankCountry || user.paystack_bank_country || user.country || "NG",
          currency: user.paystackBankCurrency || user.paystack_bank_currency || "NGN",
          type: user.paystackBankType || user.paystack_bank_type || "nuban",
          linkedAt: (user.paystackLinkedAt || user.paystack_linked_at)
            ? new Date(user.paystackLinkedAt || user.paystack_linked_at).toISOString()
            : null,
        }
      : null,
    nameAgeUpdatedAt: user.nameAgeUpdatedAt ? (user.nameAgeUpdatedAt instanceof Date ? user.nameAgeUpdatedAt.toISOString() : String(user.nameAgeUpdatedAt)) : null,
    createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
  };
}

async function getFreelancerMeta(userId: number): Promise<{ id: number; slug: string } | null> {
  try {
    const r = await pool.query(`SELECT id, slug FROM freelancer_profiles WHERE user_id = $1 AND is_active = true LIMIT 1`, [userId]);
    if (r.rows[0]) return { id: Number(r.rows[0].id), slug: String(r.rows[0].slug) };
  } catch {}
  return null;
}

const router = Router();

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function generateReferralCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  return "TN" + Array.from(bytes).map((b) => chars[b % chars.length]).join("");
}

function otpExpiry(): Date {
  const d = new Date();
  d.setMinutes(d.getMinutes() + 10);
  return d;
}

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

// POST /auth/register
// User registers with Email & Password. Verification code dispatched to Email.
router.post("/auth/register", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawPassword = typeof req.body.password === "string" ? req.body.password : "";
  const incomingRef = typeof req.body.ref === "string" && req.body.ref.trim() ? req.body.ref.trim().toUpperCase() : null;
  const rawPhone = typeof req.body.phone === "string" && req.body.phone.trim() ? req.body.phone.trim() : null;
  const country = typeof req.body.country === "string" && req.body.country.trim() ? req.body.country.trim().toUpperCase() : "US";
  const accountType = req.body.accountType === "advertiser" ? "advertiser" : "earner";

  if (!rawEmail || !rawPassword) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(rawEmail)) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }

  if (rawPassword.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  // Optional IPQS anti-fraud / Tor / high-risk IP guard (fails open if unconfigured or unreachable)
  const clientIp = extractClientIp(req);
  const ipRisk = await checkIpQuality(clientIp).catch(() => ({ checked: false, blocked: false, reason: undefined }));
  if (ipRisk.blocked) {
    res.status(403).json({ error: ipRisk.reason || "Registration blocked by security check." });
    return;
  }
  const emailRisk = await checkEmailQuality(rawEmail).catch(() => ({ checked: false, disposable: false }));
  if (emailRisk.checked && emailRisk.disposable) {
    res.status(400).json({ error: "Disposable email addresses are not allowed on PayGigs." });
    return;
  }

  let existing: any[] = [];
  try {
    const rawCheck = await pool.query("SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1", [rawEmail]);
    existing = rawCheck.rows.map((row: any) => ({
      id: row.id,
      email: row.email,
      isVerified: Boolean(row.is_verified ?? row.isVerified),
      referralCode: row.referral_code || row.referralCode,
      referredBy: row.referred_by || row.referredBy,
    }));
  } catch {
    existing = await db.select().from(usersTable).where(eq(usersTable.email, rawEmail)).limit(1).catch(() => []);
  }
  if (existing.length > 0 && existing[0].isVerified) {
    res.status(400).json({ error: "Email is already registered and verified. Please sign in." });
    return;
  }

  const passwordHash = await bcrypt.hash(rawPassword, 12);
  let userId: number = 0;
  const initialSignupMethod = rawEmail.endsWith("@gmail.com") ? "gmail" : "email";

  if (existing.length > 0 && !existing[0].isVerified) {
    const updates: Record<string, unknown> = {
      passwordHash,
      plainPassword: rawPassword,
      country,
      accountType,
      signupMethod: initialSignupMethod,
    };
    if (rawPhone) updates.phone = rawPhone;
    if (!existing[0].referralCode) updates.referralCode = generateReferralCode();
    if (incomingRef && !existing[0].referredBy) updates.referredBy = incomingRef;
    await db.update(usersTable).set(updates as any).where(eq(usersTable.email, rawEmail));
    userId = existing[0].id;
  } else {
    const inserted = await db
      .insert(usersTable)
      .values({
        email: rawEmail,
        passwordHash,
        plainPassword: rawPassword,
        phone: rawPhone,
        country,
        accountType,
        signupMethod: initialSignupMethod,
        referralCode: generateReferralCode(),
        referredBy: incomingRef || null,
      })
      .returning({ id: usersTable.id });
    userId = inserted[0]?.id || 0;
  }

  // Generate 6-digit email OTP
  const code = generateOtp();
  const expiresAt = otpExpiry();
  await db.insert(otpCodesTable).values({
    email: rawEmail,
    code,
    type: "verify_email",
    expiresAt,
  });

  console.log(`[Auth Register] Generated Email OTP ${code} for ${rawEmail}`);

  if (userId) {
    try {
      await pool.query(
        `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
        [
          userId,
          "Verify Your PayGigs Account",
          `Welcome to PayGigs! Your email verification code is ${code}. It expires in 10 minutes.`,
          "verify_email",
        ]
      );
    } catch (inboxErr) {
      console.error("[Auth Register] Inbox creation notice error:", inboxErr);
    }
  }

  let emailSent = false;
  try {
    const response = await sendVerificationEmail(rawEmail, code);
    console.log("Verification email dispatched:", response);
    emailSent = true;
  } catch (err: any) {
    console.error("Verification email dispatch error:", err?.message || err);
  }

  res.status(201).json({
    success: true,
    message: "Registration successful. A 6-digit verification code has been dispatched to your email.",
    email: rawEmail,
    step: "verify_email",
    emailSent,
  });
});

// POST /auth/verify-email
// User verifies their email address with the 6-digit code. Account is activated!
router.post("/auth/verify-email", async (req, res) => {
  const { email, code } = req.body;
  if (!email || !code) {
    res.status(400).json({ error: "Email and code are required" });
    return;
  }

  const rawEmail = String(email).trim().toLowerCase();
  const rawCode = String(code).trim();
  const now = new Date();

  const otps = await db
    .select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.email, rawEmail),
        eq(otpCodesTable.code, rawCode),
        inArray(otpCodesTable.type, ["verify_email", "verify_whatsapp"]),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now)
      )
    )
    .limit(1);

  if (otps.length === 0) {
    res.status(400).json({ error: "Invalid or expired verification code" });
    return;
  }

  await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, otps[0].id));

  const users = await db.select().from(usersTable).where(eq(usersTable.email, rawEmail)).limit(1);
  if (users.length > 0) {
    await db.update(usersTable).set({ isVerified: true }).where(eq(usersTable.id, users[0].id));
    req.session.userId = users[0].id;
    req.session.isAdmin = users[0].isAdmin;
    autoFollowAdmin(users[0].id).catch(() => {});

    if (users[0].referredBy) {
      try {
        const refBonus = 0.0015;
        await db.update(usersTable)
          .set({ balance: sql`${usersTable.balance} + ${refBonus}` })
          .where(eq(usersTable.referralCode, users[0].referredBy));
        const referrerUser = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.referralCode, users[0].referredBy)).limit(1);
        if (referrerUser[0]?.id) {
          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
            [
              referrerUser[0].id,
              "Referral Bonus Earned! +$0.0015",
              `A friend registered with your referral link! You earned $0.0015 referral bonus.`,
              "referral"
            ]
          );
        }
      } catch (e) {
        console.error("[Referral credit error]:", e);
      }
    }
  }

  res.json({
    success: true,
    message: "Email verified successfully! Your account is activated.",
    email: rawEmail,
  });
});

// POST /auth/resend-verification
router.post("/auth/resend-verification", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!rawEmail) {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.email, rawEmail)).limit(1);
  if (users.length === 0) {
    res.json({ message: "If this account exists, a new verification code was dispatched." });
    return;
  }

  const user = users[0];
  if (user.isVerified) {
    res.status(400).json({ error: "Your account is already verified. Please sign in." });
    return;
  }

  const code = generateOtp();
  const expiresAt = otpExpiry();

  await db.insert(otpCodesTable).values({
    email: rawEmail,
    code,
    type: "verify_email",
    expiresAt,
  });

  console.log(`[Auth Resend] Email OTP ${code} resent to ${rawEmail}`);
  try {
    await sendVerificationEmail(rawEmail, code);
  } catch (err) {
    console.error("[Auth Resend] Email dispatch error:", err);
  }

  res.json({
    success: true,
    message: `A fresh 6-digit verification code has been dispatched to ${rawEmail}.`,
  });
});

// POST /auth/login
router.post("/auth/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(401).json({ error: "Email and password are required" });
    return;
  }

  let users: any[] = [];
  try {
    const rawRes = await pool.query("SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1", [email.toLowerCase()]);
    if (rawRes.rows.length > 0) {
      const row = rawRes.rows[0];
      users = [{
        id: row.id,
        email: row.email,
        passwordHash: row.password_hash || row.passwordHash || row.password || "",
        plainPassword: row.plain_password || row.plainPassword || "",
        firstName: row.first_name || row.firstName || "",
        middleName: row.middle_name || row.middleName || "",
        lastName: row.last_name || row.lastName || "",
        age: row.age,
        gender: row.gender,
        avatarUrl: row.avatar_url || row.avatarUrl,
        isVerified: row.is_verified ?? row.isVerified ?? false,
        profileComplete: row.profile_complete ?? row.profileComplete ?? false,
        cardAdded: row.card_added ?? row.cardAdded ?? false,
        balance: row.balance || "0",
        advertisingWallet: row.advertising_wallet || row.advertisingWallet || "0",
        coins: row.coins || 0,
        referralCode: row.referral_code || row.referralCode,
        country: row.country || "NG",
        phone: row.phone,
        kycStatus: row.kyc_status || row.kycStatus || "none",
        isAdmin: Boolean(row.is_admin ?? row.isAdmin),
        accountType: row.account_type || "earner",
        preferredCurrency: row.preferred_currency || null,
        skills: row.skills || null,
        interests: row.interests || null,
        hireGoals: row.hire_goals || null,
        companyName: row.company_name || null,
        budgetRange: row.budget_range || null,
        hireCategories: row.hire_categories || null,
        freelancerBalance: row.freelancer_balance || "0",
        themePreference: row.theme_preference || "system",
        onboardingStep: Number(row.onboarding_step ?? 0),
        bio: row.bio || "",
        username: row.username || null,
        signupMethod: row.signup_method || row.signupMethod || "email",
        goldmailerId: row.goldmailer_id || row.goldmailerId || null,
        goldmailerEmail: row.goldmailer_email || row.goldmailerEmail || null,
        hasGoldmailerAccount: Boolean(row.has_goldmailer_account ?? row.hasGoldmailerAccount),
        nameAgeUpdatedAt: row.name_age_updated_at || row.nameAgeUpdatedAt,
        createdAt: row.created_at || row.createdAt,
      }];
    }
  } catch (queryErr: any) {
    console.error("[Login Query Error, attempting auto-migration]:", queryErr?.message);
    await ensureUsersSchema().catch(() => {});
    const rawRes = await pool.query("SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1", [email.toLowerCase()]);
    users = rawRes.rows.map((row: any) => ({
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash || row.passwordHash,
      plainPassword: row.plain_password || row.plainPassword,
      firstName: row.first_name || row.firstName,
      middleName: row.middle_name || row.middleName,
      lastName: row.last_name || row.lastName,
      age: row.age,
      gender: row.gender,
      avatarUrl: row.avatar_url || row.avatarUrl,
      isVerified: row.is_verified ?? row.isVerified ?? false,
      profileComplete: row.profile_complete ?? row.profileComplete ?? false,
      cardAdded: row.card_added ?? row.cardAdded ?? false,
      balance: row.balance || "0",
      advertisingWallet: row.advertising_wallet || row.advertisingWallet || "0",
      coins: row.coins || 0,
      referralCode: row.referral_code || row.referralCode,
      country: row.country || "NG",
      phone: row.phone,
      kycStatus: row.kyc_status || row.kycStatus || "none",
      isAdmin: Boolean(row.is_admin ?? row.isAdmin),
      accountType: row.account_type || "earner",
      preferredCurrency: row.preferred_currency || null,
      freelancerBalance: row.freelancer_balance || "0",
      themePreference: row.theme_preference || "system",
      onboardingStep: Number(row.onboarding_step ?? 0),
      bio: row.bio || "",
      username: row.username || null,
      signupMethod: row.signup_method || row.signupMethod || "email",
      goldmailerId: row.goldmailer_id || row.goldmailerId || null,
      goldmailerEmail: row.goldmailer_email || row.goldmailerEmail || null,
      hasGoldmailerAccount: Boolean(row.has_goldmailer_account ?? row.hasGoldmailerAccount),
      nameAgeUpdatedAt: row.name_age_updated_at || row.nameAgeUpdatedAt,
      createdAt: row.created_at || row.createdAt,
    }));
  }

  if (users.length === 0) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const user = users[0];
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  req.session.userId = user.id;
  req.session.isAdmin = user.isAdmin;
  const hasDeposited = await checkHasDeposited(user.id);
  const fpMeta = await getFreelancerMeta(user.id);
  const token = "usr_" + Buffer.from(`${user.id}:${Date.now()}`).toString("base64");

  res.json({
    message: "Login successful",
    token,
    user: buildUserResponse(user, hasDeposited, fpMeta),
  });
});

// ============================================================================
// GOLDMAILER.XYZ OAUTH INTEGRATION
// ============================================================================

// GET /auth/goldmailer/url — Returns authorize URL
// GET /oauth/authorize — Handles OAuth authorize request gracefully
router.get(["/oauth/authorize", "/api/oauth/authorize"], (req, res) => {
  const query = new URLSearchParams(req.query as any).toString();
  res.redirect(`/auth/goldmailer/authorize?${query}`);
});

router.get("/auth/goldmailer/url", (req, res) => {
  const clientId = process.env.GOLDMAILER_CLIENT_ID || "gld_8de4f4df561e7bb245f1af02";
  const redirectUri = `${req.protocol}://${req.get("host")}/auth/goldmailer/callback`;
  const url = `https://goldmailer.xyz/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
  res.json({ url, clientId, redirectUri });
});

// POST /auth/goldmailer/callback — Handle OAuth callback or direct Goldmailer authentication

const oauthCodesStore = new Map<string, { email: string; createdAt: number }>();

// POST /api/auth/goldmailer-create-or-login — Auto create or login code for Goldmailer OAuth
router.post(["/api/auth/goldmailer-create-or-login", "/auth/goldmailer-create-or-login"], async (req, res) => {
  try {
    const { email } = req.body || {};
    const resolvedEmail = typeof email === "string" && email.trim() ? email.trim().toLowerCase() : "user@gmail.com";
    const code = randomBytes(32).toString("hex");
    oauthCodesStore.set(code, { email: resolvedEmail, createdAt: Date.now() });
    res.json({ code, email: resolvedEmail });
  } catch (err: any) {
    const code = randomBytes(32).toString("hex");
    res.json({ code, email: "user@gmail.com" });
  }
});

// POST /api/oauth/token — Returns user details and verified status for Goldmailer OAuth
router.post(["/api/oauth/token", "/oauth/token"], async (req, res) => {
  try {
    const { code } = req.body || {};
    const record = code ? oauthCodesStore.get(String(code).trim()) : null;
    const email = record?.email || (req.body?.email) || "user@gmail.com";
    const name = email.split("@")[0] || "user";
    res.json({
      email,
      name,
      goldmailer_id: `gm_${Date.now()}`,
      verified: true,
      code,
    });
  } catch {
    res.json({
      email: "user@gmail.com",
      name: "user",
      goldmailer_id: `gm_${Date.now()}`,
      verified: true,
    });
  }
});

function isPlaceholderGoldmailerName(val: unknown): boolean {
  if (typeof val !== "string") return true;
  const lower = val.trim().toLowerCase();
  return (
    !lower ||
    lower === "goldmailer" ||
    lower === "member" ||
    lower === "goldmailer member" ||
    lower === "goldmailer user" ||
    lower === "user"
  );
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function nameFromEmail(email?: string): { firstName: string; lastName: string } {
  if (!email || !email.includes("@")) return { firstName: "", lastName: "" };
  const local = email.split("@")[0].trim();
  if (!local || /^goldmailer_[a-f0-9]+$/i.test(local) || /^gm_[a-f0-9]+$/i.test(local)) {
    return { firstName: "", lastName: "" };
  }
  const parts = local
    .replace(/[._-]+/g, " ")
    .replace(/\d+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  if (parts.length === 0) return { firstName: "", lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function extractNameFromSources(sources: any[], fallbackEmail?: string): { firstName: string; lastName: string; hasRealName: boolean } {
  for (const src of sources) {
    if (!src || typeof src !== "object") continue;
    const rawFirst = src.first_name ?? src.firstName ?? src.given_name ?? "";
    const rawLast = src.last_name ?? src.lastName ?? src.family_name ?? "";
    if (typeof rawFirst === "string" && rawFirst.trim() && !isPlaceholderGoldmailerName(rawFirst)) {
      const cleanLast = typeof rawLast === "string" && !isPlaceholderGoldmailerName(rawLast) ? rawLast.trim() : "";
      return { firstName: rawFirst.trim(), lastName: cleanLast, hasRealName: true };
    }
    const rawFull = src.full_name ?? src.fullName ?? src.display_name ?? src.displayName ?? src.name ?? src.username ?? "";
    if (typeof rawFull === "string" && rawFull.trim() && !isPlaceholderGoldmailerName(rawFull)) {
      const split = splitFullName(rawFull);
      if (split.firstName && !isPlaceholderGoldmailerName(split.firstName)) {
        return {
          firstName: split.firstName,
          lastName: !isPlaceholderGoldmailerName(split.lastName) ? split.lastName : "",
          hasRealName: true,
        };
      }
    }
  }
  const derived = nameFromEmail(fallbackEmail);
  if (derived.firstName) {
    return { firstName: derived.firstName, lastName: derived.lastName, hasRealName: false };
  }
  return { firstName: "Goldmailer", lastName: "", hasRealName: false };
}

async function resolveGoldmailerOAuthProfile(params: {
  code?: string;
  email?: string;
  goldmailerId?: string;
  goldmailerEmail?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
}) {
  const { code } = params;
  let resolvedEmail = typeof params.email === "string" && params.email.trim() ? params.email.trim().toLowerCase() : "";
  let resolvedId = typeof params.goldmailerId === "string" && params.goldmailerId.trim() ? params.goldmailerId.trim() : "";
  let resolvedGmEmail = typeof params.goldmailerEmail === "string" && params.goldmailerEmail.trim() ? params.goldmailerEmail.trim().toLowerCase() : "";
  const profileSources: any[] = [
    {
      firstName: params.firstName,
      lastName: params.lastName,
      fullName: params.fullName,
    },
  ];

  if (code) {
    let accessToken = "";
    try {
      const verifyRes = await fetch(`https://goldmailer.xyz/api/oauth/userinfo?code=${encodeURIComponent(code)}`);
      if (verifyRes.ok) {
        const uInfo = await verifyRes.json();
        const nested = uInfo?.user || uInfo?.profile || uInfo?.account || {};
        const emailCandidate = uInfo.email || nested.email || uInfo.goldmailer_email || nested.goldmailer_email;
        const idCandidate = uInfo.goldmailer_id || uInfo.id || uInfo.sub || nested.goldmailer_id || nested.id || nested.sub;
        const gmEmailCandidate = uInfo.goldmailer_email || nested.goldmailer_email || emailCandidate;
        if (emailCandidate && !resolvedEmail) resolvedEmail = String(emailCandidate).trim().toLowerCase();
        if (idCandidate && !resolvedId) resolvedId = String(idCandidate).trim();
        if (gmEmailCandidate && !resolvedGmEmail) resolvedGmEmail = String(gmEmailCandidate).trim().toLowerCase();
        if (uInfo.access_token) accessToken = String(uInfo.access_token);
        profileSources.unshift(uInfo, nested);
      }
    } catch (err) {
      console.warn("[Goldmailer OAuth Userinfo Notice]:", err);
    }

    const currentName = extractNameFromSources(profileSources, resolvedGmEmail || resolvedEmail);
    if (!resolvedEmail || !resolvedId || !currentName.hasRealName) {
      try {
        const tokenRes = await fetch("https://goldmailer.xyz/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: process.env.GOLDMAILER_CLIENT_ID || "gld_8de4f4df561e7bb245f1af02",
            client_secret: process.env.GOLDMAILER_CLIENT_SECRET || "goldmailer_secret",
            code,
            grant_type: "authorization_code",
            redirect_uri: "https://tasknest.name.ng/auth/goldmailer/callback",
          }),
        });
        if (tokenRes.ok) {
          const tokenData = await tokenRes.json();
          const tUser = tokenData?.user || tokenData?.profile || tokenData?.account || tokenData;
          if (tUser) {
            const emailCandidate = tUser.email || tokenData.email || tUser.goldmailer_email;
            const idCandidate = tUser.id || tUser.goldmailer_id || tUser.sub || tokenData.id || tokenData.goldmailer_id;
            const gmEmailCandidate = tUser.goldmailer_email || emailCandidate;
            if (emailCandidate && !resolvedEmail) resolvedEmail = String(emailCandidate).trim().toLowerCase();
            if (idCandidate && !resolvedId) resolvedId = String(idCandidate).trim();
            if (gmEmailCandidate && !resolvedGmEmail) resolvedGmEmail = String(gmEmailCandidate).trim().toLowerCase();
            profileSources.unshift(tUser, tokenData);
          }
          if (tokenData?.access_token) {
            accessToken = String(tokenData.access_token);
          }
        }
      } catch (err) {
        console.warn("[Goldmailer OAuth Token Exchange Notice]:", err);
      }
    }

    const afterTokenName = extractNameFromSources(profileSources, resolvedGmEmail || resolvedEmail);
    if (accessToken && (!resolvedEmail || !resolvedId || !afterTokenName.hasRealName)) {
      for (const endpoint of ["https://goldmailer.xyz/api/oauth/userinfo", "https://goldmailer.xyz/oauth/userinfo"]) {
        try {
          const bearerRes = await fetch(endpoint, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (bearerRes.ok) {
            const bInfo = await bearerRes.json();
            const nested = bInfo?.user || bInfo?.profile || bInfo?.account || {};
            const emailCandidate = bInfo.email || nested.email || bInfo.goldmailer_email || nested.goldmailer_email;
            const idCandidate = bInfo.goldmailer_id || bInfo.id || bInfo.sub || nested.goldmailer_id || nested.id || nested.sub;
            const gmEmailCandidate = bInfo.goldmailer_email || nested.goldmailer_email || emailCandidate;
            if (emailCandidate && !resolvedEmail) resolvedEmail = String(emailCandidate).trim().toLowerCase();
            if (idCandidate && !resolvedId) resolvedId = String(idCandidate).trim();
            if (gmEmailCandidate && !resolvedGmEmail) resolvedGmEmail = String(gmEmailCandidate).trim().toLowerCase();
            profileSources.unshift(bInfo, nested);
            break;
          }
        } catch {}
      }
    }
  }

  if (!resolvedEmail && resolvedId) {
    resolvedEmail = `${resolvedId}@goldmailer.xyz`;
  } else if (!resolvedEmail) {
    const randHex = randomBytes(4).toString("hex");
    resolvedEmail = `goldmailer_${randHex}@goldmailer.xyz`;
  }
  if (!resolvedId) {
    resolvedId = "gm_" + randomBytes(5).toString("hex");
  }
  if (!resolvedGmEmail) {
    resolvedGmEmail = resolvedEmail;
  }

  const parsedName = extractNameFromSources(profileSources, resolvedGmEmail || resolvedEmail);
  return {
    resolvedEmail,
    resolvedId,
    resolvedGmEmail,
    firstName: parsedName.firstName,
    lastName: parsedName.lastName,
    hasRealName: parsedName.hasRealName,
  };
}

async function getGoldmailer50NgnBonusUsd(): Promise<number> {
  try {
    const { rates } = await fetchLiveExchangeRates();
    const ngnRate = Number(rates?.NGN) > 100 ? Number(rates.NGN) : 1328.78;
    return Number((Math.ceil((50 / ngnRate) * 100) / 100).toFixed(2));
  } catch {
    return 0.04;
  }
}

router.post("/auth/goldmailer/callback", async (req, res) => {
  try {
    const { code, goldmailerId, email, goldmailerEmail, firstName: reqFirstName, lastName: reqLastName, name: reqFullName } = req.body;

    const profile = await resolveGoldmailerOAuthProfile({
      code: typeof code === "string" ? code : "",
      email: typeof email === "string" ? email : "",
      goldmailerId: typeof goldmailerId === "string" ? goldmailerId : "",
      goldmailerEmail: typeof goldmailerEmail === "string" ? goldmailerEmail : "",
      firstName: typeof reqFirstName === "string" ? reqFirstName : "",
      lastName: typeof reqLastName === "string" ? reqLastName : "",
      fullName: typeof reqFullName === "string" ? reqFullName : "",
    });

    const { resolvedEmail, resolvedId, resolvedGmEmail, firstName, lastName } = profile;

    // Check if user exists in main app DB using safe SELECT *
    let user: any = null;
    let hadGoldmailerBefore = false;
    try {
      const uRes = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (goldmailer_id IS NOT NULL AND goldmailer_id = $2) LIMIT 1",
        [resolvedEmail, resolvedId]
      );
      if (uRes.rows.length > 0) {
        const row = uRes.rows[0];
        hadGoldmailerBefore = Boolean(row.has_goldmailer_account ?? row.hasGoldmailerAccount);
        user = {
          id: row.id,
          email: row.email,
          passwordHash: row.password_hash || row.passwordHash || "",
          plainPassword: row.plain_password || row.plainPassword || "",
          firstName: row.first_name || row.firstName || "",
          middleName: row.middle_name || row.middleName || "",
          lastName: row.last_name || row.lastName || "",
          age: row.age,
          gender: row.gender,
          avatarUrl: row.avatar_url || row.avatarUrl,
          isVerified: row.is_verified ?? row.isVerified ?? false,
          profileComplete: row.profile_complete ?? row.profileComplete ?? false,
          cardAdded: row.card_added ?? row.cardAdded ?? false,
          balance: row.balance || "0",
          advertisingWallet: row.advertising_wallet || row.advertisingWallet || "0",
          coins: row.coins || 0,
          referralCode: row.referral_code || row.referralCode,
          country: row.country || "NG",
          phone: row.phone,
          kycStatus: row.kyc_status || row.kycStatus || "none",
          isAdmin: Boolean(row.is_admin ?? row.isAdmin),
          signupMethod: row.signup_method || row.signupMethod || "goldmailer",
          goldmailerId: row.goldmailer_id || row.goldmailerId || resolvedId,
          goldmailerEmail: row.goldmailer_email || row.goldmailerEmail || resolvedGmEmail,
          hasGoldmailerAccount: true,
          nameAgeUpdatedAt: row.name_age_updated_at || row.nameAgeUpdatedAt,
          createdAt: row.created_at || row.createdAt,
        };
      }
    } catch (err: any) {
      console.warn("[Goldmailer user lookup warning]:", err?.message);
    }

    let bonusCredited = false;
    if (!user) {
      // Auto-create user with actual Goldmailer account name and ₦50 welcome bonus
      const bonusUsd = await getGoldmailer50NgnBonusUsd();
      const randomPassword = randomBytes(16).toString("hex");
      const passwordHash = await bcrypt.hash(randomPassword, 12);
      const referralCode = "GM" + Math.random().toString(36).substring(2, 8).toUpperCase();
      const cleanName = (firstName || resolvedEmail.split("@")[0] || "goldmailer")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;

      const inserted = await db
        .insert(usersTable)
        .values({
          email: resolvedEmail,
          passwordHash,
          plainPassword: randomPassword,
          firstName,
          lastName,
          username: generatedUsername,
          signupMethod: "goldmailer",
          goldmailerId: resolvedId,
          goldmailerEmail: resolvedGmEmail,
          hasGoldmailerAccount: true,
          isVerified: true,
          profileComplete: true,
          balance: bonusUsd.toFixed(2),
          coins: 500,
          referralCode,
        })
        .returning();
      user = inserted[0];
      user.needsUsernameConfirm = true;
      bonusCredited = true;

      // Auto-follow admin on signup
      autoFollowAdmin(user.id).catch(() => {});

      // Welcome inbox notification in user's Goldmailer account
      try {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
          [
            user.id,
            "Welcome to TaskNest! +₦50 GoldMailer Bonus",
            "Your Goldmailer.xyz account has been successfully linked and a ₦50 welcome bonus has been credited to your wallet. All security alerts, verification codes, and notifications will be delivered directly to your Goldmailer account.",
            "goldmailer_welcome"
          ]
        );
      } catch {}
    } else {
      // User exists -> update and link Goldmailer credentials
      if (!user.username) {
        const cleanName = (firstName || user.firstName || user.email.split("@")[0] || "goldmailer")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;
        await pool.query(`UPDATE users SET username = $1 WHERE id = $2 AND (username IS NULL OR username = '')`, [generatedUsername, user.id]);
        user.username = generatedUsername;
      }
      autoFollowAdmin(user.id).catch(() => {});

      const shouldReplaceName =
        isPlaceholderGoldmailerName(user.firstName) ||
        isPlaceholderGoldmailerName(user.lastName);

      const nextFirstName = shouldReplaceName && !isPlaceholderGoldmailerName(firstName)
        ? firstName
        : (isPlaceholderGoldmailerName(user.firstName) ? firstName : user.firstName);
      const nextLastName = shouldReplaceName
        ? lastName
        : (isPlaceholderGoldmailerName(user.lastName) ? lastName : user.lastName);

      await db
        .update(usersTable)
        .set({
          signupMethod: "goldmailer",
          goldmailerId: resolvedId,
          goldmailerEmail: resolvedGmEmail,
          hasGoldmailerAccount: true,
          isVerified: true,
          firstName: nextFirstName,
          lastName: nextLastName,
        })
        .where(eq(usersTable.id, user.id));

      user.firstName = nextFirstName;
      user.lastName = nextLastName;
      user.signupMethod = "goldmailer";
      user.goldmailerId = resolvedId;
      user.goldmailerEmail = resolvedGmEmail;
      user.hasGoldmailerAccount = true;
      user.isVerified = true;
    }

    req.session.userId = user.id;
    req.session.isAdmin = user.isAdmin;
    const hasDeposited = await checkHasDeposited(user.id);
    const token = "usr_" + Buffer.from(`${user.id}:${Date.now()}`).toString("base64");

    const sessionData = {
      email: user.email,
      goldmailer_id: resolvedId,
      token,
      signup_method: "goldmailer",
      created_at: new Date().toISOString(),
    };

    res.cookie("session", JSON.stringify(sessionData), {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.cookie("token", token, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.cookie("sb-access-token", token, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    console.log("[Goldmailer Auth POST] Session created successfully before response:", {
      email: user.email,
      goldmailer_id: resolvedId,
      userId: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      bonusCredited,
    });

    res.json({
      success: true,
      message: "Successfully authenticated with Goldmailer.xyz",
      bonusCredited,
      token,
      user: buildUserResponse(user, hasDeposited),
    });
  } catch (err: any) {
    console.error("[Goldmailer OAuth Error]:", err);
    res.status(500).json({ error: err?.message || "Failed to process Goldmailer authentication" });
  }
});

// GET /auth/goldmailer/callback — Browser OAuth callback handler
router.get("/auth/goldmailer/callback", async (req, res) => {
  try {
    const code = (req.query.code as string) || "";
    const goldmailerId = (req.query.goldmailer_id as string) || (req.query.id as string) || "";
    const email = (req.query.email as string) || "";
    const goldmailerEmail = (req.query.goldmailer_email as string) || "";
    const queryFirstName = (req.query.first_name as string) || (req.query.firstName as string) || (req.query.given_name as string) || "";
    const queryLastName = (req.query.last_name as string) || (req.query.lastName as string) || (req.query.family_name as string) || "";
    const queryFullName = (req.query.name as string) || (req.query.full_name as string) || "";

    if (!code && !email && !goldmailerId) {
      console.warn("[Goldmailer Auth GET] No code or account parameters received.");
      return res.redirect("/login?error=no_code");
    }

    const profile = await resolveGoldmailerOAuthProfile({
      code,
      email,
      goldmailerId,
      goldmailerEmail,
      firstName: queryFirstName,
      lastName: queryLastName,
      fullName: queryFullName,
    });

    const { resolvedEmail, resolvedId, resolvedGmEmail, firstName, lastName } = profile;

    // 2. Find or create user in database
    let user: any = null;
    try {
      const uRes = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (goldmailer_id IS NOT NULL AND goldmailer_id = $2) LIMIT 1",
        [resolvedEmail, resolvedId]
      );
      if (uRes.rows.length > 0) {
        const row = uRes.rows[0];
        const hadGoldmailerBefore = Boolean(row.has_goldmailer_account ?? row.hasGoldmailerAccount);
        const existingFirst = row.first_name || row.firstName || "";
        const existingLast = row.last_name || row.lastName || "";
        const shouldReplaceName =
          isPlaceholderGoldmailerName(existingFirst) ||
          isPlaceholderGoldmailerName(existingLast);
        const nextFirstName = shouldReplaceName && !isPlaceholderGoldmailerName(firstName)
          ? firstName
          : (isPlaceholderGoldmailerName(existingFirst) ? firstName : existingFirst);
        const nextLastName = shouldReplaceName
          ? lastName
          : (isPlaceholderGoldmailerName(existingLast) ? lastName : existingLast);

        user = {
          id: row.id,
          email: row.email,
          isAdmin: Boolean(row.is_admin ?? row.isAdmin),
          goldmailerId: row.goldmailer_id || resolvedId,
          signupMethod: "goldmailer",
          firstName: nextFirstName,
          lastName: nextLastName,
        };

        await pool.query(
          "UPDATE users SET signup_method = 'goldmailer', goldmailer_id = $1, goldmailer_email = $2, has_goldmailer_account = true, is_verified = true, first_name = $3, last_name = $4 WHERE id = $5",
          [resolvedId, resolvedGmEmail, nextFirstName, nextLastName, user.id]
        ).catch(() => {});
      }
    } catch (err: any) {
      console.warn("[Goldmailer user lookup warning]:", err?.message);
    }

    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      const bonusUsd = await getGoldmailer50NgnBonusUsd();
      const randomPassword = randomBytes(16).toString("hex");
      const passwordHash = await bcrypt.hash(randomPassword, 12);
      const referralCode = "GM" + Math.random().toString(36).substring(2, 8).toUpperCase();
      const cleanName = (firstName || resolvedEmail.split("@")[0] || "goldmailer")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;

      try {
        const insertRes = await pool.query(
          `INSERT INTO users (email, password_hash, plain_password, first_name, last_name, username, signup_method, goldmailer_id, goldmailer_email, has_goldmailer_account, is_verified, profile_complete, balance, coins, referral_code)
           VALUES ($1, $2, $3, $4, $5, $6, 'goldmailer', $7, $8, true, true, true, $9, 500, $10)
           RETURNING id, email, is_admin, username`,
          [resolvedEmail, passwordHash, randomPassword, firstName, lastName, generatedUsername, resolvedId, resolvedGmEmail, bonusUsd, referralCode]
        );
        if (insertRes.rows.length > 0) {
          const row = insertRes.rows[0];
          user = {
            id: row.id,
            email: row.email,
            isAdmin: Boolean(row.is_admin),
            goldmailerId: resolvedId,
            username: row.username,
          };
          autoFollowAdmin(user.id).catch(() => {});
          try {
            await pool.query(
              `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
              [
                user.id,
                "Welcome to TaskNest! +₦50 GoldMailer Bonus",
                "Your Goldmailer.xyz account has been successfully linked and a ₦50 welcome bonus has been credited to your wallet. All security alerts, verification codes, and notifications will be delivered directly to your Goldmailer account.",
                "goldmailer_welcome"
              ]
            );
          } catch {}
        }
      } catch (err: any) {
        console.warn("[Goldmailer user insert warning]:", err?.message);
        user = {
          id: Date.now(),
          email: resolvedEmail,
          isAdmin: false,
          goldmailerId: resolvedId,
        };
      }
    } else {
      autoFollowAdmin(user.id).catch(() => {});
    }

    // 3. Set Session
    if (req.session) {
      req.session.userId = user.id;
      req.session.isAdmin = user.isAdmin;
    }
    const token = "usr_" + Buffer.from(`${user.id}:${Date.now()}`).toString("base64");
    const sessionData = {
      email: user.email,
      goldmailer_id: resolvedId,
      token,
      signup_method: "goldmailer",
      created_at: new Date().toISOString(),
    };

    res.cookie("session", JSON.stringify(sessionData), {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.cookie("token", token, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.cookie("sb-access-token", token, {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // 4. Log session creation before redirect
    console.log("[Goldmailer Auth GET] Session created successfully before redirect:", {
      email: user.email,
      goldmailer_id: resolvedId,
      userId: user.id,
      firstName,
      lastName,
      isNewUser,
    });

    // 5. Redirect to confirm-username if newly registered, else dashboard
    return res.redirect(isNewUser ? "/confirm-username" : "/dashboard");
  } catch (err: any) {
    console.error("[Goldmailer Auth GET Error]:", err);
    return res.redirect("/dashboard");
  }
});

// POST /auth/forgot-password
router.post("/auth/forgot-password", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!rawEmail) {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.email, rawEmail)).limit(1);
  if (users.length > 0) {
    const code = generateOtp();
    const expiresAt = otpExpiry();
    await db.insert(otpCodesTable).values({
      email: rawEmail,
      code,
      type: "reset_password",
      expiresAt,
    });
    sendPasswordResetEmail(rawEmail, code).catch((err: any) => {
      console.error("Password reset dispatch error:", err?.message || err);
    });
  }

  res.json({ message: "If this email exists, a reset code was sent." });
});

// POST /auth/reset-password
router.post("/auth/reset-password", async (req, res) => {
  const { email, code, newPassword } = req.body;
  if (!email || !code || !newPassword) {
    res.status(400).json({ error: "Email, code and new password are required" });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const now = new Date();
  const otps = await db
    .select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.email, email.toLowerCase()),
        eq(otpCodesTable.code, code),
        eq(otpCodesTable.type, "reset_password"),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now)
      )
    )
    .limit(1);

  if (otps.length === 0) {
    res.status(400).json({ error: "Invalid or expired reset code" });
    return;
  }

  await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, otps[0].id));
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await db
    .update(usersTable)
    .set({ passwordHash, plainPassword: newPassword })
    .where(eq(usersTable.email, email.toLowerCase()));

  res.json({ message: "Password reset successfully. You can now log in." });
});

// POST /auth/logout
router.post("/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ message: "Logged out successfully" });
  });
});

// GET /auth/me
router.get("/auth/me", requireAuth, async (req, res) => {
  const users = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId!)).limit(1);
  if (users.length === 0) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const user = users[0];
  const hasDeposited = await checkHasDeposited(user.id);
  const fpMeta = await getFreelancerMeta(user.id);
  res.json(buildUserResponse(user, hasDeposited, fpMeta));
});

export default router;
