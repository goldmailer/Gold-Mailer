import { Router } from "express";
import { ensureSocialTables } from "./social-block-report";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import {
  requireAdmin,
  requireAuth,
  requireAdvertiser,
  requireHirer,
  requireAdvertiserOrHirer,
  requireMessagingAccess,
  requireEarner,
  extractUserIdFromReq,
} from "../lib/auth-middleware";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";
import { getCurrencyForCountry } from "../lib/country-currencies";

const router = Router();

const DIAMONDS_PER_USD = 1000;
const MIN_WITHDRAWAL_USD = 1; // 1,000 diamonds min internal value

export interface PublicStatsToggles {
  totalUsers: boolean;
  totalPayouts: boolean;
  totalTasksCompleted: boolean;
  totalJobsPosted: boolean;
  dailyVisitors: boolean;
  totalFreelancers: boolean;
}

const DEFAULT_STATS_TOGGLES: PublicStatsToggles = {
  totalUsers: false,
  totalPayouts: false,
  totalTasksCompleted: false,
  totalJobsPosted: false,
  dailyVisitors: false,
  totalFreelancers: false,
};

const SAFE_URL = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  if (trimmed.startsWith("/")) return trimmed;
  if (trimmed.startsWith("//")) trimmed = "https:" + trimmed;
  else if (!/^https?:\/\//i.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([\/:?#].*)?$/i.test(trimmed)) {
    trimmed = "https://" + trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return null;
};

const parseStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 40);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 40);
      }
    } catch {
      return raw.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 40);
    }
  }
  return [];
};

