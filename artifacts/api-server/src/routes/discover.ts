import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";

const router = Router();

// Helper to determine trial & premium status
async function getUserAccessStatus(userId: number) {
  const result = await pool.query(
    `SELECT id, balance, COALESCE(coins, 0) AS coins, created_at, 
            COALESCE(is_discover_premium, false) AS is_discover_premium 
     FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  if (!result.rows.length) return null;
  const user = result.rows[0];

  return {
    userId: user.id,
    balance: parseFloat(user.balance || 0),
    coins: parseInt(user.coins || 0, 10),
    isPremium: true,
    inTrial: false,
    canAccess: true,
    trialEndsAt: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
    hoursLeft: 9999,
    daysLeft: 999,
  };
}

// GET /api/discover/status
router.get("/discover/status", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const status = await getUserAccessStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/unlock — Pay $1 to unlock permanent access
router.post("/discover/unlock", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const status = await getUserAccessStatus(userId);
    if (!status) return res.status(404).json({ error: "User not found" });

    if (status.isPremium) {
      return res.json({ success: true, message: "Already premium", isPremium: true });
    }

    if (status.balance < 1.00) {
      return res.status(400).json({
        error: "Insufficient balance",
        message: "You need at least $1.00 in your balance to unlock Discover Premium.",
        currentBalance: status.balance,
        required: 1.00,
      });
    }

    await client.query("BEGIN");
    await client.query(
      `UPDATE users 
       SET balance = balance - 1.00, 
           is_discover_premium = true, 
           discover_premium_paid_at = NOW() 
       WHERE id = $1`,
      [userId]
    );

    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, notes)
       VALUES ($1, 'discover_premium_unlock', 1.00, 'completed', 'Discover Premium Lifetime Access Unlock ($1)')`,
      [userId]
    );
    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Discover Premium unlocked successfully! Enjoy lifetime access.",
      isPremium: true,
      newBalance: Number((status.balance - 1.00).toFixed(2)),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});


async function cleanupFakeDiscoverPosts() {
  try {
    await pool.query(`
      DELETE FROM discover_posts 
      WHERE title IN (
        'TaskNest Official Community & Announcements',
        'Top Paying Surveys & Offerwalls ($0.50 - $3.00)',
        'Crypto Trading & Staking Alpha Guide 2026',
        'Complete Daily Micro-Tasks & Surveys ($50/day)',
        'YouTube Tech, Side Hustles & Passive Earnings'
      )
    `);
  } catch {}
}
cleanupFakeDiscoverPosts().catch(() => {});

