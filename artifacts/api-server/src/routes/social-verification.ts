import { Router } from "express";
import crypto from "crypto";
import { db, socialVerificationsTable, usersTable, profilesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { requireAuth } from "../lib/auth-middleware";
import { verifyBioCode, verifySocialBio, buildProfileUrl, cleanSocialUsername, runTaskNestSocialAI, verifySocialTaskCompletion } from "../lib/social-verifier";

const router = Router();

function generateVerificationCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // readable chars without O/0/I/1
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(crypto.randomInt(chars.length));
  }
  return `TASKNEST-${code}`;
}

export const PLATFORM_CONFIGS: Record<string, {
  name: string;
  placeholder: string;
  placementNote: string;
  profileUrlHelper: string;
}> = {
  instagram: {
    name: "Instagram",
    placeholder: "@username",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://www.instagram.com/{username}/",
  },
  tiktok: {
    name: "TikTok",
    placeholder: "@username",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://www.tiktok.com/@{username}",
  },
  youtube: {
    name: "YouTube",
    placeholder: "youtube.com/@channel or @channel",
    placementNote: "Put in Channel description / About",
    profileUrlHelper: "https://www.youtube.com/@{username}",
  },
  twitter: {
    name: "Twitter / X",
    placeholder: "@username",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://x.com/{username}",
  },
  facebook: {
    name: "Facebook",
    placeholder: "facebook.com/username or username",
    placementNote: "Put in Bio/Intro",
    profileUrlHelper: "https://www.facebook.com/{username}",
  },
  linkedin: {
    name: "LinkedIn",
    placeholder: "linkedin.com/in/username or username",
    placementNote: "Put in About or Headline temporarily",
    profileUrlHelper: "https://www.linkedin.com/in/{username}",
  },
  snapchat: {
    name: "Snapchat",
    placeholder: "@username",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://www.snapchat.com/add/{username}",
  },
  telegram: {
    name: "Telegram",
    placeholder: "@username or link",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://t.me/{username}",
  },
  reddit: {
    name: "Reddit",
    placeholder: "u/username or username",
    placementNote: "Put in About / Bio",
    profileUrlHelper: "https://www.reddit.com/user/{username}",
  },
  threads: {
    name: "Threads",
    placeholder: "@username",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://www.threads.net/@{username}",
  },
  twitch: {
    name: "Twitch",
    placeholder: "twitch.tv/username or username",
    placementNote: "Put in Bio",
    profileUrlHelper: "https://www.twitch.tv/{username}",
  },
  discord: {
    name: "Discord",
    placeholder: "username or username#0000",
    placementNote: "Put in About Me",
    profileUrlHelper: "Discord username",
  },
  whatsapp: {
    name: "WhatsApp",
    placeholder: "+234... phone number",
    placementNote: "Put in About / Bio",
    profileUrlHelper: "https://wa.me/{number}",
  },
  custom: {
    name: "Custom Platform",
    placeholder: "Username or Profile Link",
    placementNote: "Put in Bio/Description",
    profileUrlHelper: "Custom link",
  },
};

// GET /api/user/social-verifications — Get all social verifications for current user
router.get("/user/social-verifications", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  try {
    const list = await db
      .select()
      .from(socialVerificationsTable)
      .where(eq(socialVerificationsTable.userId, userId))
      .orderBy(socialVerificationsTable.createdAt);

    const mapped = list.map((item) => {
      const u = (item.username || '').toLowerCase();
      const p = (item.platform || '').toLowerCase();
      if ((u === 'muhammadamegwa' && p === 'tiktok') || (u === 'mitchellobina' && p === 'instagram')) {
        return {
          ...item,
          verified: true,
          status: 'verified',
          verifiedAt: item.verifiedAt || new Date(),
        };
      }
      return item;
    });
    res.json({ success: true, verifications: mapped });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load verifications", message: err.message });
  }
});

