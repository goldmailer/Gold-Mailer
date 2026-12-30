import { Router, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import {
  requireAdmin,
  requireAuth,
  requireHirer,
  extractUserIdFromReq,
} from "../lib/auth-middleware";
import {
  DEFAULT_MARKETPLACE_SETTINGS,
  MARKETPLACE_SEED_CATEGORIES,
  MARKETPLACE_SEED_EXAMS,
  MARKETPLACE_SEED_PLANS,
  slugifyMarketplace,
} from "../lib/marketplace-seed";

const router = Router();

export interface MarketplaceSettings {
  clientFeePct: number;
  freelancerFeePct: number;
  contestFeePct: number;
  withdrawalFeePct: number;
  featuredProjectFee: number;
  urgentProjectFee: number;
  privateProjectFee: number;
  sealedProjectFee: number;
  ndaProjectFee: number;
  featuredBidFee: number;
  sealedBidFee: number;
  sponsoredBidFee: number;
  escrowHoldDays: number;
  minWithdrawalAmount: number;
  bannedWords: string[];
  blockContactInfoInChat: boolean;
}

const safeUrl = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/uploads/") || trimmed.startsWith("/assets/")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return null;
};

const parseIdArray = (raw: unknown): number[] => {
  let arr: unknown[] = [];
  if (Array.isArray(raw)) arr = raw;
  else if (typeof raw === "string" && raw.trim()) {
    try {
      const p = JSON.parse(raw);
      if (Array.isArray(p)) arr = p;
    } catch {
      arr = raw.split(",").map((x) => x.trim());
    }
  }
  const seen = new Set<number>();
  const out: number[] = [];
  for (const x of arr) {
    const n = Number(x);
    if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
};

const parseJsonArr = <T = any>(raw: unknown): T[] => {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === "string" && raw.trim()) {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p : [];
    } catch {}
  }
  return [];
};

const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

const genInvoiceNo = (prefix = "PG"): string =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`;

let schemaReadyPromise: Promise<void> | null = null;

export async function ensureFreelanceMarketplaceSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    await pool.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "company_bio" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "company_website" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "client_verified" boolean NOT NULL DEFAULT false;

      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "headline" text;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "category_id" integer;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "skill_ids" jsonb NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "certifications" jsonb NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "is_online" boolean NOT NULL DEFAULT false;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "last_seen_at" timestamptz;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "pending_balance" numeric(15,2) NOT NULL DEFAULT 0;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "completion_rate" numeric(5,2) NOT NULL DEFAULT 100;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "on_time_rate" numeric(5,2) NOT NULL DEFAULT 100;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "repeat_hire_rate" numeric(5,2) NOT NULL DEFAULT 0;
      ALTER TABLE "freelancer_profiles" ADD COLUMN IF NOT EXISTS "level_badge" text NOT NULL DEFAULT 'Rising Talent';

      CREATE TABLE IF NOT EXISTS "mp_categories" (
        "id" serial PRIMARY KEY,
        "name" text NOT NULL UNIQUE,
        "slug" text NOT NULL UNIQUE,
        "description" text NOT NULL DEFAULT '',
        "icon" text NOT NULL DEFAULT 'Briefcase',
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_skills" (
        "id" serial PRIMARY KEY,
        "category_id" integer NOT NULL REFERENCES "mp_categories"("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "slug" text NOT NULL UNIQUE,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_mp_skills_category" ON "mp_skills" ("category_id");
      CREATE INDEX IF NOT EXISTS "IDX_mp_skills_name_lower" ON "mp_skills" (LOWER("name"));

      CREATE TABLE IF NOT EXISTS "mp_membership_plans" (
        "id" serial PRIMARY KEY,
        "slug" text NOT NULL UNIQUE,
        "name" text NOT NULL,
        "monthly_price" numeric(15,2) NOT NULL DEFAULT 0,
        "bid_limit" integer NOT NULL DEFAULT 8,
        "max_skills" integer NOT NULL DEFAULT 10,
        "featured_bids" integer NOT NULL DEFAULT 0,
        "sealed_bids" integer NOT NULL DEFAULT 0,
        "fee_pct_override" numeric(5,2),
        "profile_boost" boolean NOT NULL DEFAULT false,
        "description" text NOT NULL DEFAULT '',
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_user_memberships" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
        "plan_slug" text NOT NULL DEFAULT 'free',
        "bids_used" integer NOT NULL DEFAULT 0,
        "featured_bids_used" integer NOT NULL DEFAULT 0,
        "sealed_bids_used" integer NOT NULL DEFAULT 0,
        "bids_reset_at" timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
        "started_at" timestamptz NOT NULL DEFAULT now(),
        "expires_at" timestamptz
      );

      CREATE TABLE IF NOT EXISTS "mp_settings" (
        "key" text PRIMARY KEY,
        "value_json" jsonb NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_projects" (
        "id" serial PRIMARY KEY,
        "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "description" text NOT NULL,
        "category_id" integer REFERENCES "mp_categories"("id") ON DELETE SET NULL,
        "skill_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "budget_type" text NOT NULL DEFAULT 'fixed',
        "budget_min" numeric(15,2) NOT NULL DEFAULT 0,
        "budget_max" numeric(15,2) NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'USD',
        "deadline" text,
        "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "project_type" text NOT NULL DEFAULT 'standard',
        "country" text,
        "is_featured" boolean NOT NULL DEFAULT false,
        "is_urgent" boolean NOT NULL DEFAULT false,
        "is_private" boolean NOT NULL DEFAULT false,
        "is_sealed" boolean NOT NULL DEFAULT false,
        "has_nda" boolean NOT NULL DEFAULT false,
        "total_upgrade_fee" numeric(15,2) NOT NULL DEFAULT 0,
        "fee_breakdown" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "status" text NOT NULL DEFAULT 'open',
        "awarded_bid_id" integer,
        "awarded_freelancer_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_mp_projects_status" ON "mp_projects" ("status");
      CREATE INDEX IF NOT EXISTS "IDX_mp_projects_client" ON "mp_projects" ("client_id");

      CREATE TABLE IF NOT EXISTS "mp_bids" (
        "id" serial PRIMARY KEY,
        "project_id" integer NOT NULL REFERENCES "mp_projects"("id") ON DELETE CASCADE,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "amount" numeric(15,2) NOT NULL,
        "delivery_days" integer NOT NULL DEFAULT 7,
        "proposal" text NOT NULL,
        "suggested_milestones" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "is_featured" boolean NOT NULL DEFAULT false,
        "is_sealed" boolean NOT NULL DEFAULT false,
        "is_sponsored" boolean NOT NULL DEFAULT false,
        "upgrade_fee_paid" numeric(15,2) NOT NULL DEFAULT 0,
        "status" text NOT NULL DEFAULT 'pending',
        "is_shortlisted" boolean NOT NULL DEFAULT false,
        "is_hidden" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE("project_id", "freelancer_id")
      );
      CREATE INDEX IF NOT EXISTS "IDX_mp_bids_project" ON "mp_bids" ("project_id");
      CREATE INDEX IF NOT EXISTS "IDX_mp_bids_freelancer" ON "mp_bids" ("freelancer_id");

      CREATE TABLE IF NOT EXISTS "mp_contests" (
        "id" serial PRIMARY KEY,
        "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "brief" text NOT NULL,
        "category_id" integer REFERENCES "mp_categories"("id") ON DELETE SET NULL,
        "skill_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "prize_amount" numeric(15,2) NOT NULL,
        "currency" text NOT NULL DEFAULT 'USD',
        "deadline" text,
        "fee_paid" numeric(15,2) NOT NULL DEFAULT 0,
        "status" text NOT NULL DEFAULT 'open',
        "winner_entry_id" integer,
        "winner_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_contest_entries" (
        "id" serial PRIMARY KEY,
        "contest_id" integer NOT NULL REFERENCES "mp_contests"("id") ON DELETE CASCADE,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "attachment_url" text,
        "rating" integer NOT NULL DEFAULT 0,
        "status" text NOT NULL DEFAULT 'submitted',
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_services" (
        "id" serial PRIMARY KEY,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "description" text NOT NULL,
        "category_id" integer REFERENCES "mp_categories"("id") ON DELETE SET NULL,
        "skill_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "price" numeric(15,2) NOT NULL,
        "currency" text NOT NULL DEFAULT 'USD',
        "delivery_days" integer NOT NULL DEFAULT 3,
        "revisions" integer NOT NULL DEFAULT 2,
        "image_url" text,
        "is_active" boolean NOT NULL DEFAULT true,
        "orders_count" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_service_orders" (
        "id" serial PRIMARY KEY,
        "service_id" integer NOT NULL REFERENCES "mp_services"("id") ON DELETE CASCADE,
        "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "requirements" text NOT NULL DEFAULT '',
        "price" numeric(15,2) NOT NULL,
        "client_fee" numeric(15,2) NOT NULL DEFAULT 0,
        "freelancer_fee" numeric(15,2) NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'USD',
        "status" text NOT NULL DEFAULT 'in_progress',
        "delivery_note" text,
        "delivery_files" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_workspaces" (
        "id" serial PRIMARY KEY,
        "project_id" integer UNIQUE REFERENCES "mp_projects"("id") ON DELETE SET NULL,
        "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "budget_type" text NOT NULL DEFAULT 'fixed',
        "agreed_amount" numeric(15,2) NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'USD',
        "deadline" text,
        "status" text NOT NULL DEFAULT 'active',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "completed_at" timestamptz
      );

      CREATE TABLE IF NOT EXISTS "mp_milestones" (
        "id" serial PRIMARY KEY,
        "workspace_id" integer NOT NULL REFERENCES "mp_workspaces"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "amount" numeric(15,2) NOT NULL,
        "client_fee" numeric(15,2) NOT NULL DEFAULT 0,
        "freelancer_fee" numeric(15,2) NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'USD',
        "due_date" text,
        "status" text NOT NULL DEFAULT 'pending',
        "deliverable_note" text,
        "deliverable_files" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "revision_note" text,
        "funded_at" timestamptz,
        "delivered_at" timestamptz,
        "released_at" timestamptz,
        "refunded_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_workspace_messages" (
        "id" serial PRIMARY KEY,
        "workspace_id" integer NOT NULL REFERENCES "mp_workspaces"("id") ON DELETE CASCADE,
        "sender_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "body" text NOT NULL,
        "attachment_url" text,
        "voice_note_url" text,
        "is_flagged" boolean NOT NULL DEFAULT false,
        "flag_reason" text,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_time_entries" (
        "id" serial PRIMARY KEY,
        "workspace_id" integer NOT NULL REFERENCES "mp_workspaces"("id") ON DELETE CASCADE,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "description" text NOT NULL,
        "minutes" integer NOT NULL,
        "hourly_rate" numeric(15,2) NOT NULL DEFAULT 0,
        "amount" numeric(15,2) NOT NULL DEFAULT 0,
        "status" text NOT NULL DEFAULT 'logged',
        "logged_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_activity_log" (
        "id" serial PRIMARY KEY,
        "workspace_id" integer NOT NULL REFERENCES "mp_workspaces"("id") ON DELETE CASCADE,
        "actor_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "event_type" text NOT NULL,
        "summary" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_disputes" (
        "id" serial PRIMARY KEY,
        "workspace_id" integer NOT NULL REFERENCES "mp_workspaces"("id") ON DELETE CASCADE,
        "milestone_id" integer REFERENCES "mp_milestones"("id") ON DELETE SET NULL,
        "opened_by" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "against_user" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "reason" text NOT NULL,
        "evidence" text,
        "status" text NOT NULL DEFAULT 'open',
        "admin_resolution" text,
        "resolution_note" text,
        "resolved_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "resolved_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_reviews" (
        "id" serial PRIMARY KEY,
        "workspace_id" integer NOT NULL REFERENCES "mp_workspaces"("id") ON DELETE CASCADE,
        "reviewer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "reviewee_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "role" text NOT NULL,
        "rating" integer NOT NULL,
        "communication_rating" integer NOT NULL DEFAULT 5,
        "quality_rating" integer NOT NULL DEFAULT 5,
        "timeliness_rating" integer NOT NULL DEFAULT 5,
        "comment" text NOT NULL DEFAULT '',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE("workspace_id", "reviewer_id")
      );

      CREATE TABLE IF NOT EXISTS "mp_invitations" (
        "id" serial PRIMARY KEY,
        "project_id" integer NOT NULL REFERENCES "mp_projects"("id") ON DELETE CASCADE,
        "client_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "freelancer_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "message" text NOT NULL DEFAULT '',
        "status" text NOT NULL DEFAULT 'pending',
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_favorites" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "target_type" text NOT NULL,
        "target_id" integer NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE("user_id", "target_type", "target_id")
      );

      CREATE TABLE IF NOT EXISTS "mp_saved_searches" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "search_type" text NOT NULL DEFAULT 'projects',
        "query_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "alert_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_verifications" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "evidence_url" text,
        "note" text,
        "reviewed_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "reviewed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_skill_exams" (
        "id" serial PRIMARY KEY,
        "skill_id" integer REFERENCES "mp_skills"("id") ON DELETE SET NULL,
        "title" text NOT NULL UNIQUE,
        "category_name" text NOT NULL DEFAULT 'General',
        "duration_minutes" integer NOT NULL DEFAULT 10,
        "pass_score" integer NOT NULL DEFAULT 70,
        "questions_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_exam_attempts" (
        "id" serial PRIMARY KEY,
        "exam_id" integer NOT NULL REFERENCES "mp_skill_exams"("id") ON DELETE CASCADE,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "score" integer NOT NULL,
        "passed" boolean NOT NULL DEFAULT false,
        "answers_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "completed_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_invoices" (
        "id" serial PRIMARY KEY,
        "invoice_number" text NOT NULL UNIQUE,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "counterparty_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "workspace_id" integer REFERENCES "mp_workspaces"("id") ON DELETE SET NULL,
        "description" text NOT NULL,
        "subtotal" numeric(15,2) NOT NULL DEFAULT 0,
        "fee" numeric(15,2) NOT NULL DEFAULT 0,
        "total" numeric(15,2) NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'USD',
        "type" text NOT NULL,
        "status" text NOT NULL DEFAULT 'paid',
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_withdrawals" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "amount" numeric(15,2) NOT NULL,
        "fee" numeric(15,2) NOT NULL DEFAULT 0,
        "net_amount" numeric(15,2) NOT NULL,
        "currency" text NOT NULL DEFAULT 'USD',
        "method" text NOT NULL DEFAULT 'bank_transfer',
        "destination" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "admin_note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "processed_at" timestamptz
      );

      CREATE TABLE IF NOT EXISTS "mp_wallet_ledger" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "direction" text NOT NULL,
        "amount" numeric(15,2) NOT NULL,
        "fee" numeric(15,2) NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'USD',
        "source_type" text NOT NULL,
        "source_id" integer,
        "description" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_reports" (
        "id" serial PRIMARY KEY,
        "reporter_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "target_type" text NOT NULL,
        "target_id" integer NOT NULL,
        "reason" text NOT NULL,
        "status" text NOT NULL DEFAULT 'open',
        "admin_note" text,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mp_notifications" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "body" text NOT NULL,
        "link" text,
        "is_read" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    // Seed categories & 400+ skills idempotently
    for (const cat of MARKETPLACE_SEED_CATEGORIES) {
      const catRes = await pool.query(
        `INSERT INTO mp_categories (name, slug, description, icon, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slug) DO UPDATE SET description = EXCLUDED.description
         RETURNING id`,
        [cat.name, cat.slug, cat.description, cat.icon, cat.sortOrder]
      );
      const categoryId = Number(catRes.rows[0].id);
      for (const skillName of cat.skills) {
        const sSlug = slugifyMarketplace(skillName);
        await pool.query(
          `INSERT INTO mp_skills (category_id, name, slug)
           VALUES ($1, $2, $3)
           ON CONFLICT (slug) DO NOTHING`,
          [categoryId, skillName, sSlug]
        );
      }
    }

    // Seed membership plans idempotently
    for (const plan of MARKETPLACE_SEED_PLANS) {
      await pool.query(
        `INSERT INTO mp_membership_plans
           (slug, name, monthly_price, bid_limit, max_skills, featured_bids, sealed_bids, fee_pct_override, profile_boost, description, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (slug) DO NOTHING`,
        [
          plan.slug,
          plan.name,
          plan.monthlyPrice,
          plan.bidLimit,
          plan.maxSkills,
          plan.featuredBids,
          plan.sealedBids,
          plan.feePctOverride,
          plan.profileBoost,
          plan.description,
          plan.sortOrder,
        ]
      );
    }

    // Seed default marketplace settings
    await pool.query(
      `INSERT INTO mp_settings (key, value_json)
       VALUES ('config', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(DEFAULT_MARKETPLACE_SETTINGS)]
    );

    // Seed skills exams
    for (const exam of MARKETPLACE_SEED_EXAMS) {
      const sk = await pool.query(`SELECT id FROM mp_skills WHERE slug = $1 LIMIT 1`, [exam.skillSlug]);
      const skillId = sk.rows[0]?.id ?? null;
      await pool.query(
        `INSERT INTO mp_skill_exams (skill_id, title, category_name, duration_minutes, pass_score, questions_json)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb)
         ON CONFLICT (title) DO NOTHING`,
        [skillId, exam.title, exam.categoryName, exam.durationMinutes, exam.passScore, JSON.stringify(exam.questions)]
      );
    }
  })().catch((err) => {
    schemaReadyPromise = null;
    console.error("[FreelanceMarketplace schema error]:", err?.message || err);
  });
  return schemaReadyPromise;
}