const parseJsonSafe = <T>(raw: unknown, fallback: T): T => {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "object") return raw as T;
  if (typeof raw === "string" && raw.trim()) {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

const slugify = (input: string): string => {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "freelancer";
};

let paygigsSchemaPromise: Promise<void> | null = null;

export async function ensurePayGigsSchema(): Promise<void> {
  if (paygigsSchemaPromise) return paygigsSchemaPromise;

  const statements: string[] = [
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_type" text NOT NULL DEFAULT 'earner'`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "preferred_currency" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "skills" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "interests" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "hire_goals" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "company_name" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "budget_range" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "hire_categories" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "freelancer_balance" numeric(15,2) NOT NULL DEFAULT 0`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "theme_preference" text NOT NULL DEFAULT 'system'`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboarding_step" integer NOT NULL DEFAULT 0`,

    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "platform" text`,
    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "action_type" text`,
    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "diamond_reward" integer`,
    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "social_platform" text`,
    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "target_link" text`,
    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "task_url" text`,
    `ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "approval_type" text NOT NULL DEFAULT 'auto'`,
    `ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "rejection_reason" text`,
    `ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "diamond_reward" integer`,

    `CREATE TABLE IF NOT EXISTS "uploaded_images" (
      "id" text PRIMARY KEY,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "mime_type" text NOT NULL,
      "data_base64" text NOT NULL,
      "created_at" timestamptz NOT NULL DEFAULT now()
    )`,

    `CREATE TABLE IF NOT EXISTS "freelancer_profiles" (
      "id" serial PRIMARY KEY,
      "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
      "slug" text NOT NULL UNIQUE,
      "display_name" text,
      "title" text NOT NULL,
      "bio" text NOT NULL DEFAULT '',
      "category" text NOT NULL DEFAULT 'General',
      "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "hourly_rate" numeric(15,2) NOT NULL DEFAULT 0,
      "starting_price" numeric(15,2) NOT NULL DEFAULT 0,
      "currency" text NOT NULL DEFAULT 'USD',
      "country" text NOT NULL DEFAULT 'US',
      "languages" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "availability" text NOT NULL DEFAULT 'available',
      "experience" text,
      "education" text,
      "portfolio" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "social_links" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "photo_url" text,
      "is_active" boolean NOT NULL DEFAULT true,
      "created_at" timestamp NOT NULL DEFAULT now(),
      "updated_at" timestamp NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX IF NOT EXISTS "IDX_freelancer_profiles_category" ON "freelancer_profiles" ("category")`,
    `CREATE INDEX IF NOT EXISTS "IDX_freelancer_profiles_country" ON "freelancer_profiles" ("country")`,

    `CREATE TABLE IF NOT EXISTS "freelance_jobs" (
      "id" serial PRIMARY KEY,
      "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "title" text NOT NULL,
      "category" text NOT NULL DEFAULT 'General',
      "description" text NOT NULL,
      "skills" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "budget" numeric(15,2) NOT NULL,
      "currency" text NOT NULL DEFAULT 'USD',
      "deadline" text,
      "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "status" text NOT NULL DEFAULT 'open',
      "created_at" timestamp NOT NULL DEFAULT now(),
      "updated_at" timestamp NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX IF NOT EXISTS "IDX_freelance_jobs_status" ON "freelance_jobs" ("status")`,
    `CREATE INDEX IF NOT EXISTS "IDX_freelance_jobs_client" ON "freelance_jobs" ("client_id")`,

    `CREATE TABLE IF NOT EXISTS "freelance_contracts" (
      "id" serial PRIMARY KEY,
      "job_id" integer REFERENCES "freelance_jobs"("id") ON DELETE SET NULL,
      "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "freelancer_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "freelancer_profile_id" integer REFERENCES "freelancer_profiles"("id") ON DELETE SET NULL,
      "title" text NOT NULL,
      "description" text NOT NULL,
      "budget" numeric(15,2) NOT NULL,
      "currency" text NOT NULL DEFAULT 'USD',
      "deadline" text,
      "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "status" text NOT NULL DEFAULT 'pending',
      "delivery_note" text,
      "revision_note" text,
      "dispute_reason" text,
      "created_at" timestamp NOT NULL DEFAULT now(),
      "updated_at" timestamp NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX IF NOT EXISTS "IDX_contracts_client" ON "freelance_contracts" ("client_id")`,
    `CREATE INDEX IF NOT EXISTS "IDX_contracts_freelancer" ON "freelance_contracts" ("freelancer_user_id")`,

    `CREATE TABLE IF NOT EXISTS "freelance_messages" (
      "id" serial PRIMARY KEY,
      "contract_id" integer REFERENCES "freelance_contracts"("id") ON DELETE SET NULL,
      "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "freelancer_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "sender_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "body" text NOT NULL,
      "attachment_url" text,
      "is_read" boolean NOT NULL DEFAULT false,
      "created_at" timestamp NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX IF NOT EXISTS "IDX_freelance_messages_pair" ON "freelance_messages" ("client_id", "freelancer_user_id")`,

    `CREATE TABLE IF NOT EXISTS "reviews" (
      "id" serial PRIMARY KEY,
      "reviewer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "reviewee_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "context_type" text NOT NULL,
      "context_id" integer NOT NULL,
      "rating" integer NOT NULL CHECK ("rating" >= 1 AND "rating" <= 5),
      "comment" text NOT NULL DEFAULT '',
      "created_at" timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_reviews_reviewer_context" UNIQUE ("reviewer_id", "context_type", "context_id")
    )`,
    `CREATE INDEX IF NOT EXISTS "IDX_reviews_reviewee" ON "reviews" ("reviewee_id")`,

    `CREATE TABLE IF NOT EXISTS "diamond_transactions" (
      "id" serial PRIMARY KEY,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "type" text NOT NULL,
      "diamonds" integer NOT NULL,
      "currency" text NOT NULL DEFAULT 'USD',
      "local_amount" numeric(15,2) NOT NULL DEFAULT 0,
      "usd_value" numeric(15,4) NOT NULL DEFAULT 0,
      "status" text NOT NULL DEFAULT 'pending',
      "reference" text,
      "payout_details" text,
      "notes" text,
      "created_at" timestamp NOT NULL DEFAULT now()
    )`,
    `CREATE INDEX IF NOT EXISTS "IDX_diamond_tx_user" ON "diamond_transactions" ("user_id")`,

    `CREATE TABLE IF NOT EXISTS "support_tickets" (
      "id" serial PRIMARY KEY,
      "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "name" text NOT NULL,
      "email" text NOT NULL,
      "subject" text NOT NULL,
      "category" text NOT NULL DEFAULT 'general',
      "message" text NOT NULL,
      "status" text NOT NULL DEFAULT 'open',
      "admin_reply" text,
      "created_at" timestamp NOT NULL DEFAULT now(),
      "updated_at" timestamp NOT NULL DEFAULT now()
    )`,
  ];

  paygigsSchemaPromise = (async () => {
    for (const stmt of statements) {
      try {
        await pool.query(stmt);
      } catch (err: any) {
        console.error("[PayGigs Schema Stmt Warning]:", err?.message || err);
      }
    }
    try {
      await pool.query(
        `INSERT INTO "settings" ("key", "value")
         VALUES ('public_stats_toggles', $1)
         ON CONFLICT ("key") DO NOTHING`,
        [JSON.stringify(DEFAULT_STATS_TOGGLES)]
      );
    } catch (err: any) {
      console.error("[PayGigs Settings Seed Warning]:", err?.message || err);
    }
    console.log("[PayGigs Schema]: Verified all tables and columns.");
  })();

  return paygigsSchemaPromise;
}

ensurePayGigsSchema().catch(() => {});

async function getStatsToggles(): Promise<PublicStatsToggles> {
  try {
    const res = await pool.query(`SELECT value FROM settings WHERE key = 'public_stats_toggles' LIMIT 1`);
    const parsed = parseJsonSafe<Partial<PublicStatsToggles>>(res.rows[0]?.value, {});
    return {
      totalUsers: Boolean(parsed.totalUsers),
      totalPayouts: Boolean(parsed.totalPayouts),
      totalTasksCompleted: Boolean(parsed.totalTasksCompleted),
      totalJobsPosted: Boolean(parsed.totalJobsPosted),
      dailyVisitors: Boolean(parsed.dailyVisitors),
      totalFreelancers: Boolean(parsed.totalFreelancers),
    };
  } catch {
    return { ...DEFAULT_STATS_TOGGLES };
  }
}

async function getCurrencyContext(userId?: number) {
  let country = "US";
  let preferredCurrency = "";
  if (userId) {
    const uRes = await pool.query(
      `SELECT country, preferred_currency FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );
    if (uRes.rows[0]) {
      country = String(uRes.rows[0].country || "US").toUpperCase();
      preferredCurrency = String(uRes.rows[0].preferred_currency || "").toUpperCase();
    }
  }
  const info = getCurrencyForCountry(country);
  const currency = preferredCurrency || info.currencyCode || "USD";
  const { rates } = await fetchLiveExchangeRates();
  const rate = currency === "USD" ? 1 : Number(rates[currency] || 1);
  return { country, currency, symbol: info.currencySymbol || currency, rate };
}

function usdToDiamonds(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return Math.round(usd * DIAMONDS_PER_USD);
}

function diamondsToUsd(diamonds: number): number {
  if (!Number.isFinite(diamonds) || diamonds <= 0) return 0;
  return Number((diamonds / DIAMONDS_PER_USD).toFixed(4));
}

function mapFreelancerRow(r: any) {
  return {
    id: Number(r.id),
    userId: Number(r.user_id),
    slug: String(r.slug),
    name: String(
      r.display_name ||
        [r.first_name, r.last_name].filter(Boolean).join(" ").trim() ||
        r.username ||
        "Freelancer"
    ),
    username: r.username || null,
    title: String(r.title || ""),
    bio: String(r.bio || ""),
    category: String(r.category || "General"),
    skills: parseJsonSafe<string[]>(r.skills, []),
    hourlyRate: Number(r.hourly_rate || 0),
    startingPrice: Number(r.starting_price || 0),
    currency: String(r.currency || "USD"),
    country: String(r.country || "US"),
    languages: parseJsonSafe<string[]>(r.languages, []),
    availability: String(r.availability || "available"),
    experience: r.experience || "",
    education: r.education || "",
    portfolio: parseJsonSafe<any[]>(r.portfolio, []),
    socialLinks: parseJsonSafe<Record<string, string>>(r.social_links, {}),
    photoUrl: SAFE_URL(r.photo_url || r.avatar_url),
    isActive: Boolean(r.is_active),
    rating: Number(Number(r.avg_rating || 0).toFixed(1)),
    reviewCount: Number(r.review_count || 0),
    completedJobs: Number(r.completed_jobs || 0),
    followersCount: Number(r.followers_count || 0),
    followingCount: Number(r.following_count || 0),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ============================================================================
// 1. PUBLIC STATS (STRICTLY ADMIN-TOGGLED, REAL DB COUNTS ONLY)
// ============================================================================
router.get("/paygigs/public-stats", async (_req, res) => {
  try {
    const toggles = await getStatsToggles();
    const stats: Record<string, number> = {};

    if (toggles.totalUsers) {
      const r = await pool.query(`SELECT COUNT(*)::int AS c FROM users WHERE COALESCE(is_admin, false) = false`);
      stats.totalUsers = Number(r.rows[0]?.c || 0);
    }
    if (toggles.totalPayouts) {
      const r = await pool.query(
        `SELECT COUNT(*)::int AS c FROM transactions WHERE type = 'withdrawal' AND status IN ('approved', 'completed', 'paid')`
      );
      const r2 = await pool.query(
        `SELECT COUNT(*)::int AS c FROM diamond_transactions WHERE type = 'withdrawal' AND status IN ('approved', 'paid', 'completed')`
      );
      stats.totalPayouts = Number(r.rows[0]?.c || 0) + Number(r2.rows[0]?.c || 0);
    }
    if (toggles.totalTasksCompleted) {
      const r = await pool.query(`SELECT COUNT(*)::int AS c FROM marketplace_submissions WHERE status = 'approved'`);
      stats.totalTasksCompleted = Number(r.rows[0]?.c || 0);
    }
    if (toggles.totalJobsPosted) {
      const r = await pool.query(`SELECT COUNT(*)::int AS c FROM freelance_jobs`);
      stats.totalJobsPosted = Number(r.rows[0]?.c || 0);
    }
    if (toggles.dailyVisitors) {
      const r = await pool.query(
        `SELECT COUNT(DISTINCT visitor_id)::int AS c FROM site_page_views WHERE created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC')`
      );
      stats.dailyVisitors = Number(r.rows[0]?.c || 0);
    }
    if (toggles.totalFreelancers) {
      const r = await pool.query(`SELECT COUNT(*)::int AS c FROM freelancer_profiles WHERE is_active = true`);
      stats.totalFreelancers = Number(r.rows[0]?.c || 0);
    }

    res.json({ toggles, stats });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load public stats" });
  }
});

// Admin stats toggles
router.get("/admin/stats-toggles", requireAdmin, async (_req, res) => {
  const toggles = await getStatsToggles();
  res.json(toggles);
});

router.put("/admin/stats-toggles", requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const next: PublicStatsToggles = {
      totalUsers: Boolean(b.totalUsers),
      totalPayouts: Boolean(b.totalPayouts),
      totalTasksCompleted: Boolean(b.totalTasksCompleted),
      totalJobsPosted: Boolean(b.totalJobsPosted),
      dailyVisitors: Boolean(b.dailyVisitors),
      totalFreelancers: Boolean(b.totalFreelancers),
    };
    await pool.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('public_stats_toggles', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
      [JSON.stringify(next)]
    );
    res.json({ success: true, toggles: next });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update stats toggles" });
  }
});

// ============================================================================
// 2. FREELANCERS DIRECTORY & PROFILE SETUP (NORMAL CURRENCY — NO DIAMONDS)
// ============================================================================
router.get("/freelancers", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const search = String(req.query.search || "").trim().toLowerCase();
    const category = String(req.query.category || "").trim();
    const skill = String(req.query.skill || "").trim().toLowerCase();
    const country = String(req.query.country || "").trim().toUpperCase();
    const availability = String(req.query.availability || "").trim();
    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);
    const minRating = Number(req.query.minRating);
    const sort = String(req.query.sort || "newest");

    const params: any[] = [];
    const where: string[] = ["fp.is_active = true"];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`(
        LOWER(COALESCE(fp.display_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(u.username, '')) LIKE $${idx}
        OR LOWER(fp.title) LIKE $${idx}
        OR LOWER(fp.bio) LIKE $${idx}
        OR LOWER(fp.skills::text) LIKE $${idx}
      )`);
    }
    if (category && category.toLowerCase() !== "all") {
      params.push(category);
      where.push(`LOWER(fp.category) = LOWER($${params.length})`);
    }
    if (skill) {
      params.push(`%${skill}%`);
      where.push(`LOWER(fp.skills::text) LIKE $${params.length}`);
    }
    if (country && country !== "ALL") {
      params.push(country);
      where.push(`UPPER(fp.country) = $${params.length}`);
    }
    if (availability && availability !== "all") {
      params.push(availability);
      where.push(`LOWER(fp.availability) = LOWER($${params.length})`);
    }
    if (Number.isFinite(minPrice) && minPrice > 0) {
      params.push(minPrice);
      where.push(`GREATEST(fp.hourly_rate, fp.starting_price) >= $${params.length}`);
    }
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      params.push(maxPrice);
      where.push(`LEAST(NULLIF(fp.hourly_rate, 0), NULLIF(fp.starting_price, 0)) <= $${params.length}`);
    }

    let orderBy = "fp.created_at DESC";
    if (sort === "rating") orderBy = "avg_rating DESC, review_count DESC, fp.created_at DESC";
    else if (sort === "price_asc") orderBy = "COALESCE(NULLIF(fp.starting_price,0), fp.hourly_rate) ASC";
    else if (sort === "price_desc") orderBy = "COALESCE(NULLIF(fp.starting_price,0), fp.hourly_rate) DESC";

    const query = `
      SELECT
        fp.*,
        u.first_name, u.last_name, u.username, u.avatar_url,
        COALESCE(rev.avg_rating, 0) AS avg_rating,
        COALESCE(rev.review_count, 0)::int AS review_count,
        COALESCE(cnt.completed_jobs, 0)::int AS completed_jobs,
        COALESCE(fol.followers_count, 0)::int AS followers_count,
        COALESCE(fing.following_count, 0)::int AS following_count
      FROM freelancer_profiles fp
      JOIN users u ON u.id = fp.user_id
      LEFT JOIN (
        SELECT reviewee_id, AVG(rating)::numeric(4,2) AS avg_rating, COUNT(*)::int AS review_count
        FROM reviews GROUP BY reviewee_id
      ) rev ON rev.reviewee_id = fp.user_id
      LEFT JOIN (
        SELECT freelancer_user_id, COUNT(*)::int AS completed_jobs
        FROM freelance_contracts WHERE status = 'completed' GROUP BY freelancer_user_id
      ) cnt ON cnt.freelancer_user_id = fp.user_id
      LEFT JOIN (
        SELECT following_id, COUNT(*)::int AS followers_count
        FROM follows GROUP BY following_id
      ) fol ON fol.following_id = fp.user_id
      LEFT JOIN (
        SELECT follower_id, COUNT(*)::int AS following_count
        FROM follows GROUP BY follower_id
      ) fing ON fing.follower_id = fp.user_id
      WHERE ${where.join(" AND ")}
      ORDER BY ${orderBy}
      LIMIT 100
    `;

    const result = await pool.query(query, params);
    let freelancers = result.rows.map(mapFreelancerRow);
    if (Number.isFinite(minRating) && minRating > 0) {
      freelancers = freelancers.filter((f) => f.rating >= minRating);
    }

    res.json({ freelancers });
  } catch (err: any) {
    console.error("[GET /freelancers error]:", err);
    res.status(500).json({ error: "Failed to load freelancers" });
  }
});

