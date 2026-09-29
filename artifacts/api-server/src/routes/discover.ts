import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";

const router = Router();

// Rate constant: $1 = 17,000 coins everywhere
export const COIN_RATE_PER_USD = 17000;
export const MAX_DISCOVER_EARN_COINS = 510000; // $30 = 510,000 coins

// Ensure schema columns are present on launch
async function ensureDiscoverSchema() {
  try {
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_coins integer DEFAULT 500;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS advertising_wallet numeric(15, 2) DEFAULT '0';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_views_since_reward integer DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_next_reward_target integer DEFAULT 10;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_streak integer DEFAULT 1;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_energy integer DEFAULT 25;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_total_earned integer DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_claimed_welcome boolean DEFAULT false;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_engagement_enabled boolean DEFAULT true;

      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS image_url text;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS author_name text DEFAULT 'Ivanho';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS author_avatar text;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS time_ago text DEFAULT '30d ago';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS likes_count integer DEFAULT 2;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS spent_coins integer DEFAULT 0;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS boost_coins integer DEFAULT 0;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS country text DEFAULT 'Worldwide / All Countries';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS is_ad boolean DEFAULT false;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS ad_tag text;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS views_24h integer DEFAULT 0;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS clicks_24h integer DEFAULT 0;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS views_7d integer DEFAULT 0;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS clicks_7d integer DEFAULT 0;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS avg_cpi numeric(10, 2) DEFAULT '0.02';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS avg_cpc numeric(10, 2) DEFAULT '0.05';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS top_geo_stats text DEFAULT 'United States: 42%, Nigeria: 35%, United Kingdom: 18%';

      ALTER TABLE discover_views ADD COLUMN IF NOT EXISTS streak_bonus integer DEFAULT 0;
      ALTER TABLE discover_views ADD COLUMN IF NOT EXISTS found_coins boolean DEFAULT false;
    `);
  } catch (e) {
    console.error("Discover schema ensure error:", e);
  }
}
ensureDiscoverSchema().catch(() => {});

// Helper to get discover status
async function getDiscoverUserStatus(userId: number) {
  const result = await pool.query(
    `SELECT id, email, balance, is_admin,
            COALESCE(discover_coins, coins, 500) AS discover_coins,
            COALESCE(advertising_wallet, 0) AS advertising_wallet,
            COALESCE(discover_views_since_reward, 0) AS discover_views_since_reward,
            COALESCE(discover_next_reward_target, 10) AS discover_next_reward_target,
            COALESCE(discover_streak, 1) AS discover_streak,
            COALESCE(discover_energy, 25) AS discover_energy,
            COALESCE(discover_total_earned, 0) AS discover_total_earned,
            COALESCE(discover_claimed_welcome, false) AS discover_claimed_welcome,
            COALESCE(discover_engagement_enabled, true) AS discover_engagement_enabled
     FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  if (!result.rows.length) return null;
  const u = result.rows[0];
  const coins = parseInt(u.discover_coins || 500, 10);
  const viewsSince = parseInt(u.discover_views_since_reward || 0, 10);
  const nextTarget = parseInt(u.discover_next_reward_target || 10, 10);
  const chancePercent = Math.min(100, Math.round((viewsSince / Math.max(1, nextTarget)) * 100));

  return {
    userId: u.id,
    isAdmin: !!u.is_admin,
    coins,
    discoverCoins: coins,
    advertisingWallet: parseFloat(u.advertising_wallet || 0),
    balance: parseFloat(u.balance || 0),
    energy: parseInt(u.discover_energy || 25, 10),
    streak: parseInt(u.discover_streak || 1, 10),
    totalEarned: parseInt(u.discover_total_earned || 0, 10),
    maxEarnLimit: MAX_DISCOVER_EARN_COINS,
    viewsSinceReward: viewsSince,
    nextRewardTarget: nextTarget,
    chancePercent,
    claimedWelcome: !!u.discover_claimed_welcome,
    engagementEnabled: !!u.discover_engagement_enabled,
    rateUsd: COIN_RATE_PER_USD,
  };
}

// GET /api/discover/status
router.get("/discover/status", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const status = await getDiscoverUserStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/claim-welcome — Give every new user 500 discover coins
router.post("/discover/claim-welcome", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const status = await getDiscoverUserStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });

    if (status.claimedWelcome) {
      return res.json({ success: true, message: "Welcome bonus already claimed", coins: status.coins });
    }

    await pool.query(
      `UPDATE users 
       SET discover_coins = COALESCE(discover_coins, 0) + 500,
           coins = COALESCE(coins, 0) + 500,
           discover_claimed_welcome = true
       WHERE id = $1`,
      [userId]
    );

    res.json({
      success: true,
      message: "500 Discover Coins credited! Continue earning from Discover.",
      coins: status.coins + 500,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/convert-balance — 1-click debit from advertising_wallet to buy discover coins
// Rate: $1 = 17,000 coins
router.post("/discover/convert-balance", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const { amountUsd } = req.body;
    const usd = parseFloat(amountUsd);

    if (isNaN(usd) || usd <= 0) {
      return res.status(400).json({ error: "Please enter a valid amount in USD to convert." });
    }

    const status = await getDiscoverUserStatus(userId);
    if (!status) {
      return res.status(404).json({ error: "User not found" });
    }

    if (status.advertisingWallet < usd) {
      return res.status(400).json({
        error: "Insufficient advertising wallet balance",
        message: `Your advertising wallet has $${status.advertisingWallet.toFixed(2)}, which is less than $${usd.toFixed(2)}.`,
        available: status.advertisingWallet,
      });
    }

    const coinsToAdd = Math.round(usd * COIN_RATE_PER_USD);

    await client.query("BEGIN");

    // Debit advertising_wallet, credit discover_coins
    await client.query(
      `UPDATE users 
       SET advertising_wallet = advertising_wallet - $1,
           discover_coins = COALESCE(discover_coins, 0) + $2,
           coins = COALESCE(coins, 0) + $2
       WHERE id = $3`,
      [usd, coinsToAdd, userId]
    );

    // Record transaction
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, notes)
       VALUES ($1, 'discover_coin_purchase', $2, 'completed', $3)`,
      [userId, usd, `Converted $${usd.toFixed(2)} from Advertising Wallet to ${coinsToAdd.toLocaleString()} Discover Coins ($1 = 17,000 coins)`]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: `Successfully converted $${usd.toFixed(2)} to ${coinsToAdd.toLocaleString()} Discover Coins!`,
      coinsAdded: coinsToAdd,
      newCoins: status.coins + coinsToAdd,
      newAdvertisingWallet: Number((status.advertisingWallet - usd).toFixed(2)),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/discover/posts — Fetch discover feed
// Category filters: All, Referral Programs, Websites & Blogs, Crypto & Web3, etc.
// Country and Min Coins removed from main browse page as requested
router.get("/api/discover/posts", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const { category, search, limit = "60", offset = "0" } = req.query;

    let query = `
      SELECT p.id, p.user_id, p.title, p.url, p.category, p.description,
             p.image_url, COALESCE(p.author_name, 'Ivanho') AS author_name,
             p.author_avatar, COALESCE(p.time_ago, '30d ago') AS time_ago,
             COALESCE(p.likes_count, 58) AS likes_count,
             p.reward_coins, p.views_count, p.clicks_count, p.created_at,
             p.is_ad, p.ad_tag,
             EXISTS(
               SELECT 1 FROM discover_views v 
                WHERE v.post_id = p.id AND v.viewer_user_id = $1
                  AND v.created_at > NOW() - INTERVAL '24 hours'
             ) AS viewed_today
      FROM discover_posts p
      WHERE p.status = 'active'
    `;
    const params: any[] = [userId];

    if (category && category !== "All") {
      params.push(category);
      query += ` AND p.category = $${params.length}`;
    }

    if (search && typeof search === "string" && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (LOWER(p.title) LIKE $${params.length} OR LOWER(p.description) LIKE $${params.length})`;
    }

    query += ` ORDER BY p.is_ad DESC, viewed_today ASC, p.id ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(Math.min(200, parseInt(String(limit), 10) || 60));
    params.push(parseInt(String(offset), 10) || 0);

    const result = await pool.query(query, params);

    // Total count query for category
    let countQuery = `SELECT COUNT(*) AS total FROM discover_posts WHERE status = 'active'`;
    const countParams: any[] = [];
    if (category && category !== "All") {
      countParams.push(category);
      countQuery += ` AND category = $1`;
    }
    const countRes = await pool.query(countQuery, countParams);
    const totalCount = parseInt(countRes.rows[0]?.total || "0", 10);

    const userStatus = await getDiscoverUserStatus(userId);

    res.json({
      posts: result.rows,
      totalCount,
      userCoins: userStatus?.coins || 500,
      userEnergy: userStatus?.energy || 25,
      streak: userStatus?.streak || 1,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Also alias /discover/posts without /api prefix if routed directly
router.get("/discover/posts", requireAuth, async (req: Request, res: Response) => {
  // Delegate to the same logic
  const originalUrl = req.url;
  req.url = "/api/discover/posts";
  router.handle(req, res);
});

// POST /api/discover/view-complete — 10-second minimum view and random coin reward
// User does NOT find coins every post. Random after 8 to 16 views.
// Reward amount: RANDOM between 35 and 330 coins.
// Activity Streak bonus: +2% and +1 additional coin.
// Maximum earn cap: $30 = 510,000 coins.
router.post("/discover/view-complete", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const { postId, durationSeconds } = req.body;

    if (!postId) return res.status(400).json({ error: "Post ID required" });
    if (Number(durationSeconds) < 10) {
      return res.status(400).json({ error: "Must view post for at least 10 seconds to earn reward" });
    }

    const status = await getDiscoverUserStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });

    // Check maximum earn cap ($30 = 510,000 coins)
    if (status.totalEarned >= MAX_DISCOVER_EARN_COINS) {
      return res.status(400).json({
        error: "Maximum reward reached",
        message: "You have reached the maximum $30.00 (510,000 Discover Coins) reward limit from finding coins!",
      });
    }

    await client.query("BEGIN");

    // Increment views count on post
    await client.query(
      `UPDATE discover_posts 
       SET views_count = views_count + 1,
           views_24h = views_24h + 1,
           views_7d = views_7d + 1
       WHERE id = $1`,
      [postId]
    );

    const currentViewsSince = status.viewsSinceReward + 1;
    const targetViews = status.nextRewardTarget || 10;
    const isRewardTime = currentViewsSince >= targetViews;

    let baseCoins = 0;
    let streakBonusCoins = 0;
    let totalAwarded = 0;
    let nextTarget = targetViews;
    let newViewsSince = currentViewsSince;

    if (isRewardTime) {
      // Reward is RANDOM between 35 and 330 coins
      baseCoins = Math.floor(Math.random() * (330 - 35 + 1)) + 35;
      // Streak bonus: +2% of base coins + 1 additional coin
      const streakPctBonus = Math.round(baseCoins * 0.02);
      streakBonusCoins = streakPctBonus + 1;
      totalAwarded = baseCoins + streakBonusCoins;

      // Ensure not exceeding cap
      if (status.totalEarned + totalAwarded > MAX_DISCOVER_EARN_COINS) {
        totalAwarded = Math.max(0, MAX_DISCOVER_EARN_COINS - status.totalEarned);
      }

      // Reset views counter and pick next target random between 8 and 16
      newViewsSince = 0;
      nextTarget = Math.floor(Math.random() * (16 - 8 + 1)) + 8;

      // Credit user
      await client.query(
        `UPDATE users 
         SET discover_coins = COALESCE(discover_coins, 0) + $1,
             coins = COALESCE(coins, 0) + $1,
             discover_total_earned = COALESCE(discover_total_earned, 0) + $1,
             discover_views_since_reward = 0,
             discover_next_reward_target = $2,
             discover_energy = GREATEST(1, COALESCE(discover_energy, 25) - 1)
         WHERE id = $3`,
        [totalAwarded, nextTarget, userId]
      );

      // Record view with reward
      await client.query(
        `INSERT INTO discover_views (post_id, viewer_user_id, coins_earned, streak_bonus, found_coins, duration_seconds)
         VALUES ($1, $2, $3, $4, true, $5)`,
        [postId, userId, totalAwarded, streakBonusCoins, Math.round(Number(durationSeconds))]
      );
    } else {
      // Just increment views since reward
      await client.query(
        `UPDATE users 
         SET discover_views_since_reward = $1,
             discover_energy = GREATEST(1, COALESCE(discover_energy, 25) - 1)
         WHERE id = $2`,
        [newViewsSince, userId]
      );

      await client.query(
        `INSERT INTO discover_views (post_id, viewer_user_id, coins_earned, streak_bonus, found_coins, duration_seconds)
         VALUES ($1, $2, 0, 0, false, $3)`,
        [postId, userId, Math.round(Number(durationSeconds))]
      );
    }

    await client.query("COMMIT");

    const chancePercent = Math.min(100, Math.round((newViewsSince / Math.max(1, nextTarget)) * 100));

    res.json({
      success: true,
      foundCoins: isRewardTime,
      coinsEarned: totalAwarded,
      baseCoins,
      streakBonus: streakBonusCoins,
      currentProgressViews: newViewsSince,
      nextTargetViews: nextTarget,
      chancePercent,
      newTotalCoins: status.coins + totalAwarded,
      energyLeft: Math.max(1, status.energy - 1),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/discover/my-posts — User's posts with full stats matching Screenshot 1
router.get("/discover/my-posts", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const result = await pool.query(
      `SELECT id, user_id, title, description, url, image_url, category,
              COALESCE(author_name, 'Ivanho') AS author_name,
              COALESCE(likes_count, 2) AS likes_count,
              COALESCE(status, 'active') AS status,
              COALESCE(spent_coins, 0) AS spent_coins,
              reward_coins, remaining_coins,
              COALESCE(views_count, 0) AS views_count,
              COALESCE(clicks_count, 0) AS clicks_count,
              COALESCE(views_24h, 0) AS views_24h,
              COALESCE(clicks_24h, 0) AS clicks_24h,
              COALESCE(views_7d, 0) AS views_7d,
              COALESCE(clicks_7d, 0) AS clicks_7d,
              COALESCE(avg_cpi, 0.02) AS avg_cpi,
              COALESCE(avg_cpc, 0.05) AS avg_cpc,
              COALESCE(top_geo_stats, 'United States: 42%, Nigeria: 35%, United Kingdom: 18%') AS top_geo_stats,
              created_at
       FROM discover_posts
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );

    const userStatus = await getDiscoverUserStatus(userId);

    res.json({
      posts: result.rows,
      engagementEnabled: userStatus?.engagementEnabled ?? true,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/posts — Create / Promote a link
// Country selection is kept inside this modal for targeting
router.post("/discover/posts", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const status = await getDiscoverUserStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });

    const {
      title,
      url,
      category = "Referral Programs",
      description,
      imageUrl,
      country = "Worldwide / All Countries",
      coinsToSpend = 50,
      rewardCoins = 10,
    } = req.body;

    if (!title || !url) {
      return res.status(400).json({ error: "Title and target URL are required" });
    }

    const spend = parseInt(String(coinsToSpend), 10) || 50;
    if (spend < 10) {
      return res.status(400).json({ error: "Minimum coins to spend is 10 coins" });
    }

    if (status.coins < spend) {
      return res.status(400).json({
        error: "Insufficient Discover Coins",
        message: `You have ${status.coins} coins, which is insufficient for ${spend} coins budget. Convert from your Advertising Wallet ($1 = 17,000 coins) to get more coins.`,
        needed: spend,
        available: status.coins,
      });
    }

    await client.query("BEGIN");

    // Deduct coins
    await client.query(
      `UPDATE users 
       SET discover_coins = GREATEST(0, discover_coins - $1),
           coins = GREATEST(0, coins - $1)
       WHERE id = $2`,
      [spend, userId]
    );

    const postRes = await client.query(
      `INSERT INTO discover_posts
         (user_id, title, url, category, description, image_url, reward_coins, 
          total_budget_coins, remaining_coins, spent_coins, country, status, likes_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'active', 2)
       RETURNING *`,
      [
        userId,
        title.trim(),
        url.trim(),
        category,
        description?.trim() || null,
        imageUrl || null,
        rewardCoins,
        spend,
        spend,
        0,
        country,
      ]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Post created and link successfully promoted!",
      post: postRes.rows[0],
      newCoins: status.coins - spend,
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// PATCH /api/discover/my-posts/:id/toggle — Toggle active / inactive status
router.patch("/discover/my-posts/:id/toggle", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    const postRes = await pool.query(
      `SELECT id, status FROM discover_posts WHERE id = $1 AND user_id = $2`,
      [postId, userId]
    );
    if (!postRes.rows.length) return res.status(404).json({ error: "Post not found" });

    const newStatus = postRes.rows[0].status === "active" ? "inactive" : "active";
    await pool.query(
      `UPDATE discover_posts SET status = $1, updated_at = NOW() WHERE id = $2`,
      [newStatus, postId]
    );

    res.json({ success: true, status: newStatus });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/my-posts/:id/duplicate — Duplicate a post
router.post("/discover/my-posts/:id/duplicate", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    const postRes = await pool.query(
      `SELECT * FROM discover_posts WHERE id = $1 AND user_id = $2`,
      [postId, userId]
    );
    if (!postRes.rows.length) return res.status(404).json({ error: "Post not found" });

    const p = postRes.rows[0];
    const dupRes = await pool.query(
      `INSERT INTO discover_posts
         (user_id, title, url, category, description, image_url, reward_coins, 
          total_budget_coins, remaining_coins, spent_coins, country, status, likes_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, 'active', 1)
       RETURNING *`,
      [
        userId,
        `${p.title} (Copy)`,
        p.url,
        p.category,
        p.description,
        p.image_url,
        p.reward_coins,
        p.total_budget_coins,
        p.remaining_coins,
        p.country,
      ]
    );

    res.json({ success: true, post: dupRes.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/discover/my-posts/:id — Delete post & refund remaining budget
router.delete("/discover/my-posts/:id", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    await client.query("BEGIN");
    const postRes = await client.query(
      `SELECT id, remaining_coins FROM discover_posts WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [postId, userId]
    );
    if (!postRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Post not found" });
    }

    const refund = postRes.rows[0].remaining_coins || 0;
    if (refund > 0) {
      await client.query(
        `UPDATE users 
         SET discover_coins = COALESCE(discover_coins, 0) + $1,
             coins = COALESCE(coins, 0) + $1
         WHERE id = $2`,
        [refund, userId]
      );
    }

    await client.query(`DELETE FROM discover_posts WHERE id = $1`, [postId]);
    await client.query("COMMIT");

    res.json({ success: true, refundedCoins: refund });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/discover/toggle-engagement — Toggle discover engagement switch
router.post("/discover/toggle-engagement", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const { enabled } = req.body;
    await pool.query(
      `UPDATE users SET discover_engagement_enabled = $1 WHERE id = $2`,
      [Boolean(enabled), userId]
    );
    res.json({ success: true, enabled: Boolean(enabled) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
