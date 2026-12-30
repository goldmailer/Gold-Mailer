import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";
import { extractUserIdFromReq, requireAdmin } from "../lib/auth-middleware";

const router = Router();

const BOT_UA_REGEX =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|lighthouse|headlesschrome|pingdom|uptimerobot/i;

function sanitizePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  // Strip query string and hash so sensitive tokens (reset/OAuth/etc.) are never persisted
  const pathOnly = trimmed.split("?")[0].split("#")[0].slice(0, 300);
  if (!pathOnly || pathOnly.startsWith("/api")) return null;
  return pathOnly;
}

function sanitizeVisitorId(raw: unknown, req: any): string {
  if (typeof raw === "string") {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 100);
    if (cleaned.length >= 8) return cleaned;
  }
  const ip = String(req.headers["cf-connecting-ip"] || req.ip || "0.0.0.0");
  const ua = String(req.headers["user-agent"] || "unknown");
  return (
    "anon_" +
    crypto
      .createHash("sha256")
      .update(`${ip}:${ua}`)
      .digest("hex")
      .slice(0, 20)
  );
}

function sanitizeReferrer(raw: unknown, currentHost: string): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const refHost = parsed.hostname.toLowerCase();
    const hostLower = currentHost.split(":")[0].toLowerCase();
    if (!refHost || refHost === hostLower || refHost === "paygigs.online" || refHost === "www.paygigs.online" || refHost === "tasknest.name.ng" || refHost === "www.tasknest.name.ng") {
      return null;
    }
    return refHost.slice(0, 200);
  } catch {
    return null;
  }
}