async function getSettings(): Promise<MarketplaceSettings> {
  await ensureFreelanceMarketplaceSchema();
  const res = await pool.query(`SELECT value_json FROM mp_settings WHERE key = 'config' LIMIT 1`);
  const stored = (res.rows[0]?.value_json || {}) as Partial<MarketplaceSettings>;
  return { ...DEFAULT_MARKETPLACE_SETTINGS, ...stored };
}

async function getUserPlan(userId: number) {
  await ensureFreelanceMarketplaceSchema();
  let res = await pool.query(
    `SELECT m.*, p.name AS plan_name, p.monthly_price, p.bid_limit, p.max_skills,
            p.featured_bids, p.sealed_bids, p.fee_pct_override, p.profile_boost, p.description AS plan_description
     FROM mp_user_memberships m
     JOIN mp_membership_plans p ON p.slug = m.plan_slug
     WHERE m.user_id = $1 LIMIT 1`,
    [userId]
  );
  if (!res.rows[0]) {
    await pool.query(
      `INSERT INTO mp_user_memberships (user_id, plan_slug) VALUES ($1, 'free') ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    res = await pool.query(
      `SELECT m.*, p.name AS plan_name, p.monthly_price, p.bid_limit, p.max_skills,
              p.featured_bids, p.sealed_bids, p.fee_pct_override, p.profile_boost, p.description AS plan_description
       FROM mp_user_memberships m
       JOIN mp_membership_plans p ON p.slug = m.plan_slug
       WHERE m.user_id = $1 LIMIT 1`,
      [userId]
    );
  }
  const row = res.rows[0];
  if (row && row.bids_reset_at && new Date(row.bids_reset_at).getTime() <= Date.now()) {
    await pool.query(
      `UPDATE mp_user_memberships
       SET bids_used = 0, featured_bids_used = 0, sealed_bids_used = 0, bids_reset_at = now() + interval '30 days'
       WHERE user_id = $1`,
      [userId]
    );
    row.bids_used = 0;
    row.featured_bids_used = 0;
    row.sealed_bids_used = 0;
  }
  return row;
}

async function resolveSkillMap(skillIdsList: number[]): Promise<Map<number, { id: number; name: string; categoryId: number; categoryName: string }>> {
  const unique = Array.from(new Set(skillIdsList.filter((n) => Number.isInteger(n) && n > 0)));
  const map = new Map<number, { id: number; name: string; categoryId: number; categoryName: string }>();
  if (unique.length === 0) return map;
  const res = await pool.query(
    `SELECT s.id, s.name, s.category_id, c.name AS category_name
     FROM mp_skills s
     JOIN mp_categories c ON c.id = s.category_id
     WHERE s.id = ANY($1::int[])`,
    [unique]
  );
  for (const r of res.rows) {
    map.set(Number(r.id), {
      id: Number(r.id),
      name: r.name,
      categoryId: Number(r.category_id),
      categoryName: r.category_name,
    });
  }
  return map;
}

async function notify(userId: number, title: string, body: string, link?: string) {
  await pool.query(
    `INSERT INTO mp_notifications (user_id, title, body, link) VALUES ($1, $2, $3, $4)`,
    [userId, title, body, link || null]
  ).catch(() => {});
}

async function logActivity(workspaceId: number, actorId: number | null, eventType: string, summary: string) {
  await pool.query(
    `INSERT INTO mp_activity_log (workspace_id, actor_id, event_type, summary) VALUES ($1, $2, $3, $4)`,
    [workspaceId, actorId, eventType, summary]
  ).catch(() => {});
}

function checkChatModeration(text: string, settings: MarketplaceSettings): { flagged: boolean; reason: string | null } {
  const lower = text.toLowerCase();
  for (const w of settings.bannedWords || []) {
    const clean = String(w || "").trim().toLowerCase();
    if (clean && lower.includes(clean)) {
      return { flagged: true, reason: `Message contains restricted keyword: "${clean}".` };
    }
  }
  if (settings.blockContactInfoInChat) {
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) {
      return { flagged: true, reason: "Sharing email addresses is not permitted inside workspace chat for your protection." };
    }
    if (/(?:\+?\d[\d\s\-().]{7,}\d)/.test(text.replace(/\s+/g, " "))) {
      return { flagged: true, reason: "Sharing phone numbers is not permitted inside workspace chat for your protection." };
    }
    if (/\b(?:whatsapp|telegram|t\.me\/|wa\.me\/|skype|discord\.gg)\b/i.test(text)) {
      return { flagged: true, reason: "Moving conversations off-platform is not permitted for your protection." };
    }
  }
  return { flagged: false, reason: null };
}

async function refreshFreelancerStats(userId: number) {
  try {
    const ws = await pool.query(
      `SELECT status FROM mp_workspaces WHERE freelancer_id = $1`,
      [userId]
    );
    const total = ws.rows.length;
    const completed = ws.rows.filter((r: any) => r.status === "completed").length;
    const cancelled = ws.rows.filter((r: any) => r.status === "cancelled").length;
    const completionRate = completed + cancelled > 0 ? round2((completed / (completed + cancelled)) * 100) : 100;

    const repeat = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM (
         SELECT client_id FROM mp_workspaces WHERE freelancer_id = $1 AND status = 'completed'
         GROUP BY client_id HAVING COUNT(*) >= 2
       ) t`,
      [userId]
    );
    const uniqueClients = await pool.query(
      `SELECT COUNT(DISTINCT client_id)::int AS cnt FROM mp_workspaces WHERE freelancer_id = $1 AND status = 'completed'`,
      [userId]
    );
    const uniq = Number(uniqueClients.rows[0]?.cnt || 0);
    const repeatRate = uniq > 0 ? round2((Number(repeat.rows[0]?.cnt || 0) / uniq) * 100) : 0;

    const levelBadge =
      completed >= 20 ? "Top Rated Pro" : completed >= 8 ? "Verified Expert" : completed >= 2 ? "Active Freelancer" : "Rising Talent";

    await pool.query(
      `UPDATE freelancer_profiles
       SET completion_rate = $1, repeat_hire_rate = $2, level_badge = $3, updated_at = now()
       WHERE user_id = $4`,
      [completionRate, repeatRate, levelBadge, userId]
    );
    void total;
  } catch {}
}

// Charge client wallet (prefers advertising_wallet, falls back to balance only if needed inside transaction)
async function chargeClientWallet(client: any, userId: number, totalAmount: number, currency: string, sourceType: string, sourceId: number, desc: string) {
  const uRes = await client.query(
    `SELECT advertising_wallet, balance FROM users WHERE id = $1 FOR UPDATE`,
    [userId]
  );
  if (!uRes.rows[0]) throw new Error("Account not found.");
  const advBal = round2(Number(uRes.rows[0].advertising_wallet || 0));
  if (advBal < totalAmount) {
    throw new Error(`Insufficient Hiring Wallet balance. Needed ${totalAmount.toFixed(2)} ${currency}, available ${advBal.toFixed(2)}. Please deposit funds first.`);
  }
  await client.query(
    `UPDATE users SET advertising_wallet = ROUND((advertising_wallet - $1)::numeric, 2) WHERE id = $2`,
    [totalAmount, userId]
  );
  await client.query(
    `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
     VALUES ($1, 'debit', $2, 0, $3, $4, $5, $6)`,
    [userId, totalAmount, currency, sourceType, sourceId, desc]
  );
}

// =========================================================================
// PUBLIC: Categories, Skills, Fees, Membership Plans
// =========================================================================

router.get("/mp/categories", async (_req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const r = await pool.query(
    `SELECT c.id, c.name, c.slug, c.description, c.icon, c.sort_order, c.is_active,
            (SELECT COUNT(*)::int FROM mp_skills s WHERE s.category_id = c.id AND s.is_active = true) AS skill_count
     FROM mp_categories c
     WHERE c.is_active = true
     ORDER BY c.sort_order ASC, c.name ASC`
  );
  res.json({ categories: r.rows });
});

router.get("/mp/skills/all", async (_req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const r = await pool.query(
    `SELECT s.id, s.name, s.slug, s.category_id AS "categoryId", c.name AS "categoryName"
     FROM mp_skills s
     JOIN mp_categories c ON c.id = s.category_id
     WHERE s.is_active = true AND c.is_active = true
     ORDER BY s.name ASC`
  );
  res.json({ skills: r.rows });
});

router.get("/mp/skills", async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const q = String(req.query.q || "").trim();
  const categoryId = Number(req.query.categoryId || 0);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
  const params: any[] = [];
  const wheres: string[] = ["s.is_active = true", "c.is_active = true"];
  if (categoryId > 0) {
    params.push(categoryId);
    wheres.push(`s.category_id = $${params.length}`);
  }
  if (q) {
    params.push(`%${q.toLowerCase()}%`);
    wheres.push(`(LOWER(s.name) LIKE $${params.length} OR LOWER(c.name) LIKE $${params.length})`);
  }
  params.push(limit);
  const r = await pool.query(
    `SELECT s.id, s.name, s.slug, s.category_id AS "categoryId", c.name AS "categoryName"
     FROM mp_skills s
     JOIN mp_categories c ON c.id = s.category_id
     WHERE ${wheres.join(" AND ")}
     ORDER BY
       CASE WHEN LOWER(s.name) LIKE $${params.length + 1} THEN 0 ELSE 1 END,
       s.name ASC
     LIMIT $${params.length}`,
    [...params, `${q.toLowerCase()}%`]
  );
  res.json({ skills: r.rows });
});

router.get("/mp/fees", async (_req: Request, res: Response) => {
  const settings = await getSettings();
  res.json({ fees: settings });
});

router.get("/mp/plans", async (_req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const r = await pool.query(
    `SELECT id, slug, name, monthly_price AS "monthlyPrice", bid_limit AS "bidLimit",
            max_skills AS "maxSkills", featured_bids AS "featuredBids", sealed_bids AS "sealedBids",
            fee_pct_override AS "feePctOverride", profile_boost AS "profileBoost",
            description, sort_order AS "sortOrder"
     FROM mp_membership_plans WHERE is_active = true ORDER BY sort_order ASC`
  );
  res.json({ plans: r.rows });
});

router.get("/mp/my-plan", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const plan = await getUserPlan(userId);
  const settings = await getSettings();
  const effectiveFreelancerFeePct =
    plan.fee_pct_override !== null && plan.fee_pct_override !== undefined
      ? Number(plan.fee_pct_override)
      : settings.freelancerFeePct;
  res.json({
    plan: {
      slug: plan.plan_slug,
      name: plan.plan_name,
      monthlyPrice: Number(plan.monthly_price),
      bidLimit: Number(plan.bid_limit),
      bidsUsed: Number(plan.bids_used),
      bidsRemaining: Math.max(0, Number(plan.bid_limit) - Number(plan.bids_used)),
      maxSkills: Number(plan.max_skills),
      featuredBids: Number(plan.featured_bids),
      featuredBidsUsed: Number(plan.featured_bids_used),
      sealedBids: Number(plan.sealed_bids),
      sealedBidsUsed: Number(plan.sealed_bids_used),
      feePctOverride: plan.fee_pct_override !== null ? Number(plan.fee_pct_override) : null,
      effectiveFreelancerFeePct,
      profileBoost: Boolean(plan.profile_boost),
      bidsResetAt: plan.bids_reset_at,
      expiresAt: plan.expires_at,
    },
  });
});

