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

      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "username" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "bio" text;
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

    const notifTitle = `⚡ ${authorName} posted a new ${itemType === "microjob" ? "Microjob" : "Task"}`;
    const notifMessage = `${authorName} just posted: "${postTitle}". Check it out now on TaskNest!`;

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

    // 2. Remove follow relationships in both directions (auto-unfollow)
    await pool.query(
      `DELETE FROM follows 
       WHERE (follower_id = $1 AND following_id = $2) 
          OR (follower_id = $2 AND following_id = $1)`,
      [blockerId, targetUserId]
    );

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
      [targetUserId, `${name} started following you on TaskNest.`]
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

    // Followers & Following counts
    const followersCountRes = await pool.query(`SELECT COUNT(*) AS count FROM follows WHERE following_id = $1`, [targetId]);
    const followingCountRes = await pool.query(`SELECT COUNT(*) AS count FROM follows WHERE follower_id = $1`, [targetId]);

    const displayName = `${userRow.first_name || ""} ${userRow.last_name || ""}`.trim() || userRow.username || "User";

    res.json({
      id: userRow.id,
      name: displayName,
      username: userRow.username || `user_${userRow.id}`,
      bio: userRow.bio || "Active TaskNest community member",
      avatarUrl: userRow.avatar_url || null,
      country: userRow.country || "NG",
      isVerified: Boolean(userRow.is_verified),
      followersCount: Number(followersCountRes.rows[0]?.count || 0),
      followingCount: Number(followingCountRes.rows[0]?.count || 0),
      isFollowing,
      isBlocked,
      isOwner: currentUserId === targetId,
      createdAt: userRow.created_at,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load profile" });
  }
});

// POST /api/user/update-bio — Update user's bio and username
router.post("/api/user/update-social-profile", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const bio = String(req.body.bio || "").slice(0, 280).trim();
  let username = String(req.body.username || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");

  try {
    if (username) {
      const exist = await pool.query(`SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND id != $2 LIMIT 1`, [username, userId]);
      if (exist.rows.length > 0) {
        res.status(400).json({ error: "Username already taken. Please pick another one." });
        return;
      }
    }

    await pool.query(
      `UPDATE users SET bio = $1, username = COALESCE(NULLIF($2, ''), username) WHERE id = $3`,
      [bio, username, userId]
    );

    res.json({ success: true, message: "Profile updated successfully", bio, username });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update profile" });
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