router.post("/analytics/pageview", async (req, res) => {
  try {
    const userAgent = String(req.headers["user-agent"] || "").slice(0, 300);
    if (BOT_UA_REGEX.test(userAgent)) {
      res.status(204).end();
      return;
    }

    const cleanPath = sanitizePath(req.body?.path);
    if (!cleanPath) {
      res.status(400).json({ error: "Valid path required" });
      return;
    }

    const visitorId = sanitizeVisitorId(req.body?.visitorId, req);
    const currentHost = String(req.get("host") || "");
    const referrer = sanitizeReferrer(req.body?.referrer, currentHost);
    const userId = extractUserIdFromReq(req) ?? null;

    const rawCountry = String(
      req.headers["cf-ipcountry"] || req.headers["x-vercel-ip-country"] || ""
    )
      .trim()
      .toUpperCase();
    const country = /^[A-Z]{2}$/.test(rawCountry) && rawCountry !== "XX" ? rawCountry : null;

    await pool.query(
      `INSERT INTO "site_page_views" ("visitor_id", "path", "referrer", "user_agent", "user_id", "country")
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [visitorId, cleanPath, referrer, userAgent || null, userId, country]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error("[Analytics pageview error]:", err);
    res.status(500).json({ error: "Failed to record page view" });
  }
});

router.get("/admin/analytics/traffic", requireAdmin, async (_req, res) => {
  try {
    const [summaryRes, dailyRes, topPagesRes, topReferrersRes, topCountriesRes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total_page_views,
          COUNT(DISTINCT visitor_id)::int AS total_unique_visitors,
          COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC'))::int AS today_page_views,
          COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC'))::int AS today_unique_visitors,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last_7d_page_views,
          COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last_7d_unique_visitors,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS last_30d_page_views,
          COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS last_30d_unique_visitors,
          COUNT(DISTINCT user_id) FILTER (WHERE user_id IS NOT NULL AND created_at >= NOW() - INTERVAL '30 days')::int AS logged_in_visitors_30d
        FROM "site_page_views"
      `),
      pool.query(`
        SELECT
          TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS page_views,
          COUNT(DISTINCT visitor_id)::int AS unique_visitors
        FROM "site_page_views"
        WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC') - INTERVAL '13 days'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      pool.query(`
        SELECT
          path,
          COUNT(*)::int AS page_views,
          COUNT(DISTINCT visitor_id)::int AS unique_visitors
        FROM "site_page_views"
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY path
        ORDER BY page_views DESC
        LIMIT 10
      `),
      pool.query(`
        SELECT
          COALESCE(NULLIF(referrer, ''), 'Direct / Bookmark') AS referrer,
          COUNT(*)::int AS visits,
          COUNT(DISTINCT visitor_id)::int AS unique_visitors
        FROM "site_page_views"
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY 1
        ORDER BY visits DESC
        LIMIT 8
      `),
      pool.query(`
        SELECT
          country,
          COUNT(*)::int AS page_views,
          COUNT(DISTINCT visitor_id)::int AS unique_visitors
        FROM "site_page_views"
        WHERE created_at >= NOW() - INTERVAL '30 days' AND country IS NOT NULL
        GROUP BY country
        ORDER BY page_views DESC
        LIMIT 8
      `),
    ]);

    const summary = summaryRes.rows[0] || {};
    const dailyMap = new Map<string, { pageViews: number; uniqueVisitors: number }>();
    for (const row of dailyRes.rows) {
      dailyMap.set(String(row.day), {
        pageViews: Number(row.page_views) || 0,
        uniqueVisitors: Number(row.unique_visitors) || 0,
      });
    }

    const dailySeries: Array<{ date: string; pageViews: number; uniqueVisitors: number }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const dateStr = d.toISOString().split("T")[0];
      const entry = dailyMap.get(dateStr) || { pageViews: 0, uniqueVisitors: 0 };
      dailySeries.push({
        date: dateStr,
        pageViews: entry.pageViews,
        uniqueVisitors: entry.uniqueVisitors,
      });
    }

    res.json({
      totalPageViews: Number(summary.total_page_views) || 0,
      totalUniqueVisitors: Number(summary.total_unique_visitors) || 0,
      todayPageViews: Number(summary.today_page_views) || 0,
      todayUniqueVisitors: Number(summary.today_unique_visitors) || 0,
      last7dPageViews: Number(summary.last_7d_page_views) || 0,
      last7dUniqueVisitors: Number(summary.last_7d_unique_visitors) || 0,
      last30dPageViews: Number(summary.last_30d_page_views) || 0,
      last30dUniqueVisitors: Number(summary.last_30d_unique_visitors) || 0,
      loggedInVisitors30d: Number(summary.logged_in_visitors_30d) || 0,
      dailySeries,
      topPages: topPagesRes.rows.map((r: any) => ({
        path: String(r.path),
        pageViews: Number(r.page_views) || 0,
        uniqueVisitors: Number(r.unique_visitors) || 0,
      })),
      topReferrers: topReferrersRes.rows.map((r: any) => ({
        referrer: String(r.referrer),
        visits: Number(r.visits) || 0,
        uniqueVisitors: Number(r.unique_visitors) || 0,
      })),
      topCountries: topCountriesRes.rows.map((r: any) => ({
        country: String(r.country),
        pageViews: Number(r.page_views) || 0,
        uniqueVisitors: Number(r.unique_visitors) || 0,
      })),
      googleAnalytics: {
        measurementId: "G-CEG48ZQ0PM",
        gtmId: "GTM-NW2PXS8K",
        active: true,
      },
    });
  } catch (err) {
    console.error("[Admin Traffic Analytics error]:", err);
    res.status(500).json({ error: "Failed to load traffic analytics" });
  }
});

// Public aggregate visitor & page-view summary for the landing/hero page (no PII or private records)
router.get("/analytics/public-summary", async (_req, res) => {
  try {
    const [trafficRes, dailyRes, membersRes, payoutsRes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total_page_views,
          COUNT(DISTINCT visitor_id)::int AS total_unique_visitors,
          COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC'))::int AS today_page_views,
          COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC'))::int AS today_unique_visitors,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last_7d_page_views,
          COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last_7d_unique_visitors,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS last_30d_page_views,
          COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS last_30d_unique_visitors
        FROM "site_page_views"
      `),
      pool.query(`
        SELECT
          TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS page_views,
          COUNT(DISTINCT visitor_id)::int AS unique_visitors
        FROM "site_page_views"
        WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC') - INTERVAL '6 days'
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      pool
        .query(`SELECT COUNT(*)::int AS total FROM "users" WHERE COALESCE(is_admin, FALSE) = FALSE`)
        .catch(() => ({ rows: [{ total: 0 }] })),
      pool
        .query(
          `SELECT COUNT(*)::int AS total FROM "transactions" WHERE type = 'withdrawal' AND status IN ('approved', 'completed')`
        )
        .catch(() => ({ rows: [{ total: 0 }] })),
    ]);

    const t = trafficRes.rows[0] || {};
    const dailyMap = new Map<string, { pageViews: number; uniqueVisitors: number }>();
    for (const row of dailyRes.rows) {
      dailyMap.set(String(row.day), {
        pageViews: Number(row.page_views) || 0,
        uniqueVisitors: Number(row.unique_visitors) || 0,
      });
    }

    const dailySeries: Array<{ date: string; label: string; pageViews: number; uniqueVisitors: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const dateStr = d.toISOString().split("T")[0];
      const entry = dailyMap.get(dateStr) || { pageViews: 0, uniqueVisitors: 0 };
      const label = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
      dailySeries.push({
        date: dateStr,
        label,
        pageViews: entry.pageViews,
        uniqueVisitors: entry.uniqueVisitors,
      });
    }

    res.json({
      totalPageViews: Number(t.total_page_views) || 0,
      totalUniqueVisitors: Number(t.total_unique_visitors) || 0,
      todayPageViews: Number(t.today_page_views) || 0,
      todayUniqueVisitors: Number(t.today_unique_visitors) || 0,
      last7dPageViews: Number(t.last_7d_page_views) || 0,
      last7dUniqueVisitors: Number(t.last_7d_unique_visitors) || 0,
      last30dPageViews: Number(t.last_30d_page_views) || 0,
      last30dUniqueVisitors: Number(t.last_30d_unique_visitors) || 0,
      activeMembers: Number(membersRes.rows?.[0]?.total) || 0,
      approvedPayoutsCount: Number(payoutsRes.rows?.[0]?.total) || 0,
      dailySeries,
      googleAnalyticsId: "G-CEG48ZQ0PM",
    });
  } catch (err) {
    console.error("[Public Analytics Summary error]:", err);
    res.status(500).json({ error: "Failed to load public analytics summary" });
  }
});

export default router;