// GET /api/discover/posts — Fetch all active promoted links
router.get("/discover/posts", requireAuth, async (req: Request, res: Response) => {
    
  try {
    const userId = Number(req.session.userId);
    const status = await getUserAccessStatus(userId);
    // Discover is completely open to all registered users

    const { category, search, country } = req.query;
    let query = `
      SELECT p.id, p.user_id, p.title, p.url, p.category, p.description,
             COALESCE(p.country, 'Worldwide / All Countries') AS country,
             COALESCE(p.boost_coins, 0) AS boost_coins,
             p.reward_coins, p.remaining_coins, p.views_count, p.created_at,
             u.first_name, u.avatar_url,
             EXISTS(
               SELECT 1 FROM discover_views v 
               WHERE v.post_id = p.id AND v.viewer_user_id = $1 
                 AND v.created_at > NOW() - INTERVAL '24 hours'
             ) AS viewed_today
      FROM discover_posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.status = 'active' AND p.remaining_coins >= p.reward_coins
    `;
    const params: any[] = [userId];

    if (category && category !== "All") {
      params.push(category);
      query += ` AND p.category = $${params.length}`;
    }

    if (country && country !== "All" && country !== "Worldwide / All Countries") {
      params.push(country);
      query += ` AND (p.country = $${params.length} OR p.country = 'Worldwide / All Countries' OR p.country = 'Worldwide' OR p.country IS NULL)`;
    }

    if (search && typeof search === "string" && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (LOWER(p.title) LIKE $${params.length} OR LOWER(p.description) LIKE $${params.length})`;
    }

    query += ` ORDER BY COALESCE(p.boost_coins, 0) DESC, viewed_today ASC, p.reward_coins DESC, p.created_at DESC LIMIT 50`;

    const result = await pool.query(query, params);
    res.json({
      posts: result.rows,
      userCoins: status.coins,
      inTrial: status.inTrial,
      daysLeft: status.daysLeft,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/discover/posts — Spend coins to promote a link with coins boost
router.post("/discover/posts", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const status = await getUserAccessStatus(userId);
    if (!status?.canAccess) {
      return res.status(403).json({ error: "Premium or trial access required" });
    }

    const {
      title,
      url,
      category = "General",
      description,
      coinsToSpend,
      boostCoins,
      totalBudgetCoins,
      rewardCoins = 10,
      country = "Worldwide / All Countries",
    } = req.body;

    if (!title || !url) {
      return res.status(400).json({ error: "Title and destination URL are required" });
    }

    // Number input "Coins to spend (for boost)" - Validate min 10, max = user balance
    const rawCoins = coinsToSpend ?? boostCoins ?? totalBudgetCoins ?? 50;
    const spendCoins = parseInt(String(rawCoins), 10);
    const reward = parseInt(rewardCoins, 10) || 10;

    if (isNaN(spendCoins) || spendCoins < 10) {
      return res.status(400).json({ error: "Minimum coins to spend (for boost) is 10 coins" });
    }

    if (status.coins < spendCoins) {
      return res.status(400).json({
        error: "Insufficient coins",
        message: `You have ${status.coins} coins, which is insufficient for ${spendCoins} coins boost. Maximum you can spend is ${status.coins} coins.`,
        needed: spendCoins,
        available: status.coins,
      });
    }

    await client.query("BEGIN");
    // Deduct coins on post success
    await client.query(
      `UPDATE users SET coins = GREATEST(0, coins - $1) WHERE id = $2`,
      [spendCoins, userId]
    );

    // Create promoted post with country and boost_coins
    const postRes = await client.query(
      `INSERT INTO discover_posts 
        (user_id, title, url, category, description, reward_coins, total_budget_coins, remaining_coins, country, boost_coins, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active')
       RETURNING *`,
      [
        userId,
        title.trim(),
        url.trim(),
        category,
        description?.trim() || null,
        reward,
        spendCoins,
        spendCoins,
        country || "Worldwide / All Countries",
        spendCoins,
      ]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Link successfully promoted!",
      post: postRes.rows[0],
      newCoins: status.coins - spendCoins,
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/discover/view-complete — Reward coins after 10-second view
router.post("/discover/view-complete", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const status = await getUserAccessStatus(userId);
    if (!status?.canAccess) {
      return res.status(403).json({ error: "Active trial or premium required" });
    }

    const { postId, durationSeconds } = req.body;
    if (!postId) return res.status(400).json({ error: "Post ID required" });

    // Validate 10-second viewing requirement
    if (Number(durationSeconds) < 10) {
      return res.status(400).json({ error: "Must view for at least 10 seconds to earn reward" });
    }

    await client.query("BEGIN");

    // Check if already viewed in last 24h
    const viewedCheck = await client.query(
      `SELECT id FROM discover_views 
       WHERE post_id = $1 AND viewer_user_id = $2 AND created_at > NOW() - INTERVAL '24 hours'
       LIMIT 1`,
      [postId, userId]
    );

    if (viewedCheck.rows.length > 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "You have already earned coins for this link today." });
    }

    // Check post status and remaining coins
    const postRes = await client.query(
      `SELECT id, user_id, reward_coins, remaining_coins, status FROM discover_posts WHERE id = $1 FOR UPDATE`,
      [postId]
    );

    if (!postRes.rows.length || postRes.rows[0].status !== "active") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "This post is no longer active" });
    }

    const post = postRes.rows[0];
    const reward = Math.min(post.reward_coins, post.remaining_coins);

    if (reward <= 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Post has exhausted its coin budget" });
    }

    // Cannot view own post to farm coins
    if (Number(post.user_id) === userId) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cannot earn coins from viewing your own promoted link." });
    }

    // Deduct coins from post budget
    const newRemaining = post.remaining_coins - reward;
    const newStatus = newRemaining < post.reward_coins ? "completed" : "active";

    await client.query(
      `UPDATE discover_posts 
       SET remaining_coins = $1, views_count = views_count + 1, status = $2, updated_at = NOW()
       WHERE id = $3`,
      [newRemaining, newStatus, postId]
    );

    // Credit coins to viewer
    await client.query(
      `UPDATE users SET coins = COALESCE(coins, 0) + $1 WHERE id = $2`,
      [reward, userId]
    );

    // Record the view
    await client.query(
      `INSERT INTO discover_views (post_id, viewer_user_id, coins_earned, duration_seconds)
       VALUES ($1, $2, $3, $4)`,
      [postId, userId, reward, Math.round(Number(durationSeconds))]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      coinsEarned: reward,
      newTotalCoins: status.coins + reward,
      message: `Awesome! You earned +${reward} coins for viewing for 10 seconds.`,
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/discover/my-posts — User's promoted links
router.get("/discover/my-posts", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.session.userId);
    const result = await pool.query(
      `SELECT * FROM discover_posts WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    res.json({ posts: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/discover/my-posts/:id — Delete post and refund remaining coins
router.delete("/discover/my-posts/:id", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const postId = req.params.id;

    await client.query("BEGIN");
    const postRes = await client.query(
      `SELECT id, remaining_coins, status FROM discover_posts WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [postId, userId]
    );

    if (!postRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Post not found" });
    }

    const post = postRes.rows[0];
    const refundCoins = post.remaining_coins || 0;

    // Refund unused coins back to user
    if (refundCoins > 0) {
      await client.query(
        `UPDATE users SET coins = COALESCE(coins, 0) + $1 WHERE id = $2`,
        [refundCoins, userId]
      );
    }

    await client.query(`DELETE FROM discover_posts WHERE id = $1`, [postId]);
    await client.query("COMMIT");

    res.json({ success: true, refundedCoins: refundCoins });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/discover/convert-balance — Convert USD balance into coins
router.post("/discover/convert-balance", requireAuth, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const userId = Number(req.session.userId);
    const { amountUsd } = req.body;
    const usd = parseFloat(amountUsd);
    if (!usd || isNaN(usd) || usd < 0.10) {
      return res.status(400).json({ error: "Minimum conversion is $0.10 USD (100 coins)" });
    }
    const status = await getUserAccessStatus(userId);
    if (!status || status.balance < usd) {
      return res.status(400).json({ error: "Insufficient account balance. Please deposit funds first." });
    }
    const coinsToAdd = Math.round(usd * 1000); // 1000 coins per $1.00 USD
    await client.query("BEGIN");
    await client.query(
      `UPDATE users SET balance = balance - $1, coins = COALESCE(coins, 0) + $2 WHERE id = $3`,
      [usd, coinsToAdd, userId]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, notes)
       VALUES ($1, 'coin_purchase', $2, 'completed', $3)`,
      [userId, usd, `Converted ${usd.toFixed(2)} USD to ${coinsToAdd} Discover Coins`]
    );
    await client.query("COMMIT");
    res.json({
      success: true,
      message: `Successfully converted ${usd.toFixed(2)} to ${coinsToAdd} coins!`,
      coinsAdded: coinsToAdd,
      newTotalCoins: (status.coins || 0) + coinsToAdd,
      newBalance: Number((status.balance - usd).toFixed(2)),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

export default router;