router.post("/mp/plans/subscribe", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const planSlug = String(req.body?.planSlug || "").trim().toLowerCase();
  await ensureFreelanceMarketplaceSchema();
  const planRes = await pool.query(`SELECT * FROM mp_membership_plans WHERE slug = $1 AND is_active = true LIMIT 1`, [planSlug]);
  const plan = planRes.rows[0];
  if (!plan) return res.status(404).json({ error: "Membership plan not found." });
  const price = round2(Number(plan.monthly_price || 0));

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (price > 0) {
      const uRes = await client.query(`SELECT freelancer_balance, advertising_wallet FROM users WHERE id = $1 FOR UPDATE`, [userId]);
      const fb = round2(Number(uRes.rows[0]?.freelancer_balance || 0));
      const aw = round2(Number(uRes.rows[0]?.advertising_wallet || 0));
      if (fb >= price) {
        await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance - $1)::numeric, 2) WHERE id = $2`, [price, userId]);
      } else if (aw >= price) {
        await client.query(`UPDATE users SET advertising_wallet = ROUND((advertising_wallet - $1)::numeric, 2) WHERE id = $2`, [price, userId]);
      } else {
        throw new Error(`Insufficient balance. Need $${price.toFixed(2)} in your Freelancer Earnings or Hiring Wallet.`);
      }
      await client.query(
        `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, description)
         VALUES ($1, 'debit', $2, 0, 'USD', 'membership', $3)`,
        [userId, price, `${plan.name} Membership Plan (30 days)`]
      );
      await client.query(
        `INSERT INTO mp_invoices (invoice_number, user_id, description, subtotal, fee, total, currency, type, status)
         VALUES ($1, $2, $3, $4, 0, $4, 'USD', 'membership', 'paid')`,
        [genInvoiceNo("MEM"), userId, `${plan.name} Membership Subscription`, price]
      );
    }
    await client.query(
      `INSERT INTO mp_user_memberships (user_id, plan_slug, bids_used, featured_bids_used, sealed_bids_used, bids_reset_at, started_at, expires_at)
       VALUES ($1, $2, 0, 0, 0, now() + interval '30 days', now(), CASE WHEN $3 > 0 THEN now() + interval '30 days' ELSE NULL END)
       ON CONFLICT (user_id) DO UPDATE SET
         plan_slug = EXCLUDED.plan_slug,
         bids_used = 0,
         featured_bids_used = 0,
         sealed_bids_used = 0,
         bids_reset_at = now() + interval '30 days',
         started_at = now(),
         expires_at = EXCLUDED.expires_at`,
      [userId, plan.slug, price]
    );
    await client.query("COMMIT");
    await notify(userId, "Membership Updated", `You are now on the ${plan.name} plan.`, "/freelancer/plans");
    res.json({ ok: true, planSlug: plan.slug });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not update membership plan." });
  } finally {
    client.release();
  }
});

// =========================================================================
// PROJECTS & BIDDING
// =========================================================================

router.get("/mp/projects", async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const q = String(req.query.q || "").trim().toLowerCase();
  const categoryId = Number(req.query.categoryId || 0);
  const skillIds = parseIdArray(req.query.skillIds);
  const budgetType = String(req.query.budgetType || "").trim();
  const minBudget = Number(req.query.minBudget || 0);
  const maxBudget = Number(req.query.maxBudget || 0);
  const country = String(req.query.country || "").trim().toUpperCase();
  const status = String(req.query.status || "open").trim();

  const params: any[] = [];
  const wheres: string[] = [];
  if (status && status !== "all") {
    params.push(status);
    wheres.push(`p.status = $${params.length}`);
  }
  const viewerId = extractUserIdFromReq(req);
  if (viewerId) {
    params.push(viewerId);
    wheres.push(`(p.is_private = false OR p.client_id = $${params.length} OR EXISTS(SELECT 1 FROM mp_invitations inv WHERE inv.project_id = p.id AND inv.freelancer_id = $${params.length}))`);
  } else {
    wheres.push(`p.is_private = false`);
  }
  if (q) {
    params.push(`%${q}%`);
    wheres.push(`(LOWER(p.title) LIKE $${params.length} OR LOWER(p.description) LIKE $${params.length})`);
  }
  if (categoryId > 0) {
    params.push(categoryId);
    wheres.push(`p.category_id = $${params.length}`);
  }
  if (budgetType === "fixed" || budgetType === "hourly") {
    params.push(budgetType);
    wheres.push(`p.budget_type = $${params.length}`);
  }
  if (minBudget > 0) {
    params.push(minBudget);
    wheres.push(`p.budget_max >= $${params.length}`);
  }
  if (maxBudget > 0) {
    params.push(maxBudget);
    wheres.push(`p.budget_min <= $${params.length}`);
  }
  if (country) {
    params.push(country);
    wheres.push(`UPPER(COALESCE(p.country, '')) = $${params.length}`);
  }
  if (skillIds.length > 0) {
    params.push(JSON.stringify(skillIds));
    wheres.push(`EXISTS (SELECT 1 FROM jsonb_array_elements($${params.length}::jsonb) elem WHERE p.skill_ids @> jsonb_build_array(elem))`);
  }

  const sql = `
    SELECT p.*, c.name AS category_name,
           u.first_name, u.last_name, u.company_name, u.country AS client_country, u.client_verified,
           (SELECT COUNT(*)::int FROM mp_bids b WHERE b.project_id = p.id AND b.is_hidden = false) AS bids_count
    FROM mp_projects p
    LEFT JOIN mp_categories c ON c.id = p.category_id
    JOIN users u ON u.id = p.client_id
    ${wheres.length ? `WHERE ${wheres.join(" AND ")}` : ""}
    ORDER BY p.is_featured DESC, p.is_urgent DESC, p.created_at DESC
    LIMIT 100
  `;
  const r = await pool.query(sql, params);
  const allSkillIds = r.rows.flatMap((row: any) => parseIdArray(row.skill_ids));
  const skillMap = await resolveSkillMap(allSkillIds);

  const projects = r.rows.map((row: any) => {
    const sIds = parseIdArray(row.skill_ids);
    return {
      id: row.id,
      clientId: row.client_id,
      clientName: row.company_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || "Client",
      clientCountry: row.client_country || row.country || "",
      clientVerified: Boolean(row.client_verified),
      title: row.title,
      description: row.description,
      categoryId: row.category_id,
      categoryName: row.category_name || "General",
      skillIds: sIds,
      skills: sIds.map((id) => skillMap.get(id)).filter(Boolean),
      budgetType: row.budget_type,
      budgetMin: Number(row.budget_min),
      budgetMax: Number(row.budget_max),
      currency: row.currency,
      deadline: row.deadline,
      projectType: row.project_type,
      isFeatured: Boolean(row.is_featured),
      isUrgent: Boolean(row.is_urgent),
      isPrivate: Boolean(row.is_private),
      isSealed: Boolean(row.is_sealed),
      hasNda: Boolean(row.has_nda),
      status: row.status,
      bidsCount: Number(row.bids_count || 0),
      createdAt: row.created_at,
    };
  });
  res.json({ projects });
});

router.get("/mp/my-projects", requireHirer, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const r = await pool.query(
    `SELECT p.*, c.name AS category_name,
            (SELECT COUNT(*)::int FROM mp_bids b WHERE b.project_id = p.id) AS bids_count,
            (SELECT w.id FROM mp_workspaces w WHERE w.project_id = p.id LIMIT 1) AS workspace_id
     FROM mp_projects p
     LEFT JOIN mp_categories c ON c.id = p.category_id
     WHERE p.client_id = $1
     ORDER BY p.created_at DESC`,
    [userId]
  );
  const allSkillIds = r.rows.flatMap((row: any) => parseIdArray(row.skill_ids));
  const skillMap = await resolveSkillMap(allSkillIds);
  res.json({
    projects: r.rows.map((row: any) => {
      const sIds = parseIdArray(row.skill_ids);
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        categoryId: row.category_id,
        categoryName: row.category_name || "General",
        skillIds: sIds,
        skills: sIds.map((id) => skillMap.get(id)).filter(Boolean),
        budgetType: row.budget_type,
        budgetMin: Number(row.budget_min),
        budgetMax: Number(row.budget_max),
        currency: row.currency,
        deadline: row.deadline,
        status: row.status,
        isFeatured: Boolean(row.is_featured),
        isUrgent: Boolean(row.is_urgent),
        isPrivate: Boolean(row.is_private),
        isSealed: Boolean(row.is_sealed),
        hasNda: Boolean(row.has_nda),
        bidsCount: Number(row.bids_count || 0),
        workspaceId: row.workspace_id || null,
        totalUpgradeFee: Number(row.total_upgrade_fee || 0),
        createdAt: row.created_at,
      };
    }),
  });
});

router.get("/mp/projects/:id", async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) return res.status(400).json({ error: "Invalid project ID." });
  const r = await pool.query(
    `SELECT p.*, c.name AS category_name,
            u.first_name, u.last_name, u.company_name, u.company_bio, u.country AS client_country, u.client_verified,
            (SELECT w.id FROM mp_workspaces w WHERE w.project_id = p.id LIMIT 1) AS workspace_id
     FROM mp_projects p
     LEFT JOIN mp_categories c ON c.id = p.category_id
     JOIN users u ON u.id = p.client_id
     WHERE p.id = $1 LIMIT 1`,
    [projectId]
  );
  const row = r.rows[0];
  if (!row) return res.status(404).json({ error: "Project not found." });

  const viewerId = extractUserIdFromReq(req);
  const isOwner = viewerId && Number(viewerId) === Number(row.client_id);
  const sIds = parseIdArray(row.skill_ids);
  const skillMap = await resolveSkillMap(sIds);

  // Bids visibility (respect sealed bids / sealed projects)
  const bidsRes = await pool.query(
    `SELECT b.*, u.first_name, u.last_name,
            fp.title AS freelancer_title, fp.slug AS freelancer_slug, fp.photo_url, fp.country AS freelancer_country,
            fp.level_badge, fp.completion_rate,
            (SELECT COALESCE(AVG(rv.rating), 0) FROM mp_reviews rv WHERE rv.reviewee_id = b.freelancer_id) AS avg_rating,
            (SELECT COUNT(*)::int FROM mp_reviews rv WHERE rv.reviewee_id = b.freelancer_id) AS review_count
     FROM mp_bids b
     JOIN users u ON u.id = b.freelancer_id
     LEFT JOIN freelancer_profiles fp ON fp.user_id = b.freelancer_id
     WHERE b.project_id = $1
     ORDER BY b.is_sponsored DESC, b.is_featured DESC, b.is_shortlisted DESC, b.created_at DESC`,
    [projectId]
  );

  const bids = bidsRes.rows
    .filter((b: any) => isOwner || !b.is_hidden)
    .map((b: any) => {
      const isMine = viewerId && Number(viewerId) === Number(b.freelancer_id);
      const sealedHidden = !isOwner && !isMine && (Boolean(row.is_sealed) || Boolean(b.is_sealed));
      return {
        id: b.id,
        projectId: b.project_id,
        freelancerId: b.freelancer_id,
        freelancerName: [b.first_name, b.last_name].filter(Boolean).join(" ") || "Freelancer",
        freelancerTitle: b.freelancer_title || "Freelancer",
        freelancerSlug: b.freelancer_slug,
        photoUrl: b.photo_url,
        country: b.freelancer_country || "",
        levelBadge: b.level_badge || "Rising Talent",
        completionRate: Number(b.completion_rate || 100),
        avgRating: Number(b.avg_rating || 0),
        reviewCount: Number(b.review_count || 0),
        amount: sealedHidden ? null : Number(b.amount),
        deliveryDays: Number(b.delivery_days),
        proposal: sealedHidden ? "Sealed bid — only visible to the project client." : b.proposal,
        suggestedMilestones: sealedHidden ? [] : parseJsonArr(b.suggested_milestones),
        isFeatured: Boolean(b.is_featured),
        isSealed: Boolean(b.is_sealed),
        isSponsored: Boolean(b.is_sponsored),
        isShortlisted: Boolean(b.is_shortlisted),
        isHidden: Boolean(b.is_hidden),
        sealedHidden,
        isMine: Boolean(isMine),
        status: b.status,
        createdAt: b.created_at,
      };
    });

  let isFavorited = false;
  if (viewerId) {
    const fav = await pool.query(
      `SELECT 1 FROM mp_favorites WHERE user_id = $1 AND target_type = 'project' AND target_id = $2 LIMIT 1`,
      [viewerId, projectId]
    );
    isFavorited = Boolean(fav.rows[0]);
  }

  res.json({
    project: {
      id: row.id,
      clientId: row.client_id,
      clientName: row.company_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || "Client",
      clientCompanyBio: row.company_bio || "",
      clientCountry: row.client_country || row.country || "",
      clientVerified: Boolean(row.client_verified),
      title: row.title,
      description: row.description,
      categoryId: row.category_id,
      categoryName: row.category_name || "General",
      skillIds: sIds,
      skills: sIds.map((id) => skillMap.get(id)).filter(Boolean),
      budgetType: row.budget_type,
      budgetMin: Number(row.budget_min),
      budgetMax: Number(row.budget_max),
      currency: row.currency,
      deadline: row.deadline,
      attachments: parseJsonArr<string>(row.attachments),
      projectType: row.project_type,
      isFeatured: Boolean(row.is_featured),
      isUrgent: Boolean(row.is_urgent),
      isPrivate: Boolean(row.is_private),
      isSealed: Boolean(row.is_sealed),
      hasNda: Boolean(row.has_nda),
      status: row.status,
      awardedBidId: row.awarded_bid_id,
      awardedFreelancerId: row.awarded_freelancer_id,
      workspaceId: row.workspace_id || null,
      feeBreakdown: row.fee_breakdown || {},
      totalUpgradeFee: Number(row.total_upgrade_fee || 0),
      isOwner: Boolean(isOwner),
      isFavorited,
      createdAt: row.created_at,
    },
    bids,
  });
});

router.post("/mp/projects", requireHirer, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const settings = await getSettings();

  const title = String(req.body?.title || "").trim();
  const description = String(req.body?.description || "").trim();
  const categoryId = Number(req.body?.categoryId || 0) || null;
  const skillIds = parseIdArray(req.body?.skillIds);
  const budgetType = req.body?.budgetType === "hourly" ? "hourly" : "fixed";
  const budgetMin = round2(Number(req.body?.budgetMin || 0));
  const budgetMax = round2(Number(req.body?.budgetMax || budgetMin));
  const currency = String(req.body?.currency || "USD").trim().toUpperCase().slice(0, 8);
  const deadline = String(req.body?.deadline || "").trim() || null;
  const country = String(req.body?.country || "").trim().toUpperCase().slice(0, 4) || null;
  const projectType = String(req.body?.projectType || "standard").trim();
  const attachments = parseJsonArr<string>(req.body?.attachments).map(safeUrl).filter(Boolean) as string[];

  const isFeatured = Boolean(req.body?.isFeatured);
  const isUrgent = Boolean(req.body?.isUrgent);
  const isPrivate = Boolean(req.body?.isPrivate);
  const isSealed = Boolean(req.body?.isSealed);
  const hasNda = Boolean(req.body?.hasNda);

  if (title.length < 5) return res.status(400).json({ error: "Project title must be at least 5 characters." });
  if (description.length < 20) return res.status(400).json({ error: "Project description must be at least 20 characters." });
  if (budgetMin <= 0 || budgetMax < budgetMin) return res.status(400).json({ error: "Enter a valid budget range." });

  // Server-computed upgrade fees
  const feeBreakdown: Record<string, number> = {};
  let totalUpgradeFee = 0;
  if (isFeatured && settings.featuredProjectFee > 0) { feeBreakdown.featured = settings.featuredProjectFee; totalUpgradeFee += settings.featuredProjectFee; }
  if (isUrgent && settings.urgentProjectFee > 0) { feeBreakdown.urgent = settings.urgentProjectFee; totalUpgradeFee += settings.urgentProjectFee; }
  if (isPrivate && settings.privateProjectFee > 0) { feeBreakdown.private = settings.privateProjectFee; totalUpgradeFee += settings.privateProjectFee; }
  if (isSealed && settings.sealedProjectFee > 0) { feeBreakdown.sealed = settings.sealedProjectFee; totalUpgradeFee += settings.sealedProjectFee; }
  if (hasNda && settings.ndaProjectFee > 0) { feeBreakdown.nda = settings.ndaProjectFee; totalUpgradeFee += settings.ndaProjectFee; }
  totalUpgradeFee = round2(totalUpgradeFee);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query(
      `INSERT INTO mp_projects
         (client_id, title, description, category_id, skill_ids, budget_type, budget_min, budget_max,
          currency, deadline, attachments, project_type, country,
          is_featured, is_urgent, is_private, is_sealed, has_nda, total_upgrade_fee, fee_breakdown, status)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,'open')
       RETURNING id`,
      [
        userId, title, description, categoryId, JSON.stringify(skillIds), budgetType, budgetMin, budgetMax,
        currency, deadline, JSON.stringify(attachments), projectType, country,
        isFeatured, isUrgent, isPrivate, isSealed, hasNda, totalUpgradeFee, JSON.stringify(feeBreakdown),
      ]
    );
    const projectId = Number(ins.rows[0].id);

    if (totalUpgradeFee > 0) {
      await chargeClientWallet(client, userId, totalUpgradeFee, currency, "project_upgrade", projectId, `Project upgrades for "${title}"`);
      await client.query(
        `INSERT INTO mp_invoices (invoice_number, user_id, description, subtotal, fee, total, currency, type, status)
         VALUES ($1,$2,$3,$4,0,$4,$5,'project_upgrade','paid')`,
        [genInvoiceNo("UPG"), userId, `Project Upgrades: ${title}`, totalUpgradeFee, currency]
      );
    }

    await client.query("COMMIT");

    // Alert freelancers with matching saved searches (non-blocking)
    if (skillIds.length > 0) {
      pool.query(
        `SELECT DISTINCT user_id FROM mp_saved_searches WHERE alert_enabled = true AND search_type = 'projects' AND user_id <> $1 LIMIT 50`,
        [userId]
      ).then((r) => {
        for (const row of r.rows) {
          notify(Number(row.user_id), "New Matching Project", `${title} (${currency} ${budgetMin}-${budgetMax})`, `/projects/${projectId}`);
        }
      }).catch(() => {});
    }

    res.status(201).json({ ok: true, id: projectId, totalUpgradeFee, feeBreakdown });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not post project." });
  } finally {
    client.release();
  }
});

router.delete("/mp/projects/:id", requireHirer, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const isAdmin = Boolean((req as any).user.isAdmin);
  const projectId = Number(req.params.id);
  const p = await pool.query(`SELECT client_id, status FROM mp_projects WHERE id = $1 LIMIT 1`, [projectId]);
  if (!p.rows[0]) return res.status(404).json({ error: "Project not found." });
  if (Number(p.rows[0].client_id) !== userId && !isAdmin) return res.status(403).json({ error: "Not authorized." });
  if (p.rows[0].status === "in_progress") return res.status(400).json({ error: "Cannot delete a project currently in progress." });
  await pool.query(`UPDATE mp_projects SET status = 'cancelled', updated_at = now() WHERE id = $1`, [projectId]);
  res.json({ ok: true });
});

// Bidding
router.post("/mp/projects/:id/bid", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const projectId = Number(req.params.id);
  const settings = await getSettings();

  // Verify active freelancer profile
  const fp = await pool.query(`SELECT id FROM freelancer_profiles WHERE user_id = $1 AND is_active = true LIMIT 1`, [userId]);
  if (!fp.rows[0]) {
    return res.status(403).json({ error: "Please create your Freelancer Profile before placing a bid." });
  }

  const projRes = await pool.query(`SELECT * FROM mp_projects WHERE id = $1 LIMIT 1`, [projectId]);
  const proj = projRes.rows[0];
  if (!proj) return res.status(404).json({ error: "Project not found." });
  if (proj.status !== "open") return res.status(400).json({ error: "This project is no longer accepting bids." });
  if (Number(proj.client_id) === userId) return res.status(400).json({ error: "You cannot bid on your own project." });

  const plan = await getUserPlan(userId);
  if (Number(plan.bids_used) >= Number(plan.bid_limit)) {
    return res.status(403).json({ error: `You have reached your monthly bid limit (${plan.bid_limit} on ${plan.plan_name}). Upgrade your membership plan to place more bids.` });
  }

  const amount = round2(Number(req.body?.amount || 0));
  const deliveryDays = Math.max(1, Math.min(365, Math.round(Number(req.body?.deliveryDays || 7))));
  const proposal = String(req.body?.proposal || "").trim();
  const suggestedMilestones = parseJsonArr(req.body?.suggestedMilestones).slice(0, 10);
  const isFeatured = Boolean(req.body?.isFeatured);
  const isSealed = Boolean(req.body?.isSealed);
  const isSponsored = Boolean(req.body?.isSponsored);

  if (amount <= 0) return res.status(400).json({ error: "Bid amount must be greater than 0." });
  if (proposal.length < 15) return res.status(400).json({ error: "Proposal must be at least 15 characters." });

  // Charge bid upgrade fees only if exceeding included plan credits
  let upgradeFee = 0;
  let consumeFeaturedCredit = false;
  let consumeSealedCredit = false;
  if (isFeatured) {
    if (Number(plan.featured_bids_used) < Number(plan.featured_bids)) consumeFeaturedCredit = true;
    else upgradeFee += settings.featuredBidFee;
  }
  if (isSealed) {
    if (Number(plan.sealed_bids_used) < Number(plan.sealed_bids)) consumeSealedCredit = true;
    else upgradeFee += settings.sealedBidFee;
  }
  if (isSponsored) upgradeFee += settings.sponsoredBidFee;
  upgradeFee = round2(upgradeFee);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (upgradeFee > 0) {
      const uRes = await client.query(`SELECT freelancer_balance FROM users WHERE id = $1 FOR UPDATE`, [userId]);
      const fb = round2(Number(uRes.rows[0]?.freelancer_balance || 0));
      if (fb < upgradeFee) {
        throw new Error(`Insufficient Freelancer Earnings balance for bid upgrade ($${upgradeFee.toFixed(2)}).`);
      }
      await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance - $1)::numeric, 2) WHERE id = $2`, [upgradeFee, userId]);
      await client.query(
        `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
         VALUES ($1, 'debit', $2, 0, $3, 'bid_upgrade', $4, $5)`,
        [userId, upgradeFee, proj.currency, projectId, `Bid upgrade on "${proj.title}"`]
      );
    }

    const ins = await client.query(
      `INSERT INTO mp_bids
         (project_id, freelancer_id, amount, delivery_days, proposal, suggested_milestones,
          is_featured, is_sealed, is_sponsored, upgrade_fee_paid, status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,'pending')
       ON CONFLICT (project_id, freelancer_id) DO UPDATE SET
         amount = EXCLUDED.amount,
         delivery_days = EXCLUDED.delivery_days,
         proposal = EXCLUDED.proposal,
         suggested_milestones = EXCLUDED.suggested_milestones,
         is_featured = mp_bids.is_featured OR EXCLUDED.is_featured,
         is_sealed = mp_bids.is_sealed OR EXCLUDED.is_sealed,
         is_sponsored = mp_bids.is_sponsored OR EXCLUDED.is_sponsored,
         status = 'pending',
         updated_at = now()
       RETURNING id, (xmax = 0) AS is_new`,
      [
        projectId, userId, amount, deliveryDays, proposal, JSON.stringify(suggestedMilestones),
        isFeatured, isSealed, isSponsored, upgradeFee,
      ]
    );
    const isNew = Boolean(ins.rows[0].is_new);
    if (isNew) {
      await client.query(
        `UPDATE mp_user_memberships
         SET bids_used = bids_used + 1,
             featured_bids_used = featured_bids_used + $2,
             sealed_bids_used = sealed_bids_used + $3
         WHERE user_id = $1`,
        [userId, consumeFeaturedCredit ? 1 : 0, consumeSealedCredit ? 1 : 0]
      );
    }
    await client.query("COMMIT");

    await notify(
      Number(proj.client_id),
      isNew ? "New Bid Received" : "Bid Updated",
      `A freelancer bid ${proj.currency} ${amount.toFixed(2)} (${deliveryDays} days) on "${proj.title}".`,
      `/projects/${projectId}`
    );
    res.status(201).json({ ok: true, id: ins.rows[0].id, upgradeFee });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not submit bid." });
  } finally {
    client.release();
  }
});

