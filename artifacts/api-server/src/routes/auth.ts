import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db, usersTable, otpCodesTable, transactionsTable, pool } from "@workspace/db";
import { eq, and, gt, count, inArray, sql } from "drizzle-orm";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendAdminNewSignupEmail,
  sendUserAccountVerifiedEmail,
} from "../lib/email";
import {
  sendLoginOtpWhatsApp,
  sendRegistrationOtpWhatsApp,
  formatWhatsAppPhone,
  sendWhatsAppOTP,
} from "../lib/whisper360";
import { requireAuth } from "../lib/auth-middleware";
import { formatE164, sendWhatsAppOtpMeta } from "../lib/whatsapp";

function buildUserResponse(user: any, hasDeposited: boolean) {
  return {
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
    advertisingWallet: parseFloat(user.advertisingWallet || user.advertising_wallet || "0"),
    coins: Number(user.coins) || 0,
    hasDeposited,
    referralCode: user.referralCode,
    country: user.country ?? "NG",
    phone: user.phone ?? null,
    kycStatus: user.kycStatus ?? "none",
    isAdmin: Boolean(user.isAdmin),
    instagramHandle: user.instagramHandle ?? null,
    facebookLink: user.facebookLink ?? null,
    tiktokHandle: user.tiktokHandle ?? null,
    youtubeLink: user.youtubeLink ?? null,
    twitterHandle: user.twitterHandle ?? null,
    telegramHandle: user.telegramHandle ?? null,
    whatsapp: user.whatsapp ?? null,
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
// Step 1: User registers with Email & Password. Verification code dispatched to Email.
router.post("/auth/register", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawPassword = typeof req.body.password === "string" ? req.body.password : "";
  const rawPhone = typeof req.body.phone === "string" ? req.body.phone.trim() : (typeof req.body.phoneNumber === "string" ? req.body.phoneNumber.trim() : "");
  const country = typeof req.body.country === "string" && req.body.country.trim() ? req.body.country.trim().toUpperCase() : "NG";
  const incomingRef = typeof req.body.referralCode === "string" ? req.body.referralCode.trim() : undefined;

  if (!rawEmail || !rawPassword) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }
  if (rawPassword.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return;
  }

  const existing = await db.select().from(usersTable).where(eq(usersTable.email, rawEmail)).limit(1);
  if (existing.length > 0 && existing[0].isVerified) {
    res.status(400).json({ error: "Email is already registered and verified. Please sign in." });
    return;
  }

  const passwordHash = await bcrypt.hash(rawPassword, 12);
  let userId: number = 0;

  let formattedPhone: string | null = null;
  if (rawPhone) {
    formattedPhone = formatWhatsAppPhone(rawPhone, country);
  }

  if (existing.length > 0 && !existing[0].isVerified) {
    // Unverified existing account - update credentials and resend verification code
    const updates: Record<string, unknown> = {
      passwordHash,
      plainPassword: rawPassword,
      country,
    };
    if (formattedPhone) updates.phone = formattedPhone;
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
        phone: formattedPhone || null,
        country,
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

  // Send email verification via Resend
  let emailSent = false;
  try {
    const response = await sendVerificationEmail(rawEmail, code);
    console.log("RESEND RESPONSE:", response);
    emailSent = true;
  } catch (err: any) {
    console.error("RESEND ERROR:", err?.message || err);
    req.log.error({ err }, "Failed to send verification email");
    req.log.warn({ email: rawEmail, otp: code }, "EMAIL FAILED — OTP code for manual use");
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
// Step 1 verification: User verifies their email address with the 6-digit code.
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
    req.session.userId = users[0].id;
    req.session.isAdmin = users[0].isAdmin;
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
    message: "Email verified successfully! Please enter and verify your WhatsApp phone number next.",
    email: rawEmail,
    requiresPhoneVerification: true,
  });
});

