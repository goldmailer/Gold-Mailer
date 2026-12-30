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
import { requireAuth, signAuthToken } from "../lib/auth-middleware";
import { routeNotification } from "../lib/notification-router";
import { autoFollowAdmin } from "./social-block-report";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";
import { checkEmailQuality, checkIpQuality, extractClientIp } from "../lib/ipqs";


let multiAccountMigrated = false;
async function ensureMultiAccountSchema() {
  if (multiAccountMigrated) return;
  try {
    await pool.query(`
      DO $$
      DECLARE
        r RECORD;
      BEGIN
        FOR r IN (
          SELECT c.conname
          FROM pg_constraint c
          JOIN pg_class t ON c.conrelid = t.oid
          JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
          WHERE t.relname = 'users'
            AND c.contype = 'u'
            AND array_length(c.conkey, 1) = 1
            AND a.attname = 'email'
        ) LOOP
          EXECUTE 'ALTER TABLE "users" DROP CONSTRAINT IF EXISTS ' || quote_ident(r.conname);
        END LOOP;
      END $$;
    `);
    await pool.query(`DROP INDEX IF EXISTS "users_email_unique";`);
    await pool.query(`DROP INDEX IF EXISTS "users_email_key";`);
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "users_email_account_type_uniq"
      ON "users" (LOWER("email"), COALESCE(LOWER("account_type"), 'earner'));
    `);
    multiAccountMigrated = true;
  } catch (err: any) {
    console.warn("[Multi-Account Migration Warning]:", err?.message);
  }
}
ensureMultiAccountSchema().catch(() => {});

function getAccountTypeLabel(t: string): string {
  if (t === "advertiser") return "Advertiser";
  if (t === "hirer") return "Hiring (Client)";
  if (t === "freelancer") return "Freelancer";
  return "Earner (Worker)";
}

export type AccountType = "earner" | "advertiser" | "hirer" | "freelancer";

function normalizeAccountType(raw: unknown): AccountType {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "advertiser") return "advertiser";
  if (val === "hirer" || val === "hiring" || val === "client") return "hirer";
  if (val === "freelancer") return "freelancer";
  return "earner";
}

function parseExplicitAccountType(raw: unknown): AccountType | undefined {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "earner" || val === "advertiser" || val === "hirer" || val === "freelancer") return val;
  if (val === "hiring" || val === "client") return "hirer";
  if (val === "worker") return "earner";
  return undefined;
}

function buildUserResponse(user: any, hasDeposited: boolean, freelancerMeta?: { id: number; slug: string } | null) {
  const accountType = normalizeAccountType(user.accountType || user.account_type);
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

function saveSession(req: any): Promise<void> {
  return new Promise((resolve) => {
    if (!req?.session || typeof req.session.save !== "function") {
      resolve();
      return;
    }
    req.session.save((err: any) => {
      if (err) console.warn("[Session Save Warning]:", err?.message || err);
      resolve();
    });
  });
}

function mapRawUserRow(row: any): any {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash || row.passwordHash || row.password || "",
    plainPassword: row.plain_password || row.plainPassword || "",
    firstName: row.first_name || row.firstName || "",
    middleName: row.middle_name || row.middleName || null,
    lastName: row.last_name || row.lastName || "",
    age: row.age ?? null,
    gender: row.gender ?? null,
    avatarUrl: row.avatar_url || row.avatarUrl || null,
    isVerified: Boolean(row.is_verified ?? row.isVerified),
    profileComplete: Boolean(row.profile_complete ?? row.profileComplete),
    cardAdded: Boolean(row.card_added ?? row.cardAdded),
    balance: row.balance ?? "0",
    advertisingWallet: row.advertising_wallet ?? row.advertisingWallet ?? "0",
    coins: Number(row.coins ?? 0),
    referralCode: row.referral_code || row.referralCode || null,
    referredBy: row.referred_by || row.referredBy || null,
    country: row.country || "NG",
    phone: row.phone || null,
    kycStatus: row.kyc_status || row.kycStatus || "none",
    isAdmin: Boolean(row.is_admin ?? row.isAdmin),
    accountType: row.account_type || row.accountType || "earner",
    preferredCurrency: row.preferred_currency || row.preferredCurrency || null,
    skills: row.skills || null,
    interests: row.interests || null,
    hireGoals: row.hire_goals || row.hireGoals || null,
    companyName: row.company_name || row.companyName || null,
    budgetRange: row.budget_range || row.budgetRange || null,
    hireCategories: row.hire_categories || row.hireCategories || null,
    freelancerBalance: row.freelancer_balance ?? row.freelancerBalance ?? "0",
    themePreference: row.theme_preference || row.themePreference || "system",
    onboardingStep: Number(row.onboarding_step ?? row.onboardingStep ?? 0),
    bio: row.bio || "",
    username: row.username || null,
    signupMethod: row.signup_method || row.signupMethod || "email",
    goldmailerId: row.goldmailer_id || row.goldmailerId || null,
    goldmailerEmail: row.goldmailer_email || row.goldmailerEmail || null,
    hasGoldmailerAccount: Boolean(row.has_goldmailer_account ?? row.hasGoldmailerAccount),
    instagramHandle: row.instagram_handle || row.instagramHandle || null,
    facebookLink: row.facebook_link || row.facebookLink || null,
    tiktokHandle: row.tiktok_handle || row.tiktokHandle || null,
    youtubeLink: row.youtube_link || row.youtubeLink || null,
    twitterHandle: row.twitter_handle || row.twitterHandle || null,
    telegramHandle: row.telegram_handle || row.telegramHandle || null,
    whatsapp: row.whatsapp || null,
    paystackBankCode: row.paystack_bank_code || row.paystackBankCode || null,
    paystackBankName: row.paystack_bank_name || row.paystackBankName || null,
    paystackAccountNumber: row.paystack_account_number || row.paystackAccountNumber || null,
    paystackAccountName: row.paystack_account_name || row.paystackAccountName || null,
    paystackRecipientCode: row.paystack_recipient_code || row.paystackRecipientCode || null,
    paystackBankCountry: row.paystack_bank_country || row.paystackBankCountry || null,
    paystackBankCurrency: row.paystack_bank_currency || row.paystackBankCurrency || null,
    paystackBankType: row.paystack_bank_type || row.paystackBankType || null,
    paystackLinkedAt: row.paystack_linked_at || row.paystackLinkedAt || null,
    nameAgeUpdatedAt: row.name_age_updated_at || row.nameAgeUpdatedAt || null,
    createdAt: row.created_at || row.createdAt || new Date(),
  };
}

function getAuthCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    path: "/",
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? "none" : "lax") as "none" | "lax",
    partitioned: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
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
  const accountType: AccountType = normalizeAccountType(req.body.accountType);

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
    await ensureMultiAccountSchema();
    const rawCheck = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND COALESCE(LOWER(account_type), 'earner') = $2 LIMIT 1",
      [rawEmail, accountType]
    );
    existing = rawCheck.rows.map((row: any) => ({
      id: row.id,
      email: row.email,
      isVerified: Boolean(row.is_verified ?? row.isVerified),
      referralCode: row.referral_code || row.referralCode,
      referredBy: row.referred_by || row.referredBy,
    }));
  } catch {
    existing = await db.select().from(usersTable).where(and(eq(usersTable.email, rawEmail), eq(usersTable.accountType, accountType))).limit(1).catch(() => []);
  }
  if (existing.length > 0 && existing[0].isVerified) {
    res.status(400).json({ error: `A ${getAccountTypeLabel(accountType)} account already exists for this email. Please sign in or pick a different account type.` });
    return;
  }

  const passwordHash = await bcrypt.hash(rawPassword, 12);
  let userId: number = 0;
  const initialSignupMethod = rawEmail.endsWith("@gmail.com") ? "gmail" : "email";

  try {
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
      await db.update(usersTable).set(updates as any).where(eq(usersTable.id, existing[0].id));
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
  } catch (writeErr: any) {
    console.warn("[Auth Register] Primary write failed, retrying after schema migration:", writeErr?.message);
    try {
      await ensureUsersSchema();
      await ensureMultiAccountSchema();
      if (existing.length > 0 && !existing[0].isVerified) {
        const refCode = existing[0].referralCode || generateReferralCode();
        const refBy = existing[0].referredBy || incomingRef || null;
        await pool.query(
          `UPDATE users SET password_hash = $1, plain_password = $2, country = $3, account_type = $4, signup_method = $5, phone = COALESCE($6, phone), referral_code = $7, referred_by = $8 WHERE id = $9`,
          [passwordHash, rawPassword, country, accountType, initialSignupMethod, rawPhone, refCode, refBy, existing[0].id],
        );
        userId = existing[0].id;
      } else {
        const ins = await pool.query(
          `INSERT INTO users (email, password_hash, plain_password, phone, country, account_type, signup_method, referral_code, referred_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id`,
          [rawEmail, passwordHash, rawPassword, rawPhone, country, accountType, initialSignupMethod, generateReferralCode(), incomingRef || null],
        );
        userId = Number(ins.rows[0]?.id || 0);
      }
    } catch (retryErr: any) {
      console.error("[Auth Register] Insert/update failed after migration:", retryErr?.message || retryErr);
      res.status(500).json({ error: "Unable to create your account right now. Please try again in a moment." });
      return;
    }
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
  const { email, code, accountType: reqVerifyType } = req.body;
  const explicitVerifyType = parseExplicitAccountType(reqVerifyType);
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

  let verifiedUser: any = null;
  let verifyRows: any[] = [];
  if (explicitVerifyType) {
    const vr = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND COALESCE(LOWER(account_type), 'earner') = $2 ORDER BY is_verified ASC, id DESC LIMIT 1",
      [rawEmail, explicitVerifyType]
    );
    verifyRows = vr.rows;
  }
  if (verifyRows.length === 0) {
    const vr = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) ORDER BY is_verified ASC, id DESC LIMIT 1",
      [rawEmail]
    );
    verifyRows = vr.rows;
  }
  const users = verifyRows.map((r: any) => mapRawUserRow(r));
  if (users.length > 0) {
    await db.update(usersTable).set({ isVerified: true }).where(eq(usersTable.id, users[0].id));
    verifiedUser = { ...users[0], isVerified: true };
    req.session.userId = users[0].id;
    req.session.isAdmin = users[0].isAdmin;
    await saveSession(req);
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

  let token: string | undefined;
  let userPayload: any = undefined;
  if (verifiedUser) {
    token = signAuthToken(verifiedUser.id, Boolean(verifiedUser.isAdmin));
    const cookieOpts = getAuthCookieOptions();
    res.cookie("token", token, cookieOpts);
    res.cookie("sb-access-token", token, cookieOpts);
    const hasDeposited = await checkHasDeposited(verifiedUser.id).catch(() => false);
    const fpMeta = await getFreelancerMeta(verifiedUser.id);
    userPayload = buildUserResponse(verifiedUser, hasDeposited, fpMeta);
  }

  res.json({
    success: true,
    message: "Email verified successfully! Your account is activated.",
    email: rawEmail,
    token,
    user: userPayload,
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
  const { email, password, accountType: reqAccountType } = req.body;
  const requestedType = parseExplicitAccountType(reqAccountType);
  if (!email || !password) {
    res.status(401).json({ error: "Email and password are required" });
    return;
  }
  await ensureMultiAccountSchema();
  let users: any[] = [];
  try {
    const rawRes = await pool.query(
      requestedType
        ? "SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND COALESCE(LOWER(account_type), 'earner') = $2 ORDER BY id DESC"
        : "SELECT * FROM users WHERE LOWER(email) = LOWER($1) ORDER BY id ASC",
      requestedType ? [String(email).trim().toLowerCase(), requestedType] : [String(email).trim().toLowerCase()]
    );
    users = rawRes.rows.map((row: any) => ({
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
      accountType: normalizeAccountType(row.account_type),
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
    }));
  } catch (queryErr: any) {
    console.error("[Login Query Error, attempting auto-migration]:", queryErr?.message);
    await ensureUsersSchema().catch(() => {});
    const rawRes = await pool.query(
      requestedType
        ? "SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND COALESCE(LOWER(account_type), 'earner') = $2 ORDER BY id DESC"
        : "SELECT * FROM users WHERE LOWER(email) = LOWER($1) ORDER BY id ASC",
      requestedType ? [String(email).trim().toLowerCase(), requestedType] : [String(email).trim().toLowerCase()]
    );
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
      accountType: normalizeAccountType(row.account_type),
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

  const matchedUsers: any[] = [];
  for (const candidate of users) {
    if (!candidate.passwordHash) continue;
    const ok = await bcrypt.compare(password, candidate.passwordHash).catch(() => false);
    if (ok) matchedUsers.push(candidate);
  }
  if (matchedUsers.length === 0) {
    res.status(401).json({
      error: requestedType
        ? `Invalid password or no ${getAccountTypeLabel(requestedType)} account found for this email.`
        : "Invalid email or password",
    });
    return;
  }
  if (matchedUsers.length > 1 && !requestedType) {
    res.json({
      requiresAccountSelection: true,
      email: String(email).trim().toLowerCase(),
      accounts: matchedUsers.map((u) => ({
        id: Number(u.id),
        accountType: normalizeAccountType(u.accountType),
        label: getAccountTypeLabel(normalizeAccountType(u.accountType)),
        username: u.username || null,
        name: [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.username || u.email,
        avatarUrl: u.avatarUrl || null,
        isVerified: Boolean(u.isVerified),
      })),
    });
    return;
  }
  const user = matchedUsers[0];

  req.session.userId = user.id;
  req.session.isAdmin = user.isAdmin;
  await saveSession(req);
  const hasDeposited = await checkHasDeposited(user.id).catch(() => false);
  const fpMeta = await getFreelancerMeta(user.id);
  const token = signAuthToken(user.id, Boolean(user.isAdmin));
  const cookieOpts = getAuthCookieOptions();
  res.cookie("token", token, cookieOpts);
  res.cookie("sb-access-token", token, cookieOpts);

  res.json({
    message: "Login successful",
    token,
    user: buildUserResponse(user, hasDeposited, fpMeta),
  });
});

// ============================================================================
// GOLDMAILER.XYZ OAUTH INTEGRATION
// ============================================================================

function getAppBaseUrl(req: any): string {
  const configured = (process.env.APP_URL || "").trim().replace(/\/$/, "");
  if (configured) return configured;
  const host = req.get("x-forwarded-host") || req.get("host");
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  if (host) return `${proto}://${host}`;
  return "https://paygigs.online";
}

function getGoldmailerRedirectUri(req: any): string {
  return `${getAppBaseUrl(req)}/auth/goldmailer/callback`;
}

function buildGoldmailerAuthorizeUrl(req: any, state: string): { url?: string; redirectUri: string; error?: string } {
  const clientId = (process.env.GOLDMAILER_CLIENT_ID || "").trim();
  const redirectUri = getGoldmailerRedirectUri(req);
  if (!clientId) {
    return { redirectUri, error: "GOLDMAILER_CLIENT_ID is not configured on the server." };
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "profile email",
    state,
  });
  return {
    url: `https://goldmailer.xyz/oauth/authorize?${params.toString()}`,
    redirectUri,
  };
}

function getDashboardForAccountType(accountType: string): string {
  if (accountType === "hirer") return "/hirer-dashboard";
  if (accountType === "advertiser") return "/advertiser-dashboard";
  if (accountType === "freelancer") return "/freelancer/dashboard";
  return "/earner-dashboard";
}

// GET /auth/goldmailer/start — Redirects directly to the real goldmailer.xyz OAuth consent page
router.get(["/auth/goldmailer/start", "/api/auth/goldmailer/start", "/oauth/authorize", "/api/oauth/authorize"], (req, res) => {
  const rawType = (req.query.account_type as string) || (req.query.accountType as string) || "";
  const accountType = parseExplicitAccountType(rawType);
  const mode = req.query.state === "register" || req.query.mode === "register" ? "register" : "login";
  const nonce = randomBytes(16).toString("hex");
  const statePayload = Buffer.from(
    JSON.stringify({ nonce, mode, accountType: accountType || null, ts: Date.now() }),
    "utf-8"
  ).toString("base64url");

  const built = buildGoldmailerAuthorizeUrl(req, statePayload);
  if (!built.url) {
    console.warn("[Goldmailer OAuth Start] Missing GOLDMAILER_CLIENT_ID env var.");
    const back = mode === "register" ? "/register" : "/login";
    return res.redirect(`${back}?error=goldmailer_not_configured`);
  }

  const cookieOpts = getAuthCookieOptions();
  res.cookie("gm_oauth_state", statePayload, { ...cookieOpts, maxAge: 10 * 60 * 1000 });
  return res.redirect(built.url);
});

router.get(["/auth/goldmailer/url", "/api/auth/goldmailer/url"], (req, res) => {
  const rawType = (req.query.account_type as string) || (req.query.accountType as string) || "";
  const accountType = parseExplicitAccountType(rawType);
  const nonce = randomBytes(16).toString("hex");
  const statePayload = Buffer.from(
    JSON.stringify({ nonce, mode: "login", accountType: accountType || null, ts: Date.now() }),
    "utf-8"
  ).toString("base64url");
  const built = buildGoldmailerAuthorizeUrl(req, statePayload);
  if (!built.url) {
    res.status(503).json({
      error: "Gold-Mailer OAuth is not configured yet. Please set GOLDMAILER_CLIENT_ID and GOLDMAILER_CLIENT_SECRET.",
      configured: false,
      redirectUri: built.redirectUri,
    });
    return;
  }
  const cookieOpts = getAuthCookieOptions();
  res.cookie("gm_oauth_state", statePayload, { ...cookieOpts, maxAge: 10 * 60 * 1000 });
  res.json({ url: built.url, configured: true, redirectUri: built.redirectUri });
});

function parseCookieHeader(req: any, name: string): string | undefined {
  const raw = req?.headers?.cookie;
  if (!raw || typeof raw !== "string") return undefined;
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return undefined;
}

function decodeOAuthState(raw?: string): { nonce?: string; mode?: string; accountType?: AccountType } {
  if (!raw || typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf-8"));
    return {
      nonce: typeof parsed?.nonce === "string" ? parsed.nonce : undefined,
      mode: typeof parsed?.mode === "string" ? parsed.mode : undefined,
      accountType: parseExplicitAccountType(parsed?.accountType),
    };
  } catch {
    return {};
  }
}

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
  code: string;
  redirectUri: string;
}) {
  const { code, redirectUri } = params;
  const clientId = (process.env.GOLDMAILER_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOLDMAILER_CLIENT_SECRET || "").trim();

  if (!code) {
    throw new Error("Missing OAuth authorization code from Gold-Mailer.");
  }
  if (!clientId || !clientSecret) {
    throw new Error("Gold-Mailer OAuth credentials (GOLDMAILER_CLIENT_ID / GOLDMAILER_CLIENT_SECRET) are not configured on the server.");
  }

  let resolvedEmail = "";
  let resolvedId = "";
  let resolvedGmEmail = "";
  let accessToken = "";
  const profileSources: any[] = [];

  // 1. Exchange authorization code for access token & user payload via official goldmailer.xyz endpoint
  const tokenRes = await fetch("https://goldmailer.xyz/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => "");
    console.warn("[Goldmailer OAuth Token Exchange Failed]:", tokenRes.status, errText.slice(0, 300));
    throw new Error("Failed to verify authorization code with Gold-Mailer.");
  }

  const tokenData: any = await tokenRes.json().catch(() => null);
  if (tokenData) {
    const tUser = tokenData?.user || tokenData?.profile || tokenData?.account || tokenData;
    const emailCandidate = tUser?.email || tokenData?.email || tUser?.goldmailer_email;
    const idCandidate = tUser?.id || tUser?.goldmailer_id || tUser?.sub || tokenData?.id || tokenData?.goldmailer_id;
    const gmEmailCandidate = tUser?.goldmailer_email || emailCandidate;
    if (emailCandidate) resolvedEmail = String(emailCandidate).trim().toLowerCase();
    if (idCandidate) resolvedId = String(idCandidate).trim();
    if (gmEmailCandidate) resolvedGmEmail = String(gmEmailCandidate).trim().toLowerCase();
    if (tokenData?.access_token) accessToken = String(tokenData.access_token);
    profileSources.push(tUser, tokenData);
  }

  // 2. Fetch userinfo via Bearer access token if profile fields are incomplete
  const afterTokenName = extractNameFromSources(profileSources, resolvedGmEmail || resolvedEmail);
  if (accessToken && (!resolvedEmail || !resolvedId || !afterTokenName.hasRealName)) {
    for (const endpoint of ["https://goldmailer.xyz/api/oauth/userinfo", "https://goldmailer.xyz/oauth/userinfo"]) {
      try {
        const bearerRes = await fetch(endpoint, {
          headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        if (bearerRes.ok) {
          const bInfo: any = await bearerRes.json().catch(() => null);
          if (bInfo) {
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
        }
      } catch {}
    }
  }

  if (!resolvedEmail && !resolvedId) {
    throw new Error("Gold-Mailer did not return a verified account identity.");
  }
  if (!resolvedEmail && resolvedId) {
    resolvedEmail = `${resolvedId}@goldmailer.xyz`;
  }
  if (!resolvedId) {
    resolvedId = `gm_${resolvedEmail}`;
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
    const {
      code,
      state,
      accountType: reqAccountType,
    } = req.body || {};

    const cleanCode = typeof code === "string" ? code.trim() : "";
    if (!cleanCode) {
      res.status(400).json({ error: "Missing Gold-Mailer OAuth authorization code." });
      return;
    }

    const stateData = decodeOAuthState(typeof state === "string" ? state : parseCookieHeader(req, "gm_oauth_state"));
    const explicitAccountType: AccountType | undefined =
      parseExplicitAccountType(reqAccountType) || stateData.accountType;

    const profile = await resolveGoldmailerOAuthProfile({
      code: cleanCode,
      redirectUri: getGoldmailerRedirectUri(req),
    });

    const { resolvedEmail, resolvedId, resolvedGmEmail, firstName, lastName } = profile;

    // Check if user exists in main app DB using safe SELECT *
    let user: any = null;
    try {
      const uRes = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (goldmailer_id IS NOT NULL AND goldmailer_id = $2) LIMIT 1",
        [resolvedEmail, resolvedId]
      );
      if (uRes.rows.length > 0) {
        user = mapRawUserRow(uRes.rows[0]);
      }
    } catch (err: any) {
      console.warn("[Goldmailer user lookup warning]:", err?.message);
    }

    let bonusCredited = false;
    let needsAccountType = false;
    if (!user) {
      const bonusUsd = await getGoldmailer50NgnBonusUsd();
      const randomPassword = randomBytes(16).toString("hex");
      const passwordHash = await bcrypt.hash(randomPassword, 12);
      const referralCode = "GM" + Math.random().toString(36).substring(2, 8).toUpperCase();
      const cleanName = (firstName || resolvedEmail.split("@")[0] || "goldmailer")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;
      const initialAccountType: AccountType = explicitAccountType || "earner";
      needsAccountType = !explicitAccountType;

      try {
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
            accountType: initialAccountType,
            onboardingStep: explicitAccountType ? 1 : 0,
            balance: bonusUsd.toFixed(2),
            coins: 500,
            referralCode,
          })
          .returning();
        user = inserted[0];
      } catch (insertErr: any) {
        console.warn("[Goldmailer insert warning, retrying after migration]:", insertErr?.message);
        await ensureUsersSchema();
        const ins = await pool.query(
          `INSERT INTO users (email, password_hash, plain_password, first_name, last_name, username, signup_method, goldmailer_id, goldmailer_email, has_goldmailer_account, is_verified, profile_complete, account_type, onboarding_step, balance, coins, referral_code)
           VALUES ($1, $2, $3, $4, $5, $6, 'goldmailer', $7, $8, true, true, true, $9, $10, $11, 500, $12)
           RETURNING *`,
          [resolvedEmail, passwordHash, randomPassword, firstName, lastName, generatedUsername, resolvedId, resolvedGmEmail, initialAccountType, explicitAccountType ? 1 : 0, bonusUsd.toFixed(2), referralCode],
        );
        user = mapRawUserRow(ins.rows[0]);
      }

      user.needsUsernameConfirm = true;
      bonusCredited = true;

      autoFollowAdmin(user.id).catch(() => {});

      try {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
          [
            user.id,
            "Welcome to PayGigs! +₦50 GoldMailer Bonus",
            "Your Goldmailer.xyz account has been successfully linked and a ₦50 welcome bonus has been credited to your wallet. All security alerts, verification codes, and notifications will be delivered directly to your Goldmailer account.",
            "goldmailer_welcome"
          ]
        );
      } catch {}
    } else {
      if (!user.username) {
        const cleanName = (firstName || user.firstName || user.email.split("@")[0] || "goldmailer")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;
        await pool.query(`UPDATE users SET username = $1 WHERE id = $2 AND (username IS NULL OR username = '')`, [generatedUsername, user.id]).catch(() => {});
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

      await pool.query(
        `UPDATE users SET signup_method = 'goldmailer', goldmailer_id = $1, goldmailer_email = $2, has_goldmailer_account = true, is_verified = true, first_name = $3, last_name = $4 WHERE id = $5`,
        [resolvedId, resolvedGmEmail, nextFirstName, nextLastName, user.id],
      ).catch(() => {});

      user.firstName = nextFirstName;
      user.lastName = nextLastName;
      user.signupMethod = "goldmailer";
      user.goldmailerId = resolvedId;
      user.goldmailerEmail = resolvedGmEmail;
      user.hasGoldmailerAccount = true;
      user.isVerified = true;
    }

    req.session.userId = user.id;
    req.session.isAdmin = Boolean(user.isAdmin);
    req.session.pendingAccountTypeChoice = needsAccountType;
    await saveSession(req);

    const hasDeposited = await checkHasDeposited(user.id).catch(() => false);
    const fpMeta = await getFreelancerMeta(user.id);
    const token = signAuthToken(user.id, Boolean(user.isAdmin));
    const cookieOpts = getAuthCookieOptions();

    res.clearCookie("gm_oauth_state", { path: "/" });
    res.cookie("token", token, cookieOpts);
    res.cookie("sb-access-token", token, cookieOpts);

    console.log("[Goldmailer Auth POST] Session created successfully:", {
      email: user.email,
      goldmailer_id: resolvedId,
      userId: user.id,
      accountType: user.accountType,
      needsAccountType,
      bonusCredited,
    });

    res.json({
      success: true,
      message: "Successfully authenticated with Goldmailer.xyz",
      bonusCredited,
      needsAccountType,
      token,
      user: buildUserResponse(user, hasDeposited, fpMeta),
    });
  } catch (err: any) {
    console.error("[Goldmailer OAuth Error]:", err?.message || err);
    res.status(400).json({ error: err?.message || "Failed to process Gold-Mailer authentication. Please try again." });
  }
});