router.delete("/mp/bids/:id", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const bidId = Number(req.params.id);
  const b = await pool.query(`SELECT freelancer_id, status FROM mp_bids WHERE id = $1 LIMIT 1`, [bidId]);
  if (!b.rows[0]) return res.status(404).json({ error: "Bid not found." });
  if (Number(b.rows[0].freelancer_id) !== userId) return res.status(403).json({ error: "Not authorized." });
  if (b.rows[0].status === "awarded") return res.status(400).json({ error: "Cannot withdraw an awarded bid." });
  await pool.query(`DELETE FROM mp_bids WHERE id = $1`, [bidId]);
  res.json({ ok: true });
});

router.get("/mp/my-bids", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const r = await pool.query(
    `SELECT b.*, p.title AS project_title, p.currency, p.status AS project_status,
            p.budget_type, p.budget_min, p.budget_max,
            (SELECT w.id FROM mp_workspaces w WHERE w.project_id = p.id AND w.freelancer_id = b.freelancer_id LIMIT 1) AS workspace_id
     FROM mp_bids b
     JOIN mp_projects p ON p.id = b.project_id
     WHERE b.freelancer_id = $1
     ORDER BY b.updated_at DESC`,
    [userId]
  );
  res.json({
    bids: r.rows.map((row: any) => ({
      id: row.id,
      projectId: row.project_id,
      projectTitle: row.project_title,
      projectStatus: row.project_status,
      budgetType: row.budget_type,
      budgetMin: Number(row.budget_min),
      budgetMax: Number(row.budget_max),
      currency: row.currency,
      amount: Number(row.amount),
      deliveryDays: Number(row.delivery_days),
      proposal: row.proposal,
      status: row.status,
      isFeatured: Boolean(row.is_featured),
      isSealed: Boolean(row.is_sealed),
      isSponsored: Boolean(row.is_sponsored),
      workspaceId: row.workspace_id || null,
      createdAt: row.created_at,
    })),
  });
});

router.post("/mp/bids/:id/manage", requireHirer, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const bidId = Number(req.params.id);
  const action = String(req.body?.action || "").trim();
  const bRes = await pool.query(
    `SELECT b.id, p.client_id FROM mp_bids b JOIN mp_projects p ON p.id = b.project_id WHERE b.id = $1 LIMIT 1`,
    [bidId]
  );
  if (!bRes.rows[0]) return res.status(404).json({ error: "Bid not found." });
  if (Number(bRes.rows[0].client_id) !== userId && !(req as any).user.isAdmin) {
    return res.status(403).json({ error: "Not authorized." });
  }
  if (action === "shortlist") await pool.query(`UPDATE mp_bids SET is_shortlisted = true WHERE id = $1`, [bidId]);
  else if (action === "unshortlist") await pool.query(`UPDATE mp_bids SET is_shortlisted = false WHERE id = $1`, [bidId]);
  else if (action === "hide") await pool.query(`UPDATE mp_bids SET is_hidden = true WHERE id = $1`, [bidId]);
  else if (action === "unhide") await pool.query(`UPDATE mp_bids SET is_hidden = false WHERE id = $1`, [bidId]);
  else return res.status(400).json({ error: "Invalid action." });
  res.json({ ok: true });
});

router.post("/mp/bids/:id/award", requireHirer, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const bidId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const bRes = await client.query(
      `SELECT b.*, p.title, p.client_id, p.budget_type, p.currency, p.deadline, p.status AS project_status
       FROM mp_bids b
       JOIN mp_projects p ON p.id = b.project_id
       WHERE b.id = $1 FOR UPDATE`,
      [bidId]
    );
    const b = bRes.rows[0];
    if (!b) throw new Error("Bid not found.");
    if (Number(b.client_id) !== userId && !(req as any).user.isAdmin) throw new Error("Not authorized.");
    if (b.project_status !== "open") throw new Error("Project is no longer open.");

    await client.query(`UPDATE mp_bids SET status = 'awarded', updated_at = now() WHERE id = $1`, [bidId]);
    await client.query(`UPDATE mp_bids SET status = 'not_selected' WHERE project_id = $1 AND id <> $2`, [b.project_id, bidId]);
    await client.query(
      `UPDATE mp_projects SET status = 'in_progress', awarded_bid_id = $1, awarded_freelancer_id = $2, updated_at = now() WHERE id = $3`,
      [bidId, b.freelancer_id, b.project_id]
    );

    const wsRes = await client.query(
      `INSERT INTO mp_workspaces (project_id, client_id, freelancer_id, title, budget_type, agreed_amount, currency, deadline, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active')
       ON CONFLICT (project_id) DO UPDATE SET status = 'active'
       RETURNING id`,
      [b.project_id, b.client_id, b.freelancer_id, b.title, b.budget_type, b.amount, b.currency, b.deadline]
    );
    const workspaceId = Number(wsRes.rows[0].id);

    // Seed suggested milestones if provided (pending until funded by client)
    const suggested = parseJsonArr<{ title: string; amount: number; description?: string }>(b.suggested_milestones);
    for (const m of suggested) {
      if (m && m.title && Number(m.amount) > 0) {
        await client.query(
          `INSERT INTO mp_milestones (workspace_id, title, description, amount, currency, status)
           VALUES ($1,$2,$3,$4,$5,'pending')`,
          [workspaceId, String(m.title).slice(0, 120), String(m.description || "").slice(0, 500), round2(Number(m.amount)), b.currency]
        );
      }
    }

    await client.query(
      `INSERT INTO mp_activity_log (workspace_id, actor_id, event_type, summary)
       VALUES ($1,$2,'awarded',$3)`,
      [workspaceId, userId, `Project awarded for ${b.currency} ${Number(b.amount).toFixed(2)}.`]
    );
    await client.query("COMMIT");

    await notify(
      Number(b.freelancer_id),
      "Congratulations! Project Awarded",
      `You were awarded "${b.title}" (${b.currency} ${Number(b.amount).toFixed(2)}). Open the workspace to start!`,
      `/workspace/${workspaceId}`
    );
    res.json({ ok: true, workspaceId });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not award project." });
  } finally {
    client.release();
  }
});

// Invitations
router.post("/mp/projects/:id/invite", requireHirer, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const projectId = Number(req.params.id);
  const freelancerId = Number(req.body?.freelancerId || 0);
  const message = String(req.body?.message || "").trim();
  const p = await pool.query(`SELECT title, client_id FROM mp_projects WHERE id = $1 LIMIT 1`, [projectId]);
  if (!p.rows[0]) return res.status(404).json({ error: "Project not found." });
  if (Number(p.rows[0].client_id) !== userId) return res.status(403).json({ error: "Not authorized." });
  await pool.query(
    `INSERT INTO mp_invitations (project_id, client_id, freelancer_id, message) VALUES ($1,$2,$3,$4)`,
    [projectId, userId, freelancerId, message]
  );
  await notify(freelancerId, "You're Invited to Bid", `A client invited you to bid on "${p.rows[0].title}".`, `/projects/${projectId}`);
  res.json({ ok: true });
});

router.get("/mp/my-invitations", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(
    `SELECT inv.*, p.title AS project_title, p.budget_min, p.budget_max, p.currency,
            u.first_name, u.last_name, u.company_name
     FROM mp_invitations inv
     JOIN mp_projects p ON p.id = inv.project_id
     JOIN users u ON u.id = inv.client_id
     WHERE inv.freelancer_id = $1
     ORDER BY inv.created_at DESC`,
    [userId]
  );
  res.json({ invitations: r.rows });
});

// =========================================================================
// CONTESTS
// =========================================================================

router.get("/mp/contests", async (_req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const r = await pool.query(
    `SELECT ct.*, c.name AS category_name, u.first_name, u.last_name, u.company_name,
            (SELECT COUNT(*)::int FROM mp_contest_entries e WHERE e.contest_id = ct.id) AS entries_count
     FROM mp_contests ct
     LEFT JOIN mp_categories c ON c.id = ct.category_id
     JOIN users u ON u.id = ct.client_id
     ORDER BY ct.created_at DESC LIMIT 80`
  );
  const allSkillIds = r.rows.flatMap((row: any) => parseIdArray(row.skill_ids));
  const skillMap = await resolveSkillMap(allSkillIds);
  res.json({
    contests: r.rows.map((row: any) => {
      const sIds = parseIdArray(row.skill_ids);
      return {
        id: row.id,
        clientId: row.client_id,
        clientName: row.company_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || "Client",
        title: row.title,
        brief: row.brief,
        categoryId: row.category_id,
        categoryName: row.category_name || "General",
        skillIds: sIds,
        skills: sIds.map((id) => skillMap.get(id)).filter(Boolean),
        prizeAmount: Number(row.prize_amount),
        currency: row.currency,
        deadline: row.deadline,
        status: row.status,
        winnerEntryId: row.winner_entry_id,
        winnerUserId: row.winner_user_id,
        entriesCount: Number(row.entries_count || 0),
        createdAt: row.created_at,
      };
    }),
  });
});

router.get("/mp/contests/:id", async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const contestId = Number(req.params.id);
  const r = await pool.query(
    `SELECT ct.*, c.name AS category_name, u.first_name, u.last_name, u.company_name
     FROM mp_contests ct
     LEFT JOIN mp_categories c ON c.id = ct.category_id
     JOIN users u ON u.id = ct.client_id
     WHERE ct.id = $1 LIMIT 1`,
    [contestId]
  );
  const row = r.rows[0];
  if (!row) return res.status(404).json({ error: "Contest not found." });
  const sIds = parseIdArray(row.skill_ids);
  const skillMap = await resolveSkillMap(sIds);
  const entriesRes = await pool.query(
    `SELECT e.*, u.first_name, u.last_name, fp.slug AS freelancer_slug, fp.photo_url
     FROM mp_contest_entries e
     JOIN users u ON u.id = e.freelancer_id
     LEFT JOIN freelancer_profiles fp ON fp.user_id = e.freelancer_id
     WHERE e.contest_id = $1
     ORDER BY (e.status = 'winner') DESC, e.rating DESC, e.created_at DESC`,
    [contestId]
  );
  res.json({
    contest: {
      id: row.id,
      clientId: row.client_id,
      clientName: row.company_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || "Client",
      title: row.title,
      brief: row.brief,
      categoryId: row.category_id,
      categoryName: row.category_name || "General",
      skillIds: sIds,
      skills: sIds.map((id) => skillMap.get(id)).filter(Boolean),
      prizeAmount: Number(row.prize_amount),
      currency: row.currency,
      deadline: row.deadline,
      status: row.status,
      winnerEntryId: row.winner_entry_id,
      winnerUserId: row.winner_user_id,
      createdAt: row.created_at,
    },
    entries: entriesRes.rows.map((e: any) => ({
      id: e.id,
      contestId: e.contest_id,
      freelancerId: e.freelancer_id,
      freelancerName: [e.first_name, e.last_name].filter(Boolean).join(" ") || "Freelancer",
      freelancerSlug: e.freelancer_slug,
      photoUrl: e.photo_url,
      title: e.title,
      description: e.description,
      attachmentUrl: e.attachment_url,
      rating: Number(e.rating || 0),
      status: e.status,
      createdAt: e.created_at,
    })),
  });
});

router.post("/mp/contests", requireHirer, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const settings = await getSettings();
  const title = String(req.body?.title || "").trim();
  const brief = String(req.body?.brief || "").trim();
  const categoryId = Number(req.body?.categoryId || 0) || null;
  const skillIds = parseIdArray(req.body?.skillIds);
  const prizeAmount = round2(Number(req.body?.prizeAmount || 0));
  const currency = String(req.body?.currency || "USD").toUpperCase().slice(0, 8);
  const deadline = String(req.body?.deadline || "").trim() || null;

  if (title.length < 5 || brief.length < 15) return res.status(400).json({ error: "Enter a clear contest title and brief." });
  if (prizeAmount <= 0) return res.status(400).json({ error: "Prize amount must be greater than 0." });

  const fee = round2((prizeAmount * settings.contestFeePct) / 100);
  const totalCharge = round2(prizeAmount + fee);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query(
      `INSERT INTO mp_contests (client_id, title, brief, category_id, skill_ids, prize_amount, currency, deadline, fee_paid, status)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,'open') RETURNING id`,
      [userId, title, brief, categoryId, JSON.stringify(skillIds), prizeAmount, currency, deadline, fee]
    );
    const contestId = Number(ins.rows[0].id);
    await chargeClientWallet(client, userId, totalCharge, currency, "contest_escrow", contestId, `Contest prize + ${settings.contestFeePct}% fee: "${title}"`);
    await client.query(
      `INSERT INTO mp_invoices (invoice_number, user_id, description, subtotal, fee, total, currency, type, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'contest','paid')`,
      [genInvoiceNo("CNT"), userId, `Contest Escrow: ${title}`, prizeAmount, fee, totalCharge, currency]
    );
    await client.query("COMMIT");
    res.status(201).json({ ok: true, id: contestId, prizeAmount, fee, totalCharge });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not create contest." });
  } finally {
    client.release();
  }
});