// Own freelancer profile
router.get("/freelancers/me/profile", requireAuth, async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const userId = req.session.userId!;
    await ensureSocialTables().catch(() => {});
    const r = await pool.query(
      `SELECT fp.*, u.first_name, u.last_name, u.username, u.avatar_url,
              COALESCE(rev.avg_rating, 0) AS avg_rating,
              COALESCE(rev.review_count, 0)::int AS review_count,
              COALESCE(cnt.completed_jobs, 0)::int AS completed_jobs,
              COALESCE(fol.followers_count, 0)::int AS followers_count,
              COALESCE(fing.following_count, 0)::int AS following_count
       FROM freelancer_profiles fp
       JOIN users u ON u.id = fp.user_id
       LEFT JOIN (
         SELECT reviewee_id, AVG(rating)::numeric(4,2) AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews GROUP BY reviewee_id
       ) rev ON rev.reviewee_id = fp.user_id
       LEFT JOIN (
         SELECT freelancer_user_id, COUNT(*)::int AS completed_jobs
         FROM freelance_contracts WHERE status = 'completed' GROUP BY freelancer_user_id
       ) cnt ON cnt.freelancer_user_id = fp.user_id
       LEFT JOIN (
         SELECT following_id, COUNT(*)::int AS followers_count
         FROM follows GROUP BY following_id
       ) fol ON fol.following_id = fp.user_id
       LEFT JOIN (
         SELECT follower_id, COUNT(*)::int AS following_count
         FROM follows GROUP BY follower_id
       ) fing ON fing.follower_id = fp.user_id
       WHERE fp.user_id = $1 LIMIT 1`,
      [userId]
    );
    if (!r.rows[0]) {
      res.json({ profile: null });
      return;
    }
    let connectionsCount = 0;
    let pendingRequestsCount = 0;
    try {
      const cc = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM user_connections WHERE status = 'accepted' AND (requester_id = $1 OR recipient_id = $1)`,
        [userId]
      );
      connectionsCount = Number(cc.rows[0]?.cnt || 0);
      const pc = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM user_connections WHERE status = 'pending' AND recipient_id = $1`,
        [userId]
      );
      pendingRequestsCount = Number(pc.rows[0]?.cnt || 0);
    } catch {}
    res.json({ profile: { ...mapFreelancerRow(r.rows[0]), connectionsCount, pendingRequestsCount } });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load freelancer profile" });
  }
});

