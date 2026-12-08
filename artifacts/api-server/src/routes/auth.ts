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

function buildUserResponse(user: any, hasDeposited: boolean) {
  return {
    id: user.id,
    email: user.email,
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
    balance: parseFloat(user.balance),
    advertisingWallet: parseFloat(user.advertisingWallet || user.advertising_wallet || "0"),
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
  const country = typeof req.body.country === "string" && req.body.country.trim() ? req.body.country.trim().toUpperCase() : "NG";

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
          "Verify Your Task Nest Account",
          `Welcome to Task Nest! Your email verification code is ${code}. It expires in 10 minutes.`,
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
  const token = "usr_" + Buffer.from(`${user.id}:${Date.now()}`).toString("base64");

  res.json({
    message: "Login successful",
    token,
    user: buildUserResponse(user, hasDeposited),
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

router.post("/auth/goldmailer/callback", async (req, res) => {
  try {
    const { code, goldmailerId, email, goldmailerEmail, lastName } = req.body;
    let firstName = typeof req.body?.firstName === "string" ? req.body.firstName : "";

    let resolvedEmail = typeof email === "string" && email.trim() ? email.trim().toLowerCase() : "";
    let resolvedId = typeof goldmailerId === "string" && goldmailerId.trim() ? goldmailerId.trim() : "";
    let resolvedGmEmail = typeof goldmailerEmail === "string" && goldmailerEmail.trim() ? goldmailerEmail.trim().toLowerCase() : "";

    // If an authorization code is provided, verify with Goldmailer userinfo API
    if (code && (!resolvedEmail || !resolvedId)) {
      try {
        const verifyRes = await fetch(`https://goldmailer.xyz/api/oauth/userinfo?code=${encodeURIComponent(code)}`);
        if (verifyRes.ok) {
          const uInfo = await verifyRes.json();
          const emailCandidate = uInfo.email || uInfo.user?.email;
          const idCandidate = uInfo.goldmailer_id || uInfo.id || uInfo.user?.goldmailer_id || uInfo.user?.id;
          if (emailCandidate) resolvedEmail = String(emailCandidate).trim().toLowerCase();
          if (idCandidate) resolvedId = String(idCandidate).trim();
          if (uInfo.name && !firstName) firstName = uInfo.name;
        }
      } catch (err) {
        console.warn("[Goldmailer OAuth Userinfo Notice]:", err);
      }

      if (!resolvedEmail || !resolvedId) {
        try {
          const tokenRes = await fetch("https://goldmailer.xyz/oauth/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              client_id: process.env.GOLDMAILER_CLIENT_ID || "gld_8de4f4df561e7bb245f1af02",
              client_secret: process.env.GOLDMAILER_CLIENT_SECRET || "goldmailer_secret",
              code,
              grant_type: "authorization_code",
            }),
          });
          if (tokenRes.ok) {
            const tokenData = await tokenRes.json();
            if (tokenData?.user) {
              resolvedEmail = resolvedEmail || tokenData.user.email?.toLowerCase();
              resolvedId = resolvedId || String(tokenData.user.id || tokenData.user.goldmailer_id);
              resolvedGmEmail = resolvedGmEmail || tokenData.user.goldmailer_email || tokenData.user.email;
            }
          }
        } catch (err) {
          console.warn("[Goldmailer OAuth Token Exchange Notice]:", err);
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

    // Check if user exists in main app DB using safe SELECT *
    let user: any = null;
    try {
      const uRes = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (goldmailer_id IS NOT NULL AND goldmailer_id = $2) LIMIT 1",
        [resolvedEmail, resolvedId]
      );
      if (uRes.rows.length > 0) {
        const row = uRes.rows[0];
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

    if (!user) {
      // Auto-create user using Gold-Mailer repo logic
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
          firstName: firstName || "Goldmailer",
          lastName: lastName || "Member",
          username: generatedUsername,
          signupMethod: "goldmailer",
          goldmailerId: resolvedId,
          goldmailerEmail: resolvedGmEmail,
          hasGoldmailerAccount: true,
          isVerified: true,
          profileComplete: true,
          balance: "0",
          coins: 500,
          referralCode,
        })
        .returning();
      user = inserted[0];
      user.needsUsernameConfirm = true;

      // Auto-follow admin on signup
      autoFollowAdmin(user.id).catch(() => {});

      // Welcome inbox notification in user's Goldmailer account
      try {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
          [
            user.id,
            "Welcome to TaskNest via GoldMailer!",
            "Your Goldmailer.xyz account has been successfully linked. All security alerts, verification codes, and notifications will be delivered directly to your Goldmailer account.",
            "goldmailer_welcome"
          ]
        );
      } catch {}
    } else {
      // User exists -> update and link Goldmailer credentials
      if (!user.username) {
        const cleanName = (user.firstName || user.email.split("@")[0] || "goldmailer")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        const generatedUsername = `${cleanName || "user"}_${Math.floor(1000 + Math.random() * 9000)}`;
        await pool.query(`UPDATE users SET username = $1 WHERE id = $2 AND (username IS NULL OR username = '')`, [generatedUsername, user.id]);
        user.username = generatedUsername;
      }
      autoFollowAdmin(user.id).catch(() => {});

      await db
        .update(usersTable)
        .set({
          signupMethod: "goldmailer",
          goldmailerId: resolvedId,
          goldmailerEmail: resolvedGmEmail,
          hasGoldmailerAccount: true,
          isVerified: true,
        })
        .where(eq(usersTable.id, user.id));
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
    });

    res.json({
      success: true,
      message: "Successfully authenticated with Goldmailer.xyz",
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
    let goldmailerId = (req.query.goldmailer_id as string) || (req.query.id as string) || "";
    let email = (req.query.email as string) || "";
    let firstName = "Goldmailer";

    if (!code && !email && !goldmailerId) {
      console.warn("[Goldmailer Auth GET] No code or account parameters received.");
      return res.redirect("/login?error=no_code");
    }

    let resolvedEmail = typeof email === "string" && email.trim() ? email.trim().toLowerCase() : "";
    let resolvedId = typeof goldmailerId === "string" && goldmailerId.trim() ? goldmailerId.trim() : "";

    // 1. If code is provided, verify with Goldmailer userinfo API
    if (code && (!resolvedEmail || !resolvedId)) {
      try {
        const verifyRes = await fetch(`https://goldmailer.xyz/api/oauth/userinfo?code=${encodeURIComponent(code)}`);
        if (verifyRes.ok) {
          const uInfo = await verifyRes.json();
          const emailCandidate = uInfo.email || uInfo.user?.email;
          const idCandidate = uInfo.goldmailer_id || uInfo.id || uInfo.user?.goldmailer_id || uInfo.user?.id;
          if (emailCandidate) resolvedEmail = String(emailCandidate).trim().toLowerCase();
          if (idCandidate) resolvedId = String(idCandidate).trim();
          if (uInfo.name) firstName = uInfo.name;
        }
      } catch (err) {
        console.warn("[Goldmailer OAuth GET Userinfo Notice]:", err);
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

    // 2. Find or create user in database
    let user: any = null;
    try {
      const uRes = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR (goldmailer_id IS NOT NULL AND goldmailer_id = $2) LIMIT 1",
        [resolvedEmail, resolvedId]
      );
      if (uRes.rows.length > 0) {
        const row = uRes.rows[0];
        user = {
          id: row.id,
          email: row.email,
          isAdmin: Boolean(row.is_admin ?? row.isAdmin),
          goldmailerId: row.goldmailer_id || resolvedId,
          signupMethod: "goldmailer",
        };
        await pool.query(
          "UPDATE users SET signup_method = 'goldmailer', goldmailer_id = $1, has_goldmailer_account = true, is_verified = true WHERE id = $2",
          [resolvedId, user.id]
        ).catch(() => {});
      }
    } catch (err: any) {
      console.warn("[Goldmailer user lookup warning]:", err?.message);
    }

    let isNewUser = false;
    if (!user) {
      isNewUser = true;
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
           VALUES ($1, $2, $3, $4, $5, $6, 'goldmailer', $7, $8, true, true, true, 0, 500, $9)
           RETURNING id, email, is_admin, username`,
          [resolvedEmail, passwordHash, randomPassword, firstName, "Member", generatedUsername, resolvedId, resolvedEmail, referralCode]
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
                "Welcome to TaskNest via GoldMailer!",
                "Your Goldmailer.xyz account has been successfully linked. All security alerts, verification codes, and notifications will be delivered directly to your Goldmailer account.",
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
  res.json(buildUserResponse(user, hasDeposited));
});

export default router;