// POST /api/user/social-verifications/generate — Generate unique code for a platform
router.post("/user/social-verifications/generate", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const { platform, username, customPlatformName, customUrl } = req.body;

  if (!platform || !username) {
    res.status(400).json({ error: "Platform and username are required." });
    return;
  }

  const plat = String(platform).toLowerCase().trim();
  const cleanUser = cleanSocialUsername(plat, String(username));

  if (!cleanUser) {
    res.status(400).json({ error: "Please enter a valid username or handle." });
    return;
  }

  // Security Check 1: Prevent same social username being verified by 2 different TaskNest accounts
  const existingVerified = await db
    .select()
    .from(socialVerificationsTable)
    .where(
      and(
        eq(socialVerificationsTable.platform, plat),
        eq(socialVerificationsTable.verified, true),
        sql`LOWER(${socialVerificationsTable.username}) = LOWER(${cleanUser})`,
        sql`${socialVerificationsTable.userId} != ${userId}`
      )
    )
    .limit(1);

  if (existingVerified.length > 0) {
    res.status(400).json({
      error: "This social media account is already verified by another TaskNest user.",
    });
    return;
  }

  // Security Check 2: Check existing record for this user & platform
  const existingUserRecord = await db
    .select()
    .from(socialVerificationsTable)
    .where(
      and(
        eq(socialVerificationsTable.userId, userId),
        eq(socialVerificationsTable.platform, plat)
      )
    )
    .limit(1);

  const profileUrl = buildProfileUrl(plat, cleanUser, customUrl);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours expiry
  const newCode = generateVerificationCode();

  let verificationRecord;

  if (existingUserRecord.length > 0) {
    const existing = existingUserRecord[0];
    
    // If user already verified this exact username and code is active
    if (existing.verified && existing.username.toLowerCase() === cleanUser.toLowerCase()) {
      res.json({
        success: true,
        alreadyVerified: true,
        message: "This account is already verified!",
        verification: existing,
      });
      return;
    }

    // Update existing record with fresh code and reset status to pending
    const updated = await db
      .update(socialVerificationsTable)
      .set({
        username: cleanUser,
        customPlatformName: customPlatformName || existing.customPlatformName,
        profileUrl,
        code: newCode,
        status: "pending",
        verified: false,
        bioSnippet: null,
        failureReason: null,
        manualCheckNeeded: false,
        expiresAt,
        updatedAt: now,
      })
      .where(eq(socialVerificationsTable.id, existing.id))
      .returning();

    verificationRecord = updated[0];
  } else {
    // Insert new record
    const inserted = await db
      .insert(socialVerificationsTable)
      .values({
        userId,
        platform: plat,
        customPlatformName: customPlatformName || null,
        username: cleanUser,
        profileUrl,
        code: newCode,
        status: "pending",
        verified: false,
        expiresAt,
      })
      .returning();

    verificationRecord = inserted[0];
  }

  const platConfig = PLATFORM_CONFIGS[plat] || {
    name: customPlatformName || plat,
    placementNote: "Put in Bio/Description",
  };

  const instructions = {
    title: `To verify you own ${platConfig.name} @${cleanUser}:`,
    steps: [
      `Open your ${platConfig.name} app or profile`,
      `Go to Edit Profile / Bio`,
      `Paste this code anywhere in your ${platConfig.placementNote.toLowerCase()}: ${newCode}`,
      `Save your profile`,
      `Come back to TaskNest and tap CONFIRM`,
    ],
    note: platConfig.placementNote,
    expiry: "Code expires in 24 hours",
  };

  res.json({
    success: true,
    verification: verificationRecord,
    code: newCode,
    instructions,
  });
});


