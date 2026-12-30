import { Router } from "express";
import { pool, db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../lib/auth-middleware";

const router = Router();

// Ensure social tables and columns exist in Postgres
export async function ensureSocialTables() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "blocks" (
        "id" serial PRIMARY KEY,
        "blocker_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "blocked_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_blocks_blocker_blocked" UNIQUE("blocker_id", "blocked_id")
      );
      CREATE INDEX IF NOT EXISTS "IDX_blocks_blocker" ON "blocks" ("blocker_id");
      CREATE INDEX IF NOT EXISTS "IDX_blocks_blocked" ON "blocks" ("blocked_id");

      CREATE TABLE IF NOT EXISTS "reports" (
        "id" serial PRIMARY KEY,
        "reporter_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "reported_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "reported_post_id" integer,
        "reason" text NOT NULL,
        "details" text,
        "hide_posts" boolean NOT NULL DEFAULT false,
        "status" text NOT NULL DEFAULT 'pending',
        "action_taken" text,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_reports_reported_user" ON "reports" ("reported_user_id");
      CREATE INDEX IF NOT EXISTS "IDX_reports_reporter" ON "reports" ("reporter_id");

      CREATE TABLE IF NOT EXISTS "follows" (
        "id" serial PRIMARY KEY,
        "follower_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "following_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_follows_follower_following" UNIQUE("follower_id", "following_id")
      );
      CREATE INDEX IF NOT EXISTS "IDX_follows_follower" ON "follows" ("follower_id");
      CREATE INDEX IF NOT EXISTS "IDX_follows_following" ON "follows" ("following_id");

      CREATE TABLE IF NOT EXISTS "task_comments" (
        "id" serial PRIMARY KEY,
        "task_id" integer NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "author_name" text NOT NULL,
        "author_avatar" text,
        "content" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_task_comments_task" ON "task_comments" ("task_id");

      CREATE TABLE IF NOT EXISTS "user_connections" (
        "id" serial PRIMARY KEY,
        "requester_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "recipient_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "status" text NOT NULL DEFAULT 'pending',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_user_connections_pair" UNIQUE("requester_id", "recipient_id")
      );
      CREATE INDEX IF NOT EXISTS "IDX_user_connections_requester" ON "user_connections" ("requester_id");
      CREATE INDEX IF NOT EXISTS "IDX_user_connections_recipient" ON "user_connections" ("recipient_id");
      CREATE INDEX IF NOT EXISTS "IDX_user_connections_status" ON "user_connections" ("status");

      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "username" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "bio" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "banner_url" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "website_url" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_flagged" boolean NOT NULL DEFAULT false;
      ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "item_type" text NOT NULL DEFAULT 'task';
      ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "item_type" text NOT NULL DEFAULT 'task';
      ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "admin_pricing_task" numeric(15,2);
      ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "admin_pricing_microjob" numeric(15,2);
    `);
    console.log("[Social & Safety Schema]: Tables and columns verified.");
  } catch (err: any) {
    console.error("[Social Schema Error]:", err?.message);
  }
}

// Auto-run schema migration
ensureSocialTables().catch(() => {});

// Helper to get mutual blocked IDs for a given user
export async function getBlockedUserIds(userId?: number | null): Promise<number[]> {
  if (!userId) return [];
  try {
    const res = await pool.query(
      `SELECT blocked_id AS id FROM blocks WHERE blocker_id = $1
       UNION
       SELECT blocker_id AS id FROM blocks WHERE blocked_id = $1`,
      [userId]
    );
    return res.rows.map((r: any) => Number(r.id)).filter(Boolean);
  } catch {
    return [];
  }
}

// Helper: Auto-follow Admin for any user
export async function autoFollowAdmin(userId: number) {
  try {
    const adminRes = await pool.query(`SELECT id FROM users WHERE is_admin = true ORDER BY id ASC LIMIT 1`);
    if (adminRes.rows.length > 0) {
      const adminId = adminRes.rows[0].id;
      if (adminId && adminId !== userId) {
        await pool.query(
          `INSERT INTO follows (follower_id, following_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [userId, adminId]
        );
      }
    }
  } catch (err) {
    console.error("Error auto-following admin:", err);
  }
}

// Helper: Notify followers when user creates a post
export async function notifyFollowersOnPost(creatorId: number, itemType: string, postTitle: string) {
  try {
    const creatorRes = await pool.query(`SELECT first_name, last_name, username, email FROM users WHERE id = $1`, [creatorId]);
    const creator = creatorRes.rows[0];
    const authorName = creator?.username ? `@${creator.username}` : (creator?.first_name || "Someone you follow");
    
    const followersRes = await pool.query(`SELECT follower_id FROM follows WHERE following_id = $1`, [creatorId]);
    if (followersRes.rows.length === 0) return;

    const notifTitle = `⚡ ${authorName} posted a new ${itemType === "microjob" ? "Job" : "Task"}`;
    const notifMessage = `${authorName} just posted: "${postTitle}". Check it out now on PayGigs!`;

    for (const row of followersRes.rows) {
      await pool.query(
        `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
         VALUES ($1, $2, $3, 'following_post', false, now())`,
        [row.follower_id, notifTitle, notifMessage]
      );
    }
  } catch (err) {
    console.error("Error notifying followers:", err);
  }
}

