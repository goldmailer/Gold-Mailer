import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { pool } from "@workspace/db";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  category?: "tasks" | "surveys" | "news" | "account" | "announcement";
}

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

let cachedVapidKeys: VapidKeyPair | null = null;
let vapidInitPromise: Promise<VapidKeyPair> | null = null;

function sanitizePushUrl(raw?: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "/dashboard";
  if (trimmed.startsWith("/")) return trimmed.slice(0, 300);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 500);
    }
  } catch {}
  return "/dashboard";
}

export async function getVapidKeys(): Promise<VapidKeyPair> {
  if (cachedVapidKeys) return cachedVapidKeys;
  if (vapidInitPromise) return vapidInitPromise;

  vapidInitPromise = (async () => {
    const envPub = String(process.env.VAPID_PUBLIC_KEY || "").trim();
    const envPriv = String(process.env.VAPID_PRIVATE_KEY || "").trim();
    if (envPub && envPriv) {
      cachedVapidKeys = { publicKey: envPub, privateKey: envPriv };
      setVapidDetails("mailto:1xemailsupportbox@gmail.com", envPub, envPriv);
      return cachedVapidKeys;
    }

    const res = await pool.query(
      `SELECT key, value FROM settings WHERE key IN ('vapid_public_key', 'vapid_private_key')`
    );
    const map = new Map<string, string>();
    for (const r of res.rows) {
      if (r.value) map.set(r.key, String(r.value));
    }

    let publicKey = map.get("vapid_public_key") || "";
    let privateKey = map.get("vapid_private_key") || "";

    if (!publicKey || !privateKey) {
      const generated = generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      await pool.query(
        `INSERT INTO settings (key, value)
         VALUES ('vapid_public_key', $1), ('vapid_private_key', $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [publicKey, privateKey]
      );
    }

    cachedVapidKeys = { publicKey, privateKey };
    setVapidDetails("mailto:1xemailsupportbox@gmail.com", publicKey, privateKey);
    return cachedVapidKeys;
  })();

  try {
    return await vapidInitPromise;
  } finally {
    vapidInitPromise = null;
  }
}

export async function getVapidPublicKey(): Promise<string> {
  const keys = await getVapidKeys();
  return keys.publicKey;
}

export async function sendWebPushToUsers(
  userIds: number[] | null,
  payload: PushPayload
): Promise<{
  totalTargeted: number;
  sentCount: number;
  failedCount: number;
  prunedCount: number;
}> {
  await getVapidKeys();

  const rowsRes =
    userIds && userIds.length > 0
      ? await pool.query(
          `SELECT ps.id, ps.endpoint, ps.p256dh, ps.auth
           FROM push_subscriptions ps
           JOIN users u ON u.id = ps.user_id
           WHERE u.is_banned = false AND ps.user_id = ANY($1::int[])`,
          [userIds]
        )
      : await pool.query(
          `SELECT ps.id, ps.endpoint, ps.p256dh, ps.auth
           FROM push_subscriptions ps
           JOIN users u ON u.id = ps.user_id
           WHERE u.is_banned = false`
        );

  const subs = rowsRes.rows;
  if (subs.length === 0) {
    return { totalTargeted: 0, sentCount: 0, failedCount: 0, prunedCount: 0 };
  }

  const serialized = JSON.stringify({
    title: String(payload.title || "PayGigs").slice(0, 120),
    body: String(payload.body || "").slice(0, 320),
    url: sanitizePushUrl(payload.url),
    tag: String(payload.tag || `paygigs-${payload.category || "alert"}-${Date.now()}`).slice(0, 80),
    icon: payload.icon || "/icon-192.png?v=paygigs2",
    badge: payload.badge || "/icon-192.png?v=paygigs2",
    category: payload.category || "announcement",
    timestamp: Date.now(),
  });

  let sentCount = 0;
  let failedCount = 0;
  const staleIds: number[] = [];
  const usedIds: number[] = [];

  const batchSize = 25;
  for (let i = 0; i < subs.length; i += batchSize) {
    const batch = subs.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (sub: any) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            serialized,
            { TTL: 3600 }
          );
          sentCount += 1;
          usedIds.push(Number(sub.id));
        } catch (err: any) {
          failedCount += 1;
          const status = Number(err?.statusCode || 0);
          if (status === 404 || status === 410) {
            staleIds.push(Number(sub.id));
          }
        }
      })
    );
  }

  if (usedIds.length > 0) {
    await pool
      .query(`UPDATE push_subscriptions SET last_used_at = now() WHERE id = ANY($1::int[])`, [usedIds])
      .catch(() => {});
  }
  if (staleIds.length > 0) {
    await pool
      .query(`DELETE FROM push_subscriptions WHERE id = ANY($1::int[])`, [staleIds])
      .catch(() => {});
  }

  return {
    totalTargeted: subs.length,
    sentCount,
    failedCount,
    prunedCount: staleIds.length,
  };
}

export async function sendWebPushToAll(payload: PushPayload) {
  return sendWebPushToUsers(null, payload);
}

export async function sendWebPushToEndpoint(
  userId: number,
  endpoint: string,
  payload: PushPayload
): Promise<boolean> {
  await getVapidKeys();
  const res = await pool.query(
    `SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2 LIMIT 1`,
    [userId, endpoint]
  );
  const sub = res.rows[0];
  if (!sub) return false;

  const serialized = JSON.stringify({
    title: String(payload.title || "PayGigs").slice(0, 120),
    body: String(payload.body || "").slice(0, 320),
    url: sanitizePushUrl(payload.url),
    tag: String(payload.tag || `paygigs-test-${Date.now()}`).slice(0, 80),
    icon: payload.icon || "/icon-192.png?v=paygigs2",
    badge: payload.badge || "/icon-192.png?v=paygigs2",
    category: payload.category || "announcement",
    timestamp: Date.now(),
  });

  try {
    await sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      serialized,
      { TTL: 300 }
    );
    await pool
      .query(`UPDATE push_subscriptions SET last_used_at = now() WHERE id = $1`, [sub.id])
      .catch(() => {});
    return true;
  } catch (err: any) {
    const status = Number(err?.statusCode || 0);
    if (status === 404 || status === 410) {
      await pool.query(`DELETE FROM push_subscriptions WHERE id = $1`, [sub.id]).catch(() => {});
    }
    throw err;
  }
}

export async function getPushSubscriptionStats() {
  const [countsRes, recentRes] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*)::int AS total_subscriptions,
         COUNT(DISTINCT user_id)::int AS distinct_users
       FROM push_subscriptions`
    ),
    pool.query(
      `SELECT ps.id, ps.device_label, ps.created_at, ps.last_used_at, u.email, u.first_name
       FROM push_subscriptions ps
       JOIN users u ON u.id = ps.user_id
       ORDER BY ps.updated_at DESC
       LIMIT 10`
    ),
  ]);

  return {
    totalSubscriptions: Number(countsRes.rows[0]?.total_subscriptions || 0),
    distinctUsers: Number(countsRes.rows[0]?.distinct_users || 0),
    recentDevices: recentRes.rows.map((r: any) => ({
      id: r.id,
      deviceLabel: r.device_label || "Browser Device",
      userEmail: r.email,
      userName: r.first_name || r.email,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
    })),
  };
}