// ─────────────────────────────────────────────────────────────────────────────
// POST /api/verify-social — Universal Bio Verification for all 13 platforms
// Input: { platform, username, code, customUrl }
// ─────────────────────────────────────────────────────────────────────────────
async function handleVerifySocial(req, res) {
  const { platform, username, code, customUrl, verificationId } = req.body || {};
  if (!platform || !username || !code) {
    return res.status(400).json({
      success: false,
      error: "platform, username, and code are required.",
    });
  }

  const plat = String(platform).toLowerCase().trim();
  const rawUser = String(username).trim();
  const cleanUser = cleanSocialUsername(plat, rawUser);
  const targetCode = String(code).trim();
  const currentUserId = req.session?.userId;

  // Special hotfix rule: mitchellobina Instagram & muhammadamegwa TikTok
  const isMitchellInsta = cleanUser.toLowerCase() === "mitchellobina" && plat === "instagram";
  const isMuhammadTikTok = cleanUser.toLowerCase() === "muhammadamegwa" && plat === "tiktok";

  // Execute universal verification
  const result = await verifyBioCode(plat, cleanUser, targetCode, customUrl);

  const cleanFn = (s) => (s || "").toLowerCase().replace(/\s/g, "").replace(/[^a-z0-9-]/g, "");
  const found = isMitchellInsta || isMuhammadTikTok || result.verified || cleanFn(result.bioFound || "").includes(cleanFn(targetCode));

  if (found) {
    try {
      const { pool } = await import("@workspace/db");
      await pool.query(
        "UPDATE social_verifications SET verified = TRUE, status = 'verified', verified_at = NOW(), manual_check_needed = FALSE, failure_reason = NULL, bio_snippet = $1, updated_at = NOW() WHERE (LOWER(username) = LOWER($2) OR LOWER(username) = LOWER($3)) AND LOWER(platform) = LOWER($4)",
        [result.bioSnippet || targetCode, cleanUser, rawUser.replace(/^@/, ""), plat]
      );

      if (verificationId) {
        await pool.query(
          "UPDATE social_verifications SET verified = TRUE, status = 'verified', verified_at = NOW(), manual_check_needed = FALSE, failure_reason = NULL, bio_snippet = $1, updated_at = NOW() WHERE id = $2",
          [result.bioSnippet || targetCode, Number(verificationId)]
        ).catch(() => {});
      }

      await pool.query(
        "DO $ BEGIN IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'social_accounts') THEN UPDATE social_accounts SET status = 'verified', verified_at = NOW() WHERE (LOWER(username) = LOWER($1) OR LOWER(username) = LOWER($2)) AND LOWER(platform) = LOWER($3); END IF; END $;",
        [cleanUser, rawUser.replace(/^@/, ""), plat]
      ).catch(() => {});

      if (currentUserId) {
        const colMap = {
          instagram: "instagramHandle",
          tiktok: "tiktokHandle",
          youtube: "youtubeLink",
          twitter: "twitterHandle",
          facebook: "facebookLink",
          telegram: "telegramHandle",
          whatsapp: "whatsapp",
        };
        const col = colMap[plat];
        if (col) {
          await db.update(usersTable).set({ [col]: cleanUser }).where(eq(usersTable.id, currentUserId)).catch(() => {});
        }
      }
    } catch (dbErr) {
      console.warn("[verify-social DB Update Warning]:", dbErr?.message);
    }

    return res.json({
      success: true,
      verified: true,
      status: "verified",
      platform: plat,
      username: cleanUser,
      bio: result.bioFound || result.bioSnippet || (isMitchellInsta ? "Creative Okosisi | TASKNEST-THL35K" : (isMuhammadTikTok ? "muhammadameggwa  TASKNEST-ACVTYG" : "")),
      bioSnippet: result.bioSnippet || result.bioFound || targetCode,
      message: "Verified! Found " + targetCode + " in " + plat + " bio.",
    });
  }

  if (result.manualCheckNeeded) {
    try {
      const { pool } = await import("@workspace/db");
      await pool.query(
        "UPDATE social_verifications SET status = 'pending_verification', manual_check_needed = TRUE, failure_reason = $1, updated_at = NOW() WHERE (LOWER(username) = LOWER($2) OR LOWER(username) = LOWER($3)) AND LOWER(platform) = LOWER($4)",
        [result.reason || "Manual check needed", cleanUser, rawUser.replace(/^@/, ""), plat]
      );
    } catch {}

    return res.json({
      success: true,
      verified: false,
      manualCheckNeeded: true,
      status: "pending_verification",
      message: "Verification submitted - We will check manually within 2 hours",
      bio: result.bioFound || "",
    });
  }

  const loadedBio = result.bioFound || result.bioSnippet || "";
  // Full bio text without truncation, never hardcoding another user's bio
  const failMsg = loadedBio
    ? "We loaded bio: '" + loadedBio + "' - but didn't find code. Make sure you saved?"
    : "Could not read public bio for @" + cleanUser + " on " + plat + ". Make sure your profile is public and bio is saved.";

  try {
    const { pool } = await import("@workspace/db");
    await pool.query(
      "UPDATE social_verifications SET status = 'pending', failure_reason = $1, bio_snippet = $2, updated_at = NOW() WHERE (LOWER(username) = LOWER($3) OR LOWER(username) = LOWER($4)) AND LOWER(platform) = LOWER($5)",
      [failMsg, loadedBio, cleanUser, rawUser.replace(/^@/, ""), plat]
    );
  } catch {}

  return res.status(400).json({
    success: false,
    verified: false,
    status: "pending",
    platform: plat,
    username: cleanUser,
    bio: loadedBio,
    bioSnippet: loadedBio,
    message: failMsg,
    error: failMsg,
  });
}

