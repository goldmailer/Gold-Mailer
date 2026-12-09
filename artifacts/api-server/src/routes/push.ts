import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAdmin, requireAuth } from "../lib/auth-middleware";
import {
  getPushSubscriptionStats,
  getVapidPublicKey,
  sendWebPushToAll,
  sendWebPushToEndpoint,
  sendWebPushToUsers,
} from "../lib/web-push";

const router = Router();

function detectDeviceLabel(userAgent: string): string {
  const ua = String(userAgent || "").toLowerCase();
  if (/android/.test(ua)) return "Android Device";
  if (/iphone|ipad|ipod/.test(ua)) return "iOS Device";
  if (/windows/.test(ua)) return "Windows Browser";
  if (/macintosh|mac os/.test(ua)) return "Mac Browser";
  if (/linux/.test(ua)) return "Linux Browser";
  return "Web Browser";
}

function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// GET /push/vapid-public-key — Public VAPID key required by browser PushManager.subscribe
router.get("/push/vapid-public-key", async (_req, res) => {
  try {
    const publicKey = await getVapidPublicKey();
    res.json({ publicKey });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load VAPID public key" });
  }
});

// GET /push/status — Current user's registered device count
router.get("/push/status", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const endpoint = String(req.query?.endpoint || "").trim();
    const resCount = await pool.query(
      `SELECT COUNT(*)::int AS count FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );
    let thisDeviceSubscribed = false;
    if (endpoint) {
      const devRes = await pool.query(
        `SELECT 1 FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2 LIMIT 1`,
        [userId, endpoint]
      );
      thisDeviceSubscribed = devRes.rows.length > 0;
    }
    res.json({
      count: Number(resCount.rows[0]?.count || 0),
      thisDeviceSubscribed,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to check push status" });
  }
});

// POST /push/subscribe — Save or update browser/PWA push subscription for signed-in user
router.post("/push/subscribe", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const sub = req.body?.subscription || req.body;
    const endpoint = String(sub?.endpoint || "").trim();
    const p256dh = String(sub?.keys?.p256dh || "").trim();
    const auth = String(sub?.keys?.auth || "").trim();

    if (!endpoint || !isValidPushEndpoint(endpoint) || !p256dh || !auth) {
      res.status(400).json({ error: "Invalid push subscription payload" });
      return;
    }

    const userAgent = String(req.headers["user-agent"] || "").slice(0, 300);
    const deviceLabel = String(req.body?.deviceLabel || detectDeviceLabel(userAgent)).slice(0, 80);

    await pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, device_label, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth,
         user_agent = EXCLUDED.user_agent,
         device_label = EXCLUDED.device_label,
         updated_at = now()`,
      [userId, endpoint, p256dh, auth, userAgent, deviceLabel]
    );

    res.json({ success: true, deviceLabel });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save push subscription" });
  }
});

// POST /push/unsubscribe — Remove device push subscription for signed-in user
router.post("/push/unsubscribe", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const endpoint = String(req.body?.endpoint || "").trim();
    if (req.body?.all === true) {
      await pool.query(`DELETE FROM push_subscriptions WHERE user_id = $1`, [userId]);
    } else if (endpoint) {
      await pool.query(
        `DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2`,
        [userId, endpoint]
      );
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to unsubscribe push notifications" });
  }
});

// POST /push/test — Send a test push notification to the signed-in user's device(s)
router.post("/push/test", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const endpoint = String(req.body?.endpoint || "").trim();
    const testPayload = {
      title: "TaskNest Push Notifications Active!",
      body: "You will now receive instant alerts for new paid tasks, microjobs, surveys, and account updates.",
      url: "/tasks",
      category: "announcement" as const,
      tag: `tasknest-test-${userId}-${Date.now()}`,
    };

    if (endpoint) {
      const ok = await sendWebPushToEndpoint(userId, endpoint, testPayload);
      if (ok) {
        res.json({ success: true, sentCount: 1, message: "Test push sent to this device!" });
        return;
      }
    }

    const result = await sendWebPushToUsers([userId], testPayload);
    if (result.sentCount === 0) {
      res.status(400).json({
        error: "No active push device registered yet. Click Enable Push Notifications first.",
      });
      return;
    }

    res.json({
      success: true,
      sentCount: result.sentCount,
      message: `Test push notification sent to ${result.sentCount} device(s)!`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to dispatch test push notification" });
  }
});

// GET /admin/push/status — Admin view of push subscription counts and recent devices
router.get("/admin/push/status", requireAdmin, async (_req, res) => {
  try {
    const stats = await getPushSubscriptionStats();
    res.json({ success: true, ...stats });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load push stats" });
  }
});

// POST /admin/push/send — Admin broadcasts an instant push notification to subscribed devices
router.post("/admin/push/send", requireAdmin, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    const url = String(req.body?.url || "/tasks").trim();
    const targetUserId = req.body?.targetUserId ? Number(req.body.targetUserId) : null;
    const alsoInbox = req.body?.alsoInbox !== false;

    if (!title || !body) {
      res.status(400).json({ error: "Title and message body are required" });
      return;
    }

    const payload = {
      title: title.slice(0, 120),
      body: body.slice(0, 320),
      url,
      category: "announcement" as const,
    };

    const pushResult = targetUserId
      ? await sendWebPushToUsers([targetUserId], payload)
      : await sendWebPushToAll(payload);

    let inboxCount = 0;
    if (alsoInbox) {
      if (targetUserId) {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
           VALUES ($1, $2, $3, 'announcement', false, now())`,
          [targetUserId, title.slice(0, 120), body.slice(0, 1000)]
        );
        inboxCount = 1;
      } else {
        const inboxRes = await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
           SELECT id, $1, $2, 'announcement', false, now()
           FROM users
           WHERE is_banned = false`,
          [title.slice(0, 120), body.slice(0, 1000)]
        );
        inboxCount = inboxRes.rowCount || 0;
      }
    }

    res.json({
      success: true,
      ...pushResult,
      inboxCount,
      message: `Push sent to ${pushResult.sentCount} device(s)${
        alsoInbox ? ` and delivered to ${inboxCount} in-app inbox(es)` : ""
      }.`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to send push broadcast" });
  }
});

export default router;
