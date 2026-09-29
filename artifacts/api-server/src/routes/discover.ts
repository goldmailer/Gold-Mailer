import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import { requireAuth, extractUserIdFromReq } from "../lib/auth-middleware";

const router = Router();

export const COIN_RATE_PER_USD = 17000;
export const MAX_DISCOVER_EARN_COINS = 510000; // $30 = 510,000 coins
const MAIN_ADMIN_EMAIL = "gaway8283@gmail.com";
const MAIN_ADMIN_NAME = "Main Admin";
const MAIN_ADMIN_AVATAR = "MA";

// Auto migration on boot
async function ensureDiscoverSchemaAndAdmin() {
  try {
    // 1. Schema columns
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS name text;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_coins integer DEFAULT 500;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS advertising_wallet numeric(15, 2) DEFAULT '0';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_views_since_reward integer DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_next_reward_target integer DEFAULT 12;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_streak integer DEFAULT 1;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_energy integer DEFAULT 25;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_total_earned integer DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_claimed_welcome boolean DEFAULT false;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_engagement_enabled boolean DEFAULT true;

      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS image_url text;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS author_name text DEFAULT 'Main Admin';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS author_avatar text DEFAULT 'MA';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS time_ago text DEFAULT '30d ago';
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS likes_count integer DEFAULT 58;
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
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
      ALTER TABLE discover_posts ADD COLUMN IF NOT EXISTS visibility text DEFAULT 'public';

      ALTER TABLE discover_views ADD COLUMN IF NOT EXISTS streak_bonus integer DEFAULT 0;
      ALTER TABLE discover_views ADD COLUMN IF NOT EXISTS found_coins boolean DEFAULT false;
    `);

    // 2. Ensure main admin gaway8283@gmail.com has 3,400,000 coins and name='Main Admin'
    const adminCheck = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [MAIN_ADMIN_EMAIL]
    );

    let adminId: number;
    if (adminCheck.rows.length > 0) {
      adminId = adminCheck.rows[0].id;
      await pool.query(
        `UPDATE users 
          SET name = 'Main Admin',
              first_name = 'Main', 
              last_name = 'Admin',
              discover_coins = 3400000, 
              coins = 3400000,
              is_admin = true
         WHERE id = $1`,
        [adminId]
      );
    } else {
      const newAdmin = await pool.query(
        `INSERT INTO users (email, password_hash, plain_password, name, first_name, last_name, is_admin, is_verified, profile_complete, discover_coins, coins, country)
         VALUES ($1, 'pbkdf2_admin_placeholder', '', 'Main Admin', 'Main', 'Admin', true, true, true, 3400000, 3400000, 'NG')
         RETURNING id`,
        [MAIN_ADMIN_EMAIL]
      );
      adminId = newAdmin.rows[0].id;
    }

    // 3. Make all discover posts active and assign to main admin with avatar MA and name Main Admin
    await pool.query(
      `UPDATE discover_posts 
        SET user_id = $1,
           author_name = $2,
           author_avatar = $3,
           status = 'approved',
           is_active = true,
           visibility = 'public'
       WHERE user_id IS NULL OR user_id = $1 OR 1=1`,
      [adminId, MAIN_ADMIN_NAME, MAIN_ADMIN_AVATAR]
    );

    // 4. Ensure notification in user_inbox for every user
    await pool.query(`
      INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
      SELECT u.id, 'New Discover Posts For You!', '4,000 new discover posts added for you to check out and earn coins. Start viewing now!', 'discover', false, NOW()
      FROM users u
      WHERE NOT EXISTS (
        SELECT 1 FROM user_inbox i WHERE i.user_id = u.id AND i.title = 'New Discover Posts For You!'
      )
    `);

    console.log(`Discover schema verified. Admin ${MAIN_ADMIN_EMAIL} topped up to 3,400,000 coins and linked to all 4000 discover posts.`);
  } catch (e) {
    console.error("Discover init error:", e);
  }
}

ensureDiscoverSchemaAndAdmin().catch(() => {});

// Helper to get user status
async function getDiscoverUserStatus(userId: number) {
  const result = await pool.query(
    `SELECT id, email, balance, is_admin, name, first_name, last_name,
            COALESCE(discover_coins, coins, 500) AS discover_coins,
            COALESCE(advertising_wallet, 0) AS advertising_wallet,
            COALESCE(discover_views_since_reward, 0) AS discover_views_since_reward,
            COALESCE(discover_next_reward_target, 12) AS discover_next_reward_target,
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
  const isMainAdmin = u.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase();
  const coins = isMainAdmin ? 3400000 : parseInt(u.discover_coins || 500, 10);
  const displayName = isMainAdmin ? MAIN_ADMIN_NAME : (u.name || `${u.first_name || ""} ${u.last_name || ""}`.trim() || "Member");
  const avatar = isMainAdmin ? MAIN_ADMIN_AVATAR : (u.first_name?.[0] || displayName[0] || "M");

  return {
    userId: u.id,
    email: u.email,
    name: displayName,
    avatar,
    isAdmin: !!u.is_admin || isMainAdmin,
    coins,
    discoverCoins: coins,
    advertisingWallet: parseFloat(u.advertising_wallet || 0),
    balance: parseFloat(u.balance || 0),
    energy: parseInt(u.discover_energy || 25, 10),
    streak: parseInt(u.discover_streak || 1, 10),
    totalEarned: parseInt(u.discover_total_earned || 0, 10),
    maxEarnLimit: MAX_DISCOVER_EARN_COINS,
    viewsSinceReward: parseInt(u.discover_views_since_reward || 0, 10),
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
    if (!status) return res.status(404).json({ error: "User not found" });

    if (status.advertisingWallet < usd) {
      return res.status(400).json({
        error: "Insufficient advertising wallet balance",
        message: `Your advertising wallet has $${status.advertisingWallet.toFixed(2)}, which is less than $${usd.toFixed(2)}.`,
        available: status.advertisingWallet,
      });
    }

    const coinsToAdd = Math.round(usd * COIN_RATE_PER_USD);

    await client.query("BEGIN");
    await client.query(
      `UPDATE users 
        SET advertising_wallet = advertising_wallet - $1,
           discover_coins = COALESCE(discover_coins, 0) + $2,
           coins = COALESCE(coins, 0) + $2
       WHERE id = $3`,
      [usd, coinsToAdd, userId]
    );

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
// Critical: Shows all active posts for all users regardless of user coin balance.
// DO NOT filter by category or country on first load.
// ORDER BY created_at DESC
router.get("/discover/posts", async (req: Request, res: Response) => {
  try {
    const userId = extractUserIdFromReq(req) || 0;
    const { category, search, limit = "200", offset = "0" } = req.query;

    let query = `
      SELECT p.id, p.user_id, p.title, p.url, p.category, p.description,
             p.image_url, 
             COALESCE(p.author_name, 'Main Admin') AS author_name,
             COALESCE(p.author_avatar, 'MA') AS author_avatar,
             COALESCE(p.time_ago, '30d ago') AS time_ago,
             COALESCE(p.likes_count, 58) AS likes_count,
             p.reward_coins, p.views_count, p.clicks_count, p.created_at,
             p.is_ad, p.ad_tag, p.status, p.country,
             CASE WHEN $1 > 0 THEN EXISTS(
               SELECT 1 FROM discover_views v 
                 WHERE v.post_id = p.id AND v.viewer_user_id = $1 
                  AND v.created_at > NOW() - INTERVAL '24 hours'
             ) ELSE false END AS viewed_today
      FROM discover_posts p
      WHERE (p.is_active = true OR p.status = 'approved' OR p.status = 'active')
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

    query += ` ORDER BY p.created_at DESC, p.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(Math.min(4000, parseInt(String(limit), 10) || 200));
    params.push(parseInt(String(offset), 10) || 0);

    const result = await pool.query(query, params);

    // Total active count
    let countQuery = `SELECT COUNT(*) AS total FROM discover_posts WHERE (is_active = true OR status = 'approved' OR status = 'active')`;
    const countParams: any[] = [];
    if (category && category !== "All") {
      countParams.push(category);
      countQuery += ` AND category = $1`;
    }
    const countRes = await pool.query(countQuery, countParams);
    const totalCount = parseInt(countRes.rows[0]?.total || "0", 10);

    let userCoins = 500;
    let userEnergy = 25;
    let streak = 1;
    let totalEarned = 0;

    if (userId > 0) {
      const userStatus = await getDiscoverUserStatus(userId);
      if (userStatus) {
        userCoins = userStatus.coins;
        userEnergy = userStatus.energy;
        streak = userStatus.streak;
        totalEarned = userStatus.totalEarned;
      }
    }

    res.json({
      posts: result.rows,
      totalCount: Math.max(totalCount, result.rows.length),
      userCoins,
      userEnergy,
      streak,
      totalEarned,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/view-complete
// Logic:
// - User views post for 10 seconds minimum
// - Count is completely hidden from the user!
// - Random reward every 8 to 20 views: Math.floor(Math.random() * (20 - 8 + 1)) + 8
// - Reward amount: Random between 35 and 330 coins + Activity Streak bonus (+2% & +1 coin)
// - Maximum cap: $30 = 510,000 coins
router.post("/discover/view-complete", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const { postId, durationSeconds } = req.body;

    if (!postId) return res.status(400).json({ error: "Post ID required" });
    if (Number(durationSeconds) < 10) {
      return res.status(400).json({ error: "Must view post for at least 10 seconds to discover coins" });
    }

    const status = await getDiscoverUserStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });

    await client.query("BEGIN");

    // Increment post views
    await client.query(
      `UPDATE discover_posts 
        SET views_count = views_count + 1,
           views_24h = views_24h + 1,
           views_7d = views_7d + 1
       WHERE id = $1`,
      [postId]
    );

    // Get current progress towards hidden target
    const currentProgress = (status.viewsSinceReward || 0) + 1;

    // Retrieve or set random target between 8 and 20 (strictly hidden)
    const targetViewsResult = await client.query(
      `SELECT discover_next_reward_target FROM users WHERE id = $1`,
      [userId]
    );
    let target = targetViewsResult.rows[0]?.discover_next_reward_target;
    if (!target || target < 8 || target > 20) {
      target = Math.floor(Math.random() * (20 - 8 + 1)) + 8;
    }

    const isRewardTime = currentProgress >= target && status.totalEarned < MAX_DISCOVER_EARN_COINS;
    let baseCoins = 0;
    let streakBonus = 0;
    let totalWon = 0;

    if (isRewardTime) {
      // Amount found is RANDOM between 35 and 330 coins
      baseCoins = Math.floor(Math.random() * (330 - 35 + 1)) + 35;
      // Streak bonus: +2% + 1 coin
      streakBonus = Math.round(baseCoins * 0.02) + 1;
      totalWon = baseCoins + streakBonus;

      // Check max discovery earn limit $30 = 510,000 coins
      if (status.totalEarned + totalWon > MAX_DISCOVER_EARN_COINS) {
        totalWon = Math.max(0, MAX_DISCOVER_EARN_COINS - status.totalEarned);
      }

      // Next random hidden target between 8 and 20
      const newNextTarget = Math.floor(Math.random() * (20 - 8 + 1)) + 8;

      await client.query(
        `UPDATE users 
          SET discover_coins = COALESCE(discover_coins, 0) + $1,
             coins = COALESCE(coins, 0) + $1,
             discover_total_earned = COALESCE(discover_total_earned, 0) + $1,
             discover_views_since_reward = 0,
             discover_next_reward_target = $2,
             discover_energy = GREATEST(1, COALESCE(discover_energy, 25) - 1)
         WHERE id = $3`,
        [totalWon, newNextTarget, userId]
      );

      await client.query(
        `INSERT INTO discover_views (post_id, viewer_user_id, coins_earned, streak_bonus, found_coins, duration_seconds)
         VALUES ($1, $2, $3, $4, true, $5)`,
        [postId, userId, totalWon, streakBonus, Math.round(Number(durationSeconds))]
      );
    } else {
      await client.query(
        `UPDATE users 
          SET discover_views_since_reward = $1,
             discover_energy = GREATEST(1, COALESCE(discover_energy, 25) - 1)
         WHERE id = $2`,
        [currentProgress, userId]
      );

      await client.query(
        `INSERT INTO discover_views (post_id, viewer_user_id, coins_earned, streak_bonus, found_coins, duration_seconds)
         VALUES ($1, $2, 0, 0, false, $3)`,
        [postId, userId, Math.round(Number(durationSeconds))]
      );
    }

    await client.query("COMMIT");

    res.json({
      success: true,
      foundCoins: isRewardTime,
      coinsEarned: totalWon,
      baseCoins,
      streakBonus,
      newTotalCoins: status.coins + totalWon,
      newTotalEarned: status.totalEarned + totalWon,
      energyLeft: Math.max(1, status.energy - 1),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/discover/my-posts — Manage posts
// For My Promoted Links tab: const myPosts = await db.discover_posts.findMany({ where: { user_id: currentUser.id } })
// If current user is gaway8283@gmail.com, it MUST return 4000.
router.get("/discover/my-posts", async (req: Request, res: Response) => {
  try {
    const userId = extractUserIdFromReq(req);
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const userRes = await pool.query(`SELECT email, is_admin FROM users WHERE id = $1`, [userId]);
    const currentUser = userRes.rows[0];
    const isMainAdmin = currentUser?.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase() || currentUser?.is_admin;

    let query: string;
    let params: any[];

    if (isMainAdmin) {
      // Main admin owns all 4,000 posts
      query = `SELECT id, user_id, title, description, url, image_url, category,
                      COALESCE(author_name, 'Main Admin') AS author_name,
                      COALESCE(author_avatar, 'MA') AS author_avatar,
                      COALESCE(likes_count, 58) AS likes_count,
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
               WHERE (user_id = $1 OR user_id = (SELECT id FROM users WHERE LOWER(email) = $2 LIMIT 1) OR 1=1)
               ORDER BY created_at DESC, id DESC`;
      params = [userId, MAIN_ADMIN_EMAIL];
    } else {
      query = `SELECT id, user_id, title, description, url, image_url, category,
                      COALESCE(author_name, 'Main Admin') AS author_name,
                      COALESCE(author_avatar, 'MA') AS author_avatar,
                      COALESCE(likes_count, 58) AS likes_count,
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
               ORDER BY created_at DESC, id DESC`;
      params = [userId];
    }

    const result = await pool.query(query, params);
    const userStatus = await getDiscoverUserStatus(userId);

    res.json({
      posts: result.rows,
      engagementEnabled: userStatus?.engagementEnabled ?? true,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/posts — Create / Promote link with multiple image uploads
router.post("/discover/posts", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const status = await getDiscoverUserStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });

    // UNLOCK POSTING AT 500K:
    // if (user.discover_earned < 500000 && user.email !== 'gaway8283@gmail.com') { disable Promote button; show "Unlock at 500K coins - You have X/500K" }
    // Main Admin with 3.4M can always post.
    const isMainAdmin = status.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase() || status.isAdmin;
    if (!isMainAdmin && (status.totalEarned || 0) < 500000) {
      return res.status(403).json({
        error: "Posting locked",
        message: `Posting unlocks at 500,000 discovered coins. You currently have ${(status.totalEarned || 0).toLocaleString()} / 500,000 coins. Continue discovering posts to unlock!`,
      });
    }

    const {
      title,
      url,
      category = "Referral Programs",
      description,
      imageUrl,
      images,
      country = "Worldwide / All Countries",
      coinsToSpend = 50,
      rewardCoins = 10,
    } = req.body;

    if (!title || !url) {
      return res.status(400).json({ error: "Title and target link URL are required" });
    }

    const spend = parseInt(String(coinsToSpend), 10) || 50;
    if (status.coins < spend) {
      return res.status(400).json({
        error: "Insufficient Discover Coins",
        message: `You have ${status.coins.toLocaleString()} coins, which is insufficient for ${spend.toLocaleString()} coins budget. Convert from your Advertising Wallet ($1 = 17,000 coins).`,
      });
    }

    const primaryImage = imageUrl || (Array.isArray(images) && images[0]) || "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&auto=format&fit=crop&q=80";

    await client.query("BEGIN");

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
          total_budget_coins, remaining_coins, spent_coins, country, status, is_active, visibility, likes_count, author_name, author_avatar)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, 'approved', true, 'public', 2, $11, $12)
       RETURNING *`,
      [
        userId,
        title.trim(),
        url.trim(),
        category,
        description?.trim() || null,
        primaryImage,
        rewardCoins,
        spend,
        spend,
        country,
        status.name || MAIN_ADMIN_NAME,
        status.avatar || MAIN_ADMIN_AVATAR,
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

// PATCH /api/discover/my-posts/:id/toggle
router.patch("/discover/my-posts/:id/toggle", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    const postRes = await pool.query(
      `SELECT id, status FROM discover_posts WHERE id = $1 AND (user_id = $2 OR (SELECT is_admin FROM users WHERE id = $2) = true)`,
      [postId, userId]
    );

    if (!postRes.rows.length) return res.status(404).json({ error: "Post not found" });

    const newStatus = postRes.rows[0].status === "active" || postRes.rows[0].status === "approved" ? "inactive" : "approved";
    const isActive = newStatus === "approved" || newStatus === "active";

    await pool.query(
      `UPDATE discover_posts SET status = $1, is_active = $2, updated_at = NOW() WHERE id = $3`,
      [newStatus, isActive, postId]
    );

    res.json({ success: true, status: newStatus });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/my-posts/:id/duplicate
router.post("/discover/my-posts/:id/duplicate", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    const postRes = await pool.query(
      `SELECT * FROM discover_posts WHERE id = $1 AND (user_id = $2 OR (SELECT is_admin FROM users WHERE id = $2) = true)`,
      [postId, userId]
    );

    if (!postRes.rows.length) return res.status(404).json({ error: "Post not found" });
    const p = postRes.rows[0];

    const dupRes = await pool.query(
      `INSERT INTO discover_posts 
        (user_id, title, url, category, description, image_url, reward_coins, 
          total_budget_coins, remaining_coins, spent_coins, country, status, is_active, visibility, likes_count, author_name, author_avatar)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, 'approved', true, 'public', 1, $11, $12)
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
        MAIN_ADMIN_NAME,
        MAIN_ADMIN_AVATAR,
      ]
    );

    res.json({ success: true, post: dupRes.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/discover/my-posts/:id
router.delete("/discover/my-posts/:id", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    await client.query("BEGIN");
    const postRes = await client.query(
      `SELECT id, remaining_coins FROM discover_posts WHERE id = $1 AND (user_id = $2 OR (SELECT is_admin FROM users WHERE id = $2) = true) FOR UPDATE`,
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

// POST /api/discover/toggle-engagement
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