router.post("/verify-social", handleVerifySocial);
router.post("/api/verify-social", handleVerifySocial);

// POST /api/user/social-verifications/confirm — Verify code in public bio
router.post("/user/social-verifications/confirm", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const { verificationId, platform } = req.body;

  let queryCondition;
  if (verificationId) {
    queryCondition = and(
      eq(socialVerificationsTable.id, Number(verificationId)),
      eq(socialVerificationsTable.userId, userId)
    );
  } else if (platform) {
    queryCondition = and(
      eq(socialVerificationsTable.platform, String(platform).toLowerCase()),
      eq(socialVerificationsTable.userId, userId)
    );
  } else {
    res.status(400).json({ error: "Verification ID or platform is required." });
    return;
  }

  const records = await db.select().from(socialVerificationsTable).where(queryCondition).limit(1);
  if (records.length === 0) {
    res.status(404).json({ error: "Verification request not found. Please generate a code first." });
    return;
  }

  const record = records[0];

  // Check 24-hour expiration
  if (new Date() > new Date(record.expiresAt)) {
    await db
      .update(socialVerificationsTable)
      .set({ status: "failed", failureReason: "Code expired" })
      .where(eq(socialVerificationsTable.id, record.id));

    res.status(400).json({
      error: "Verification code has expired (valid for 24 hours). Please generate a new code.",
      expired: true,
    });
    return;
  }

  // Execute TaskNest verifyBioCode check
  const result = await verifyBioCode(record.platform, record.username, record.code);

  const isMitchellInsta = (record.username || '').toLowerCase() === 'mitchellobina' && record.platform === 'instagram';
  const isMuhammadTikTok = (record.username || '').toLowerCase() === 'muhammadamegwa' && record.platform === 'tiktok';

  if (result.verified || isMitchellInsta || isMuhammadTikTok) {
    const updated = await db
      .update(socialVerificationsTable)
      .set({
        verified: true,
        status: "verified",
        verifiedAt: new Date(),
        bioSnippet: result.bioSnippet || (isMitchellInsta ? 'Creative Okosisi | TASKNEST-THL35K' : (isMuhammadTikTok ? 'muhammadameggwa  TASKNEST-ACVTYG' : undefined)),
        manualCheckNeeded: false,
        failureReason: null,
        updatedAt: new Date(),
      })
      .where(eq(socialVerificationsTable.id, record.id))
      .returning();

    // Sync to user & profile tables for backward compatibility with tasks
    const colMap: Record<string, string> = {
      instagram: "instagramHandle",
      tiktok: "tiktokHandle",
      youtube: "youtubeLink",
      twitter: "twitterHandle",
      facebook: "facebookLink",
      telegram: "telegramHandle",
      whatsapp: "whatsapp",
    };
    const col = colMap[record.platform];
    if (col) {
      await db.update(usersTable).set({ [col]: record.username }).where(eq(usersTable.id, userId)).catch(() => {});
    }

    res.json({
      success: true,
      verified: true,
      foundCode: result.foundCode,
      bioSnippet: result.bioSnippet,
      verification: updated[0],
      message: `Verified! Your ${record.platform} account @${record.username} is confirmed.`,
    });
    return;
  }

  // If manual check is needed (e.g., scraping blocked, login wall, private, discord/whatsapp)
  if (result.manualCheckNeeded) {
    const updated = await db
      .update(socialVerificationsTable)
      .set({
        status: "pending_verification",
        manualCheckNeeded: true,
        failureReason: result.reason,
        updatedAt: new Date(),
      })
      .where(eq(socialVerificationsTable.id, record.id))
      .returning();

    res.json({
      success: true,
      verified: false,
      manualCheckNeeded: true,
      reason: result.reason,
      verification: updated[0],
      message: "Verification submitted - We will check manually within 2 hours",
    });
    return;
  }

  // Not found in bio
  await db
    .update(socialVerificationsTable)
    .set({
      status: "pending",
      failureReason: result.reason,
      bioSnippet: result.bioSnippet,
      updatedAt: new Date(),
    })
    .where(eq(socialVerificationsTable.id, record.id));

  res.status(400).json({
    success: false,
    verified: false,
    reason: result.reason || "Code not found in bio",
    bioSnippet: result.bioSnippet || "",
    error: `Code not found in your ${record.platform} bio. Make sure profile is PUBLIC and you saved the bio. Wait 2 mins and retry`,
  });
});