// GET /auth/goldmailer/callback — Browser OAuth callback handler
router.get("/auth/goldmailer/callback", async (req, res) => {
  try {
    const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
    const queryState = typeof req.query.state === "string" ? req.query.state : "";
    const cookieState = parseCookieHeader(req, "gm_oauth_state") || "";
    const queryAccountType = (req.query.account_type as string) || (req.query.accountType as string) || "";

    if (!code) {
      if (req.query.choose_account_type === "1") {
        // Allow SPA route /auth/goldmailer/callback?choose_account_type=1 to render account selector
        return res.redirect("/setup-profile");
      }
      console.warn("[Goldmailer Auth GET] No authorization code received.");
      return res.redirect("/login?error=no_code");
    }

    const decodedState = decodeOAuthState(queryState || cookieState);
    if (cookieState && queryState && cookieState !== queryState) {
      console.warn("[Goldmailer Auth GET] OAuth state mismatch.");
      return res.redirect("/login?error=goldmailer_state_mismatch");
    }

    const explicitAccountType: AccountType | undefined =
      parseExplicitAccountType(queryAccountType) || decodedState.accountType;

    const profile = await resolveGoldmailerOAuthProfile({
      code,
      redirectUri: getGoldmailerRedirectUri(req),
    });

    const { resolvedEmail, resolvedId, resolvedGmEmail, firstName, lastName } = profile;

    let user: any = null;
    try {
      const uRes = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (goldmailer_id IS NOT NULL AND goldmailer_id = $2) LIMIT 1",
        [resolvedEmail, resolvedId]
      );
      if (uRes.rows.length > 0) {
        const row = uRes.rows[0];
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
          ...mapRawUserRow(row),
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
    let needsAccountType = false;
    if (!user) {
      isNewUser = true;
      needsAccountType = !explicitAccountType;
      const initialAccountType: AccountType = explicitAccountType || "earner";
      const bonusUsd = await getGoldmailer50NgnBonusUsd();
      const randomPassword = randomBytes(16).toString("hex");
      const passwordHash = await bcrypt.hash(randomPassword, 12);
      const referralCode = "GM" + Math.random().toString(36).substring(2, 8).toUpperCase();
      const cleanName = (firstName || resolvedEmail.split("@")[0] || "goldmailer")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;

      await ensureUsersSchema().catch(() => {});
      try {
        const insertRes = await pool.query(
          `INSERT INTO users (email, password_hash, plain_password, first_name, last_name, username, signup_method, goldmailer_id, goldmailer_email, has_goldmailer_account, is_verified, profile_complete, account_type, onboarding_step, balance, coins, referral_code)
           VALUES ($1, $2, $3, $4, $5, $6, 'goldmailer', $7, $8, true, true, true, $9, $10, $11, 500, $12)
           RETURNING *`,
          [resolvedEmail, passwordHash, randomPassword, firstName, lastName, generatedUsername, resolvedId, resolvedGmEmail, initialAccountType, explicitAccountType ? 1 : 0, bonusUsd.toFixed(2), referralCode]
        );
        if (insertRes.rows.length > 0) {
          user = mapRawUserRow(insertRes.rows[0]);
          autoFollowAdmin(user.id).catch(() => {});
          try {
            await pool.query(
              `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
              [
                user.id,
                "Welcome to PayGigs! +₦50 GoldMailer Bonus",
                "Your Goldmailer.xyz account has been successfully linked and a ₦50 welcome bonus has been credited to your wallet. All security alerts, verification codes, and notifications will be delivered directly to your Goldmailer account.",
                "goldmailer_welcome"
              ]
            );
          } catch {}
        }
      } catch (err: any) {
        console.error("[Goldmailer user insert error]:", err?.message);
        return res.redirect("/login?error=goldmailer_signup_failed");
      }
    } else {
      autoFollowAdmin(user.id).catch(() => {});
    }

    if (req.session) {
      req.session.userId = user.id;
      req.session.isAdmin = Boolean(user.isAdmin);
      req.session.pendingAccountTypeChoice = needsAccountType;
      await saveSession(req);
    }
    const token = signAuthToken(user.id, Boolean(user.isAdmin));
    const cookieOpts = getAuthCookieOptions();

    res.clearCookie("gm_oauth_state", { path: "/" });
    res.cookie("token", token, cookieOpts);
    res.cookie("sb-access-token", token, cookieOpts);

    console.log("[Goldmailer Auth GET] Session created successfully before redirect:", {
      email: user.email,
      goldmailer_id: resolvedId,
      userId: user.id,
      accountType: user.accountType,
      isNewUser,
      needsAccountType,
    });

    if (needsAccountType) {
      return res.redirect("/setup-profile?choose_account_type=1");
    }
    if (isNewUser) {
      if (user.accountType === "freelancer") return res.redirect("/freelancer/setup");
      return res.redirect("/setup-profile");
    }
    return res.redirect(getDashboardForAccountType(user.accountType));
  } catch (err: any) {
    console.error("[Goldmailer Auth GET Error]:", err?.message || err);
    return res.redirect("/login?error=goldmailer_auth_failed");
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

// POST /auth/choose-account-type — One-time Earner, Advertiser, or Freelancer Hiring choice after Gold-Mailer login
router.post("/auth/choose-account-type", requireAuth, async (req, res) => {
  try {
    const accountType = parseExplicitAccountType(req.body?.accountType) || null;
    if (!accountType) {
      res.status(400).json({ error: "Please choose Earner, Advertiser, Freelancer, or Hiring (Client)." });
      return;
    }
    const userId = req.session.userId!;
    const currentRes = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [userId]);
    if (currentRes.rows.length === 0) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    const currentRow = currentRes.rows[0];
    const canChooseOnce =
      Boolean(req.session.pendingAccountTypeChoice) ||
      !Boolean(currentRow.profile_complete) ||
      (String(currentRow.signup_method || "") === "goldmailer" && Number(currentRow.onboarding_step ?? 0) === 0);

    if (!canChooseOnce) {
      res.status(403).json({ error: "Account type has already been selected for this account." });
      return;
    }

    const updated = await pool.query(
      "UPDATE users SET account_type = $1, onboarding_step = GREATEST(COALESCE(onboarding_step, 0), 1) WHERE id = $2 RETURNING *",
      [accountType, userId],
    );
    req.session.pendingAccountTypeChoice = false;
    await saveSession(req);
    const user = mapRawUserRow(updated.rows[0] || { ...currentRow, account_type: accountType, onboarding_step: 1 });
    const hasDeposited = await checkHasDeposited(user.id).catch(() => false);
    const fpMeta = await getFreelancerMeta(user.id);
    res.json({ success: true, user: buildUserResponse(user, hasDeposited, fpMeta) });
  } catch (err: any) {
    console.error("[Choose Account Type Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to save account type. Please try again." });
  }
});

// POST /auth/logout
router.post("/auth/logout", (req, res) => {
  const isProd = process.env.NODE_ENV === "production";
  const clearOpts = {
    path: "/",
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? "none" : "lax") as "none" | "lax",
  };
  const finish = () => {
    res.clearCookie("connect.sid", clearOpts);
    res.clearCookie("session", clearOpts);
    res.clearCookie("token", clearOpts);
    res.clearCookie("sb-access-token", clearOpts);
    res.clearCookie("session", { path: "/" });
    res.clearCookie("token", { path: "/" });
    res.clearCookie("sb-access-token", { path: "/" });
    res.json({ message: "Logged out successfully" });
  };
  if (req.session && typeof req.session.destroy === "function") {
    req.session.destroy(() => finish());
  } else {
    finish();
  }
});

// GET /auth/me
router.get("/auth/me", requireAuth, async (req, res) => {
  let user: any = null;
  try {
    const users = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId!)).limit(1);
    user = users[0] || null;
  } catch (err: any) {
    console.warn("[GET /auth/me] Drizzle select failed, falling back to SELECT *:", err?.message);
    await ensureUsersSchema().catch(() => {});
    const rawRes = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [req.session.userId!]);
    if (rawRes.rows.length > 0) {
      user = mapRawUserRow(rawRes.rows[0]);
    }
  }
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  const hasDeposited = await checkHasDeposited(user.id).catch(() => false);
  const fpMeta = await getFreelancerMeta(user.id);
  res.json(buildUserResponse(user, hasDeposited, fpMeta));
});

export default router;