// ============================================================================
// 1. BLOCK USER SYSTEM
// ============================================================================

// POST /api/user/block — Block user A -> B
router.post("/api/user/block", requireAuth, async (req, res) => {
  const blockerId = req.session.userId!;
  const targetUserId = Number(req.body.targetUserId);

  if (!targetUserId || targetUserId === blockerId) {
    res.status(400).json({ error: "Invalid target user" });
    return;
  }

  try {
    // 1. Save block
    await pool.query(
      `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)
       ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
      [blockerId, targetUserId]
    );

    // 2. Remove follow and connection relationships in both directions
    await pool.query(
      `DELETE FROM follows 
       WHERE (follower_id = $1 AND following_id = $2) 
          OR (follower_id = $2 AND following_id = $1)`,
      [blockerId, targetUserId]
    );
    await pool.query(
      `DELETE FROM user_connections
       WHERE (requester_id = $1 AND recipient_id = $2)
          OR (requester_id = $2 AND recipient_id = $1)`,
      [blockerId, targetUserId]
    ).catch(() => {});

    res.json({
      success: true,
      message: "User blocked successfully. Their content will no longer be visible to you.",
    });
  } catch (err: any) {
    console.error("Block user error:", err);
    res.status(500).json({ error: err?.message || "Failed to block user" });
  }
});

// POST /api/user/unblock — Unblock user
router.post("/api/user/unblock", requireAuth, async (req, res) => {
  const blockerId = req.session.userId!;
  const targetUserId = Number(req.body.targetUserId);

  if (!targetUserId) {
    res.status(400).json({ error: "Invalid target user" });
    return;
  }

  try {
    await pool.query(
      `DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`,
      [blockerId, targetUserId]
    );

    res.json({ success: true, message: "User unblocked successfully" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unblock user" });
  }
});

// GET /api/user/blocks — List blocked users
router.get("/api/user/blocks", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  try {
    const result = await pool.query(
      `SELECT b.id, b.blocked_id AS "blockedId", b.created_at AS "createdAt",
              u.first_name AS "firstName", u.last_name AS "lastName", u.username, u.avatar_url AS "avatarUrl"
       FROM blocks b
       JOIN users u ON u.id = b.blocked_id
       WHERE b.blocker_id = $1
       ORDER BY b.created_at DESC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load blocked users" });
  }
});

// ============================================================================
// 2. REPORT USER SYSTEM
// ============================================================================

// POST /api/user/report — Report a user or post
router.post("/api/user/report", requireAuth, async (req, res) => {
  const reporterId = req.session.userId!;
  const reportedUserId = Number(req.body.reportedUserId);
  const reportedPostId = req.body.reportedPostId ? Number(req.body.reportedPostId) : null;
  const reason = String(req.body.reason || "").trim();
  const details = String(req.body.details || "").trim();
  const hidePosts = Boolean(req.body.hidePosts);

  if (!reportedUserId || reportedUserId === reporterId) {
    res.status(400).json({ error: "Invalid user to report" });
    return;
  }

  if (!reason) {
    res.status(400).json({ error: "Please provide a valid report reason" });
    return;
  }

  try {
    // Rate limit: User can report same user only once per 24 hours
    const checkLimit = await pool.query(
      `SELECT id FROM reports 
       WHERE reporter_id = $1 AND reported_user_id = $2 
         AND created_at > now() - interval '24 hours' 
       LIMIT 1`,
      [reporterId, reportedUserId]
    );

    if (checkLimit.rows.length > 0) {
      res.status(429).json({ error: "You can only report the same user once per 24 hours." });
      return;
    }

    // Insert report
    await pool.query(
      `INSERT INTO reports (reporter_id, reported_user_id, reported_post_id, reason, details, hide_posts, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', now())`,
      [reporterId, reportedUserId, reportedPostId, reason, details, hidePosts]
    );

    // If "Hide all posts from this user" is checked, automatically add block
    if (hidePosts) {
      await pool.query(
        `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)
         ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
        [reporterId, reportedUserId]
      );
    }

    // Check report count: If user is reported >= 5 times, auto-flag for admin review
    const countRes = await pool.query(
      `SELECT COUNT(DISTINCT reporter_id) AS count FROM reports WHERE reported_user_id = $1`,
      [reportedUserId]
    );
    const reportCount = Number(countRes.rows[0]?.count || 0);
    if (reportCount >= 5) {
      await pool.query(`UPDATE users SET is_flagged = true WHERE id = $1`, [reportedUserId]);
    }

    res.json({
      success: true,
      message: "Report submitted successfully. Our safety moderation team will review this shortly.",
      hidePostsApplied: hidePosts,
    });
  } catch (err: any) {
    console.error("Report error:", err);
    res.status(500).json({ error: err?.message || "Failed to submit report" });
  }
});

// GET /api/admin/reports — List all reports for admin review
router.get("/api/admin/reports", requireAdmin, async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.id, r.reporter_id AS "reporterId", r.reported_user_id AS "reportedUserId",
             r.reported_post_id AS "reportedPostId", r.reason, r.details, r.hide_posts AS "hidePosts",
             r.status, r.action_taken AS "actionTaken", r.created_at AS "createdAt",
             u_rep.email AS "reporterEmail", u_rep.first_name AS "reporterName",
             u_bad.email AS "reportedEmail", u_bad.first_name AS "reportedName",
             u_bad.is_banned AS "isReportedBanned", u_bad.is_flagged AS "isReportedFlagged",
             (SELECT COUNT(*) FROM reports WHERE reported_user_id = r.reported_user_id) AS "totalReportsOnUser",
             t.title AS "postTitle", t.item_type AS "postItemType"
      FROM reports r
      LEFT JOIN users u_rep ON u_rep.id = r.reporter_id
      LEFT JOIN users u_bad ON u_bad.id = r.reported_user_id
      LEFT JOIN marketplace_tasks t ON t.id = r.reported_post_id
      ORDER BY r.created_at DESC
      LIMIT 100
    `);
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to fetch reports" });
  }
});

// POST /api/admin/reports/:id/action — Take action on report
router.post("/api/admin/reports/:id/action", requireAdmin, async (req, res) => {
  const reportId = Number(req.params.id);
  const { action, warningMessage } = req.body; // action: 'warn' | 'delete_post' | 'ban_user' | 'dismiss'

  try {
    const reportRes = await pool.query(`SELECT * FROM reports WHERE id = $1`, [reportId]);
    if (reportRes.rows.length === 0) {
      res.status(404).json({ error: "Report not found" });
      return;
    }
    const report = reportRes.rows[0];

    if (action === "warn") {
      const msg = warningMessage || `Your account was reported for: "${report.reason}". Please comply with our Terms of Service.`;
      await pool.query(
        `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
         VALUES ($1, 'Official Warning from Administration', $2, 'admin_warning', false, now())`,
        [report.reported_user_id, msg]
      );
      await pool.query(`UPDATE reports SET status = 'resolved', action_taken = 'warned' WHERE id = $1`, [reportId]);
    } else if (action === "delete_post" && report.reported_post_id) {
      await pool.query(`UPDATE marketplace_tasks SET status = 'rejected' WHERE id = $1`, [report.reported_post_id]);
      await pool.query(`UPDATE custom_tasks SET status = 'rejected' WHERE id = $1`, [report.reported_post_id]);
      await pool.query(`UPDATE reports SET status = 'resolved', action_taken = 'post_deleted' WHERE id = $1`, [reportId]);
    } else if (action === "ban_user") {
      await pool.query(`UPDATE users SET is_banned = true WHERE id = $1`, [report.reported_user_id]);
      await pool.query(`UPDATE reports SET status = 'resolved', action_taken = 'user_banned' WHERE id = $1`, [reportId]);
    } else if (action === "dismiss") {
      await pool.query(`UPDATE reports SET status = 'dismissed', action_taken = 'dismissed' WHERE id = $1`, [reportId]);
    }

    res.json({ success: true, message: `Action "${action}" recorded successfully` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to process report action" });
  }
});

// ============================================================================
// 3. PROFILE SOCIAL & FOLLOW SYSTEM
// ============================================================================

// POST /api/user/follow
router.post("/api/user/follow", requireAuth, async (req, res) => {
  const followerId = req.session.userId!;
  const targetUserId = Number(req.body.targetUserId);

  if (!targetUserId || targetUserId === followerId) {
    res.status(400).json({ error: "Invalid user to follow" });
    return;
  }

  try {
    // Check if either user blocked the other
    const blockCheck = await pool.query(
      `SELECT id FROM blocks 
       WHERE (blocker_id = $1 AND blocked_id = $2) 
          OR (blocker_id = $2 AND blocked_id = $1) 
       LIMIT 1`,
      [followerId, targetUserId]
    );

    if (blockCheck.rows.length > 0) {
      res.status(403).json({ error: "Cannot follow this user due to block restrictions." });
      return;
    }

    await pool.query(
      `INSERT INTO follows (follower_id, following_id) VALUES ($1, $2)
       ON CONFLICT (follower_id, following_id) DO NOTHING`,
      [followerId, targetUserId]
    );

    // Notify target user
    const followerRes = await pool.query(`SELECT first_name, username FROM users WHERE id = $1`, [followerId]);
    const follower = followerRes.rows[0];
    const name = follower?.username ? `@${follower.username}` : (follower?.first_name || "A user");

    await pool.query(
      `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
       VALUES ($1, 'New Follower! 🎉', $2, 'social_follow', false, now())`,
      [targetUserId, `${name} started following you on PayGigs.`]
    );

    res.json({ success: true, isFollowing: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to follow user" });
  }
});

// POST /api/user/unfollow
router.post("/api/user/unfollow", requireAuth, async (req, res) => {
  const followerId = req.session.userId!;
  const targetUserId = Number(req.body.targetUserId);

  if (!targetUserId) {
    res.status(400).json({ error: "Invalid user" });
    return;
  }

  try {
    await pool.query(
      `DELETE FROM follows WHERE follower_id = $1 AND following_id = $2`,
      [followerId, targetUserId]
    );
    res.json({ success: true, isFollowing: false });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unfollow user" });
  }
});

// GET /api/user/:userId/social-profile — Public social profile
router.get("/api/user/:userId/social-profile", async (req, res) => {
  const currentUserId = req.session?.userId;
  const param = req.params.userId;
  const isNumeric = /^\d+$/.test(param);

  try {
    let userRow: any = null;
    if (isNumeric) {
      const u = await pool.query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [Number(param)]);
      userRow = u.rows[0];
    } else {
      const u = await pool.query(`SELECT * FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1`, [param]);
      userRow = u.rows[0];
    }

    if (!userRow) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const targetId = userRow.id;

    // Check block status if current user is logged in
    let isBlocked = false;
    let isBlockedBy = false;
    let isFollowing = false;

    if (currentUserId) {
      const blocks = await pool.query(
        `SELECT blocker_id, blocked_id FROM blocks 
         WHERE (blocker_id = $1 AND blocked_id = $2) 
            OR (blocker_id = $2 AND blocked_id = $1)`,
        [currentUserId, targetId]
      );
      for (const row of blocks.rows) {
        if (row.blocker_id === currentUserId && row.blocked_id === targetId) isBlocked = true;
        if (row.blocker_id === targetId && row.blocked_id === currentUserId) isBlockedBy = true;
      }

      const followCheck = await pool.query(
        `SELECT id FROM follows WHERE follower_id = $1 AND following_id = $2 LIMIT 1`,
        [currentUserId, targetId]
      );
      isFollowing = followCheck.rows.length > 0;
    }

    // "B cannot visit A's profile, shows 'User not available'"
    if (isBlockedBy) {
      res.status(404).json({
        unavailable: true,
        error: "User not available",
      });
      return;
    }

    // Followers & Following counts (legacy) + Connections count
    const followersCountRes = await pool.query(`SELECT COUNT(*) AS count FROM follows WHERE following_id = $1`, [targetId]);
    const followingCountRes = await pool.query(`SELECT COUNT(*) AS count FROM follows WHERE follower_id = $1`, [targetId]);
    let connectionsCount = 0;
    let connectionStatus: "none" | "pending_sent" | "pending_received" | "connected" = "none";
    let connectionRequestId: number | null = null;
    try {
      const connectionsCountRes = await pool.query(
        `SELECT COUNT(*) AS count FROM user_connections
         WHERE status = 'accepted' AND (requester_id = $1 OR recipient_id = $1)`,
        [targetId]
      );
      connectionsCount = Number(connectionsCountRes.rows[0]?.count || 0);

      if (currentUserId && currentUserId !== targetId) {
        const connRes = await pool.query(
          `SELECT id, requester_id, recipient_id, status
           FROM user_connections
           WHERE (requester_id = $1 AND recipient_id = $2)
              OR (requester_id = $2 AND recipient_id = $1)
           ORDER BY updated_at DESC LIMIT 1`,
          [currentUserId, targetId]
        );
        const row = connRes.rows[0];
        if (row) {
          connectionRequestId = Number(row.id);
          if (row.status === "accepted") connectionStatus = "connected";
          else if (row.status === "pending") {
            connectionStatus = Number(row.requester_id) === currentUserId ? "pending_sent" : "pending_received";
          }
        }
      }
    } catch {}

    // Completed count & freelancer info & rating (best-effort)
    let completedCount = 0;
    let rating = 0;
    let reviewsCount = 0;
    let hasFreelancerProfile = false;
    let freelancerSlug: string | null = null;
    let freelancerTitle: string | null = null;

    try {
      const fpRes = await pool.query(
        `SELECT slug, title FROM freelancer_profiles WHERE user_id = $1 AND is_active = true LIMIT 1`,
        [targetId]
      );
      if (fpRes.rows[0]) {
        hasFreelancerProfile = true;
        freelancerSlug = fpRes.rows[0].slug || null;
        freelancerTitle = fpRes.rows[0].title || null;
      }
    } catch {}

    try {
      const compRes = await pool.query(
        `SELECT COUNT(*) AS c FROM task_submissions WHERE user_id = $1 AND status = 'approved'`,
        [targetId]
      );
      completedCount += Number(compRes.rows[0]?.c || 0);
    } catch {}
    try {
      const ctRes = await pool.query(
        `SELECT COUNT(*) AS c FROM freelance_contracts WHERE (freelancer_id = $1 OR client_id = $1) AND status = 'completed'`,
        [targetId]
      );
      completedCount += Number(ctRes.rows[0]?.c || 0);
    } catch {}
    try {
      const rvRes = await pool.query(
        `SELECT COALESCE(AVG(rating), 0) AS avg_r, COUNT(*) AS cnt FROM user_reviews WHERE reviewee_id = $1`,
        [targetId]
      );
      rating = Math.round(Number(rvRes.rows[0]?.avg_r || 0) * 10) / 10;
      reviewsCount = Number(rvRes.rows[0]?.cnt || 0);
    } catch {}

    const displayName = `${userRow.first_name || ""} ${userRow.last_name || ""}`.trim() || userRow.username || "User";

    res.json({
      id: userRow.id,
      name: displayName,
      firstName: userRow.first_name || "",
      lastName: userRow.last_name || "",
      username: userRow.username || `user_${userRow.id}`,
      bio: userRow.bio || "",
      avatarUrl: userRow.avatar_url || null,
      bannerUrl: userRow.banner_url || null,
      websiteUrl: userRow.website_url || null,
      country: userRow.country || "NG",
      accountType: String(userRow.account_type || "earner").toLowerCase(),
      isVerified: Boolean(userRow.is_verified),
      hasFreelancerProfile,
      freelancerSlug,
      freelancerTitle,
      followersCount: Number(followersCountRes.rows[0]?.count || 0),
      followingCount: Number(followingCountRes.rows[0]?.count || 0),
      connectionsCount,
      connectionStatus,
      connectionRequestId,
      completedCount,
      rating,
      reviewsCount,
      isFollowing,
      isBlocked,
      isOwner: currentUserId === targetId,
      createdAt: userRow.created_at,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load profile" });
  }
});

function sanitizeProfileMediaUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return "";
  if (s.startsWith("/api/uploads/") || s.startsWith("https://") || s.startsWith("http://")) {
    return s.slice(0, 1000);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s) && s.length < 3_500_000) {
    return s;
  }
  return null;
}

function sanitizeWebsiteUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return "";
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    if (u.protocol === "https:" || u.protocol === "http:") {
      return u.toString().slice(0, 300);
    }
  } catch {}
  return null;
}

// POST /api/user/update-social-profile — Update user's profile fields
router.post("/api/user/update-social-profile", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const hasBio = "bio" in req.body;
  const hasUsername = "username" in req.body;
  const hasName = "name" in req.body;
  const hasCountry = "country" in req.body;
  const hasAvatar = "avatarUrl" in req.body;
  const hasBanner = "bannerUrl" in req.body;
  const hasWebsite = "websiteUrl" in req.body;

  const bio = hasBio ? String(req.body.bio || "").slice(0, 280).trim() : null;
  const username = hasUsername
    ? String(req.body.username || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 32)
    : null;
  const name = hasName ? String(req.body.name || "").trim().slice(0, 80) : null;
  const country = hasCountry ? String(req.body.country || "").trim().toUpperCase().slice(0, 4) : null;
  const avatarUrl = hasAvatar ? sanitizeProfileMediaUrl(req.body.avatarUrl) : null;
  const bannerUrl = hasBanner ? sanitizeProfileMediaUrl(req.body.bannerUrl) : null;
  const websiteUrl = hasWebsite ? sanitizeWebsiteUrl(req.body.websiteUrl) : null;

  try {
    if (username) {
      const exist = await pool.query(`SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND id != $2 LIMIT 1`, [username, userId]);
      if (exist.rows.length > 0) {
        res.status(400).json({ error: "Username already taken. Please pick another one." });
        return;
      }
    }

    const updates: string[] = [];
    const params: any[] = [];
    const push = (col: string, val: any) => {
      params.push(val);
      updates.push(`${col} = $${params.length}`);
    };

    if (hasBio && bio !== null) push("bio", bio);
    if (hasUsername && username) push("username", username);
    if (hasName && name) {
      const parts = name.split(/\s+/);
      push("first_name", parts[0] || name);
      push("last_name", parts.slice(1).join(" "));
    }
    if (hasCountry && country) push("country", country);
    if (hasAvatar && avatarUrl !== null) push("avatar_url", avatarUrl || null);
    if (hasBanner && bannerUrl !== null) push("banner_url", bannerUrl || null);
    if (hasWebsite && websiteUrl !== null) push("website_url", websiteUrl || null);

    if (updates.length > 0) {
      params.push(userId);
      await pool.query(`UPDATE users SET ${updates.join(", ")} WHERE id = $${params.length}`, params);
    }

    const updated = await pool.query(
      `SELECT id, first_name, last_name, username, bio, country, avatar_url, banner_url, website_url
       FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );
    const u = updated.rows[0];
    res.json({
      success: true,
      message: "Profile updated",
      profile: {
        name: `${u?.first_name || ""} ${u?.last_name || ""}`.trim() || u?.username || "User",
        username: u?.username || "",
        bio: u?.bio || "",
        country: u?.country || "NG",
        avatarUrl: u?.avatar_url || null,
        bannerUrl: u?.banner_url || null,
        websiteUrl: u?.website_url || null,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update profile" });
  }
});

// ============================================================================
// 3B. CONNECTIONS SYSTEM (ADD / ACCEPT / DECLINE / REMOVE / LIST)
// ============================================================================

async function getDisplayName(userId: number): Promise<string> {
  const r = await pool.query(`SELECT first_name, last_name, username FROM users WHERE id = $1 LIMIT 1`, [userId]);
  const u = r.rows[0];
  if (!u) return "A PayGigs member";
  return u.username ? `@${u.username}` : (`${u.first_name || ""} ${u.last_name || ""}`.trim() || "A PayGigs member");
}

// GET /api/connections — Accepted connections for current user (or ?userId=)
router.get("/api/connections", requireAuth, async (req, res) => {
  await ensureSocialTables().catch(() => {});
  const currentUserId = req.session.userId!;
  const targetUserId = Number(req.query.userId || currentUserId);
  try {
    const r = await pool.query(
      `SELECT c.id AS "connectionId", c.updated_at AS "connectedAt",
              u.id, u.first_name, u.last_name, u.username, u.avatar_url AS "avatarUrl",
              u.account_type AS "accountType", u.country,
              fp.slug AS "freelancerSlug", fp.title AS "freelancerTitle"
       FROM user_connections c
       JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.recipient_id ELSE c.requester_id END
       LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id AND fp.is_active = true
       WHERE c.status = 'accepted' AND (c.requester_id = $1 OR c.recipient_id = $1)
       ORDER BY c.updated_at DESC`,
      [targetUserId]
    );
    const connections = r.rows.map((row: any) => ({
      connectionId: Number(row.connectionId),
      id: Number(row.id),
      name: `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.username || "Member",
      username: row.username || `user_${row.id}`,
      avatarUrl: row.avatarUrl || null,
      accountType: String(row.accountType || "earner").toLowerCase(),
      country: row.country || "",
      freelancerSlug: row.freelancerSlug || null,
      freelancerTitle: row.freelancerTitle || null,
      connectedAt: row.connectedAt,
    }));
    res.json({ connections });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load connections" });
  }
});