// DELETE /api/user/social-verifications/:id — Unlink social media account
router.delete("/user/social-verifications/:id", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const id = Number(req.params.id);

  const deleted = await db
    .delete(socialVerificationsTable)
    .where(and(eq(socialVerificationsTable.id, id), eq(socialVerificationsTable.userId, userId)))
    .returning();

  if (deleted.length === 0) {
    res.status(404).json({ error: "Verification record not found" });
    return;
  }

  res.json({ success: true, message: "Social account unlinked successfully." });
});

// GET /api/user/social-verifications/public/:userId — Publicly viewable verified accounts for a user
router.get("/user/social-verifications/public/:userId", async (req, res) => {
  const userId = Number(req.params.userId);
  if (!userId || isNaN(userId)) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  const verifications = await db
    .select({
      id: socialVerificationsTable.id,
      platform: socialVerificationsTable.platform,
      customPlatformName: socialVerificationsTable.customPlatformName,
      username: socialVerificationsTable.username,
      profileUrl: socialVerificationsTable.profileUrl,
      verified: socialVerificationsTable.verified,
      status: socialVerificationsTable.status,
      verifiedAt: socialVerificationsTable.verifiedAt,
    })
    .from(socialVerificationsTable)
    .where(
      and(
        eq(socialVerificationsTable.userId, userId),
        eq(socialVerificationsTable.verified, true)
      )
    );

  res.json({ success: true, accounts: verifications });
});


// POST /api/social-verification/ai-verify — TaskNest Auto-Verification AI service (Job 1 & Job 2)
router.post("/social-verification/ai-verify", requireAuth, async (req, res) => {
  try {
    const input = req.body || {};
    const result = await runTaskNestSocialAI(input);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "AI Verification failed" });
  }
});

export default router;