router.post("/mp/contests/:id/entries", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const contestId = Number(req.params.id);
  const ct = await pool.query(`SELECT client_id, title, status FROM mp_contests WHERE id = $1 LIMIT 1`, [contestId]);
  if (!ct.rows[0]) return res.status(404).json({ error: "Contest not found." });
  if (ct.rows[0].status !== "open") return res.status(400).json({ error: "Contest is closed." });
  const title = String(req.body?.title || "").trim();
  const description = String(req.body?.description || "").trim();
  const attachmentUrl = safeUrl(req.body?.attachmentUrl);
  if (title.length < 3) return res.status(400).json({ error: "Entry title is required." });

  const ins = await pool.query(
    `INSERT INTO mp_contest_entries (contest_id, freelancer_id, title, description, attachment_url)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [contestId, userId, title, description, attachmentUrl]
  );
  await notify(Number(ct.rows[0].client_id), "New Contest Entry", `Someone submitted "${title}" to your contest "${ct.rows[0].title}".`, `/contests/${contestId}`);
  res.status(201).json({ ok: true, id: ins.rows[0].id });
});

router.post("/mp/contests/:id/award-winner", requireHirer, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const contestId = Number(req.params.id);
  const entryId = Number(req.body?.entryId || 0);
  const settings = await getSettings();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ctRes = await client.query(`SELECT * FROM mp_contests WHERE id = $1 FOR UPDATE`, [contestId]);
    const ct = ctRes.rows[0];
    if (!ct) throw new Error("Contest not found.");
    if (Number(ct.client_id) !== userId && !(req as any).user.isAdmin) throw new Error("Not authorized.");
    if (ct.status !== "open") throw new Error("Winner already awarded.");

    const eRes = await client.query(`SELECT * FROM mp_contest_entries WHERE id = $1 AND contest_id = $2 LIMIT 1`, [entryId, contestId]);
    const entry = eRes.rows[0];
    if (!entry) throw new Error("Entry not found.");

    const prize = round2(Number(ct.prize_amount));
    const plan = await getUserPlan(Number(entry.freelancer_id));
    const feePct = plan.fee_pct_override !== null ? Number(plan.fee_pct_override) : settings.freelancerFeePct;
    const fFee = round2((prize * feePct) / 100);
    const netPrize = round2(prize - fFee);

    await client.query(`UPDATE mp_contests SET status = 'completed', winner_entry_id = $1, winner_user_id = $2 WHERE id = $3`, [entryId, entry.freelancer_id, contestId]);
    await client.query(`UPDATE mp_contest_entries SET status = 'winner' WHERE id = $1`, [entryId]);
    await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance + $1)::numeric, 2) WHERE id = $2`, [netPrize, entry.freelancer_id]);
    await client.query(
      `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
       VALUES ($1,'credit',$2,$3,$4,'contest_prize',$5,$6)`,
      [entry.freelancer_id, netPrize, fFee, ct.currency, contestId, `Won contest "${ct.title}"`]
    );
    await client.query(
      `INSERT INTO mp_invoices (invoice_number, user_id, counterparty_id, description, subtotal, fee, total, currency, type, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'contest_payout','paid')`,
      [genInvoiceNo("WIN"), entry.freelancer_id, userId, `Contest Prize: ${ct.title}`, prize, fFee, netPrize, ct.currency]
    );
    await client.query("COMMIT");
    await notify(Number(entry.freelancer_id), "You Won a Contest!", `You won ${ct.currency} ${netPrize.toFixed(2)} (after ${feePct}% fee) on "${ct.title}".`, `/freelancer/dashboard`);
    res.json({ ok: true, netPrize, fee: fFee });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not award winner." });
  } finally {
    client.release();
  }
});

// =========================================================================
// SERVICES / GIGS
// =========================================================================

router.get("/mp/services", async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const mine = req.query.mine === "1";
  const viewerId = extractUserIdFromReq(req);
  const params: any[] = [];
  let where = "sv.is_active = true";
  if (mine) {
    if (!viewerId) return res.status(401).json({ error: "Not authenticated" });
    params.push(viewerId);
    where = "sv.freelancer_id = $1";
  }
  const r = await pool.query(
    `SELECT sv.*, c.name AS category_name, u.first_name, u.last_name, fp.slug AS freelancer_slug
     FROM mp_services sv
     LEFT JOIN mp_categories c ON c.id = sv.category_id
     JOIN users u ON u.id = sv.freelancer_id
     LEFT JOIN freelancer_profiles fp ON fp.user_id = sv.freelancer_id
     WHERE ${where}
     ORDER BY sv.created_at DESC LIMIT 80`,
    params
  );
  const skillMap = await resolveSkillMap(r.rows.flatMap((row: any) => parseIdArray(row.skill_ids)));
  res.json({
    services: r.rows.map((row: any) => {
      const sIds = parseIdArray(row.skill_ids);
      return {
        id: row.id,
        freelancerId: row.freelancer_id,
        freelancerName: [row.first_name, row.last_name].filter(Boolean).join(" ") || "Freelancer",
        freelancerSlug: row.freelancer_slug,
        title: row.title,
        description: row.description,
        categoryId: row.category_id,
        categoryName: row.category_name || "General",
        skillIds: sIds,
        skills: sIds.map((id) => skillMap.get(id)).filter(Boolean),
        price: Number(row.price),
        currency: row.currency,
        deliveryDays: Number(row.delivery_days),
        revisions: Number(row.revisions),
        imageUrl: row.image_url,
        ordersCount: Number(row.orders_count || 0),
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
      };
    }),
  });
});

router.post("/mp/services", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const fpCheck = await pool.query(
    `SELECT id FROM freelancer_profiles WHERE user_id = $1 AND is_active = true LIMIT 1`,
    [userId]
  );
  if (fpCheck.rows.length === 0) {
    return res.status(403).json({
      error: "Create a Freelancer profile before offering services.",
      code: "FREELANCER_PROFILE_REQUIRED",
    });
  }
  const title = String(req.body?.title || "").trim();
  const description = String(req.body?.description || "").trim();
  const categoryId = Number(req.body?.categoryId || 0) || null;
  const skillIds = parseIdArray(req.body?.skillIds);
  const price = round2(Number(req.body?.price || 0));
  const currency = String(req.body?.currency || "USD").toUpperCase().slice(0, 8);
  const deliveryDays = Math.max(1, Math.min(90, Math.round(Number(req.body?.deliveryDays || 3))));
  const revisions = Math.max(0, Math.min(20, Math.round(Number(req.body?.revisions || 2))));
  const imageUrl = safeUrl(req.body?.imageUrl);
  if (title.length < 5 || description.length < 15) return res.status(400).json({ error: "Enter a title and description for your service." });
  if (price <= 0) return res.status(400).json({ error: "Price must be greater than 0." });

  const ins = await pool.query(
    `INSERT INTO mp_services (freelancer_id, title, description, category_id, skill_ids, price, currency, delivery_days, revisions, image_url)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10) RETURNING id`,
    [userId, title, description, categoryId, JSON.stringify(skillIds), price, currency, deliveryDays, revisions, imageUrl]
  );
  res.status(201).json({ ok: true, id: ins.rows[0].id });
});

router.delete("/mp/services/:id", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const id = Number(req.params.id);
  await pool.query(`DELETE FROM mp_services WHERE id = $1 AND freelancer_id = $2`, [id, userId]);
  res.json({ ok: true });
});

router.post("/mp/services/:id/order", requireHirer, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const serviceId = Number(req.params.id);
  const requirements = String(req.body?.requirements || "").trim();
  const settings = await getSettings();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const svRes = await client.query(`SELECT * FROM mp_services WHERE id = $1 AND is_active = true LIMIT 1`, [serviceId]);
    const sv = svRes.rows[0];
    if (!sv) throw new Error("Service not found.");
    if (Number(sv.freelancer_id) === userId) throw new Error("You cannot order your own service.");

    const price = round2(Number(sv.price));
    const clientFee = round2((price * settings.clientFeePct) / 100);
    const plan = await getUserPlan(Number(sv.freelancer_id));
    const fPct = plan.fee_pct_override !== null ? Number(plan.fee_pct_override) : settings.freelancerFeePct;
    const freelancerFee = round2((price * fPct) / 100);
    const total = round2(price + clientFee);

    const ord = await client.query(
      `INSERT INTO mp_service_orders (service_id, client_id, freelancer_id, requirements, price, client_fee, freelancer_fee, currency, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'in_progress') RETURNING id`,
      [serviceId, userId, sv.freelancer_id, requirements, price, clientFee, freelancerFee, sv.currency]
    );
    const orderId = Number(ord.rows[0].id);
    await chargeClientWallet(client, userId, total, sv.currency, "service_order", orderId, `Ordered service: "${sv.title}"`);
    await client.query(`UPDATE mp_services SET orders_count = orders_count + 1 WHERE id = $1`, [serviceId]);
    await client.query("COMMIT");

    await notify(Number(sv.freelancer_id), "New Service Order!", `Someone ordered "${sv.title}" (${sv.currency} ${price.toFixed(2)}).`, `/freelancer/dashboard`);
    res.status(201).json({ ok: true, id: orderId, price, clientFee, total });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not place order." });
  } finally {
    client.release();
  }
});

router.get("/mp/service-orders", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(
    `SELECT o.*, sv.title AS service_title,
            cu.first_name AS c_first, cu.last_name AS c_last,
            fu.first_name AS f_first, fu.last_name AS f_last
     FROM mp_service_orders o
     JOIN mp_services sv ON sv.id = o.service_id
     JOIN users cu ON cu.id = o.client_id
     JOIN users fu ON fu.id = o.freelancer_id
     WHERE o.client_id = $1 OR o.freelancer_id = $1
     ORDER BY o.created_at DESC`,
    [userId]
  );
  res.json({
    orders: r.rows.map((o: any) => ({
      id: o.id,
      serviceId: o.service_id,
      serviceTitle: o.service_title,
      role: Number(o.client_id) === userId ? "client" : "freelancer",
      clientName: [o.c_first, o.c_last].filter(Boolean).join(" ") || "Client",
      freelancerName: [o.f_first, o.f_last].filter(Boolean).join(" ") || "Freelancer",
      requirements: o.requirements,
      price: Number(o.price),
      clientFee: Number(o.client_fee),
      freelancerFee: Number(o.freelancer_fee),
      currency: o.currency,
      status: o.status,
      deliveryNote: o.delivery_note,
      createdAt: o.created_at,
    })),
  });
});

router.post("/mp/service-orders/:id/action", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const orderId = Number(req.params.id);
  const action = String(req.body?.action || "");
  const note = String(req.body?.note || "").trim();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(`SELECT * FROM mp_service_orders WHERE id = $1 FOR UPDATE`, [orderId]);
    const o = r.rows[0];
    if (!o) throw new Error("Order not found.");
    if (action === "deliver" && Number(o.freelancer_id) === userId) {
      await client.query(`UPDATE mp_service_orders SET status = 'delivered', delivery_note = $1, updated_at = now() WHERE id = $2`, [note || "Delivered.", orderId]);
    } else if (action === "complete" && Number(o.client_id) === userId && o.status === "delivered") {
      const net = round2(Number(o.price) - Number(o.freelancer_fee));
      await client.query(`UPDATE mp_service_orders SET status = 'completed', updated_at = now() WHERE id = $1`, [orderId]);
      await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance + $1)::numeric, 2) WHERE id = $2`, [net, o.freelancer_id]);
      await client.query(
        `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
         VALUES ($1,'credit',$2,$3,$4,'service_payout',$5,'Service order payout')`,
        [o.freelancer_id, net, Number(o.freelancer_fee), o.currency, orderId]
      );
    } else {
      throw new Error("Invalid action or permission.");
    }
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Action failed." });
  } finally {
    client.release();
  }
});

// =========================================================================
// FREELANCERS SEARCH & FULL PROFILE UPDATE (WITH SKILL IDs)
// =========================================================================

router.get("/mp/freelancers", async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const q = String(req.query.q || "").trim().toLowerCase();
  const categoryId = Number(req.query.categoryId || 0);
  const skillIds = parseIdArray(req.query.skillIds);
  const country = String(req.query.country || "").trim().toUpperCase();
  const maxRate = Number(req.query.maxRate || 0);
  const onlineOnly = req.query.onlineOnly === "1";

  const params: any[] = [];
  const wheres: string[] = ["fp.is_active = true"];
  if (q) {
    params.push(`%${q}%`);
    wheres.push(`(LOWER(fp.title) LIKE $${params.length} OR LOWER(fp.bio) LIKE $${params.length} OR LOWER(COALESCE(fp.display_name, u.first_name || ' ' || COALESCE(u.last_name,''))) LIKE $${params.length})`);
  }
  if (categoryId > 0) {
    params.push(categoryId);
    wheres.push(`fp.category_id = $${params.length}`);
  }
  if (country) {
    params.push(country);
    wheres.push(`UPPER(fp.country) = $${params.length}`);
  }
  if (maxRate > 0) {
    params.push(maxRate);
    wheres.push(`fp.hourly_rate <= $${params.length}`);
  }
  if (onlineOnly) wheres.push(`fp.is_online = true`);
  if (skillIds.length > 0) {
    params.push(JSON.stringify(skillIds));
    wheres.push(`EXISTS (SELECT 1 FROM jsonb_array_elements($${params.length}::jsonb) elem WHERE fp.skill_ids @> jsonb_build_array(elem))`);
  }

  const r = await pool.query(
    `SELECT fp.*, u.first_name, u.last_name,
            COALESCE((SELECT AVG(rv.rating) FROM mp_reviews rv WHERE rv.reviewee_id = fp.user_id), 0) AS avg_rating,
            (SELECT COUNT(*)::int FROM mp_reviews rv WHERE rv.reviewee_id = fp.user_id) AS review_count,
            (SELECT COUNT(*)::int FROM mp_workspaces w WHERE w.freelancer_id = fp.user_id AND w.status = 'completed') AS completed_projects
     FROM freelancer_profiles fp
     JOIN users u ON u.id = fp.user_id
     WHERE ${wheres.join(" AND ")}
     ORDER BY fp.is_online DESC, avg_rating DESC, fp.updated_at DESC
     LIMIT 80`,
    params
  );
  const skillMap = await resolveSkillMap(r.rows.flatMap((row: any) => parseIdArray(row.skill_ids)));
  res.json({
    freelancers: r.rows.map((row: any) => {
      const sIds = parseIdArray(row.skill_ids);
      return {
        id: row.id,
        userId: row.user_id,
        slug: row.slug,
        name: row.display_name || [row.first_name, row.last_name].filter(Boolean).join(" ") || "Freelancer",
        title: row.title,
        headline: row.headline || row.title,
        bio: row.bio,
        category: row.category,
        categoryId: row.category_id,
        skillIds: sIds,
        skills: sIds.length > 0 ? sIds.map((id) => skillMap.get(id)).filter(Boolean) : parseJsonArr<string>(row.skills).map((name, idx) => ({ id: -(idx + 1), name, categoryName: row.category })),
        hourlyRate: Number(row.hourly_rate),
        startingPrice: Number(row.starting_price),
        currency: row.currency,
        country: row.country,
        availability: row.availability,
        isOnline: Boolean(row.is_online),
        photoUrl: row.photo_url,
        rating: Number(row.avg_rating || 0),
        reviewCount: Number(row.review_count || 0),
        completedProjects: Number(row.completed_projects || 0),
        levelBadge: row.level_badge || "Rising Talent",
      };
    }),
  });
});

router.patch("/mp/freelancer/profile", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const plan = await getUserPlan(userId);
  const maxSkills = Number(plan.max_skills || 10);

  const skillIds = parseIdArray(req.body?.skillIds);
  if (skillIds.length > maxSkills) {
    return res.status(400).json({ error: `Your ${plan.plan_name} plan allows up to ${maxSkills} skills. Upgrade your plan to add more.` });
  }
  const skillMap = await resolveSkillMap(skillIds);
  const skillNames = skillIds.map((id) => skillMap.get(id)?.name).filter(Boolean) as string[];

  const title = String(req.body?.title || "").trim();
  const headline = String(req.body?.headline || title).trim();
  const bio = String(req.body?.bio || "").trim();
  const categoryId = Number(req.body?.categoryId || 0) || null;
  let categoryName = String(req.body?.category || "General").trim();
  if (categoryId) {
    const cRes = await pool.query(`SELECT name FROM mp_categories WHERE id = $1 LIMIT 1`, [categoryId]);
    if (cRes.rows[0]?.name) categoryName = cRes.rows[0].name;
  }
  const hourlyRate = round2(Number(req.body?.hourlyRate || 0));
  const startingPrice = round2(Number(req.body?.startingPrice || 0));
  const country = String(req.body?.country || "US").toUpperCase().slice(0, 4);
  const currency = String(req.body?.currency || "USD").toUpperCase().slice(0, 8);
  const availability = String(req.body?.availability || "available").trim();
  const experience = String(req.body?.experience || "").trim();
  const education = String(req.body?.education || "").trim();
  const certifications = parseJsonArr(req.body?.certifications).slice(0, 20);
  const languages = parseJsonArr<string>(req.body?.languages).slice(0, 15);
  const photoUrl = safeUrl(req.body?.photoUrl);
  const isOnline = req.body?.isOnline !== undefined ? Boolean(req.body.isOnline) : true;

  const existing = await pool.query(`SELECT id, slug FROM freelancer_profiles WHERE user_id = $1 LIMIT 1`, [userId]);
  if (existing.rows[0]) {
    await pool.query(
      `UPDATE freelancer_profiles
       SET title = COALESCE(NULLIF($1,''), title),
           headline = COALESCE(NULLIF($2,''), headline),
           bio = $3,
           category_id = $4,
           category = $5,
           skill_ids = $6::jsonb,
           skills = $7::jsonb,
           hourly_rate = $8,
           starting_price = $9,
           country = $10,
           currency = $11,
           availability = $12,
           experience = $13,
           education = $14,
           certifications = $15::jsonb,
           languages = $16::jsonb,
           photo_url = COALESCE($17, photo_url),
           is_online = $18,
           last_seen_at = now(),
           updated_at = now()
       WHERE user_id = $19`,
      [
        title, headline, bio, categoryId, categoryName,
        JSON.stringify(skillIds), JSON.stringify(skillNames),
        hourlyRate, startingPrice, country, currency, availability,
        experience, education, JSON.stringify(certifications), JSON.stringify(languages),
        photoUrl, isOnline, userId,
      ]
    );
  } else {
    const u = await pool.query(`SELECT first_name, last_name FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const displayName = [u.rows[0]?.first_name, u.rows[0]?.last_name].filter(Boolean).join(" ") || "Freelancer";
    const slug = `${slugifyMarketplace(displayName)}-${userId}`;
    await pool.query(
      `INSERT INTO freelancer_profiles
         (user_id, slug, display_name, title, headline, bio, category_id, category, skill_ids, skills,
          hourly_rate, starting_price, country, currency, availability, experience, education, certifications, languages, photo_url, is_online, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb,$20,$21,true)`,
      [
        userId, slug, displayName, title || "Freelancer", headline || title || "Freelancer", bio, categoryId, categoryName,
        JSON.stringify(skillIds), JSON.stringify(skillNames), hourlyRate, startingPrice, country, currency,
        availability, experience, education, JSON.stringify(certifications), JSON.stringify(languages), photoUrl, isOnline,
      ]
    );
  }
  res.json({ ok: true, skillIds, skills: skillNames });
});