// GET /api/connections/requests — Incoming and outgoing pending requests
router.get("/api/connections/requests", requireAuth, async (req, res) => {
  await ensureSocialTables().catch(() => {});
  const currentUserId = req.session.userId!;
  try {
    const incomingRes = await pool.query(
      `SELECT c.id AS "requestId", c.created_at AS "createdAt",
              u.id, u.first_name, u.last_name, u.username, u.avatar_url AS "avatarUrl",
              u.account_type AS "accountType", fp.slug AS "freelancerSlug", fp.title AS "freelancerTitle"
       FROM user_connections c
       JOIN users u ON u.id = c.requester_id
       LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id AND fp.is_active = true
       WHERE c.recipient_id = $1 AND c.status = 'pending'
       ORDER BY c.created_at DESC`,
      [currentUserId]
    );
    const outgoingRes = await pool.query(
      `SELECT c.id AS "requestId", c.created_at AS "createdAt",
              u.id, u.first_name, u.last_name, u.username, u.avatar_url AS "avatarUrl",
              u.account_type AS "accountType", fp.slug AS "freelancerSlug", fp.title AS "freelancerTitle"
       FROM user_connections c
       JOIN users u ON u.id = c.recipient_id
       LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id AND fp.is_active = true
       WHERE c.requester_id = $1 AND c.status = 'pending'
       ORDER BY c.created_at DESC`,
      [currentUserId]
    );
    const mapRow = (row: any) => ({
      requestId: Number(row.requestId),
      id: Number(row.id),
      name: `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.username || "Member",
      username: row.username || `user_${row.id}`,
      avatarUrl: row.avatarUrl || null,
      accountType: String(row.accountType || "earner").toLowerCase(),
      freelancerSlug: row.freelancerSlug || null,
      freelancerTitle: row.freelancerTitle || null,
      createdAt: row.createdAt,
    });
    res.json({
      incoming: incomingRes.rows.map(mapRow),
      outgoing: outgoingRes.rows.map(mapRow),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load connection requests" });
  }
});

// POST /api/connections/request — Send connection request
router.post("/api/connections/request", requireAuth, async (req, res) => {
  await ensureSocialTables().catch(() => {});
  const requesterId = req.session.userId!;
  const targetUserId = Number(req.body?.targetUserId);
  if (!targetUserId || targetUserId === requesterId) {
    res.status(400).json({ error: "Invalid user" });
    return;
  }
  try {
    const blockCheck = await pool.query(
      `SELECT id FROM blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1) LIMIT 1`,
      [requesterId, targetUserId]
    );
    if (blockCheck.rows.length > 0) {
      res.status(403).json({ error: "Cannot connect with this user." });
      return;
    }

    const existing = await pool.query(
      `SELECT id, requester_id, recipient_id, status FROM user_connections
       WHERE (requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1)
       LIMIT 1`,
      [requesterId, targetUserId]
    );

    const requesterName = await getDisplayName(requesterId);

    if (existing.rows[0]) {
      const row = existing.rows[0];
      if (row.status === "accepted") {
        res.json({ success: true, status: "connected", requestId: Number(row.id) });
        return;
      }
      if (row.status === "pending" && Number(row.requester_id) === targetUserId) {
        // Mutual request: auto-accept
        await pool.query(
          `UPDATE user_connections SET status = 'accepted', updated_at = now() WHERE id = $1`,
          [row.id]
        );
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
           VALUES ($1, 'Connection accepted', $2, 'connection_accepted', false, now())`,
          [targetUserId, `${requesterName} accepted your connection request.`]
        ).catch(() => {});
        res.json({ success: true, status: "connected", requestId: Number(row.id) });
        return;
      }
      if (row.status === "pending" && Number(row.requester_id) === requesterId) {
        res.json({ success: true, status: "pending_sent", requestId: Number(row.id) });
        return;
      }
      // Re-open declined connection
      await pool.query(
        `UPDATE user_connections SET requester_id = $1, recipient_id = $2, status = 'pending', updated_at = now() WHERE id = $3`,
        [requesterId, targetUserId, row.id]
      );
      await pool.query(
        `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
         VALUES ($1, 'New connection request', $2, 'connection_request', false, now())`,
        [targetUserId, `${requesterName} wants to connect with you on PayGigs.`]
      ).catch(() => {});
      res.json({ success: true, status: "pending_sent", requestId: Number(row.id) });
      return;
    }

    const ins = await pool.query(
      `INSERT INTO user_connections (requester_id, recipient_id, status, created_at, updated_at)
       VALUES ($1, $2, 'pending', now(), now()) RETURNING id`,
      [requesterId, targetUserId]
    );
    await pool.query(
      `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
       VALUES ($1, 'New connection request', $2, 'connection_request', false, now())`,
      [targetUserId, `${requesterName} wants to connect with you on PayGigs.`]
    ).catch(() => {});

    res.status(201).json({ success: true, status: "pending_sent", requestId: Number(ins.rows[0].id) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to send connection request" });
  }
});