async function upsertFreelancerProfile(req: any, res: any) {
  try {
    await ensurePayGigsSchema();
    const userId = req.session.userId!;
    const b = req.body || {};

    const title = String(b.title || "").trim().slice(0, 120);
    const bio = String(b.bio || "").trim().slice(0, 3000);
    const category = String(b.category || "General").trim().slice(0, 80);
    const skills = parseStringArray(b.skills);
    const languages = parseStringArray(b.languages);
    const hourlyRate = Math.max(0, Number(b.hourlyRate || 0) || 0);
    const startingPrice = Math.max(0, Number(b.startingPrice || hourlyRate || 0) || 0);
    const currency = String(b.currency || "USD").trim().toUpperCase().slice(0, 6);
    const country = String(b.country || "US").trim().toUpperCase().slice(0, 4);
    const availability = ["available", "busy", "part_time", "unavailable"].includes(String(b.availability))
      ? String(b.availability)
      : "available";
    const experience = String(b.experience || "").trim().slice(0, 2000);
    const education = String(b.education || "").trim().slice(0, 1000);
    const displayName = String(b.displayName || "").trim().slice(0, 120) || null;
    const photoUrl = SAFE_URL(b.photoUrl);

    if (!title) {
      res.status(400).json({ error: "Professional title is required." });
      return;
    }

    const rawPortfolio = Array.isArray(b.portfolio) ? b.portfolio : [];
    const portfolio = rawPortfolio.slice(0, 12).map((item: any) => ({
      title: String(item?.title || "").trim().slice(0, 120),
      description: String(item?.description || "").trim().slice(0, 600),
      link: SAFE_URL(item?.link) || "",
      imageUrl: SAFE_URL(item?.imageUrl) || "",
    })).filter((p: any) => p.title);

    const rawSocials = b.socialLinks && typeof b.socialLinks === "object" ? b.socialLinks : {};
    const socialLinks: Record<string, string> = {};
    for (const key of ["website", "linkedin", "github", "twitter", "behance", "dribbble", "instagram"]) {
      const safe = SAFE_URL((rawSocials as any)[key]);
      if (safe) socialLinks[key] = safe;
    }

    const existing = await pool.query(`SELECT id, slug FROM freelancer_profiles WHERE user_id = $1 LIMIT 1`, [userId]);
    if (existing.rows[0]) {
      const updated = await pool.query(
        `UPDATE freelancer_profiles SET
           display_name = COALESCE($2, display_name),
           title = $3,
           bio = $4,
           category = $5,
           skills = $6::jsonb,
           hourly_rate = $7,
           starting_price = $8,
           currency = $9,
           country = $10,
           languages = $11::jsonb,
           availability = $12,
           experience = $13,
           education = $14,
           portfolio = $15::jsonb,
           social_links = $16::jsonb,
           photo_url = COALESCE($17, photo_url),
           is_active = true,
           updated_at = now()
         WHERE user_id = $1
         RETURNING *`,
        [
          userId,
          displayName,
          title,
          bio,
          category,
          JSON.stringify(skills),
          hourlyRate,
          startingPrice,
          currency,
          country,
          JSON.stringify(languages),
          availability,
          experience,
          education,
          JSON.stringify(portfolio),
          JSON.stringify(socialLinks),
          photoUrl,
        ]
      );
      res.json({ success: true, profile: mapFreelancerRow(updated.rows[0]) });
      return;
    }

    const userRow = await pool.query(`SELECT first_name, last_name, username, avatar_url FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const u = userRow.rows[0] || {};
    const resolvedName = displayName || [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || u.username || `freelancer-${userId}`;
    let baseSlug = slugify(resolvedName);
    const slugCheck = await pool.query(`SELECT id FROM freelancer_profiles WHERE slug = $1 LIMIT 1`, [baseSlug]);
    if (slugCheck.rows.length > 0) baseSlug = `${baseSlug}-${userId}`;

    const inserted = await pool.query(
      `INSERT INTO freelancer_profiles (
         user_id, slug, display_name, title, bio, category, skills, hourly_rate, starting_price,
         currency, country, languages, availability, experience, education, portfolio, social_links, photo_url
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16::jsonb,$17::jsonb,$18)
       RETURNING *`,
      [
        userId,
        baseSlug,
        resolvedName,
        title,
        bio,
        category,
        JSON.stringify(skills),
        hourlyRate,
        startingPrice,
        currency,
        country,
        JSON.stringify(languages),
        availability,
        experience,
        education,
        JSON.stringify(portfolio),
        JSON.stringify(socialLinks),
        photoUrl || u.avatar_url || null,
      ]
    );
    res.status(201).json({ success: true, profile: mapFreelancerRow(inserted.rows[0]) });
  } catch (err: any) {
    console.error("[Upsert Freelancer Profile Error]:", err);
    res.status(500).json({ error: err?.message || "Failed to save freelancer profile" });
  }
}

router.post("/freelancers/profile", requireAuth, upsertFreelancerProfile);
router.put("/freelancers/profile", requireAuth, upsertFreelancerProfile);

// Public freelancer profile
router.get("/freelancers/:idOrSlug", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const raw = String(req.params.idOrSlug || "").trim();
    const isNum = /^\d+$/.test(raw);
    const r = await pool.query(
      `SELECT
        fp.*,
        u.first_name, u.last_name, u.username, u.avatar_url,
        COALESCE(rev.avg_rating, 0) AS avg_rating,
        COALESCE(rev.review_count, 0)::int AS review_count,
        COALESCE(cnt.completed_jobs, 0)::int AS completed_jobs,
        COALESCE(fol.followers_count, 0)::int AS followers_count,
        COALESCE(fing.following_count, 0)::int AS following_count
       FROM freelancer_profiles fp
       JOIN users u ON u.id = fp.user_id
       LEFT JOIN (
         SELECT reviewee_id, AVG(rating)::numeric(4,2) AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews GROUP BY reviewee_id
       ) rev ON rev.reviewee_id = fp.user_id
       LEFT JOIN (
         SELECT freelancer_user_id, COUNT(*)::int AS completed_jobs
         FROM freelance_contracts WHERE status = 'completed' GROUP BY freelancer_user_id
       ) cnt ON cnt.freelancer_user_id = fp.user_id
       LEFT JOIN (
         SELECT following_id, COUNT(*)::int AS followers_count
         FROM follows GROUP BY following_id
       ) fol ON fol.following_id = fp.user_id
       LEFT JOIN (
         SELECT follower_id, COUNT(*)::int AS following_count
         FROM follows GROUP BY follower_id
       ) fing ON fing.follower_id = fp.user_id
       WHERE ${isNum ? "(fp.id = $1 OR fp.user_id = $1)" : "LOWER(fp.slug) = LOWER($1)"}
         AND fp.is_active = true
       LIMIT 1`,
      [isNum ? Number(raw) : raw]
    );

    if (!r.rows[0]) {
      res.status(404).json({ error: "Freelancer not found" });
      return;
    }
    const profile = mapFreelancerRow(r.rows[0]);

    await ensureSocialTables().catch(() => {});
    const viewerId = extractUserIdFromReq(req);
    let isFollowing = false;
    let connectionStatus: "none" | "connected" | "pending_sent" | "pending_received" = "none";
    let connectionRequestId: number | null = null;
    let connectionsCount = 0;
    let connections: any[] = [];
    if (viewerId && viewerId !== profile.userId) {
      const fRes = await pool.query(
        `SELECT id FROM follows WHERE follower_id = $1 AND following_id = $2 LIMIT 1`,
        [viewerId, profile.userId]
      );
      isFollowing = fRes.rows.length > 0;
      try {
        const cRel = await pool.query(
          `SELECT id, requester_id, recipient_id, status FROM user_connections
           WHERE (requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1)
           LIMIT 1`,
          [viewerId, profile.userId]
        );
        if (cRel.rows[0]) {
          const row = cRel.rows[0];
          connectionRequestId = Number(row.id);
          if (row.status === "accepted") {
            connectionStatus = "connected";
          } else if (row.status === "pending") {
            connectionStatus = Number(row.requester_id) === viewerId ? "pending_sent" : "pending_received";
          }
        }
      } catch {}
    }
    try {
      const cc = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM user_connections
         WHERE status = 'accepted' AND (requester_id = $1 OR recipient_id = $1)`,
        [profile.userId]
      );
      connectionsCount = Number(cc.rows[0]?.cnt || 0);
      const cl = await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.username, u.avatar_url AS "avatarUrl",
                fp.slug AS "freelancerSlug", fp.title AS "freelancerTitle"
         FROM user_connections c
         JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.recipient_id ELSE c.requester_id END
         LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id AND fp.is_active = true
         WHERE c.status = 'accepted' AND (c.requester_id = $1 OR c.recipient_id = $1)
         ORDER BY c.updated_at DESC
         LIMIT 12`,
        [profile.userId]
      );
      connections = cl.rows.map((row: any) => ({
        id: Number(row.id),
        name: [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.username || "Member",
        username: row.username || `user_${row.id}`,
        avatarUrl: SAFE_URL(row.avatarUrl),
        freelancerSlug: row.freelancerSlug || null,
        freelancerTitle: row.freelancerTitle || null,
      }));
    } catch {}

    const reviewsRes = await pool.query(
      `SELECT r.id, r.rating, r.comment, r.context_type AS "contextType", r.created_at AS "createdAt",
              u.id AS "reviewerId", u.first_name AS "firstName", u.last_name AS "lastName",
              u.username, u.avatar_url AS "avatarUrl"
       FROM reviews r
       JOIN users u ON u.id = r.reviewer_id
       WHERE r.reviewee_id = $1
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [profile.userId]
    );

    res.json({
      freelancer: { ...profile, isFollowing, connectionsCount, connectionStatus, connectionRequestId },
      connections,
      reviews: reviewsRes.rows.map((rv: any) => ({
        id: Number(rv.id),
        rating: Number(rv.rating),
        comment: rv.comment,
        contextType: rv.contextType,
        createdAt: rv.createdAt,
        reviewer: {
          id: Number(rv.reviewerId),
          name: [rv.firstName, rv.lastName].filter(Boolean).join(" ").trim() || rv.username || "Member",
          username: rv.username,
          avatarUrl: SAFE_URL(rv.avatarUrl),
        },
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load freelancer profile" });
  }
});

// ============================================================================
// 3. FREELANCE JOBS (SEPARATE FROM SOCIAL MEDIA TASKS, NORMAL CURRENCY)
// ============================================================================
router.get("/jobs", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const search = String(req.query.search || "").trim().toLowerCase();
    const category = String(req.query.category || "").trim();
    const status = String(req.query.status || "open").trim();
    const params: any[] = [];
    const where: string[] = [];

    if (status && status !== "all") {
      params.push(status);
      where.push(`j.status = $${params.length}`);
    }
    if (category && category.toLowerCase() !== "all") {
      params.push(category);
      where.push(`LOWER(j.category) = LOWER($${params.length})`);
    }
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      where.push(`(LOWER(j.title) LIKE $${i} OR LOWER(j.description) LIKE $${i} OR LOWER(j.skills::text) LIKE $${i})`);
    }

    const r = await pool.query(
      `SELECT j.*, u.first_name, u.last_name, u.username, u.avatar_url, u.company_name, u.country AS client_country,
              COALESCE(rev.avg_rating, 0) AS client_rating,
              COALESCE(rev.review_count, 0)::int AS client_reviews
       FROM freelance_jobs j
       JOIN users u ON u.id = j.client_id
       LEFT JOIN (
         SELECT reviewee_id, AVG(rating)::numeric(4,2) AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews GROUP BY reviewee_id
       ) rev ON rev.reviewee_id = j.client_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY j.created_at DESC
       LIMIT 100`,
      params
    );

    res.json({
      jobs: r.rows.map((row: any) => ({
        id: Number(row.id),
        clientId: Number(row.client_id),
        clientName: row.company_name || [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.username || "Client",
        clientUsername: row.username || null,
        clientAvatar: SAFE_URL(row.avatar_url),
        clientCountry: row.client_country || "US",
        clientRating: Number(Number(row.client_rating || 0).toFixed(1)),
        clientReviews: Number(row.client_reviews || 0),
        title: row.title,
        category: row.category,
        description: row.description,
        skills: parseJsonSafe<string[]>(row.skills, []),
        budget: Number(row.budget || 0),
        currency: row.currency || "USD",
        deadline: row.deadline || null,
        attachments: parseJsonSafe<string[]>(row.attachments, []),
        status: row.status,
        createdAt: row.created_at,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load freelance jobs" });
  }
});

router.get("/jobs/:id", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const id = Number(req.params.id);
    if (!id || Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid job ID" });
      return;
    }
    const r = await pool.query(
      `SELECT j.*, u.first_name, u.last_name, u.username, u.avatar_url, u.company_name, u.country AS client_country,
              COALESCE(rev.avg_rating, 0) AS client_rating,
              COALESCE(rev.review_count, 0)::int AS client_reviews
       FROM freelance_jobs j
       JOIN users u ON u.id = j.client_id
       LEFT JOIN (
         SELECT reviewee_id, AVG(rating)::numeric(4,2) AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews GROUP BY reviewee_id
       ) rev ON rev.reviewee_id = j.client_id
       WHERE j.id = $1 LIMIT 1`,
      [id]
    );
    if (!r.rows[0]) {
      res.status(404).json({ error: "Job not found" });
      return;
    }
    const row = r.rows[0];
    res.json({
      job: {
        id: Number(row.id),
        clientId: Number(row.client_id),
        clientName: row.company_name || [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.username || "Client",
        clientUsername: row.username || null,
        clientAvatar: SAFE_URL(row.avatar_url),
        clientCountry: row.client_country || "US",
        clientRating: Number(Number(row.client_rating || 0).toFixed(1)),
        clientReviews: Number(row.client_reviews || 0),
        title: row.title,
        category: row.category,
        description: row.description,
        skills: parseJsonSafe<string[]>(row.skills, []),
        budget: Number(row.budget || 0),
        currency: row.currency || "USD",
        deadline: row.deadline || null,
        attachments: parseJsonSafe<string[]>(row.attachments, []),
        status: row.status,
        createdAt: row.created_at,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load job" });
  }
});

// ============================================================================
// 0. VALIDATED IMAGE UPLOAD (FREELANCER AVATARS & PORTFOLIO — NO SVG/XSS)
// ============================================================================
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);

router.post("/uploads/image", requireAuth, async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const userId = req.session.userId!;
    const dataUrl = String(req.body?.dataUrl || "").trim();
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      res.status(400).json({ error: "Please upload a valid PNG, JPG, WebP, or GIF image." });
      return;
    }
    const rawMime = match[1].toLowerCase();
    const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: "Unsupported image format." });
      return;
    }
    const base64Data = match[2];
    const approxBytes = Math.floor((base64Data.length * 3) / 4);
    if (approxBytes <= 0 || approxBytes > 2.5 * 1024 * 1024) {
      res.status(400).json({ error: "Image must be 2.5MB or smaller." });
      return;
    }
    const id = randomUUID().replace(/-/g, "");
    await pool.query(
      `INSERT INTO uploaded_images (id, user_id, mime_type, data_base64) VALUES ($1, $2, $3, $4)`,
      [id, userId, mimeType, base64Data]
    );
    res.status(201).json({ success: true, url: `/api/uploads/${id}`, id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Image upload failed" });
  }
});

router.get("/uploads/:id", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const id = String(req.params.id || "").trim();
    if (!/^[a-f0-9]{16,64}$/i.test(id)) {
      res.status(400).json({ error: "Invalid image id" });
      return;
    }
    const r = await pool.query(`SELECT mime_type, data_base64 FROM uploaded_images WHERE id = $1 LIMIT 1`, [id]);
    if (!r.rows[0]) {
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(r.rows[0].data_base64, "base64");
    res.setHeader("Content-Type", r.rows[0].mime_type);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(buf);
  } catch {
    res.status(500).end();
  }
});

router.post("/jobs", requireAdvertiser, async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const userId = req.session.userId!;
    const b = req.body || {};
    const title = String(b.title || "").trim().slice(0, 160);
    const category = String(b.category || "General").trim().slice(0, 80);
    const description = String(b.description || "").trim().slice(0, 5000);
    const skills = parseStringArray(b.skills);
    const budget = Number(b.budget);
    const currency = String(b.currency || "USD").trim().toUpperCase().slice(0, 6);
    const deadline = String(b.deadline || "").trim().slice(0, 60) || null;
    const attachments = (Array.isArray(b.attachments) ? b.attachments : [])
      .map((u: any) => SAFE_URL(u))
      .filter(Boolean)
      .slice(0, 10);

    if (!title || !description) {
      res.status(400).json({ error: "Job title and description are required." });
      return;
    }
    if (!Number.isFinite(budget) || budget <= 0) {
      res.status(400).json({ error: "Please enter a valid positive budget." });
      return;
    }

    await ensurePayGigsSchema().catch(() => {});
    const inserted = await pool.query(
      `INSERT INTO freelance_jobs (client_id, title, category, description, skills, budget, currency, deadline, attachments, status)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9::jsonb,'open')
       RETURNING *`,
      [userId, title, category, description, JSON.stringify(skills), budget, currency, deadline, JSON.stringify(attachments)]
    );
    res.status(201).json({ success: true, job: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to post job" });
  }
});

router.get("/my-jobs", requireAdvertiser, async (req, res) => {
  const mapJob = (row: any) => ({
    id: Number(row.id),
    clientId: Number(row.client_id),
    title: row.title,
    category: row.category,
    description: row.description,
    skills: parseJsonSafe<string[]>(row.skills, []),
    budget: Number(row.budget || 0),
    currency: row.currency || "USD",
    deadline: row.deadline || null,
    attachments: parseJsonSafe<string[]>(row.attachments, []),
    status: row.status,
    createdAt: row.created_at,
  });
  try {
    const userId = req.session.userId!;
    let r;
    try {
      r = await pool.query(
        `SELECT * FROM freelance_jobs WHERE client_id = $1 ORDER BY created_at DESC`,
        [userId]
      );
    } catch {
      await ensurePayGigsSchema().catch(() => {});
      r = await pool.query(
        `SELECT * FROM freelance_jobs WHERE client_id = $1 ORDER BY created_at DESC`,
        [userId]
      );
    }
    res.json({ jobs: r.rows.map(mapJob) });
  } catch (err: any) {
    console.error("[GET /my-jobs Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to load your jobs" });
  }
});

router.delete("/jobs/:id", requireAdvertiser, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const id = Number(req.params.id);
    const check = await pool.query(`SELECT client_id FROM freelance_jobs WHERE id = $1 LIMIT 1`, [id]);
    if (!check.rows[0]) {
      res.status(404).json({ error: "Job not found" });
      return;
    }
    if (Number(check.rows[0].client_id) !== userId && !req.session.isAdmin) {
      res.status(403).json({ error: "Not authorized" });
      return;
    }
    await pool.query(`DELETE FROM freelance_jobs WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to delete job" });
  }
});

// ============================================================================
// 4. HIRING CONTRACTS (CLIENT <-> FREELANCER, NORMAL CURRENCY — NO DIAMONDS)
// ============================================================================
router.post("/contracts", requireHirer, async (req, res) => {
  try {
    const clientId = req.session.userId!;
    const b = req.body || {};
    const freelancerUserId = Number(b.freelancerUserId);
    const jobId = b.jobId ? Number(b.jobId) : null;
    const title = String(b.title || "").trim().slice(0, 160);
    const description = String(b.description || "").trim().slice(0, 5000);
    const budget = Number(b.budget);
    const currency = String(b.currency || "USD").trim().toUpperCase().slice(0, 6);
    const deadline = String(b.deadline || "").trim().slice(0, 60) || null;
    const attachments = (Array.isArray(b.attachments) ? b.attachments : [])
      .map((u: any) => SAFE_URL(u))
      .filter(Boolean)
      .slice(0, 10);

    if (!freelancerUserId || freelancerUserId === clientId) {
      res.status(400).json({ error: "Invalid freelancer selected." });
      return;
    }
    if (!title || !description || !Number.isFinite(budget) || budget <= 0) {
      res.status(400).json({ error: "Title, description, and valid budget are required." });
      return;
    }

    const fpRes = await pool.query(`SELECT id FROM freelancer_profiles WHERE user_id = $1 AND is_active = true LIMIT 1`, [freelancerUserId]);
    if (!fpRes.rows[0]) {
      res.status(404).json({ error: "Selected user does not have an active freelancer profile." });
      return;
    }

    const inserted = await pool.query(
      `INSERT INTO freelance_contracts (job_id, client_id, freelancer_user_id, freelancer_profile_id, title, description, budget, currency, deadline, attachments, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'pending')
       RETURNING *`,
      [jobId, clientId, freelancerUserId, fpRes.rows[0].id, title, description, budget, currency, deadline, JSON.stringify(attachments)]
    );

    // Notify freelancer via inbox
    await pool.query(
      `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'hire_request')`,
      [freelancerUserId, `New Hire Request: ${title}`, `You received a new freelance job offer (${currency} ${budget.toFixed(2)}). Open Messages to accept or decline.`]
    ).catch(() => {});

    res.status(201).json({ success: true, contract: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to send hire request" });
  }
});

router.get("/contracts", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const r = await pool.query(
      `SELECT c.*,
              cu.first_name AS c_first, cu.last_name AS c_last, cu.username AS c_username, cu.avatar_url AS c_avatar,
              fu.first_name AS f_first, fu.last_name AS f_last, fu.username AS f_username, fu.avatar_url AS f_avatar,
              fp.title AS f_title, fp.slug AS f_slug
       FROM freelance_contracts c
       JOIN users cu ON cu.id = c.client_id
       JOIN users fu ON fu.id = c.freelancer_user_id
       LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_profile_id
       WHERE c.client_id = $1 OR c.freelancer_user_id = $1
       ORDER BY c.updated_at DESC`,
      [userId]
    );

    res.json({
      contracts: r.rows.map((row: any) => ({
        id: Number(row.id),
        jobId: row.job_id ? Number(row.job_id) : null,
        clientId: Number(row.client_id),
        clientName: [row.c_first, row.c_last].filter(Boolean).join(" ").trim() || row.c_username || "Client",
        clientAvatar: SAFE_URL(row.c_avatar),
        freelancerUserId: Number(row.freelancer_user_id),
        freelancerName: [row.f_first, row.f_last].filter(Boolean).join(" ").trim() || row.f_username || "Freelancer",
        freelancerTitle: row.f_title || "",
        freelancerSlug: row.f_slug || String(row.freelancer_user_id),
        freelancerAvatar: SAFE_URL(row.f_avatar),
        title: row.title,
        description: row.description,
        budget: Number(row.budget || 0),
        currency: row.currency || "USD",
        deadline: row.deadline || null,
        attachments: parseJsonSafe<string[]>(row.attachments, []),
        status: row.status,
        deliveryNote: row.delivery_note || null,
        revisionNote: row.revision_note || null,
        disputeReason: row.dispute_reason || null,
        role: Number(row.client_id) === userId ? "client" : "freelancer",
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load contracts" });
  }
});

router.post("/contracts/:id/action", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const contractId = Number(req.params.id);
    const action = String(req.body?.action || "").trim();
    const note = String(req.body?.note || "").trim().slice(0, 2000);

    const cRes = await pool.query(`SELECT * FROM freelance_contracts WHERE id = $1 LIMIT 1`, [contractId]);
    if (!cRes.rows[0]) {
      res.status(404).json({ error: "Contract not found" });
      return;
    }
    const c = cRes.rows[0];
    const isClient = Number(c.client_id) === userId;
    const isFreelancer = Number(c.freelancer_user_id) === userId;
    const isAdmin = Boolean(req.session.isAdmin);
    if (!isClient && !isFreelancer && !isAdmin) {
      res.status(403).json({ error: "Not authorized for this contract" });
      return;
    }

    let nextStatus = c.status;
    let deliveryNote = c.delivery_note;
    let revisionNote = c.revision_note;
    let disputeReason = c.dispute_reason;

    if (action === "accept" && isFreelancer && c.status === "pending") {
      nextStatus = "in_progress";
    } else if (action === "decline" && isFreelancer && c.status === "pending") {
      nextStatus = "cancelled";
    } else if (action === "deliver" && isFreelancer && ["in_progress", "revision_requested"].includes(c.status)) {
      nextStatus = "delivered";
      deliveryNote = note || "Work delivered.";
    } else if (action === "request_revision" && isClient && c.status === "delivered") {
      if (!note) {
        res.status(400).json({ error: "Please explain what needs to be revised." });
        return;
      }
      nextStatus = "revision_requested";
      revisionNote = note;
    } else if (action === "complete" && (isClient || isAdmin) && ["delivered", "in_progress", "revision_requested"].includes(c.status)) {
      nextStatus = "completed";
      // Credit freelancer_balance in normal currency
      const { rates } = await fetchLiveExchangeRates();
      const rate = c.currency === "USD" ? 1 : Number(rates[c.currency] || 1);
      const usdEquivalent = rate > 0 ? Number((Number(c.budget) / rate).toFixed(2)) : Number(c.budget);
      await pool.query(
        `UPDATE users SET freelancer_balance = COALESCE(freelancer_balance, 0) + $1 WHERE id = $2`,
        [usdEquivalent, c.freelancer_user_id]
      );
      if (c.job_id) {
        await pool.query(`UPDATE freelance_jobs SET status = 'completed', updated_at = now() WHERE id = $1`, [c.job_id]);
      }
    } else if (action === "cancel" && (isClient || isAdmin) && ["pending", "in_progress"].includes(c.status)) {
      nextStatus = "cancelled";
    } else if (action === "dispute" && (isClient || isFreelancer) && ["in_progress", "delivered", "revision_requested"].includes(c.status)) {
      if (!note) {
        res.status(400).json({ error: "Please provide a reason for the dispute." });
        return;
      }
      nextStatus = "disputed";
      disputeReason = note;
    } else {
      res.status(400).json({ error: "Action not allowed for current contract status." });
      return;
    }

    const updated = await pool.query(
      `UPDATE freelance_contracts
       SET status = $1, delivery_note = $2, revision_note = $3, dispute_reason = $4, updated_at = now()
       WHERE id = $5
       RETURNING *`,
      [nextStatus, deliveryNote, revisionNote, disputeReason, contractId]
    );
    if (action === "complete" && nextStatus === "completed") {
      const { rates } = await fetchLiveExchangeRates().catch(() => ({ rates: {} as Record<string, number> }));
      const rate = c.currency === "USD" ? 1 : Number(rates[c.currency] || 1);
      const usdEq = rate > 0 ? Number((Number(c.budget) / rate).toFixed(2)) : Number(c.budget);
      pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [c.freelancer_user_id])
        .then((uRes) => {
          const email = uRes.rows[0]?.email;
          if (!email) return;
          return import("../lib/email").then(async ({ sendFreelancerOrderCompletedEmail, sendJobCompletedPaidEmail }) => {
            await sendFreelancerOrderCompletedEmail(email, String(c.title || "Freelancer Order"), usdEq);
            if (c.job_id) {
              await sendJobCompletedPaidEmail(email, String(c.title || "Job"), usdEq);
            }
          });
        })
        .catch(() => {});
    }
    res.json({ success: true, contract: updated.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to update contract" });
  }
});

// ============================================================================
// 5. FREELANCER-ONLY MESSAGING (BLOCKED FOR NORMAL TASK CHAT)
// ============================================================================
router.get("/messages/threads", requireMessagingAccess, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const r = await pool.query(
      `WITH pairs AS (
         SELECT
           CASE WHEN client_id = $1 THEN freelancer_user_id ELSE client_id END AS other_id,
           MAX(created_at) AS last_at
         FROM freelance_messages
         WHERE client_id = $1 OR freelancer_user_id = $1
         GROUP BY other_id
       )
       SELECT
         p.other_id AS "otherUserId",
         p.last_at AS "lastMessageAt",
         u.first_name AS "firstName",
         u.last_name AS "lastName",
         u.username,
         u.avatar_url AS "avatarUrl",
         fp.title AS "freelancerTitle",
         fp.slug AS "freelancerSlug",
         lm.body AS "lastMessage",
         (SELECT COUNT(*)::int FROM freelance_messages fm
          WHERE fm.sender_id = p.other_id
            AND ((fm.client_id = $1 AND fm.freelancer_user_id = p.other_id)
              OR (fm.freelancer_user_id = $1 AND fm.client_id = p.other_id))
            AND fm.is_read = false) AS "unreadCount"
       FROM pairs p
       JOIN users u ON u.id = p.other_id
       LEFT JOIN freelancer_profiles fp ON fp.user_id = p.other_id
       LEFT JOIN LATERAL (
         SELECT body FROM freelance_messages fm
         WHERE (fm.client_id = $1 AND fm.freelancer_user_id = p.other_id)
            OR (fm.freelancer_user_id = $1 AND fm.client_id = p.other_id)
         ORDER BY fm.created_at DESC LIMIT 1
       ) lm ON true
       ORDER BY p.last_at DESC`,
      [userId]
    );
    res.json({
      threads: r.rows.map((row: any) => ({
        otherUserId: Number(row.otherUserId),
        name: [row.firstName, row.lastName].filter(Boolean).join(" ").trim() || row.username || "Member",
        username: row.username || null,
        avatarUrl: SAFE_URL(row.avatarUrl),
        freelancerTitle: row.freelancerTitle || null,
        freelancerSlug: row.freelancerSlug || null,
        lastMessage: row.lastMessage || "",
        lastMessageAt: row.lastMessageAt,
        unreadCount: Number(row.unreadCount || 0),
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load message threads" });
  }
});

router.get("/messages/threads/:otherUserId", requireMessagingAccess, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const otherId = Number(req.params.otherUserId);
    if (!otherId || otherId === userId) {
      res.status(400).json({ error: "Invalid conversation" });
      return;
    }

    await pool.query(
      `UPDATE freelance_messages SET is_read = true
       WHERE sender_id = $2
         AND ((client_id = $1 AND freelancer_user_id = $2) OR (freelancer_user_id = $1 AND client_id = $2))`,
      [userId, otherId]
    );

    const r = await pool.query(
      `SELECT id, contract_id AS "contractId", client_id AS "clientId", freelancer_user_id AS "freelancerUserId",
              sender_id AS "senderId", body, attachment_url AS "attachmentUrl", is_read AS "isRead", created_at AS "createdAt"
       FROM freelance_messages
       WHERE (client_id = $1 AND freelancer_user_id = $2)
          OR (freelancer_user_id = $1 AND client_id = $2)
       ORDER BY created_at ASC`,
      [userId, otherId]
    );
    const otherRes = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.username, u.avatar_url, fp.title, fp.slug, fp.id AS fp_id
       FROM users u
       LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id
       WHERE u.id = $1 LIMIT 1`,
      [otherId]
    );
    const o = otherRes.rows[0];
    res.json({
      otherUser: o
        ? {
            id: Number(o.id),
            name: [o.first_name, o.last_name].filter(Boolean).join(" ").trim() || o.username || "Member",
            username: o.username || null,
            avatarUrl: SAFE_URL(o.avatar_url),
            isFreelancer: Boolean(o.fp_id),
            freelancerTitle: o.title || null,
            freelancerSlug: o.slug || null,
          }
        : null,
      messages: r.rows,
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load messages" });
  }
});