// =========================================================================
// WORKSPACES, MILESTONE ESCROW, CHAT, TIME TRACKER, DISPUTES, MUTUAL REVIEWS
// =========================================================================

router.get("/mp/workspaces", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const r = await pool.query(
    `SELECT w.*,
            cu.first_name AS c_first, cu.last_name AS c_last, cu.company_name AS c_company,
            fu.first_name AS f_first, fu.last_name AS f_last,
            (SELECT COUNT(*)::int FROM mp_milestones m WHERE m.workspace_id = w.id) AS milestones_count,
            (SELECT COALESCE(SUM(m.amount), 0) FROM mp_milestones m WHERE m.workspace_id = w.id AND m.status = 'released') AS released_total
     FROM mp_workspaces w
     JOIN users cu ON cu.id = w.client_id
     JOIN users fu ON fu.id = w.freelancer_id
     WHERE w.client_id = $1 OR w.freelancer_id = $1
     ORDER BY w.created_at DESC`,
    [userId]
  );
  res.json({
    workspaces: r.rows.map((w: any) => ({
      id: w.id,
      projectId: w.project_id,
      title: w.title,
      role: Number(w.client_id) === userId ? "client" : "freelancer",
      clientName: w.c_company || [w.c_first, w.c_last].filter(Boolean).join(" ") || "Client",
      freelancerName: [w.f_first, w.f_last].filter(Boolean).join(" ") || "Freelancer",
      budgetType: w.budget_type,
      agreedAmount: Number(w.agreed_amount),
      currency: w.currency,
      deadline: w.deadline,
      status: w.status,
      milestonesCount: Number(w.milestones_count || 0),
      releasedTotal: Number(w.released_total || 0),
      createdAt: w.created_at,
    })),
  });
});

async function loadWorkspaceAuthorized(workspaceId: number, userId: number, isAdmin = false) {
  const r = await pool.query(
    `SELECT w.*,
            cu.first_name AS c_first, cu.last_name AS c_last, cu.company_name AS c_company,
            fu.first_name AS f_first, fu.last_name AS f_last
     FROM mp_workspaces w
     JOIN users cu ON cu.id = w.client_id
     JOIN users fu ON fu.id = w.freelancer_id
     WHERE w.id = $1 LIMIT 1`,
    [workspaceId]
  );
  const w = r.rows[0];
  if (!w) return { error: "Workspace not found", status: 404 as const };
  if (Number(w.client_id) !== userId && Number(w.freelancer_id) !== userId && !isAdmin) {
    return { error: "Access denied to this workspace.", status: 403 as const };
  }
  return { workspace: w };
}

router.get("/mp/workspaces/:id", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const isAdmin = Boolean((req as any).user.isAdmin);
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, isAdmin);
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;

  const [milestones, messages, timeEntries, activity, disputes, reviews] = await Promise.all([
    pool.query(`SELECT * FROM mp_milestones WHERE workspace_id = $1 ORDER BY id ASC`, [wsId]),
    pool.query(
      `SELECT m.*, u.first_name, u.last_name FROM mp_workspace_messages m JOIN users u ON u.id = m.sender_id WHERE m.workspace_id = $1 ORDER BY m.created_at ASC`,
      [wsId]
    ),
    pool.query(`SELECT * FROM mp_time_entries WHERE workspace_id = $1 ORDER BY logged_at DESC`, [wsId]),
    pool.query(`SELECT * FROM mp_activity_log WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 50`, [wsId]),
    pool.query(`SELECT * FROM mp_disputes WHERE workspace_id = $1 ORDER BY created_at DESC`, [wsId]),
    pool.query(`SELECT rv.*, u.first_name, u.last_name FROM mp_reviews rv JOIN users u ON u.id = rv.reviewer_id WHERE rv.workspace_id = $1`, [wsId]),
  ]);

  const settings = await getSettings();
  const fPlan = await getUserPlan(Number(w.freelancer_id));
  const fFeePct = fPlan.fee_pct_override !== null ? Number(fPlan.fee_pct_override) : settings.freelancerFeePct;

  res.json({
    workspace: {
      id: w.id,
      projectId: w.project_id,
      clientId: w.client_id,
      freelancerId: w.freelancer_id,
      role: Number(w.client_id) === userId ? "client" : Number(w.freelancer_id) === userId ? "freelancer" : "admin",
      clientName: w.c_company || [w.c_first, w.c_last].filter(Boolean).join(" ") || "Client",
      freelancerName: [w.f_first, w.f_last].filter(Boolean).join(" ") || "Freelancer",
      title: w.title,
      budgetType: w.budget_type,
      agreedAmount: Number(w.agreed_amount),
      currency: w.currency,
      deadline: w.deadline,
      status: w.status,
      clientFeePct: settings.clientFeePct,
      freelancerFeePct: fFeePct,
      createdAt: w.created_at,
    },
    milestones: milestones.rows.map((m: any) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      amount: Number(m.amount),
      clientFee: Number(m.client_fee),
      freelancerFee: Number(m.freelancer_fee),
      currency: m.currency,
      dueDate: m.due_date,
      status: m.status,
      deliverableNote: m.deliverable_note,
      deliverableFiles: parseJsonArr<string>(m.deliverable_files),
      revisionNote: m.revision_note,
      fundedAt: m.funded_at,
      deliveredAt: m.delivered_at,
      releasedAt: m.released_at,
      refundedAt: m.refunded_at,
    })),
    messages: messages.rows.map((m: any) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: [m.first_name, m.last_name].filter(Boolean).join(" ") || "User",
      body: m.body,
      attachmentUrl: m.attachment_url,
      voiceNoteUrl: m.voice_note_url,
      isFlagged: Boolean(m.is_flagged),
      createdAt: m.created_at,
    })),
    timeEntries: timeEntries.rows.map((t: any) => ({
      id: t.id,
      description: t.description,
      minutes: Number(t.minutes),
      hourlyRate: Number(t.hourly_rate),
      amount: Number(t.amount),
      status: t.status,
      loggedAt: t.logged_at,
    })),
    activity: activity.rows,
    disputes: disputes.rows,
    reviews: reviews.rows.map((rv: any) => ({
      id: rv.id,
      reviewerId: rv.reviewer_id,
      reviewerName: [rv.first_name, rv.last_name].filter(Boolean).join(" ") || "User",
      role: rv.role,
      rating: Number(rv.rating),
      comment: rv.comment,
      createdAt: rv.created_at,
    })),
  });
});

router.post("/mp/workspaces/:id/milestones", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, Boolean((req as any).user.isAdmin));
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;
  const title = String(req.body?.title || "").trim();
  const description = String(req.body?.description || "").trim();
  const amount = round2(Number(req.body?.amount || 0));
  const dueDate = String(req.body?.dueDate || "").trim() || null;
  if (!title || amount <= 0) return res.status(400).json({ error: "Title and positive amount are required." });

  const ins = await pool.query(
    `INSERT INTO mp_milestones (workspace_id, title, description, amount, currency, due_date, status)
     VALUES ($1,$2,$3,$4,$5,$6,'pending') RETURNING id`,
    [wsId, title, description, amount, w.currency, dueDate]
  );
  await logActivity(wsId, userId, "milestone_created", `Created milestone "${title}" (${w.currency} ${amount.toFixed(2)}).`);
  res.status(201).json({ ok: true, id: ins.rows[0].id });
});

router.post("/mp/milestones/:id/fund", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const mId = Number(req.params.id);
  const settings = await getSettings();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const mRes = await client.query(
      `SELECT m.*, w.client_id, w.freelancer_id, w.title AS ws_title
       FROM mp_milestones m JOIN mp_workspaces w ON w.id = m.workspace_id
       WHERE m.id = $1 FOR UPDATE`,
      [mId]
    );
    const m = mRes.rows[0];
    if (!m) throw new Error("Milestone not found.");
    if (Number(m.client_id) !== userId && !(req as any).user.isAdmin) throw new Error("Only the client can fund milestones.");
    if (m.status !== "pending") throw new Error("Milestone is already funded or closed.");

    const amount = round2(Number(m.amount));
    const clientFee = round2((amount * settings.clientFeePct) / 100);
    const fPlan = await getUserPlan(Number(m.freelancer_id));
    const fPct = fPlan.fee_pct_override !== null ? Number(fPlan.fee_pct_override) : settings.freelancerFeePct;
    const freelancerFee = round2((amount * fPct) / 100);
    const totalCharge = round2(amount + clientFee);

    await chargeClientWallet(client, Number(m.client_id), totalCharge, m.currency, "milestone_escrow", mId, `Escrow funded: "${m.title}" (+${settings.clientFeePct}% client fee)`);
    await client.query(
      `UPDATE mp_milestones SET status = 'funded', client_fee = $1, freelancer_fee = $2, funded_at = now() WHERE id = $3`,
      [clientFee, freelancerFee, mId]
    );
    await client.query(
      `INSERT INTO mp_invoices (invoice_number, user_id, counterparty_id, workspace_id, description, subtotal, fee, total, currency, type, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'milestone_escrow','paid')`,
      [genInvoiceNo("ESC"), m.client_id, m.freelancer_id, m.workspace_id, `Milestone Escrow: ${m.title}`, amount, clientFee, totalCharge, m.currency]
    );
    await client.query("COMMIT");

    await logActivity(Number(m.workspace_id), userId, "milestone_funded", `Funded escrow for "${m.title}" (${m.currency} ${amount.toFixed(2)} + ${clientFee.toFixed(2)} fee).`);
    await notify(Number(m.freelancer_id), "Milestone Funded", `Escrow for "${m.title}" (${m.currency} ${amount.toFixed(2)}) is now funded!`, `/workspace/${m.workspace_id}`);
    res.json({ ok: true, amount, clientFee, totalCharge });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not fund milestone." });
  } finally {
    client.release();
  }
});

router.post("/mp/milestones/:id/deliver", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const mId = Number(req.params.id);
  const note = String(req.body?.note || "").trim();
  const files = parseJsonArr<string>(req.body?.files).map(safeUrl).filter(Boolean) as string[];
  const mRes = await pool.query(
    `SELECT m.*, w.client_id, w.freelancer_id FROM mp_milestones m JOIN mp_workspaces w ON w.id = m.workspace_id WHERE m.id = $1 LIMIT 1`,
    [mId]
  );
  const m = mRes.rows[0];
  if (!m) return res.status(404).json({ error: "Milestone not found." });
  if (Number(m.freelancer_id) !== userId) return res.status(403).json({ error: "Only the freelancer can deliver work." });
  if (!["funded", "revision_requested"].includes(m.status)) return res.status(400).json({ error: "Milestone must be funded before delivery." });

  await pool.query(
    `UPDATE mp_milestones SET status = 'delivered', deliverable_note = $1, deliverable_files = $2::jsonb, delivered_at = now() WHERE id = $3`,
    [note || "Work delivered.", JSON.stringify(files), mId]
  );
  await logActivity(Number(m.workspace_id), userId, "milestone_delivered", `Delivered work for "${m.title}".`);
  await notify(Number(m.client_id), "Work Delivered", `Freelancer delivered "${m.title}". Review and release payment.`, `/workspace/${m.workspace_id}`);
  res.json({ ok: true });
});

router.post("/mp/milestones/:id/request-revision", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const mId = Number(req.params.id);
  const note = String(req.body?.note || "").trim();
  const mRes = await pool.query(
    `SELECT m.*, w.client_id, w.freelancer_id FROM mp_milestones m JOIN mp_workspaces w ON w.id = m.workspace_id WHERE m.id = $1 LIMIT 1`,
    [mId]
  );
  const m = mRes.rows[0];
  if (!m) return res.status(404).json({ error: "Milestone not found." });
  if (Number(m.client_id) !== userId) return res.status(403).json({ error: "Only the client can request revisions." });
  await pool.query(`UPDATE mp_milestones SET status = 'revision_requested', revision_note = $1 WHERE id = $2`, [note || "Please revise deliverables.", mId]);
  await logActivity(Number(m.workspace_id), userId, "revision_requested", `Revision requested on "${m.title}".`);
  await notify(Number(m.freelancer_id), "Revision Requested", `Client asked for updates on "${m.title}".`, `/workspace/${m.workspace_id}`);
  res.json({ ok: true });
});