// POST /api/connections/:id/accept — Accept incoming connection request
router.post("/api/connections/:id/accept", requireAuth, async (req, res) => {
  await ensureSocialTables().catch(() => {});
  const userId = req.session.userId!;
  const requestId = Number(req.params.id);
  try {
    const r = await pool.query(
      `UPDATE user_connections SET status = 'accepted', updated_at = now()
       WHERE id = $1 AND recipient_id = $2 AND status = 'pending'
       RETURNING requester_id`,
      [requestId, userId]
    );
    if (!r.rows[0]) {
      res.status(404).json({ error: "Connection request not found" });
      return;
    }
    const requesterId = Number(r.rows[0].requester_id);
    const accepterName = await getDisplayName(userId);
    await pool.query(
      `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
       VALUES ($1, 'Connection accepted', $2, 'connection_accepted', false, now())`,
      [requesterId, `${accepterName} accepted your connection request.`]
    ).catch(() => {});
    res.json({ success: true, status: "connected" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to accept request" });
  }
});

// POST /api/connections/:id/decline — Decline incoming connection request
router.post("/api/connections/:id/decline", requireAuth, async (req, res) => {
  await ensureSocialTables().catch(() => {});
  const userId = req.session.userId!;
  const requestId = Number(req.params.id);
  try {
    const r = await pool.query(
      `UPDATE user_connections SET status = 'declined', updated_at = now()
       WHERE id = $1 AND recipient_id = $2 AND status = 'pending'
       RETURNING id`,
      [requestId, userId]
    );
    if (!r.rows[0]) {
      res.status(404).json({ error: "Connection request not found" });
      return;
    }
    res.json({ success: true, status: "none" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to decline request" });
  }
});

// DELETE /api/connections/:targetUserId — Remove connection or cancel pending request
router.delete("/api/connections/:targetUserId", requireAuth, async (req, res) => {
  await ensureSocialTables().catch(() => {});
  const userId = req.session.userId!;
  const targetUserId = Number(req.params.targetUserId);
  if (!targetUserId) {
    res.status(400).json({ error: "Invalid user" });
    return;
  }
  try {
    await pool.query(
      `DELETE FROM user_connections
       WHERE (requester_id = $1 AND recipient_id = $2)
          OR (requester_id = $2 AND recipient_id = $1)`,
      [userId, targetUserId]
    );
    res.json({ success: true, status: "none" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to remove connection" });
  }
});

// ============================================================================
// 4. TASK COMMENTS SYSTEM
// ============================================================================

// GET /api/marketplace/tasks/:id/comments
router.get("/api/marketplace/tasks/:id/comments", async (req, res) => {
  const taskId = Number(req.params.id);
  const currentUserId = req.session?.userId;

  try {
    const blockedIds = await getBlockedUserIds(currentUserId);
    const blockedFilter = blockedIds.length > 0 ? `AND c.user_id != ALL($2)` : "";
    const params: any[] = [taskId];
    if (blockedIds.length > 0) params.push(blockedIds);

    const result = await pool.query(
      `SELECT c.id, c.task_id AS "taskId", c.user_id AS "userId",
              c.author_name AS "authorName", c.author_avatar AS "authorAvatar",
              c.content, c.created_at AS "createdAt",
              u.username
       FROM task_comments c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.task_id = $1 ${blockedFilter}
       ORDER BY c.created_at ASC`,
      params
    );

    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load comments" });
  }
});

// POST /api/marketplace/tasks/:id/comments
router.post("/api/marketplace/tasks/:id/comments", requireAuth, async (req, res) => {
  const taskId = Number(req.params.id);
  const userId = req.session.userId!;
  const content = String(req.body.content || "").trim();

  if (!content) {
    res.status(400).json({ error: "Comment cannot be empty" });
    return;
  }

  try {
    const userRes = await pool.query(`SELECT first_name, last_name, username, avatar_url FROM users WHERE id = $1`, [userId]);
    const u = userRes.rows[0];
    const authorName = u?.username ? `@${u.username}` : (`${u?.first_name || ""} ${u?.last_name || ""}`.trim() || "User");
    const authorAvatar = u?.avatar_url || null;

    const inserted = await pool.query(
      `INSERT INTO task_comments (task_id, user_id, author_name, author_avatar, content, created_at)
       VALUES ($1, $2, $3, $4, $5, now())
       RETURNING id, task_id AS "taskId", user_id AS "userId", author_name AS "authorName", author_avatar AS "authorAvatar", content, created_at AS "createdAt"`,
      [taskId, userId, authorName, authorAvatar, content]
    );

    // Notify task creator
    const taskRes = await pool.query(`SELECT creator_id, title FROM marketplace_tasks WHERE id = $1`, [taskId]);
    if (taskRes.rows.length > 0) {
      const creatorId = taskRes.rows[0].creator_id;
      if (creatorId && creatorId !== userId) {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
           VALUES ($1, $2, $3, 'task_comment', false, now())`,
          [
            creatorId,
            `💬 New comment on "${taskRes.rows[0].title}"`,
            `${authorName} commented: "${content.slice(0, 80)}"`,
          ]
        );
      }
    }

    res.status(201).json(inserted.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to post comment" });
  }
});

// ============================================================================
// 5. ADMIN PRICING (TASK vs MICROJOB SEPARATE, BLANK DEFAULT)
// ============================================================================

// GET /api/admin/settings/pricing-config
router.get("/api/admin/settings/pricing-config", async (_req, res) => {
  try {
    const row = await pool.query(`SELECT admin_pricing_task, admin_pricing_microjob FROM settings WHERE id = 1 LIMIT 1`);
    const s = row.rows[0] || {};
    res.json({
      taskPrice: s.admin_pricing_task !== null && s.admin_pricing_task !== undefined ? Number(s.admin_pricing_task) : null,
      microjobPrice: s.admin_pricing_microjob !== null && s.admin_pricing_microjob !== undefined ? Number(s.admin_pricing_microjob) : null,
    });
  } catch {
    res.json({ taskPrice: null, microjobPrice: null });
  }
});

// POST /api/admin/settings/pricing-config
router.post("/api/admin/settings/pricing-config", requireAdmin, async (req, res) => {
  try {
    const taskPrice = req.body.taskPrice === "" || req.body.taskPrice === null ? null : Number(req.body.taskPrice);
    const microjobPrice = req.body.microjobPrice === "" || req.body.microjobPrice === null ? null : Number(req.body.microjobPrice);

    await pool.query(
      `UPDATE settings 
       SET admin_pricing_task = $1, admin_pricing_microjob = $2 
       WHERE id = 1`,
      [taskPrice, microjobPrice]
    );

    res.json({
      success: true,
      message: "Admin pricing config updated successfully",
      taskPrice,
      microjobPrice,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update pricing" });
  }
});

export default router;