router.post("/messages", requireMessagingAccess, async (req, res) => {
  try {
    const senderId = req.session.userId!;
    const recipientId = Number(req.body?.recipientId);
    const contractId = req.body?.contractId ? Number(req.body.contractId) : null;
    const body = String(req.body?.body || "").trim().slice(0, 3000);
    const attachmentUrl = SAFE_URL(req.body?.attachmentUrl);

    if (!recipientId || recipientId === senderId) {
      res.status(400).json({ error: "Invalid recipient." });
      return;
    }
    if (!body && !attachmentUrl) {
      res.status(400).json({ error: "Message text or attachment URL is required." });
      return;
    }

    // Strict policy: messaging is ONLY between a Freelancer and a Freelancer Hiring account (never pure Advertiser accounts)
    const usersCheck = await pool.query(
      `SELECT u.id, u.account_type, u.is_admin,
              EXISTS(SELECT 1 FROM freelancer_profiles fp WHERE fp.user_id = u.id AND fp.is_active = true) AS has_fp
       FROM users u WHERE u.id IN ($1, $2)`,
      [senderId, recipientId]
    );
    const senderRow = usersCheck.rows.find((r: any) => Number(r.id) === senderId);
    const recipientRow = usersCheck.rows.find((r: any) => Number(r.id) === recipientId);
    if (!senderRow || !recipientRow) {
      res.status(404).json({ error: "Recipient account not found." });
      return;
    }
    const senderIsFreelancer = Boolean(senderRow.has_fp);
    const recipientIsFreelancer = Boolean(recipientRow.has_fp);
    const senderIsHirer = senderRow.account_type === "hirer" || Boolean(senderRow.is_admin);
    const recipientIsHirer = recipientRow.account_type === "hirer" || Boolean(recipientRow.is_admin);

    const allowedPair =
      (senderIsHirer && recipientIsFreelancer) ||
      (senderIsFreelancer && recipientIsHirer);
    if (!allowedPair) {
      res.status(403).json({
        error: "Messaging is only allowed between Freelancers and Freelancer Hiring accounts.",
      });
      return;
    }

    const clientId = recipientIsFreelancer ? senderId : recipientId;
    const freelancerUserId = recipientIsFreelancer ? recipientId : senderId;

    const inserted = await pool.query(
      `INSERT INTO freelance_messages (contract_id, client_id, freelancer_user_id, sender_id, body, attachment_url)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, contract_id AS "contractId", client_id AS "clientId", freelancer_user_id AS "freelancerUserId",
                 sender_id AS "senderId", body, attachment_url AS "attachmentUrl", is_read AS "isRead", created_at AS "createdAt"`,
      [contractId, clientId, freelancerUserId, senderId, body, attachmentUrl]
    );
    res.status(201).json({ success: true, message: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to send message" });
  }
});

// ============================================================================
// 6. RATINGS & REVIEWS (NO SELF-RATING, NO DUPLICATES)
// ============================================================================
router.post("/reviews", requireAuth, async (req, res) => {
  try {
    const reviewerId = req.session.userId!;
    const revieweeId = Number(req.body?.revieweeId);
    const contextType = String(req.body?.contextType || "").trim();
    const contextId = Number(req.body?.contextId);
    const rating = Math.round(Number(req.body?.rating));
    const comment = String(req.body?.comment || "").trim().slice(0, 1500);

    if (!revieweeId || revieweeId === reviewerId) {
      res.status(400).json({ error: "You cannot rate yourself." });
      return;
    }
    if (!["task", "job", "contract"].includes(contextType) || !contextId) {
      res.status(400).json({ error: "Invalid review context." });
      return;
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: "Rating must be between 1 and 5." });
      return;
    }

    // Verify completed participation
    let verified = false;
    if (contextType === "contract") {
      const c = await pool.query(
        `SELECT status, client_id, freelancer_user_id FROM freelance_contracts WHERE id = $1 LIMIT 1`,
        [contextId]
      );
      if (c.rows[0] && c.rows[0].status === "completed") {
        const { client_id, freelancer_user_id } = c.rows[0];
        if (
          (Number(client_id) === reviewerId && Number(freelancer_user_id) === revieweeId) ||
          (Number(freelancer_user_id) === reviewerId && Number(client_id) === revieweeId)
        ) {
          verified = true;
        }
      }
    } else if (contextType === "task") {
      const s = await pool.query(
        `SELECT ms.status, ms.worker_id, mt.creator_id
         FROM marketplace_submissions ms
         JOIN marketplace_tasks mt ON mt.id = ms.task_id
         WHERE ms.id = $1 LIMIT 1`,
        [contextId]
      );
      if (s.rows[0] && s.rows[0].status === "approved") {
        const { worker_id, creator_id } = s.rows[0];
        if (
          (Number(worker_id) === reviewerId && Number(creator_id) === revieweeId) ||
          (Number(creator_id) === reviewerId && Number(worker_id) === revieweeId)
        ) {
          verified = true;
        }
      }
    } else if (contextType === "job") {
      const j = await pool.query(
        `SELECT c.status, c.client_id, c.freelancer_user_id
         FROM freelance_contracts c
         WHERE c.job_id = $1 AND c.status = 'completed'
           AND ((c.client_id = $2 AND c.freelancer_user_id = $3) OR (c.freelancer_user_id = $2 AND c.client_id = $3))
         LIMIT 1`,
        [contextId, reviewerId, revieweeId]
      );
      verified = j.rows.length > 0;
    }

    if (!verified) {
      res.status(400).json({ error: "You can only review after a completed task, job, or contract with this user." });
      return;
    }

    const inserted = await pool.query(
      `INSERT INTO reviews (reviewer_id, reviewee_id, context_type, context_id, rating, comment)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (reviewer_id, context_type, context_id) DO NOTHING
       RETURNING *`,
      [reviewerId, revieweeId, contextType, contextId, rating, comment]
    );
    if (!inserted.rows[0]) {
      res.status(409).json({ error: "You have already submitted a review for this completed item." });
      return;
    }
    res.status(201).json({ success: true, review: inserted.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save review" });
  }
});

router.get("/reviews/user/:userId", async (req, res) => {
  try {
    const targetId = Number(req.params.userId);
    if (!targetId) {
      res.status(400).json({ error: "Invalid user ID" });
      return;
    }
    const r = await pool.query(
      `SELECT r.id, r.rating, r.comment, r.context_type AS "contextType", r.context_id AS "contextId", r.created_at AS "createdAt",
              u.id AS "reviewerId", u.first_name AS "firstName", u.last_name AS "lastName", u.username, u.avatar_url AS "avatarUrl"
       FROM reviews r
       JOIN users u ON u.id = r.reviewer_id
       WHERE r.reviewee_id = $1
       ORDER BY r.created_at DESC`,
      [targetId]
    );
    const total = r.rows.length;
    const avg = total > 0 ? Number((r.rows.reduce((acc, x: any) => acc + Number(x.rating), 0) / total).toFixed(1)) : 0;
    res.json({
      averageRating: avg,
      totalReviews: total,
      reviews: r.rows.map((x: any) => ({
        id: Number(x.id),
        rating: Number(x.rating),
        comment: x.comment,
        contextType: x.contextType,
        contextId: Number(x.contextId),
        createdAt: x.createdAt,
        reviewer: {
          id: Number(x.reviewerId),
          name: [x.firstName, x.lastName].filter(Boolean).join(" ").trim() || x.username || "Member",
          username: x.username,
          avatarUrl: SAFE_URL(x.avatarUrl),
        },
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load reviews" });
  }
});

router.get("/reviews/pending", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const contracts = await pool.query(
      `SELECT c.id AS "contextId", 'contract' AS "contextType", c.title,
              CASE WHEN c.client_id = $1 THEN c.freelancer_user_id ELSE c.client_id END AS "revieweeId",
              u.first_name, u.last_name, u.username, u.avatar_url
       FROM freelance_contracts c
       JOIN users u ON u.id = (CASE WHEN c.client_id = $1 THEN c.freelancer_user_id ELSE c.client_id END)
       WHERE c.status = 'completed'
         AND (c.client_id = $1 OR c.freelancer_user_id = $1)
         AND NOT EXISTS (
           SELECT 1 FROM reviews r
           WHERE r.reviewer_id = $1 AND r.context_type = 'contract' AND r.context_id = c.id
         )
       ORDER BY c.updated_at DESC LIMIT 20`,
      [userId]
    );
    const tasks = await pool.query(
      `SELECT ms.id AS "contextId", 'task' AS "contextType", mt.title,
              CASE WHEN ms.worker_id = $1 THEN mt.creator_id ELSE ms.worker_id END AS "revieweeId",
              u.first_name, u.last_name, u.username, u.avatar_url
       FROM marketplace_submissions ms
       JOIN marketplace_tasks mt ON mt.id = ms.task_id
       JOIN users u ON u.id = (CASE WHEN ms.worker_id = $1 THEN mt.creator_id ELSE ms.worker_id END)
       WHERE ms.status = 'approved'
         AND (ms.worker_id = $1 OR mt.creator_id = $1)
         AND ms.worker_id <> mt.creator_id
         AND NOT EXISTS (
           SELECT 1 FROM reviews r
           WHERE r.reviewer_id = $1 AND r.context_type = 'task' AND r.context_id = ms.id
         )
       ORDER BY ms.reviewed_at DESC NULLS LAST, ms.created_at DESC LIMIT 20`,
      [userId]
    );

    const items = [...contracts.rows, ...tasks.rows].map((row: any) => ({
      contextType: row.contextType,
      contextId: Number(row.contextId),
      title: row.title,
      revieweeId: Number(row.revieweeId),
      revieweeName: [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.username || "Member",
      revieweeAvatar: SAFE_URL(row.avatar_url),
    }));
    res.json({ pending: items });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load pending reviews" });
  }
});

// ============================================================================
// 7. FOLLOWERS / FOLLOWING LISTS & PUBLIC USER PROFILE SUMMARY
// ============================================================================
router.get("/users/:userId/followers", async (req, res) => {
  try {
    const targetId = Number(req.params.userId);
    const viewerId = extractUserIdFromReq(req);
    const r = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.username, u.avatar_url, u.bio, u.account_type,
              fp.slug AS "freelancerSlug", fp.title AS "freelancerTitle",
              CASE WHEN $2::int IS NOT NULL AND EXISTS(
                SELECT 1 FROM follows f2 WHERE f2.follower_id = $2::int AND f2.following_id = u.id
              ) THEN true ELSE false END AS "isFollowing"
       FROM follows f
       JOIN users u ON u.id = f.follower_id
       LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id AND fp.is_active = true
       WHERE f.following_id = $1
       ORDER BY f.created_at DESC`,
      [targetId, viewerId ?? null]
    );
    res.json({
      users: r.rows.map((u: any) => ({
        id: Number(u.id),
        name: [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || u.username || "Member",
        username: u.username || null,
        avatarUrl: SAFE_URL(u.avatar_url),
        bio: u.bio || "",
        accountType: u.account_type || "earner",
        freelancerSlug: u.freelancerSlug || null,
        freelancerTitle: u.freelancerTitle || null,
        isFollowing: Boolean(u.isFollowing),
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load followers" });
  }
});

router.get("/users/:userId/following", async (req, res) => {
  try {
    const targetId = Number(req.params.userId);
    const viewerId = extractUserIdFromReq(req);
    const r = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.username, u.avatar_url, u.bio, u.account_type,
              fp.slug AS "freelancerSlug", fp.title AS "freelancerTitle",
              CASE WHEN $2::int IS NOT NULL AND EXISTS(
                SELECT 1 FROM follows f2 WHERE f2.follower_id = $2::int AND f2.following_id = u.id
              ) THEN true ELSE false END AS "isFollowing"
       FROM follows f
       JOIN users u ON u.id = f.following_id
       LEFT JOIN freelancer_profiles fp ON fp.user_id = u.id AND fp.is_active = true
       WHERE f.follower_id = $1
       ORDER BY f.created_at DESC`,
      [targetId, viewerId ?? null]
    );
    res.json({
      users: r.rows.map((u: any) => ({
        id: Number(u.id),
        name: [u.first_name, u.last_name].filter(Boolean).join(" ").trim() || u.username || "Member",
        username: u.username || null,
        avatarUrl: SAFE_URL(u.avatar_url),
        bio: u.bio || "",
        accountType: u.account_type || "earner",
        freelancerSlug: u.freelancerSlug || null,
        freelancerTitle: u.freelancerTitle || null,
        isFollowing: Boolean(u.isFollowing),
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load following" });
  }
});

// ============================================================================
// 8. DIAMONDS WALLET & CONVERSION (NO USD RATE EXPLANATION IN UI!)
// ============================================================================
router.get("/wallet/diamonds", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const uRes = await pool.query(
      `SELECT balance, advertising_wallet, freelancer_balance, account_type FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );
    if (!uRes.rows[0]) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    const u = uRes.rows[0];
    const ctx = await getCurrencyContext(userId);
    const earnerUsd = Number(u.balance || 0);
    const advertiserUsd = Number(u.advertising_wallet || 0);
    const freelancerUsd = Number(u.freelancer_balance || 0);

    const earnerDiamonds = usdToDiamonds(earnerUsd);
    const advertiserDiamonds = usdToDiamonds(advertiserUsd);
    const minWithdrawDiamonds = usdToDiamonds(MIN_WITHDRAWAL_USD);

    const txRes = await pool.query(
      `SELECT id, type, diamonds, currency, local_amount AS "localAmount", status, reference, notes, created_at AS "createdAt"
       FROM diamond_transactions
       WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );

    res.json({
      accountType: u.account_type || "earner",
      currency: ctx.currency,
      symbol: ctx.symbol,
      earnerDiamonds,
      earnerLocalValue: Number((earnerUsd * ctx.rate).toFixed(2)),
      advertiserDiamonds,
      advertiserLocalValue: Number((advertiserUsd * ctx.rate).toFixed(2)),
      freelancerLocalBalance: Number((freelancerUsd * ctx.rate).toFixed(2)),
      minWithdrawDiamonds,
      minWithdrawLocal: Number((MIN_WITHDRAWAL_USD * ctx.rate).toFixed(2)),
      transactions: txRes.rows.map((t: any) => ({
        id: Number(t.id),
        type: t.type,
        diamonds: Number(t.diamonds),
        currency: t.currency,
        localAmount: Number(t.localAmount),
        status: t.status,
        reference: t.reference || null,
        notes: t.notes || null,
        createdAt: t.createdAt,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load diamonds wallet" });
  }
});

router.post("/wallet/diamonds/quote", requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId!;
    const ctx = await getCurrencyContext(userId);
    const requestedDiamonds = req.body?.diamonds !== undefined ? Number(req.body.diamonds) : NaN;
    const requestedLocal = req.body?.localAmount !== undefined ? Number(req.body.localAmount) : NaN;

    if (Number.isFinite(requestedDiamonds) && requestedDiamonds >= 0) {
      const usd = diamondsToUsd(requestedDiamonds);
      res.json({
        diamonds: Math.round(requestedDiamonds),
        localAmount: Number((usd * ctx.rate).toFixed(2)),
        currency: ctx.currency,
        symbol: ctx.symbol,
      });
      return;
    }
    if (Number.isFinite(requestedLocal) && requestedLocal >= 0) {
      const usd = ctx.rate > 0 ? requestedLocal / ctx.rate : requestedLocal;
      res.json({
        diamonds: usdToDiamonds(usd),
        localAmount: Number(requestedLocal.toFixed(2)),
        currency: ctx.currency,
        symbol: ctx.symbol,
      });
      return;
    }
    res.status(400).json({ error: "Enter diamonds or currency amount." });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to calculate amount" });
  }
});

router.post("/wallet/diamonds/withdraw", requireEarner, async (req, res) => {
  const client = await pool.connect();
  try {
    const userId = req.session.userId!;
    const diamonds = Math.round(Number(req.body?.diamonds));
    const payoutDetails = String(req.body?.payoutDetails || "").trim().slice(0, 500);
    const minDiamonds = usdToDiamonds(MIN_WITHDRAWAL_USD);

    if (!Number.isFinite(diamonds) || diamonds < minDiamonds) {
      res.status(400).json({ error: `Minimum withdrawal is ${minDiamonds.toLocaleString()} Diamonds.` });
      return;
    }
    if (!payoutDetails) {
      res.status(400).json({ error: "Please provide your payout destination details." });
      return;
    }

    const usdValue = diamondsToUsd(diamonds);
    const ctx = await getCurrencyContext(userId);
    const localAmount = Number((usdValue * ctx.rate).toFixed(2));
    const ref = `PGW-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;

    await client.query("BEGIN");
    const uRes = await client.query(`SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [userId]);
    const currentUsd = Number(uRes.rows[0]?.balance || 0);
    if (currentUsd + 0.0001 < usdValue) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Insufficient Diamonds balance." });
      return;
    }

    await client.query(`UPDATE users SET balance = GREATEST(0, balance - $1) WHERE id = $2`, [usdValue, userId]);
    const inserted = await client.query(
      `INSERT INTO diamond_transactions (user_id, type, diamonds, currency, local_amount, usd_value, status, reference, payout_details, notes)
       VALUES ($1, 'withdrawal', $2, $3, $4, $5, 'pending', $6, $7, 'Diamond withdrawal request')
       RETURNING id, type, diamonds, currency, local_amount AS "localAmount", status, reference, created_at AS "createdAt"`,
      [userId, diamonds, ctx.currency, localAmount, usdValue, ref, payoutDetails]
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, transaction_id, notes)
       VALUES ($1, 'withdrawal', $2, 'pending', $3, $4)`,
      [userId, usdValue, ref, `${diamonds.toLocaleString()} Diamonds (${ctx.currency} ${localAmount.toFixed(2)}) — ${payoutDetails}`]
    ).catch(() => {});

    await client.query("COMMIT");
    res.status(201).json({ success: true, withdrawal: inserted.rows[0] });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(500).json({ error: err?.message || "Withdrawal request failed" });
  } finally {
    client.release();
  }
});

// ============================================================================
// 9. PUBLIC SOCIAL TASKS (SEPARATE FROM JOBS)
// ============================================================================
router.get("/tasks/public", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const search = String(req.query.search || "").trim().toLowerCase();
    const platform = String(req.query.platform || "").trim().toLowerCase();
    const taskType = String(req.query.taskType || "").trim().toLowerCase();
    const params: any[] = [];
    const where: string[] = [
      "LOWER(COALESCE(mt.status, '')) IN ('approved', 'active', 'open')",
      "COALESCE(mt.workers_completed, 0) < COALESCE(mt.workers_needed, 999999)",
    ];

    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      where.push(`(LOWER(mt.title) LIKE $${i} OR LOWER(mt.description) LIKE $${i} OR LOWER(mt.task_type) LIKE $${i})`);
    }
    if (platform && platform !== "all") {
      params.push(platform);
      where.push(`(LOWER(COALESCE(mt.platform, mt.social_platform, '')) = $${params.length})`);
    }
    if (taskType && taskType !== "all") {
      params.push(taskType);
      where.push(`LOWER(COALESCE(mt.task_type, '')) = $${params.length}`);
    }

    const r = await pool.query(
      `SELECT mt.id, mt.creator_id AS "creatorId", mt.title, mt.task_type AS "taskType",
              mt.description, mt.proof_type AS "proofType", mt.task_url AS "taskUrl",
              COALESCE(mt.platform, mt.social_platform) AS platform,
              mt.action_type AS "actionType", mt.target_link AS "targetLink",
              mt.workers_needed AS "workersNeeded", mt.workers_completed AS "workersCompleted",
              mt.pay_per_task AS "payPerTask", mt.diamond_reward AS "diamondReward",
              mt.approval_type AS "approvalType", mt.created_at AS "createdAt",
              u.first_name, u.last_name, u.username, u.avatar_url
       FROM marketplace_tasks mt
       LEFT JOIN users u ON u.id = mt.creator_id
       WHERE ${where.join(" AND ")}
       ORDER BY mt.created_at DESC
       LIMIT 60`,
      params
    );

    res.json({
      tasks: r.rows.map((row: any) => ({
        id: Number(row.id),
        creatorId: Number(row.creatorId),
        creatorName: [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.username || "Advertiser",
        creatorUsername: row.username || null,
        creatorAvatar: SAFE_URL(row.avatar_url),
        title: row.title,
        taskType: row.taskType,
        description: row.description,
        proofType: row.proofType,
        platform: row.platform || null,
        actionType: row.actionType || null,
        targetLink: SAFE_URL(row.targetLink || row.taskUrl),
        workersNeeded: Number(row.workersNeeded || 0),
        workersCompleted: Number(row.workersCompleted || 0),
        diamonds: Number(row.diamondReward || usdToDiamonds(Number(row.payPerTask || 0))),
        approvalType: row.approvalType || "manual",
        createdAt: row.createdAt,
      })),
    });
  } catch (err: any) {
    console.error("[GET /tasks/public Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to load tasks" });
  }
});

router.get("/tasks/public/:id", async (req, res) => {
  try {
    await ensurePayGigsSchema();
    const id = Number(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid task ID" });
      return;
    }
    const r = await pool.query(
      `SELECT mt.*, u.first_name, u.last_name, u.username, u.avatar_url,
              COALESCE(rev.avg_rating, 0) AS creator_rating,
              COALESCE(rev.review_count, 0)::int AS creator_reviews
       FROM marketplace_tasks mt
       JOIN users u ON u.id = mt.creator_id
       LEFT JOIN (
         SELECT reviewee_id, AVG(rating)::numeric(4,2) AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews GROUP BY reviewee_id
       ) rev ON rev.reviewee_id = mt.creator_id
       WHERE mt.id = $1 LIMIT 1`,
      [id]
    );
    if (!r.rows[0]) {
      res.status(404).json({ error: "Task not found" });
      return;
    }
    const row = r.rows[0];
    res.json({
      task: {
        id: Number(row.id),
        creatorId: Number(row.creator_id),
        creatorName: [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.username || "Advertiser",
        creatorUsername: row.username || null,
        creatorAvatar: SAFE_URL(row.avatar_url),
        creatorRating: Number(Number(row.creator_rating || 0).toFixed(1)),
        creatorReviews: Number(row.creator_reviews || 0),
        title: row.title,
        taskType: row.task_type,
        description: row.description,
        proofType: row.proof_type,
        platform: row.platform || row.social_platform || null,
        actionType: row.action_type || null,
        taskUrl: SAFE_URL(row.task_url) || SAFE_URL(row.target_link) || null,
        targetLink: SAFE_URL(row.target_link) || SAFE_URL(row.task_url) || null,
        requirementText: row.requirement_text || null,
        workersNeeded: Number(row.workers_needed || 0),
        workersCompleted: Number(row.workers_completed || 0),
        diamonds: Number(row.diamond_reward || usdToDiamonds(Number(row.pay_per_task || 0))),
        approvalType: row.approval_type || "manual",
        status: row.status,
        createdAt: row.created_at,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load task" });
  }
});

// ============================================================================
// 10. SUPPORT TICKETS (FULL-PAGE /support -> partner@paygigs.online)
// ============================================================================
router.post("/support/contact", async (req, res) => {
  try {
    const userId = extractUserIdFromReq(req) ?? null;
    const b = req.body || {};
    const name = String(b.name || "").trim().slice(0, 120);
    const email = String(b.email || "").trim().toLowerCase().slice(0, 180);
    const subject = String(b.subject || "").trim().slice(0, 200);
    const category = String(b.category || "general").trim().slice(0, 60);
    const message = String(b.message || "").trim().slice(0, 4000);

    if (!name || !email || !subject || !message) {
      res.status(400).json({ error: "Name, email, subject, and message are required." });
      return;
    }

    const inserted = await pool.query(
      `INSERT INTO support_tickets (user_id, name, email, subject, category, message, status)
       VALUES ($1,$2,$3,$4,$5,$6,'open')
       RETURNING id, status, created_at AS "createdAt"`,
      [userId, name, email, subject, category, message]
    );
    res.status(201).json({
      success: true,
      ticket: inserted.rows[0],
      message: "Your message has been sent to PayGigs Support (partner@paygigs.online).",
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to send support ticket" });
  }
});

// Admin overview for PayGigs entities
router.get("/admin/paygigs/overview", requireAdmin, async (_req, res) => {
  try {
    const [freelancers, jobs, contracts, tickets, withdrawals, reviews] = await Promise.all([
      pool.query(
        `SELECT fp.id, fp.user_id AS "userId", fp.slug, fp.display_name AS name, fp.title, fp.category, fp.country,
                fp.hourly_rate AS "hourlyRate", fp.currency, fp.is_active AS "isActive", fp.created_at AS "createdAt",
                u.email
         FROM freelancer_profiles fp JOIN users u ON u.id = fp.user_id ORDER BY fp.created_at DESC LIMIT 100`
      ),
      pool.query(
        `SELECT j.id, j.title, j.category, j.budget, j.currency, j.status, j.created_at AS "createdAt", u.email AS "clientEmail"
         FROM freelance_jobs j JOIN users u ON u.id = j.client_id ORDER BY j.created_at DESC LIMIT 100`
      ),
      pool.query(
        `SELECT c.id, c.title, c.budget, c.currency, c.status, c.created_at AS "createdAt",
                cu.email AS "clientEmail", fu.email AS "freelancerEmail"
         FROM freelance_contracts c
         JOIN users cu ON cu.id = c.client_id
         JOIN users fu ON fu.id = c.freelancer_user_id
         ORDER BY c.created_at DESC LIMIT 100`
      ),
      pool.query(`SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 100`),
      pool.query(
        `SELECT dt.*, u.email FROM diamond_transactions dt JOIN users u ON u.id = dt.user_id
         WHERE dt.type = 'withdrawal' ORDER BY dt.created_at DESC LIMIT 100`
      ),
      pool.query(
        `SELECT r.*, ur.email AS "reviewerEmail", ue.email AS "revieweeEmail"
         FROM reviews r
         JOIN users ur ON ur.id = r.reviewer_id
         JOIN users ue ON ue.id = r.reviewee_id
         ORDER BY r.created_at DESC LIMIT 100`
      ),
    ]);
    res.json({
      freelancers: freelancers.rows,
      jobs: jobs.rows,
      contracts: contracts.rows,
      tickets: tickets.rows,
      withdrawals: withdrawals.rows,
      reviews: reviews.rows,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load admin overview" });
  }
});

router.post("/admin/diamond-withdrawals/:id/status", requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const nextStatus = String(req.body?.status || "").trim();
    const note = String(req.body?.note || "").trim().slice(0, 400);
    if (!["approved", "paid", "rejected"].includes(nextStatus)) {
      res.status(400).json({ error: "Invalid status" });
      return;
    }

    await client.query("BEGIN");
    const txRes = await client.query(`SELECT * FROM diamond_transactions WHERE id = $1 FOR UPDATE`, [id]);
    const tx = txRes.rows[0];
    if (!tx) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Withdrawal not found" });
      return;
    }
    if (tx.status === "rejected" || tx.status === "paid") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Withdrawal is already finalized." });
      return;
    }

    if (nextStatus === "rejected") {
      await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [Number(tx.usd_value || 0), tx.user_id]);
    }
    await client.query(
      `UPDATE diamond_transactions SET status = $1, notes = COALESCE(NULLIF($2, ''), notes) WHERE id = $3`,
      [nextStatus, note, id]
    );
    await client.query("COMMIT");
    if (nextStatus === "paid") {
      pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [tx.user_id])
        .then((uRes) => {
          const email = uRes.rows[0]?.email;
          if (!email) return;
          return import("../lib/email").then(({ sendWithdrawalPaidEmail }) =>
            sendWithdrawalPaidEmail(email, Number(tx.usd_value || 0), tx.reference || String(id)),
          );
        })
        .catch(() => {});
    }
    res.json({ success: true });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(500).json({ error: err?.message || "Failed to update withdrawal status" });
  } finally {
    client.release();
  }
});

router.put("/admin/support/tickets/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status || "open").trim();
    const adminReply = String(req.body?.adminReply || "").trim().slice(0, 2000);
    await pool.query(
      `UPDATE support_tickets SET status = $1, admin_reply = $2, updated_at = now() WHERE id = $3`,
      [status, adminReply || null, id]
    );
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to update ticket" });
  }
});

router.delete("/admin/reviews/:id", requireAdmin, async (req, res) => {
  try {
    await pool.query(`DELETE FROM reviews WHERE id = $1`, [Number(req.params.id)]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to delete review" });
  }
});

export default router;