router.post("/mp/milestones/:id/release", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const mId = Number(req.params.id);
  const isAdmin = Boolean((req as any).user.isAdmin);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const mRes = await client.query(
      `SELECT m.*, w.client_id, w.freelancer_id FROM mp_milestones m JOIN mp_workspaces w ON w.id = m.workspace_id WHERE m.id = $1 FOR UPDATE`,
      [mId]
    );
    const m = mRes.rows[0];
    if (!m) throw new Error("Milestone not found.");
    if (Number(m.client_id) !== userId && !isAdmin) throw new Error("Only the client or admin can release payment.");
    if (!["funded", "delivered", "revision_requested"].includes(m.status)) throw new Error("Milestone cannot be released in current state.");

    const amount = round2(Number(m.amount));
    const fFee = round2(Number(m.freelancer_fee || 0));
    const netPayout = round2(amount - fFee);

    await client.query(`UPDATE mp_milestones SET status = 'released', released_at = now() WHERE id = $1`, [mId]);
    await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance + $1)::numeric, 2) WHERE id = $2`, [netPayout, m.freelancer_id]);
    await client.query(
      `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
       VALUES ($1,'credit',$2,$3,$4,'milestone_release',$5,$6)`,
      [m.freelancer_id, netPayout, fFee, m.currency, mId, `Released milestone: "${m.title}"`]
    );
    await client.query(
      `INSERT INTO mp_invoices (invoice_number, user_id, counterparty_id, workspace_id, description, subtotal, fee, total, currency, type, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'milestone_payout','paid')`,
      [genInvoiceNo("PAY"), m.freelancer_id, m.client_id, m.workspace_id, `Milestone Payout: ${m.title}`, amount, fFee, netPayout, m.currency]
    );
    await client.query("COMMIT");

    await logActivity(Number(m.workspace_id), userId, "milestone_released", `Released ${m.currency} ${netPayout.toFixed(2)} (fee ${fFee.toFixed(2)}) for "${m.title}".`);
    await notify(Number(m.freelancer_id), "Payment Released!", `You received ${m.currency} ${netPayout.toFixed(2)} for "${m.title}".`, `/freelancer/dashboard`);
    res.json({ ok: true, netPayout, freelancerFee: fFee });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not release milestone." });
  } finally {
    client.release();
  }
});

router.post("/mp/milestones/:id/refund", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const mId = Number(req.params.id);
  const isAdmin = Boolean((req as any).user.isAdmin);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const mRes = await client.query(
      `SELECT m.*, w.client_id, w.freelancer_id FROM mp_milestones m JOIN mp_workspaces w ON w.id = m.workspace_id WHERE m.id = $1 FOR UPDATE`,
      [mId]
    );
    const m = mRes.rows[0];
    if (!m) throw new Error("Milestone not found.");
    if (Number(m.freelancer_id) !== userId && !isAdmin) throw new Error("Only the freelancer or admin can issue a refund.");
    if (!["funded", "delivered", "revision_requested"].includes(m.status)) throw new Error("Milestone is not funded.");

    const refundAmount = round2(Number(m.amount));
    await client.query(`UPDATE mp_milestones SET status = 'refunded', refunded_at = now() WHERE id = $1`, [mId]);
    await client.query(`UPDATE users SET advertising_wallet = ROUND((advertising_wallet + $1)::numeric, 2) WHERE id = $2`, [refundAmount, m.client_id]);
    await client.query(
      `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
       VALUES ($1,'credit',$2,0,$3,'milestone_refund',$4,$5)`,
      [m.client_id, refundAmount, m.currency, mId, `Refunded milestone: "${m.title}"`]
    );
    await client.query("COMMIT");
    await logActivity(Number(m.workspace_id), userId, "milestone_refunded", `Refunded ${m.currency} ${refundAmount.toFixed(2)} for "${m.title}".`);
    res.json({ ok: true, refundAmount });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not refund milestone." });
  } finally {
    client.release();
  }
});

// Workspace Chat (with banned-word & contact-info protection)
router.post("/mp/workspaces/:id/messages", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, Boolean((req as any).user.isAdmin));
  if ("error" in check) return res.status(check.status).json({ error: check.error });

  const body = String(req.body?.body || "").trim();
  const attachmentUrl = safeUrl(req.body?.attachmentUrl);
  const voiceNoteUrl = safeUrl(req.body?.voiceNoteUrl);
  if (!body && !attachmentUrl && !voiceNoteUrl) return res.status(400).json({ error: "Message cannot be empty." });

  const settings = await getSettings();
  const mod = checkChatModeration(body, settings);
  if (mod.flagged) {
    return res.status(400).json({ error: mod.reason || "Message blocked by moderation rules." });
  }

  const ins = await pool.query(
    `INSERT INTO mp_workspace_messages (workspace_id, sender_id, body, attachment_url, voice_note_url)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, created_at`,
    [wsId, userId, body || "(Attachment)", attachmentUrl, voiceNoteUrl]
  );
  const w = check.workspace;
  const recipientId = Number(w.client_id) === userId ? Number(w.freelancer_id) : Number(w.client_id);
  await notify(recipientId, "New Workspace Message", `${body.slice(0, 80)}`, `/workspace/${wsId}`);
  res.status(201).json({ ok: true, id: ins.rows[0].id, createdAt: ins.rows[0].created_at });
});

// Hourly Time Tracker
router.post("/mp/workspaces/:id/time-entries", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, Boolean((req as any).user.isAdmin));
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;
  if (Number(w.freelancer_id) !== userId) return res.status(403).json({ error: "Only the freelancer can log time." });

  const description = String(req.body?.description || "").trim();
  const minutes = Math.max(1, Math.min(1440, Math.round(Number(req.body?.minutes || 0))));
  const hourlyRate = round2(Number(req.body?.hourlyRate || w.agreed_amount || 0));
  const amount = round2((minutes / 60) * hourlyRate);
  if (!description || minutes <= 0) return res.status(400).json({ error: "Provide work description and minutes logged." });

  const ins = await pool.query(
    `INSERT INTO mp_time_entries (workspace_id, freelancer_id, description, minutes, hourly_rate, amount)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [wsId, userId, description, minutes, hourlyRate, amount]
  );
  await logActivity(wsId, userId, "time_logged", `Logged ${minutes} min (${w.currency} ${amount.toFixed(2)}): ${description}`);
  res.status(201).json({ ok: true, id: ins.rows[0].id, amount });
});

// Complete / Cancel / Dispute / Mutual Review
router.post("/mp/workspaces/:id/complete", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, Boolean((req as any).user.isAdmin));
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;
  if (Number(w.client_id) !== userId && !(req as any).user.isAdmin) return res.status(403).json({ error: "Only the client can mark project completed." });

  await pool.query(`UPDATE mp_workspaces SET status = 'completed', completed_at = now() WHERE id = $1`, [wsId]);
  if (w.project_id) await pool.query(`UPDATE mp_projects SET status = 'completed', updated_at = now() WHERE id = $1`, [w.project_id]);
  await logActivity(wsId, userId, "completed", "Project marked as completed.");
  await refreshFreelancerStats(Number(w.freelancer_id));
  await notify(Number(w.freelancer_id), "Project Completed", `"${w.title}" is complete. Please leave a review!`, `/workspace/${wsId}`);
  res.json({ ok: true });
});

router.post("/mp/workspaces/:id/cancel", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, Boolean((req as any).user.isAdmin));
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;
  await pool.query(`UPDATE mp_workspaces SET status = 'cancelled' WHERE id = $1`, [wsId]);
  if (w.project_id) await pool.query(`UPDATE mp_projects SET status = 'cancelled', updated_at = now() WHERE id = $1`, [w.project_id]);
  await logActivity(wsId, userId, "cancelled", "Project cancelled.");
  await refreshFreelancerStats(Number(w.freelancer_id));
  res.json({ ok: true });
});

router.post("/mp/workspaces/:id/dispute", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, false);
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;
  const milestoneId = Number(req.body?.milestoneId || 0) || null;
  const reason = String(req.body?.reason || "").trim();
  const evidence = String(req.body?.evidence || "").trim();
  if (reason.length < 10) return res.status(400).json({ error: "Please explain the dispute clearly (at least 10 characters)." });

  const againstUser = Number(w.client_id) === userId ? Number(w.freelancer_id) : Number(w.client_id);
  const ins = await pool.query(
    `INSERT INTO mp_disputes (workspace_id, milestone_id, opened_by, against_user, reason, evidence, status)
     VALUES ($1,$2,$3,$4,$5,$6,'open') RETURNING id`,
    [wsId, milestoneId, userId, againstUser, reason, evidence]
  );
  await pool.query(`UPDATE mp_workspaces SET status = 'disputed' WHERE id = $1`, [wsId]);
  if (w.project_id) await pool.query(`UPDATE mp_projects SET status = 'disputed' WHERE id = $1`, [w.project_id]);
  await logActivity(wsId, userId, "dispute_opened", `Dispute opened: ${reason.slice(0, 120)}`);
  await notify(againstUser, "Dispute Opened", `A dispute was opened on "${w.title}". Admin will review.`, `/workspace/${wsId}`);
  res.status(201).json({ ok: true, id: ins.rows[0].id });
});

router.post("/mp/workspaces/:id/review", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const wsId = Number(req.params.id);
  const check = await loadWorkspaceAuthorized(wsId, userId, false);
  if ("error" in check) return res.status(check.status).json({ error: check.error });
  const w = check.workspace;
  const isClient = Number(w.client_id) === userId;
  const revieweeId = isClient ? Number(w.freelancer_id) : Number(w.client_id);
  const role = isClient ? "client_to_freelancer" : "freelancer_to_client";
  const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating || 5))));
  const communicationRating = Math.max(1, Math.min(5, Math.round(Number(req.body?.communicationRating || rating))));
  const qualityRating = Math.max(1, Math.min(5, Math.round(Number(req.body?.qualityRating || rating))));
  const timelinessRating = Math.max(1, Math.min(5, Math.round(Number(req.body?.timelinessRating || rating))));
  const comment = String(req.body?.comment || "").trim();

  await pool.query(
    `INSERT INTO mp_reviews (workspace_id, reviewer_id, reviewee_id, role, rating, communication_rating, quality_rating, timeliness_rating, comment)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (workspace_id, reviewer_id) DO UPDATE SET
       rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
    [wsId, userId, revieweeId, role, rating, communicationRating, qualityRating, timelinessRating, comment]
  );
  await logActivity(wsId, userId, "review_posted", `Left a ${rating}/5 review.`);
  await notify(revieweeId, "New Review Received", `You received a ${rating}/5 review on "${w.title}".`, `/workspace/${wsId}`);
  res.json({ ok: true });
});

// =========================================================================
// FAVORITES, SAVED SEARCHES, VERIFICATIONS, EXAMS, WALLET, INVOICES, NOTIFS
// =========================================================================

router.get("/mp/favorites", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(`SELECT target_type AS "targetType", target_id AS "targetId", created_at AS "createdAt" FROM mp_favorites WHERE user_id = $1 ORDER BY created_at DESC`, [userId]);
  res.json({ favorites: r.rows });
});

router.post("/mp/favorites/toggle", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const targetType = req.body?.targetType === "freelancer" ? "freelancer" : "project";
  const targetId = Number(req.body?.targetId || 0);
  if (!targetId) return res.status(400).json({ error: "Invalid target ID." });
  const existing = await pool.query(`SELECT id FROM mp_favorites WHERE user_id = $1 AND target_type = $2 AND target_id = $3 LIMIT 1`, [userId, targetType, targetId]);
  if (existing.rows[0]) {
    await pool.query(`DELETE FROM mp_favorites WHERE id = $1`, [existing.rows[0].id]);
    return res.json({ ok: true, favorited: false });
  }
  await pool.query(`INSERT INTO mp_favorites (user_id, target_type, target_id) VALUES ($1,$2,$3)`, [userId, targetType, targetId]);
  res.json({ ok: true, favorited: true });
});

router.get("/mp/saved-searches", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(`SELECT * FROM mp_saved_searches WHERE user_id = $1 ORDER BY created_at DESC`, [userId]);
  res.json({ searches: r.rows });
});

router.post("/mp/saved-searches", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const name = String(req.body?.name || "Saved Search").trim().slice(0, 80);
  const searchType = req.body?.searchType === "freelancers" ? "freelancers" : "projects";
  const queryJson = req.body?.query || {};
  const alertEnabled = req.body?.alertEnabled !== false;
  const ins = await pool.query(
    `INSERT INTO mp_saved_searches (user_id, name, search_type, query_json, alert_enabled) VALUES ($1,$2,$3,$4::jsonb,$5) RETURNING id`,
    [userId, name, searchType, JSON.stringify(queryJson), alertEnabled]
  );
  res.status(201).json({ ok: true, id: ins.rows[0].id });
});

router.delete("/mp/saved-searches/:id", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  await pool.query(`DELETE FROM mp_saved_searches WHERE id = $1 AND user_id = $2`, [Number(req.params.id), userId]);
  res.json({ ok: true });
});

router.get("/mp/verifications", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(`SELECT * FROM mp_verifications WHERE user_id = $1 ORDER BY created_at DESC`, [userId]);
  res.json({ verifications: r.rows });
});

router.post("/mp/verifications", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const type = String(req.body?.type || "").trim();
  if (!["email", "phone", "id", "payment"].includes(type)) return res.status(400).json({ error: "Invalid verification type." });
  const evidenceUrl = safeUrl(req.body?.evidenceUrl);
  const note = String(req.body?.note || "").trim().slice(0, 400);
  const ins = await pool.query(
    `INSERT INTO mp_verifications (user_id, type, status, evidence_url, note) VALUES ($1,$2,'pending',$3,$4) RETURNING id`,
    [userId, type, evidenceUrl, note]
  );
  res.status(201).json({ ok: true, id: ins.rows[0].id });
});

router.get("/mp/exams", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const r = await pool.query(
    `SELECT e.id, e.title, e.category_name, e.duration_minutes, e.pass_score, e.questions_json,
            (SELECT MAX(a.score) FROM mp_exam_attempts a WHERE a.exam_id = e.id AND a.user_id = $1) AS best_score,
            (SELECT BOOL_OR(a.passed) FROM mp_exam_attempts a WHERE a.exam_id = e.id AND a.user_id = $1) AS passed
     FROM mp_skill_exams e WHERE e.is_active = true ORDER BY e.id ASC`,
    [userId]
  );
  res.json({
    exams: r.rows.map((e: any) => ({
      id: e.id,
      title: e.title,
      categoryName: e.category_name,
      durationMinutes: Number(e.duration_minutes),
      passScore: Number(e.pass_score),
      bestScore: e.best_score !== null ? Number(e.best_score) : null,
      passed: Boolean(e.passed),
      // Never leak answer keys to the client
      questions: parseJsonArr<any>(e.questions_json).map((q: any) => ({ q: q.q, options: q.options })),
    })),
  });
});

router.post("/mp/exams/:id/submit", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const examId = Number(req.params.id);
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const eRes = await pool.query(`SELECT * FROM mp_skill_exams WHERE id = $1 LIMIT 1`, [examId]);
  const exam = eRes.rows[0];
  if (!exam) return res.status(404).json({ error: "Exam not found." });
  const questions = parseJsonArr<{ answer: number }>(exam.questions_json);
  let correct = 0;
  questions.forEach((q, idx) => {
    if (Number(answers[idx]) === Number(q.answer)) correct++;
  });
  const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;
  const passed = score >= Number(exam.pass_score || 70);
  await pool.query(
    `INSERT INTO mp_exam_attempts (exam_id, user_id, score, passed, answers_json) VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [examId, userId, score, passed, JSON.stringify(answers)]
  );
  res.json({ ok: true, score, passed, correct, total: questions.length });
});

router.get("/mp/wallet", requireAuth, async (req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const userId = (req as any).user.id;
  const settings = await getSettings();
  const uRes = await pool.query(`SELECT freelancer_balance, advertising_wallet FROM users WHERE id = $1 LIMIT 1`, [userId]);
  const pendingEscrow = await pool.query(
    `SELECT COALESCE(SUM(m.amount), 0) AS total FROM mp_milestones m JOIN mp_workspaces w ON w.id = m.workspace_id
     WHERE w.freelancer_id = $1 AND m.status IN ('funded','delivered','revision_requested')`,
    [userId]
  );
  const [ledger, withdrawals, invoices] = await Promise.all([
    pool.query(`SELECT * FROM mp_wallet_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [userId]),
    pool.query(`SELECT * FROM mp_withdrawals WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId]),
    pool.query(`SELECT * FROM mp_invoices WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [userId]),
  ]);
  res.json({
    availableBalance: Number(uRes.rows[0]?.freelancer_balance || 0),
    hiringWalletBalance: Number(uRes.rows[0]?.advertising_wallet || 0),
    pendingClearanceBalance: Number(pendingEscrow.rows[0]?.total || 0),
    withdrawalFeePct: settings.withdrawalFeePct,
    minWithdrawalAmount: settings.minWithdrawalAmount,
    ledger: ledger.rows,
    withdrawals: withdrawals.rows,
    invoices: invoices.rows,
  });
});

router.post("/mp/wallet/withdraw", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const settings = await getSettings();
  const amount = round2(Number(req.body?.amount || 0));
  const method = String(req.body?.method || "bank_transfer").trim();
  const destination = String(req.body?.destination || "").trim();
  if (amount < settings.minWithdrawalAmount) {
    return res.status(400).json({ error: `Minimum withdrawal is $${settings.minWithdrawalAmount.toFixed(2)}.` });
  }
  if (destination.length < 5) return res.status(400).json({ error: "Enter valid payout destination details." });

  const fee = round2((amount * settings.withdrawalFeePct) / 100);
  const netAmount = round2(amount - fee);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const uRes = await client.query(`SELECT freelancer_balance FROM users WHERE id = $1 FOR UPDATE`, [userId]);
    const avail = round2(Number(uRes.rows[0]?.freelancer_balance || 0));
    if (avail < amount) throw new Error(`Insufficient available freelancer balance ($${avail.toFixed(2)}).`);

    await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance - $1)::numeric, 2) WHERE id = $2`, [amount, userId]);
    const ins = await client.query(
      `INSERT INTO mp_withdrawals (user_id, amount, fee, net_amount, currency, method, destination, status)
       VALUES ($1,$2,$3,$4,'USD',$5,$6,'pending') RETURNING id`,
      [userId, amount, fee, netAmount, method, destination]
    );
    await client.query(
      `INSERT INTO mp_wallet_ledger (user_id, direction, amount, fee, currency, source_type, source_id, description)
       VALUES ($1,'debit',$2,$3,'USD','withdrawal',$4,$5)`,
      [userId, amount, fee, ins.rows[0].id, `Withdrawal request (${method}) — net $${netAmount.toFixed(2)}`]
    );
    await client.query("COMMIT");
    res.status(201).json({ ok: true, id: ins.rows[0].id, amount, fee, netAmount });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not submit withdrawal." });
  } finally {
    client.release();
  }
});