// POST /auth/send-otp
// Dispatches WhatsApp OTP via WhatsApp Cloud API template
router.post("/auth/send-otp", async (req, res) => {
  try {
    const rawPhone =
      typeof req.body.phone === "string"
        ? req.body.phone.trim()
        : typeof req.body.phoneNumber === "string"
        ? req.body.phoneNumber.trim()
        : "";
    if (!rawPhone) {
      res.status(400).json({ error: "Phone number is required." });
      return;
    }

    const formatted_phone = formatE164(rawPhone);
    const code = req.body.code ? String(req.body.code) : generateOtp();

    const result = await sendWhatsAppOtpMeta(formatted_phone, code);

    console.log(`WhatsApp OTP sent to ${formatted_phone}, code: ${code} - Check phone now`);

    res.json({
      success: true,
      formatted_phone,
      message_id: result.message_id || `msg_${Date.now()}`,
      code,
      message: `WhatsApp OTP sent to ${formatted_phone}, code: ${code} - Check phone now`,
    });
  } catch (err: any) {
    console.error("[POST /auth/send-otp Error]:", err);
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

// POST /auth/send-phone-otp
// Step 2: User provides country + WhatsApp phone number; Whisper360 sends 6-digit OTP.
router.post("/auth/send-phone-otp", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawPhone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
  const country = typeof req.body.country === "string" && req.body.country.trim() ? req.body.country.trim().toUpperCase() : "NG";
  const dialCode = typeof req.body.dialCode === "string" ? req.body.dialCode.trim() : "";

  // Target user identifier: from body email or current session
  const targetEmail = rawEmail || (req.session.userId ? (await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId)).limit(1))[0]?.email : "");

  if (!targetEmail) {
    res.status(400).json({ error: "User email or active session is required." });
    return;
  }

  if (!rawPhone) {
    res.status(400).json({ error: "WhatsApp phone number is required." });
    return;
  }

  const formattedPhone = formatWhatsAppPhone(rawPhone, dialCode || country);
  if (!formattedPhone || formattedPhone.length < 8) {
    res.status(400).json({ error: "Please enter a valid WhatsApp phone number." });
    return;
  }

  // Anti-Spam Check: Ensure this phone number is not already verified on another account
  const existingPhoneUser = await db
    .select()
    .from(usersTable)
    .where(
      and(
        eq(usersTable.phone, formattedPhone),
        eq(usersTable.isVerified, true)
      )
    )
    .limit(1);

  if (existingPhoneUser.length > 0 && existingPhoneUser[0].email !== targetEmail) {
    res.status(400).json({
      error: "This phone number is already verified on another account. Each account requires a unique WhatsApp number.",
    });
    return;
  }

  // Update user's phone and country in DB
  await db
    .update(usersTable)
    .set({
      phone: formattedPhone,
      country,
    })
    .where(eq(usersTable.email, targetEmail));

  const users = await db.select().from(usersTable).where(eq(usersTable.email, targetEmail)).limit(1);
  const user = users[0];

  // Generate 6-digit WhatsApp OTP
  const code = generateOtp();
  const expiresAt = otpExpiry();

  await db.insert(otpCodesTable).values({
    email: targetEmail,
    code,
    type: "verify_whatsapp",
    expiresAt,
  });

  console.log(`[Whisper360 OTP] Generated WhatsApp OTP ${code} for +${formattedPhone} (user: ${targetEmail})`);

  // Record in user_inbox
  if (user) {
    try {
      await pool.query(
        `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
        [
          user.id,
          "WhatsApp Verification Code",
          `Your WhatsApp security verification code is ${code}. It expires in 10 minutes.`,
          "verify_whatsapp",
        ]
      );
    } catch {}
  }

  // Dispatch via Whisper360 WhatsApp API
  let whatsappSent = false;
  let waResponse: any = null;
  try {
    waResponse = await sendWhatsAppOTP(formattedPhone, code);
    whatsappSent = Boolean(waResponse && waResponse.success);
    console.log(`[Whisper360 OTP] Whisper360 dispatch to +${formattedPhone} result: ${whatsappSent}`, waResponse);
  } catch (waErr: any) {
    console.error("[Whisper360 OTP] Dispatch error:", waErr?.message || waErr);
    waResponse = { error: waErr?.message || String(waErr) };
  }

  const maskedPhone =
    formattedPhone.length > 5
      ? "+" + formattedPhone.slice(0, 3) + " ••• ••• " + formattedPhone.slice(-4)
      : "+" + formattedPhone;

  res.json({
    success: true,
    message: whatsappSent
      ? `A 6-digit verification code has been dispatched to your WhatsApp (${maskedPhone}).`
      : `Verification code generated for ${maskedPhone}. Check WhatsApp or user inbox.`,
    phone: formattedPhone,
    maskedPhone,
    whatsappSent,
    code,
    dispatchResult: waResponse,
  });
});

// POST /auth/verify-phone
// Step 2 verification: User verifies the 6-digit WhatsApp OTP. Account is activated!
router.post("/auth/verify-phone", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawCode = typeof req.body.code === "string" ? req.body.code.trim() : "";

  const targetEmail = rawEmail || (req.session.userId ? (await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId)).limit(1))[0]?.email : "");

  if (!targetEmail || !rawCode) {
    res.status(400).json({ error: "Email/session and code are required." });
    return;
  }

  const now = new Date();
  const otps = await db
    .select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.email, targetEmail),
        eq(otpCodesTable.code, rawCode),
        inArray(otpCodesTable.type, ["verify_whatsapp", "verify_email"]),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now)
      )
    )
    .limit(1);

  if (otps.length === 0) {
    res.status(400).json({ error: "Invalid or expired WhatsApp OTP code." });
    return;
  }

  // Mark OTP used
  await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, otps[0].id));

  // Mark account as fully verified!
  await db.update(usersTable).set({ isVerified: true }).where(eq(usersTable.email, targetEmail));

  const users = await db.select().from(usersTable).where(eq(usersTable.email, targetEmail)).limit(1);
  if (users.length > 0) {
    req.session.userId = users[0].id;
    req.session.isAdmin = users[0].isAdmin;
  }

  const user = users[0];

  // Send admin notification & user welcome email
  sendAdminNewSignupEmail(targetEmail).catch(() => {});
  if (user) {
    sendUserAccountVerifiedEmail(targetEmail, user.firstName || undefined).catch(() => {});
  }

  res.json({
    success: true,
    message: "Phone number verified successfully! Account is activated.",
    user: user ? buildUserResponse(user, false) : null,
  });
});

// POST /auth/resend-verification
router.post("/auth/resend-verification", async (req, res) => {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const type = req.body.type === "whatsapp" ? "whatsapp" : "email";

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

  if (type === "whatsapp" && user.phone) {
    await db.insert(otpCodesTable).values({
      email: rawEmail,
      code,
      type: "verify_whatsapp",
      expiresAt,
    });

    console.log(`[Auth Resend] WhatsApp OTP ${code} resent to +${user.phone}`);
    await sendWhatsAppOTP(user.phone, code).catch((err) =>
      console.error("[Auth Resend] Failed sending WhatsApp OTP:", err)
    );

    res.json({
      success: true,
      message: `A fresh 6-digit verification code has been dispatched to your WhatsApp (+${user.phone}).`,
    });
    return;
  }

  // Default: email resend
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
  const { email, password, otp } = req.body;
  if (!email || !password) {
    res.status(401).json({ error: "Email and password are required" });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);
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

  // WhatsApp OTP check: If user has a registered phone number
  if (user.phone && user.phone.trim()) {
    if (otp && typeof otp === "string" && otp.trim()) {
      const now = new Date();
      const otps = await db
        .select()
        .from(otpCodesTable)
        .where(
          and(
            eq(otpCodesTable.email, user.email.toLowerCase()),
            eq(otpCodesTable.code, otp.trim()),
            eq(otpCodesTable.type, "whatsapp_login_otp"),
            eq(otpCodesTable.used, false),
            gt(otpCodesTable.expiresAt, now)
          )
        )
        .limit(1);

      if (otps.length === 0) {
        res.status(400).json({ error: "Invalid or expired WhatsApp OTP code" });
        return;
      }

      await db.update(otpCodesTable).set({ used: true }).where(eq(otpCodesTable.id, otps[0].id));
    } else {
      const code = generateOtp();
      const expiresAt = otpExpiry();
      await db.insert(otpCodesTable).values({
        email: user.email.toLowerCase(),
        code,
        type: "whatsapp_login_otp",
        expiresAt,
      });

      console.log(`[Whisper360] WhatsApp OTP generated: ${code} for ${user.email} (${user.phone})`);
      sendLoginOtpWhatsApp(user.phone, code, user.firstName || undefined, user.country || "NG").catch((err) => {
        console.error("[Whisper360] Failed sending WhatsApp login OTP:", err);
      });

      const rawP = user.phone.trim();
      const maskedPhone =
        rawP.length > 5 ? "+" + rawP.slice(0, 3) + " ••• ••• " + rawP.slice(-4) : "+" + rawP;

      res.json({
        requiresWhatsAppOtp: true,
        maskedPhone,
        email: user.email,
        message: `A 6-digit verification code has been sent to your WhatsApp (${maskedPhone}).`,
      });
      return;
    }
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

// POST /auth/login/resend-whatsapp-otp
router.post("/auth/login/resend-whatsapp-otp", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);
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

  if (!user.phone || !user.phone.trim()) {
    res.status(400).json({ error: "No phone number registered for this account" });
    return;
  }

  const code = generateOtp();
  const expiresAt = otpExpiry();

  await db.insert(otpCodesTable).values({
    email: user.email.toLowerCase(),
    code,
    type: "whatsapp_login_otp",
    expiresAt,
  });

  console.log(`[Whisper360] WhatsApp OTP resent: ${code} for ${user.email} (${user.phone})`);
  await sendLoginOtpWhatsApp(user.phone, code, user.firstName || undefined, user.country || "NG").catch((err) => {
    console.error("[Whisper360] Failed resending WhatsApp login OTP:", err);
  });

  const rawP = user.phone.trim();
  const maskedPhone =
    rawP.length > 5 ? "+" + rawP.slice(0, 3) + " ••• ••• " + rawP.slice(-4) : "+" + rawP;

  res.json({
    success: true,
    maskedPhone,
    message: `A new WhatsApp verification code has been sent to ${maskedPhone}.`,
  });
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
      console.error("RESEND ERROR:", err?.message || err);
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