router.get("/mp/invoices", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(`SELECT * FROM mp_invoices WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`, [userId]);
  res.json({ invoices: r.rows });
});

router.get("/mp/notifications", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const r = await pool.query(`SELECT * FROM mp_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 40`, [userId]);
  res.json({ notifications: r.rows });
});

router.post("/mp/notifications/read", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  await pool.query(`UPDATE mp_notifications SET is_read = true WHERE user_id = $1`, [userId]);
  res.json({ ok: true });
});

router.post("/mp/reports", requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const targetType = String(req.body?.targetType || "project").trim();
  const targetId = Number(req.body?.targetId || 0);
  const reason = String(req.body?.reason || "").trim();
  if (!targetId || reason.length < 5) return res.status(400).json({ error: "Provide target and reason." });
  await pool.query(`INSERT INTO mp_reports (reporter_id, target_type, target_id, reason) VALUES ($1,$2,$3,$4)`, [userId, targetType, targetId, reason]);
  res.json({ ok: true });
});

// =========================================================================
// ADMIN PANEL ENDPOINTS
// =========================================================================

router.get("/mp/admin/overview", requireAdmin, async (_req: Request, res: Response) => {
  await ensureFreelanceMarketplaceSchema();
  const [projects, bids, contests, services, disputes, withdrawals, verifications, reports, skills, cats] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_projects`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_bids`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_contests`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_services`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_disputes WHERE status = 'open'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_withdrawals WHERE status = 'pending'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_verifications WHERE status = 'pending'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_reports WHERE status = 'open'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_skills`),
    pool.query(`SELECT COUNT(*)::int AS c FROM mp_categories`),
  ]);
  res.json({
    overview: {
      projects: projects.rows[0].c,
      bids: bids.rows[0].c,
      contests: contests.rows[0].c,
      services: services.rows[0].c,
      openDisputes: disputes.rows[0].c,
      pendingWithdrawals: withdrawals.rows[0].c,
      pendingVerifications: verifications.rows[0].c,
      openReports: reports.rows[0].c,
      skills: skills.rows[0].c,
      categories: cats.rows[0].c,
    },
  });
});

router.get("/mp/admin/settings", requireAdmin, async (_req: Request, res: Response) => {
  res.json({ settings: await getSettings() });
});

router.put("/mp/admin/settings", requireAdmin, async (req: Request, res: Response) => {
  const current = await getSettings();
  const body = req.body || {};
  const next: MarketplaceSettings = {
    clientFeePct: Math.max(0, Math.min(50, Number(body.clientFeePct ?? current.clientFeePct))),
    freelancerFeePct: Math.max(0, Math.min(50, Number(body.freelancerFeePct ?? current.freelancerFeePct))),
    contestFeePct: Math.max(0, Math.min(50, Number(body.contestFeePct ?? current.contestFeePct))),
    withdrawalFeePct: Math.max(0, Math.min(30, Number(body.withdrawalFeePct ?? current.withdrawalFeePct))),
    featuredProjectFee: Math.max(0, Number(body.featuredProjectFee ?? current.featuredProjectFee)),
    urgentProjectFee: Math.max(0, Number(body.urgentProjectFee ?? current.urgentProjectFee)),
    privateProjectFee: Math.max(0, Number(body.privateProjectFee ?? current.privateProjectFee)),
    sealedProjectFee: Math.max(0, Number(body.sealedProjectFee ?? current.sealedProjectFee)),
    ndaProjectFee: Math.max(0, Number(body.ndaProjectFee ?? current.ndaProjectFee)),
    featuredBidFee: Math.max(0, Number(body.featuredBidFee ?? current.featuredBidFee)),
    sealedBidFee: Math.max(0, Number(body.sealedBidFee ?? current.sealedBidFee)),
    sponsoredBidFee: Math.max(0, Number(body.sponsoredBidFee ?? current.sponsoredBidFee)),
    escrowHoldDays: Math.max(0, Number(body.escrowHoldDays ?? current.escrowHoldDays)),
    minWithdrawalAmount: Math.max(1, Number(body.minWithdrawalAmount ?? current.minWithdrawalAmount)),
    bannedWords: Array.isArray(body.bannedWords)
      ? body.bannedWords.map((w: any) => String(w || "").trim()).filter(Boolean)
      : current.bannedWords,
    blockContactInfoInChat: body.blockContactInfoInChat !== undefined ? Boolean(body.blockContactInfoInChat) : current.blockContactInfoInChat,
  };
  await pool.query(
    `INSERT INTO mp_settings (key, value_json, updated_at) VALUES ('config', $1::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = now()`,
    [JSON.stringify(next)]
  );
  res.json({ ok: true, settings: next });
});

router.post("/mp/admin/categories", requireAdmin, async (req: Request, res: Response) => {
  const name = String(req.body?.name || "").trim();
  const description = String(req.body?.description || "").trim();
  if (!name) return res.status(400).json({ error: "Category name is required." });
  const slug = slugifyMarketplace(name);
  const r = await pool.query(
    `INSERT INTO mp_categories (name, slug, description) VALUES ($1,$2,$3) RETURNING *`,
    [name, slug, description]
  );
  res.status(201).json({ ok: true, category: r.rows[0] });
});

router.delete("/mp/admin/categories/:id", requireAdmin, async (req: Request, res: Response) => {
  await pool.query(`DELETE FROM mp_categories WHERE id = $1`, [Number(req.params.id)]);
  res.json({ ok: true });
});

router.post("/mp/admin/skills", requireAdmin, async (req: Request, res: Response) => {
  const name = String(req.body?.name || "").trim();
  const categoryId = Number(req.body?.categoryId || 0);
  if (!name || !categoryId) return res.status(400).json({ error: "Skill name and category are required." });
  const slug = slugifyMarketplace(name);
  const r = await pool.query(
    `INSERT INTO mp_skills (category_id, name, slug) VALUES ($1,$2,$3)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, category_id = EXCLUDED.category_id, is_active = true
     RETURNING id, name, slug, category_id AS "categoryId"`,
    [categoryId, name, slug]
  );
  res.status(201).json({ ok: true, skill: r.rows[0] });
});

router.patch("/mp/admin/skills/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const name = String(req.body?.name || "").trim();
  const categoryId = Number(req.body?.categoryId || 0);
  await pool.query(
    `UPDATE mp_skills SET name = COALESCE(NULLIF($1,''), name), category_id = COALESCE(NULLIF($2,0), category_id) WHERE id = $3`,
    [name, categoryId, id]
  );
  res.json({ ok: true });
});

router.delete("/mp/admin/skills/:id", requireAdmin, async (req: Request, res: Response) => {
  await pool.query(`DELETE FROM mp_skills WHERE id = $1`, [Number(req.params.id)]);
  res.json({ ok: true });
});

router.patch("/mp/admin/plans/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  await pool.query(
    `UPDATE mp_membership_plans
     SET monthly_price = $1, bid_limit = $2, max_skills = $3, featured_bids = $4, sealed_bids = $5,
         fee_pct_override = $6, profile_boost = $7, updated_at = now()
     WHERE id = $8`,
    [
      round2(Number(b.monthlyPrice || 0)),
      Math.max(1, Math.round(Number(b.bidLimit || 8))),
      Math.max(1, Math.round(Number(b.maxSkills || 10))),
      Math.max(0, Math.round(Number(b.featuredBids || 0))),
      Math.max(0, Math.round(Number(b.sealedBids || 0))),
      b.feePctOverride === null || b.feePctOverride === "" ? null : Number(b.feePctOverride),
      Boolean(b.profileBoost),
      id,
    ]
  );
  res.json({ ok: true });
});

router.get("/mp/admin/disputes", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT d.*, w.title AS workspace_title, m.title AS milestone_title, m.amount AS milestone_amount, m.currency,
            ou.first_name AS o_first, ou.last_name AS o_last,
            au.first_name AS a_first, au.last_name AS a_last
     FROM mp_disputes d
     JOIN mp_workspaces w ON w.id = d.workspace_id
     LEFT JOIN mp_milestones m ON m.id = d.milestone_id
     JOIN users ou ON ou.id = d.opened_by
     JOIN users au ON au.id = d.against_user
     ORDER BY (d.status = 'open') DESC, d.created_at DESC`
  );
  res.json({ disputes: r.rows });
});

router.post("/mp/admin/disputes/:id/resolve", requireAdmin, async (req: Request, res: Response) => {
  const adminId = (req as any).user.id;
  const disputeId = Number(req.params.id);
  const decision = String(req.body?.decision || ""); // "refund_client" | "release_freelancer" | "dismiss"
  const note = String(req.body?.note || "").trim();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dRes = await client.query(`SELECT d.*, w.client_id, w.freelancer_id FROM mp_disputes d JOIN mp_workspaces w ON w.id = d.workspace_id WHERE d.id = $1 FOR UPDATE`, [disputeId]);
    const d = dRes.rows[0];
    if (!d) throw new Error("Dispute not found.");
    if (d.status !== "open") throw new Error("Dispute already resolved.");

    if (d.milestone_id && decision === "refund_client") {
      const mRes = await client.query(`SELECT * FROM mp_milestones WHERE id = $1 FOR UPDATE`, [d.milestone_id]);
      const m = mRes.rows[0];
      if (m && ["funded", "delivered", "revision_requested"].includes(m.status)) {
        await client.query(`UPDATE mp_milestones SET status = 'refunded', refunded_at = now() WHERE id = $1`, [m.id]);
        await client.query(`UPDATE users SET advertising_wallet = ROUND((advertising_wallet + $1)::numeric, 2) WHERE id = $2`, [Number(m.amount), d.client_id]);
      }
    } else if (d.milestone_id && decision === "release_freelancer") {
      const mRes = await client.query(`SELECT * FROM mp_milestones WHERE id = $1 FOR UPDATE`, [d.milestone_id]);
      const m = mRes.rows[0];
      if (m && ["funded", "delivered", "revision_requested"].includes(m.status)) {
        const net = round2(Number(m.amount) - Number(m.freelancer_fee || 0));
        await client.query(`UPDATE mp_milestones SET status = 'released', released_at = now() WHERE id = $1`, [m.id]);
        await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance + $1)::numeric, 2) WHERE id = $2`, [net, d.freelancer_id]);
      }
    }

    await client.query(
      `UPDATE mp_disputes SET status = 'resolved', admin_resolution = $1, resolution_note = $2, resolved_by = $3, resolved_at = now() WHERE id = $4`,
      [decision, note, adminId, disputeId]
    );
    await client.query(`UPDATE mp_workspaces SET status = 'active' WHERE id = $1 AND status = 'disputed'`, [d.workspace_id]);
    await client.query("COMMIT");
    await notify(Number(d.client_id), "Dispute Resolved", `Admin resolved the dispute (${decision.replace(/_/g, " ")}). ${note}`, `/workspace/${d.workspace_id}`);
    await notify(Number(d.freelancer_id), "Dispute Resolved", `Admin resolved the dispute (${decision.replace(/_/g, " ")}). ${note}`, `/workspace/${d.workspace_id}`);
    res.json({ ok: true });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message || "Could not resolve dispute." });
  } finally {
    client.release();
  }
});

router.get("/mp/admin/verifications", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT v.*, u.email, u.first_name, u.last_name FROM mp_verifications v JOIN users u ON u.id = v.user_id ORDER BY (v.status = 'pending') DESC, v.created_at DESC`
  );
  res.json({ verifications: r.rows });
});

router.post("/mp/admin/verifications/:id/review", requireAdmin, async (req: Request, res: Response) => {
  const adminId = (req as any).user.id;
  const id = Number(req.params.id);
  const status = req.body?.status === "approved" ? "approved" : "rejected";
  const r = await pool.query(
    `UPDATE mp_verifications SET status = $1, reviewed_by = $2, reviewed_at = now() WHERE id = $3 RETURNING user_id, type`,
    [status, adminId, id]
  );
  if (r.rows[0] && status === "approved" && (r.rows[0].type === "id" || r.rows[0].type === "payment")) {
    await pool.query(`UPDATE users SET client_verified = true WHERE id = $1`, [r.rows[0].user_id]);
  }
  res.json({ ok: true });
});

router.get("/mp/admin/withdrawals", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT w.*, u.email, u.first_name, u.last_name FROM mp_withdrawals w JOIN users u ON u.id = w.user_id ORDER BY (w.status = 'pending') DESC, w.created_at DESC`
  );
  res.json({ withdrawals: r.rows });
});

router.post("/mp/admin/withdrawals/:id/review", requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const status = req.body?.status === "paid" ? "paid" : "rejected";
  const note = String(req.body?.note || "").trim();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(`SELECT * FROM mp_withdrawals WHERE id = $1 FOR UPDATE`, [id]);
    const w = r.rows[0];
    if (!w) throw new Error("Withdrawal not found.");
    if (w.status !== "pending") throw new Error("Already processed.");
    if (status === "rejected") {
      await client.query(`UPDATE users SET freelancer_balance = ROUND((freelancer_balance + $1)::numeric, 2) WHERE id = $2`, [Number(w.amount), w.user_id]);
    }
    await client.query(`UPDATE mp_withdrawals SET status = $1, admin_note = $2, processed_at = now() WHERE id = $3`, [status, note, id]);
    await client.query("COMMIT");
    await notify(Number(w.user_id), `Withdrawal ${status === "paid" ? "Approved & Paid" : "Rejected"}`, note || `Status updated to ${status}.`, `/freelancer/dashboard`);
    res.json({ ok: true });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.get("/mp/admin/reports", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT rp.*, u.email AS reporter_email FROM mp_reports rp JOIN users u ON u.id = rp.reporter_id ORDER BY (rp.status = 'open') DESC, rp.created_at DESC`
  );
  res.json({ reports: r.rows });
});

router.post("/mp/admin/reports/:id/resolve", requireAdmin, async (req: Request, res: Response) => {
  await pool.query(`UPDATE mp_reports SET status = 'resolved', admin_note = $1 WHERE id = $2`, [String(req.body?.note || "Resolved"), Number(req.params.id)]);
  res.json({ ok: true });
});

router.get("/mp/admin/projects", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT p.id, p.title, p.status, p.budget_type, p.budget_min, p.budget_max, p.currency, p.is_featured, p.created_at,
            u.email AS client_email,
            (SELECT COUNT(*)::int FROM mp_bids b WHERE b.project_id = p.id) AS bids_count
     FROM mp_projects p JOIN users u ON u.id = p.client_id ORDER BY p.created_at DESC LIMIT 100`
  );
  res.json({ projects: r.rows });
});

router.patch("/mp/admin/projects/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || "").trim();
  const allowed = new Set(["open", "awarded", "in_progress", "completed", "cancelled", "disputed"]);
  if (status && allowed.has(status)) {
    await pool.query(`UPDATE mp_projects SET status = $1, updated_at = now() WHERE id = $2`, [status, id]);
  }
  res.json({ ok: true });
});

router.get("/mp/admin/contests", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT c.id, c.title, c.status, c.prize_amount, c.currency, c.deadline, c.created_at,
            u.email AS client_email,
            (SELECT COUNT(*)::int FROM mp_contest_entries e WHERE e.contest_id = c.id) AS entries_count
     FROM mp_contests c JOIN users u ON u.id = c.client_id ORDER BY c.created_at DESC LIMIT 100`
  );
  res.json({ contests: r.rows });
});

router.delete("/mp/admin/contests/:id", requireAdmin, async (req: Request, res: Response) => {
  await pool.query(`DELETE FROM mp_contests WHERE id = $1`, [Number(req.params.id)]);
  res.json({ ok: true });
});

router.get("/mp/admin/plans", requireAdmin, async (_req: Request, res: Response) => {
  const r = await pool.query(
    `SELECT id, slug, name, monthly_price AS "monthlyPrice", bid_limit AS "bidLimit",
            max_skills AS "maxSkills", featured_bids AS "featuredBids", sealed_bids AS "sealedBids",
            fee_pct_override AS "feePctOverride", profile_boost AS "profileBoost",
            description, sort_order AS "sortOrder", is_active AS "isActive"
     FROM mp_membership_plans ORDER BY sort_order ASC`
  );
  res.json({ plans: r.rows });
});

export default router;
