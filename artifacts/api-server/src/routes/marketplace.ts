import { runTaskNestSocialAI, aiVerifySocialJob } from "../lib/social-verifier";
import { Router } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "@workspace/db";
import { requireAdmin, requireAdvertiser, requireAuth, requireEarner } from "../lib/auth-middleware";
import { sendNewTaskBroadcastEmail } from "../lib/email";
import { sendWebPushToAll } from "../lib/web-push";
import { getUserEmailPreferences, updateUserEmailPreferences } from "../lib/email-preferences";
import { verifyTaskScreenshotWithExistingAI } from "../lib/ai-verify";
import { getBlockedUserIds, notifyFollowersOnPost } from "./social-block-report";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";
import { getAppBaseUrl } from "../lib/paystack";
import { formatCurrencyValue, getCurrencyForCountry } from "../lib/country-currencies";
import { getRateSafe, roundLocalMinimum } from "../lib/payment-settings";
import {
  estimateUsdToCrypto,
  getNowpaymentsDepositMinimumUsd,
  getNowpaymentsWithdrawMinimumUsd,
  normalizeNowpaymentsCoin,
} from "../lib/nowpayments";

import { getFeeSettings } from "../lib/fee-settings";

const router = Router();
export function roundMoney(val: any): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return 0;
  return Math.round(num * 100) / 100;
}
(globalThis as any).roundMoney = roundMoney;

export const DEPOSIT_COMMISSION_RATE = 0; // Default 0% deposit fee (dynamic from DB)
export const WITHDRAW_COMMISSION_RATE = 0.15; // Default 15% withdrawal commission (dynamic from DB)
const MIN_PAYOUT = 1;

function splitWithRate(amount: number, rate: number): { adminCut: number; userAmount: number } {
  const adminCut = rate > 0 ? roundMoney(amount * rate) : 0;
  const userAmount = roundMoney(amount - adminCut);
  return { adminCut, userAmount };
}

async function recordAdminCut(
  client: any,
  type: string,
  referenceId: number | string,
  grossAmount: number,
  adminCut: number,
  netAmount: number,
  userId?: number | null,
  ratePercent?: number,
) {
  const runSafe = async (q: string, p: any[]) => {
    await client.query("SAVEPOINT rec_adm_sp");
    try {
      await client.query(q, p);
      await client.query("RELEASE SAVEPOINT rec_adm_sp");
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT rec_adm_sp");
    }
  };
  if (adminCut > 0) {
    await runSafe(
      `INSERT INTO admin_balances (id, balance, commission_balance, updated_at)
       VALUES (1, $1::numeric, $1::numeric, now())
       ON CONFLICT (id) DO UPDATE SET
         balance = admin_balances.balance + $1::numeric,
         commission_balance = COALESCE(admin_balances.commission_balance, 0) + $1::numeric,
         updated_at = now()`,
      [adminCut],
    );
    if (userId) {
      await runSafe(
        `UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true AND id != $2`,
        [adminCut, userId],
      );
    } else {
      await runSafe(
        `UPDATE users SET balance = balance + $1::numeric WHERE is_admin = true`,
        [adminCut],
      );
    }
    const pctText = ratePercent !== undefined ? `${ratePercent}%` : "";
    const rateLabel =
      type === "deposit"
        ? `${pctText ? pctText + " " : ""}deposit fee`
        : `${pctText ? pctText + " " : ""}withdrawal commission`;
    await runSafe(
      `INSERT INTO admin_wallet_transactions (type, amount, description)
       VALUES ('commission', $1::numeric, $2::text)`,
      [adminCut, `Administrator commission (${rateLabel}) — ref #${referenceId}`],
    );
  }
  await runSafe(
    `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets)
     VALUES ($1, $2::text, $3::numeric, $4::numeric, $5::numeric)`,
    [userId ?? null, type, grossAmount, adminCut, netAmount],
  );
}

export const MARKETPLACE_TASK_TYPES = [
  // ── Social Tasks ──
  "Follow on Instagram",
  "Like Instagram Post",
  "Comment on Instagram Post",
  "Follow on Facebook Page",
  "Like Facebook Post",
  "Share Facebook Post",
  "Follow on Twitter / X",
  "Like Tweet on X",
  "Retweet on X",
  "Follow on TikTok",
  "Like TikTok Video",
  "Follow on YouTube Channel",
  "Like YouTube Video",
  "Watch YouTube Video 60s",
  "Join Telegram Channel",
  "Join Telegram Group",
  "Follow on Threads",
  "Connect on LinkedIn",
  "Follow on Snapchat",

  // ── Comments Tasks ──
  // TikTok Comments
  "TikTok Custom Comments",
  "TikTok Random Comments",
  "TikTok Emoji Comments",
  "TikTok Positive Comments",
  // Facebook Comments
  "Facebook Custom Comments",
  "Facebook Random Comments",
  "Facebook Sticker Comments",
  "Facebook Tag Friends Comments",
  // Instagram Comments
  "Instagram Custom Comments",
  "Instagram Random Comments",
  "Instagram Emoji Comments",
  // YouTube Comments
  "YouTube Custom Comments",
  "YouTube Random Comments",
  // Other Comments
  "X / Twitter Comments / Replies",
  "LinkedIn Post Comments",
  "Reddit Comments",
  "Telegram Post Comments",
  "Threads Comments",
  "Google Maps Custom Comments / Reviews",
  "Play Store App Reviews / Comments",
  "Website Blog Comments",
  "Quora Answer Upvotes + Comments",
  "Discord Comments / Chat",
  "Snapchat Story Replies",

  // ── App & Website Tasks ──
  "Download App from Play Store",
  "Install App and Register",
  "Rate 5 Stars on Play Store",
  "Visit Website 1 Minute",
  "Sign Up on Website",
  "Watch Video Ad 30s",

  // ── Engagement Tasks ──
  "Join WhatsApp Channel",
  "Join Discord Server",
  "Upvote on Reddit",
  "Review on Google",
  "Refer a Friend",

  // ── Additional & Custom ──
  "YouTube Watch & Subscribe",
  "Survey/Questionnaire",
  "Review on Google/Trustpilot",
  "Other (Custom)",
] as const;

const taskTypeSet = new Set<string>(MARKETPLACE_TASK_TYPES);

function publicTask(row: any) {
  const approvalType = row.approval_type === "manual" ? "manual" : "auto";
  const itemType = row.item_type === "microjob" ? "microjob" : "task";
  return {
    id: row.id,
    creatorId: row.creator_id,
    title: row.title,
    taskType: row.task_type,
    itemType,
    item_type: itemType,
    description: row.description,
    proofType: row.proof_type,
    taskUrl: row.task_url ?? null,
    isSocialTask: Boolean(row.is_social_task),
    platform: row.social_platform ?? null,
    socialPlatform: row.social_platform ?? null,
    targetUsername: row.target_username ?? null,
    targetLink: row.target_link ?? null,
    requirementText: row.requirement_text ?? null,
    verificationMode: row.verification_mode ?? (row.approval_type === "manual" ? "manual" : "auto"),
    workersNeeded: Number(row.workers_needed),
    workersCompleted: Number(row.workers_completed),
    payPerTask: Number(row.pay_per_task),
    totalCost: Number(row.total_cost),
    lockedBudget: Number(row.locked_budget ?? row.total_cost ?? 0),
    approvalType,
    approval_type: approvalType,
    status: row.status,
    createdAt: row.created_at,
    creatorName: row.creator_name ?? "Verified advertiser",
    creatorUsername: row.creator_username ?? null,
    creatorAvatar: row.creator_avatar ?? null,
    commentsCount: Number(row.comments_count ?? 0),
    proofsRequired: Number(row.proofs_required ?? 1),
    proof_requirements: Array.isArray(row.proof_requirements) ? row.proof_requirements : (typeof row.proof_requirements === "string" ? JSON.parse(row.proof_requirements || "[]") : []),
    proofRequirements: Array.isArray(row.proof_requirements) ? row.proof_requirements : (typeof row.proof_requirements === "string" ? JSON.parse(row.proof_requirements || "[]") : []),
  };
}

function getNumber(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

router.get("/marketplace/wallets", requireAuth, async (req, res) => {
  const result = await pool.query(
    `SELECT balance, advertising_wallet, payout_address, is_admin FROM users WHERE id = $1 LIMIT 1`,
    [req.session.userId],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({
    earningWallet: Number(result.rows[0].balance),
    advertisingWallet: Number(result.rows[0].advertising_wallet),
    adminWallet: req.session.isAdmin ? Number((await pool.query(`SELECT balance FROM admin_balances WHERE id = 1`)).rows[0]?.balance ?? 0) : null,
    payoutAddress: result.rows[0].payout_address,
  });
});

router.get("/marketplace/task-prices", async (_req, res) => {
  const pricing = await pool.query(`SELECT key, value FROM settings WHERE key IN ('task_price', 'task_prices')`);
  const pricingMap = Object.fromEntries(pricing.rows.map((row: any) => [row.key, row.value]));
  let priceByType: Record<string, number> = {};
  try { priceByType = JSON.parse(pricingMap.task_prices ?? "{}"); } catch { priceByType = {}; }
  const defaultPrice = getNumber(pricingMap.task_price ?? "0.70");
  res.json({ defaultPrice, prices: priceByType });
});

router.get(["/marketplace/tasks", "/marketplace/microjobs"], async (req, res) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const type = String(req.query.type ?? "").trim();
    const isMicrojobRoute = req.path.includes("microjob");
    const itemTypeQuery = String(req.query.item_type || req.query.itemType || (isMicrojobRoute ? "microjob" : "")).trim().toLowerCase();

    const values: unknown[] = [];
    const clauses: string[] = [
      `t.status IN ('approved', 'active')`,
      `t.workers_completed < t.workers_needed`
    ];

    if (itemTypeQuery === "microjob") {
      values.push("microjob");
      clauses.push(`COALESCE(t.item_type, 'task') = $${values.length}`);
    } else if (itemTypeQuery === "task" || (!isMicrojobRoute && !req.query.all)) {
      values.push("task");
      clauses.push(`COALESCE(t.item_type, 'task') = $${values.length}`);
    }

    if (search) {
      values.push(`%${search}%`);
      const searchParam = values.length;
      clauses.push(`(t.title ILIKE $${searchParam} OR t.description ILIKE $${searchParam})`);
    }

    if (type && taskTypeSet.has(type)) {
      values.push(type);
      clauses.push(`t.task_type = $${values.length}`);
    }

    if (req.query.creatorId) {
      values.push(Number(req.query.creatorId));
      clauses.push(`t.creator_id = $${values.length}`);
    }

    // Filter out posts from blocked users and creators who blocked current user
    const viewerId = (req as any).session?.userId;
    if (viewerId) {
      const blockedIds = await getBlockedUserIds(viewerId);
      if (blockedIds.length > 0) {
        values.push(blockedIds);
        clauses.push(`t.creator_id != ALL($${values.length})`);
      }
    }

    const query = `
      SELECT t.*, 
             COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.username, 'Verified advertiser') AS creator_name,
             u.username AS creator_username,
             u.avatar_url AS creator_avatar,
             (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) AS comments_count
      FROM marketplace_tasks t
      LEFT JOIN users u ON u.id = t.creator_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY t.created_at DESC
    `;

    const result = await pool.query(query, values);
    res.json(result.rows.map(publicTask));
  } catch (err: any) {
    console.error("Error loading marketplace tasks:", err);
    res.status(500).json({ error: "Failed to load tasks", message: err?.message });
  }
});

router.get(["/marketplace/tasks/:id", "/marketplace/microjobs/:id"], async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.*, 
              COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.username, 'Verified advertiser') AS creator_name,
              u.username AS creator_username,
              u.avatar_url AS creator_avatar,
              (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) AS comments_count
       FROM marketplace_tasks t
       LEFT JOIN users u ON u.id = t.creator_id
       WHERE t.id = $1 LIMIT 1`,
      [Number(req.params.id)],
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: "Task not found" });
      return;
    }
    res.json(publicTask(result.rows[0]));
  } catch (err: any) {
    console.error("Error loading task details:", err);
    res.status(500).json({ error: "Failed to load task", message: err?.message });
  }
});


const handleCreateTask = async (req: any, res: any) => {
  const { title, taskType, description, proofType, workersNeeded, approvalType, approval_type, taskUrl, url, isSocialTask, platform, targetUsername, targetLink, requirementText, verificationMode } = req.body ?? {};
  const proofsRequired = Math.min(5, Math.max(1, parseInt(req.body.proofs_required || req.body.proofsRequired || "1", 10)));
  const proofRequirements = Array.isArray(req.body.proof_requirements || req.body.proofRequirements)
    ? (req.body.proof_requirements || req.body.proofRequirements)
    : (typeof req.body.proof_requirements === "string" ? JSON.parse(req.body.proof_requirements || "[]") : []);
  const rawItemType = String(req.body.item_type || req.body.itemType || (req.path.includes("microjob") ? "microjob" : "task")).toLowerCase();
  const itemType = rawItemType === "microjob" ? "microjob" : "task";
  const workers = getNumber(workersNeeded);
  const resolvedApprovalType = (approvalType ?? approval_type) === "manual" ? "manual" : "auto";
  const resolvedTaskUrl = String(taskUrl ?? url ?? "").trim() || null;
  const isSocial = Boolean(isSocialTask || req.body.is_social_task);
  const socialPlat = isSocial ? String(platform || req.body.socialPlatform || "").trim() || null : null;
  const targetUser = isSocial ? String(targetUsername || req.body.target_username || "").trim() || null : null;
  const targetLnk = isSocial ? String(targetLink || req.body.target_link || "").trim() || null : null;
  const reqText = isSocial ? String(requirementText || req.body.requirement_text || "").trim() || null : null;
  const verMode = isSocial ? String(verificationMode || req.body.verification_mode || (resolvedApprovalType === "manual" ? "manual" : "auto")).trim() : resolvedApprovalType;

  const pricing = await pool.query(`SELECT key, value, admin_pricing_task, admin_pricing_microjob FROM settings WHERE id = 1 LIMIT 1`);
  const pricingRow = pricing.rows[0] || {};
  const pricingMap: Record<string, any> = {};
  if (pricingRow.key) pricingMap[pricingRow.key] = pricingRow.value;

  let priceByType: Record<string, number> = {};
  try { priceByType = JSON.parse(pricingMap.task_prices ?? "{}"); } catch { priceByType = {}; }

  const userPay = getNumber(req.body.payPerTask || req.body.pay_per_task);
  const adminSetPrice = itemType === "microjob"
    ? (pricingRow.admin_pricing_microjob ? getNumber(pricingRow.admin_pricing_microjob) : null)
    : (pricingRow.admin_pricing_task ? getNumber(pricingRow.admin_pricing_task) : null);

  const pay = Number.isFinite(userPay) && userPay >= 0.01
    ? userPay
    : (adminSetPrice || getNumber(priceByType[taskType] ?? pricingMap.task_price ?? (itemType === "microjob" ? "0.50" : "0.70")));

  if (!title?.trim() || !description?.trim() || !taskTypeSet.has(taskType) || !["screenshot", "link", "text"].includes(proofType)) {
    res.status(400).json({ error: "Title, task type, description, and proof type are required" });
    return;
  }
  if (!Number.isInteger(workers) || workers < 1 || workers > 100000 || !Number.isFinite(pay) || pay < 0.01) {
    res.status(400).json({ error: "Workers value is invalid" });
    return;
  }

  const totalCost = Number((workers * pay).toFixed(2));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const wallet = req.session.isAdmin
      ? await client.query(`SELECT balance AS advertising_wallet FROM admin_balances WHERE id = 1 FOR UPDATE`)
      : await client.query(`SELECT advertising_wallet FROM users WHERE id = $1 FOR UPDATE`, [req.session.userId]);
    if (!wallet.rows[0] || Number(wallet.rows[0].advertising_wallet) < totalCost) {
      await client.query("ROLLBACK");
      res.status(402).json({ error: "Advertising Wallet balance is too low", required: totalCost });
      return;
    }

    if (req.session.isAdmin) {
      await client.query(`UPDATE admin_balances SET balance = balance - $1, updated_at = now() WHERE id = 1`, [totalCost]);
      await client.query(`INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('task_spend', $1, $2)`, [totalCost, `Funding ${itemType}: ${title.trim()}`]);
    } else {
      await client.query(`UPDATE users SET advertising_wallet = advertising_wallet - $1 WHERE id = $2`, [totalCost, req.session.userId]);
    }

    const created = await client.query(
      `INSERT INTO marketplace_tasks
       (creator_id, title, task_type, item_type, description, proof_type, task_url, is_social_task, social_platform, target_username, target_link, requirement_text, verification_mode, workers_needed, pay_per_task, total_cost, locked_budget, approval_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'approved') RETURNING *`,
      [req.session.userId, title.trim(), taskType, itemType, description.trim(), proofType, resolvedTaskUrl, isSocial, socialPlat, targetUser, targetLnk, reqText, verMode, workers, pay, totalCost, totalCost, resolvedApprovalType],
    );

    const taskRecord = created.rows[0];

    // Also save in custom_tasks table with approval_type = "auto" or "manual" and locked_budget
    await client.query(
      `INSERT INTO custom_tasks
       (id, creator_id, title, task_type, item_type, description, proof_type, task_url, is_social_task, social_platform, target_username, target_link, requirement_text, verification_mode, workers_needed, workers_completed, pay_per_task, total_cost, locked_budget, approval_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0, $15, $16, $17, $18, 'approved')
       ON CONFLICT (id) DO UPDATE SET approval_type = EXCLUDED.approval_type, locked_budget = EXCLUDED.locked_budget, is_social_task = EXCLUDED.is_social_task, verification_mode = EXCLUDED.verification_mode`,
      [taskRecord.id, req.session.userId, title.trim(), taskType, itemType, description.trim(), proofType, resolvedTaskUrl, isSocial, socialPlat, targetUser, targetLnk, reqText, verMode, workers, pay, totalCost, totalCost, resolvedApprovalType]
    );
    await client.query("COMMIT");
    res.status(201).json(publicTask(taskRecord));

    // Notify followers of new post
    notifyFollowersOnPost(req.session.userId, itemType, title.trim()).catch(() => {});

    // Asynchronously notify users about the newly posted task via inbox push notification & email
    (async () => {
      try {
        const notifTitle = `⚡ New Task Available: ${taskRecord.title}`;
        const notifMessage = `A new ${taskRecord.task_type} task paying ${Number(taskRecord.pay_per_task).toFixed(2)} is available! Complete it now to earn rewards.`;
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
           SELECT id, $1, $2, 'new_task', false, now()
           FROM users
           WHERE is_banned = false AND id != $3
           LIMIT 1000`,
          [notifTitle, notifMessage, req.session.userId]
        );

        sendWebPushToAll({
          title: notifTitle,
          body: notifMessage,
          url: taskRecord.item_type === "microjob" ? "/microjobs" : "/tasks",
          category: "tasks",
          tag: `task-${taskRecord.id}`,
        }).catch(() => {});

        const usersResult = await pool.query(
          `SELECT u.email, u.first_name
           FROM users u
           LEFT JOIN email_preferences ep ON ep.user_id = u.id
           WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL
             AND COALESCE(ep.new_task_alert, true) = true
           LIMIT 500`
        );
        if (usersResult.rows.length > 0) {
          await sendNewTaskBroadcastEmail(
            usersResult.rows.map((r: any) => ({ email: r.email, firstName: r.first_name })),
            {
              id: taskRecord.id,
              title: taskRecord.title,
              taskType: taskRecord.task_type,
              itemType: taskRecord.item_type === "microjob" ? "microjob" : "task",
              payPerTask: Number(taskRecord.pay_per_task),
              description: taskRecord.description,
            }
          );
        }
      } catch (err) {
        console.error("Error broadcasting new task email:", err);
      }
    })();
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};


// POST /api/marketplace/ai-auto-post-multi — AI Multi-Task Bulk Poster for Main Post Tasks Options
const handleAiAutoPostMultiTasks = async (req: any, res: any) => {
  const client = await pool.connect();
  try {
    const userId = req.session?.userId || (req as any).user?.id || 1;
    const userRes = await pool.query(`SELECT id, email, is_admin, advertising_wallet FROM users WHERE id = $1`, [userId]);
    const currentUser = userRes.rows[0];
    const isMainAdmin =
      currentUser?.email?.toLowerCase() === "gaway8283@gmail.com" ||
      currentUser?.is_admin ||
      req.session?.isAdmin;

    const {
      rawText,
      links,
      tasks,
      workersNeeded = 10,
      proofType: defaultProofType = "screenshot",
      instructions: defaultInstructions = "",
      description: defaultDescription = "",
      taskType: globalTaskType = "auto",
      approvalType = "auto",
    } = req.body ?? {};

    const globalInst = String(defaultInstructions || defaultDescription || "").trim();
    const globalProof = ["screenshot", "link", "text"].includes(defaultProofType) ? defaultProofType : "screenshot";

    const linkEntries: Array<{
      url: string;
      customTitle?: string;
      customType?: string;
      customProofType?: string;
      customInstructions?: string;
      customWorkers?: number;
    }> = [];

    if (Array.isArray(tasks) && tasks.length > 0) {
      for (const t of tasks) {
        const u = String(t.taskUrl || t.url || "").trim();
        if (u) {
          linkEntries.push({
            url: u.startsWith("http://") || u.startsWith("https://") ? u : `https://${u}`,
            customTitle: t.title ? String(t.title).trim() : undefined,
            customType: t.taskType && t.taskType !== "auto" ? String(t.taskType).trim() : undefined,
            customProofType: t.proofType && ["screenshot", "link", "text"].includes(t.proofType) ? t.proofType : undefined,
            customInstructions: t.instructions || t.description ? String(t.instructions || t.description).trim() : undefined,
            customWorkers: t.workersNeeded ? Number(t.workersNeeded) : undefined,
          });
        }
      }
    } else if (typeof rawText === "string" && rawText.trim()) {
      const lines = rawText.split("\n").map((l: string) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const parts = line.split("|").map((s: string) => s.trim());
        let rawUrl = parts[0];
        if (rawUrl) {
          if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
            rawUrl = `https://${rawUrl}`;
          }
          linkEntries.push({
            url: rawUrl,
            customTitle: parts[1] || undefined,
            customType: parts[2] || undefined,
          });
        }
      }
    }

    if (linkEntries.length === 0) {
      return res.status(400).json({
        error: "No valid task links provided",
        message: "Please enter at least one URL (e.g. YouTube video, Telegram channel, website link).",
      });
    }

    // Pricing lookup
    const pricing = await pool.query(`SELECT key, value FROM settings WHERE key IN ('task_price', 'task_prices')`);
    const pricingMap = Object.fromEntries(pricing.rows.map((row: any) => [row.key, row.value]));
    let priceByType: Record<string, number> = {};
    try { priceByType = JSON.parse(pricingMap.task_prices ?? "{}"); } catch { priceByType = {}; }
    const defaultPrice = Number(pricingMap.task_price ?? "0.70") || 0.70;

    // Calculate total batch cost
    let totalBatchCost = 0;
    const preparedTasks: Array<{
      url: string;
      title: string;
      taskType: string;
      proofType: string;
      description: string;
      workers: number;
      pay: number;
      totalCost: number;
      approvalType: string;
    }> = [];

    for (const entry of linkEntries) {
      const u = entry.url;
      let host = "Website";
      try {
        const parsed = new URL(u);
        host = parsed.hostname.replace(/^www\./, "");
      } catch {}

      // Resolve Task Type
      let taskType = entry.customType || (globalTaskType !== "auto" ? globalTaskType : "");
      if (!taskType) {
        if (/youtube|youtu\.be/i.test(u)) {
          taskType = /channel|user|c\//i.test(u) ? "Follow on YouTube Channel" : "Watch YouTube Video 60s";
        } else if (/t\.me|telegram/i.test(u)) {
          taskType = "Join Telegram Channel";
        } else if (/twitter\.com|x\.com/i.test(u)) {
          taskType = "Follow on Twitter / X";
        } else if (/tiktok\.com/i.test(u)) {
          taskType = "Follow on TikTok";
        } else if (/facebook\.com|fb\.com/i.test(u)) {
          taskType = "Follow on Facebook Page";
        } else if (/instagram\.com/i.test(u)) {
          taskType = "Follow on Instagram";
        } else if (/play\.google\.com/i.test(u)) {
          taskType = "Download App from Play Store";
        } else {
          taskType = "Visit Website 1 Minute";
        }
      }

      // Resolve Title
      let title = entry.customTitle || "";
      if (!title) {
        if (taskType.includes("YouTube")) {
          title = `Watch & Engage: ${host} YouTube Video`;
        } else if (taskType.includes("Telegram")) {
          title = `Join Official Telegram Channel for ${host}`;
        } else if (taskType.includes("Twitter") || taskType.includes("X")) {
          title = `Follow ${host} on Twitter / X & Like Post`;
        } else if (taskType.includes("TikTok")) {
          title = `Follow ${host} on TikTok & Like Video`;
        } else if (taskType.includes("App")) {
          title = `Install & Open ${host} Mobile App`;
        } else {
          title = `Visit & Explore ${host} for 1 Minute`;
        }
      }

      // Resolve Proof Type
      const proofType = entry.customProofType || globalProof;

      // Resolve Instructions
      let description = entry.customInstructions || globalInst;
      if (!description) {
        const proofGuide =
          proofType === "screenshot"
            ? "Take a clear screenshot showing proof of completion"
            : proofType === "link"
            ? "Submit the direct link URL confirming completion"
            : "Submit your username / confirmation text";
        description = `1. Click the task link to open ${u}\n2. Complete the required action (${taskType})\n3. ${proofGuide}\n4. Upload or enter proof to receive instant reward.`;
      }

      // Workers & Pricing
      const workers = Math.max(1, entry.customWorkers || Number(workersNeeded) || 10);
      const pay = Number(priceByType[taskType] ?? defaultPrice) || 0.70;
      const taskCost = Number((workers * pay).toFixed(2));
      totalBatchCost = Number((totalBatchCost + taskCost).toFixed(2));

      preparedTasks.push({
        url: u,
        title: title.trim(),
        taskType,
        proofType,
        description,
        workers,
        pay,
        totalCost: taskCost,
        approvalType: approvalType === "manual" ? "manual" : "auto",
      });
    }

    // Wallet Verification & Debit
    await client.query("BEGIN");

    if (isMainAdmin) {
      const adminBal = await client.query(`SELECT balance FROM admin_balances WHERE id = 1 FOR UPDATE`);
      if (adminBal.rows[0]) {
        await client.query(`UPDATE admin_balances SET balance = balance - $1, updated_at = now() WHERE id = 1`, [totalBatchCost]);
        await client.query(
          `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('task_spend', $1, $2)`,
          [totalBatchCost, `Funding AI Multi-Task batch (${preparedTasks.length} tasks)`]
        );
      }
    } else {
      const userWallet = await client.query(`SELECT advertising_wallet FROM users WHERE id = $1 FOR UPDATE`, [userId]);
      const currentBalance = Number(userWallet.rows[0]?.advertising_wallet || 0);
      if (currentBalance < totalBatchCost) {
        await client.query("ROLLBACK");
        return res.status(402).json({
          error: "Advertising Wallet balance is too low",
          required: totalBatchCost,
          current: currentBalance,
          shortfall: Number((totalBatchCost - currentBalance).toFixed(2)),
        });
      }
      await client.query(`UPDATE users SET advertising_wallet = advertising_wallet - $1 WHERE id = $2`, [totalBatchCost, userId]);
    }

    // Insert All Tasks
    const createdTasks: any[] = [];
    for (const t of preparedTasks) {
      const created = await client.query(
        `INSERT INTO marketplace_tasks 
           (creator_id, title, task_type, description, proof_type, task_url, workers_needed, pay_per_task, total_cost, locked_budget, approval_type, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'approved') RETURNING *`,
        [userId, t.title, t.taskType, t.description, t.proofType, t.url, t.workers, t.pay, t.totalCost, t.totalCost, t.approvalType]
      );
      const taskRecord = created.rows[0];

      await client.query(
        `INSERT INTO custom_tasks 
           (id, creator_id, title, task_type, description, proof_type, task_url, workers_needed, workers_completed, pay_per_task, total_cost, locked_budget, approval_type, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9, $10, $11, $12, 'approved')
         ON CONFLICT (id) DO UPDATE SET approval_type = EXCLUDED.approval_type, locked_budget = EXCLUDED.locked_budget`,
        [taskRecord.id, userId, t.title, t.taskType, t.description, t.proofType, t.url, t.workers, t.pay, t.totalCost, t.totalCost, t.approvalType]
      );
      createdTasks.push(taskRecord);
    }

    await client.query("COMMIT");

    // Asynchronously notify users about newly posted tasks via inbox push notification and email broadcast
    (async () => {
      try {
        if (createdTasks.length > 0) {
          const count = createdTasks.length;
          const first = createdTasks[0];
          const notifTitle = count === 1
            ? `⚡ New Task Available: ${first.title}`
            : `⚡ ${count} New Tasks Available!`;
          const notifMessage = count === 1
            ? `A new ${first.task_type} task paying ${Number(first.pay_per_task || 0.70).toFixed(2)} is live on Marketplace. Complete it now!`
            : `${count} new tasks paying up to ${Number(first.pay_per_task || 0.70).toFixed(2)} each have been posted. Complete them now to earn rewards!`;

          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
             SELECT id, $1, $2, 'new_task', false, now()
             FROM users
             WHERE is_banned = false AND id != $3
             LIMIT 1000`,
            [notifTitle, notifMessage, userId]
          );

          sendWebPushToAll({
            title: notifTitle,
            body: notifMessage,
            url: first.item_type === "microjob" ? "/microjobs" : "/tasks",
            category: "tasks",
            tag: `tasks-batch-${first.id}`,
          }).catch(() => {});

          const usersResult = await pool.query(
            `SELECT u.email, u.first_name
             FROM users u
             LEFT JOIN email_preferences ep ON ep.user_id = u.id
             WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL
               AND COALESCE(ep.new_task_alert, true) = true
             LIMIT 500`
          );
          if (usersResult.rows.length > 0) {
            sendNewTaskBroadcastEmail(
              usersResult.rows.map((r: any) => ({ email: r.email, firstName: r.first_name })),
              {
                id: first.id,
                title: count === 1 ? first.title : `${count} New Tasks Available to Earn`,
                taskType: first.task_type,
                itemType: first.item_type === "microjob" ? "microjob" : "task",
                payPerTask: Number(first.pay_per_task || 0.70),
                description: notifMessage,
              }
            ).catch(() => {});
          }
        }
      } catch (err) {
        console.error("Error creating AI batch task inbox push notification:", err);
      }
    })();

    res.json({
      success: true,
      message: `Successfully created ${createdTasks.length} tasks with AI!`,
      count: createdTasks.length,
      totalCost: totalBatchCost,
      tasks: createdTasks,
    });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error auto-posting tasks:", err);
    res.status(500).json({ error: err.message || "Failed to auto-post tasks" });
  } finally {
    client.release();
  }
};

router.post("/marketplace/ai-auto-post-multi", requireAdvertiser, handleAiAutoPostMultiTasks);
router.post("/admin/tasks/ai-auto-post-multi", requireAdmin, handleAiAutoPostMultiTasks);
router.post("/marketplace/tasks", requireAdvertiser, handleCreateTask);
router.post("/marketplace/microjobs", requireAdvertiser, handleCreateTask);
router.post("/custom-tasks", requireAdvertiser, handleCreateTask);
router.post("/microjobs", requireAdvertiser, handleCreateTask);

router.get("/marketplace/submissions", requireEarner, async (req, res) => {
  const result = await pool.query(
    `SELECT s.*, t.title, t.task_type, t.approval_type
     FROM marketplace_submissions s JOIN marketplace_tasks t ON t.id = s.task_id
     WHERE s.worker_id = $1 ORDER BY s.created_at DESC`,
    [req.session.userId],
  );
  res.json(result.rows.map((row: any) => ({
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    taskType: row.task_type,
    approvalType: row.approval_type === "manual" ? "manual" : "auto",
    proofText: row.proof_text,
    proofUrl: row.proof_url,
    screenshotUrl: row.screenshot_url ?? row.proof_url,
    submittedUsername: row.submitted_username,
    status: row.status,
    aiVerified: row.ai_verified,
    aiReason: row.ai_reason,
    rejectionReason: row.rejection_reason || row.ai_reason || null,
    retryCount: Number(row.retry_count ?? 0),
    amount: Number(row.amount),
    diamonds: Number(row.diamond_reward || Math.round(Number(row.amount || 0) * 1000)),
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  })));
});

router.post("/marketplace/tasks/:id/submit", requireEarner, async (req, res) => {
  const taskId = Number(req.params.id);
  const rawProofs: any[] = Array.isArray(req.body?.proofs) ? req.body.proofs : [];
  const submittedProofs = rawProofs.map((p: any) => ({
    type: p.type || "screenshot",
    image_url: String(p.image_url || p.imageUrl || p.url || "").trim(),
    text: String(p.text || "").trim(),
  })).filter((p: any) => Boolean(p.image_url));

  let screenshotUrl = String(req.body?.screenshotUrl ?? req.body?.proofUrl ?? "").trim();
  if (!screenshotUrl && submittedProofs.length > 0) {
    screenshotUrl = submittedProofs[0].image_url;
  }
  if (screenshotUrl && submittedProofs.length === 0) {
    submittedProofs.push({ type: "screenshot", image_url: screenshotUrl, text: req.body?.proofText || "" });
  }

  const submittedUsername = String(req.body?.submittedUsername ?? "").trim();
  const proofText = String(req.body?.proofText ?? (submittedUsername ? `Submitted by ${submittedUsername}` : "")).trim();

  if (!screenshotUrl && submittedProofs.length === 0 && proofText.length < 5) {
    res.status(400).json({ error: "Please upload a screenshot to verify task completion" });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const taskRes = await client.query(
      `SELECT * FROM marketplace_tasks WHERE id = $1 AND status = 'approved' AND workers_completed < workers_needed FOR UPDATE`,
      [taskId],
    );
    if (!taskRes.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Task is no longer available" });
      return;
    }
    const task = taskRes.rows[0];
    if (task.creator_id === req.session.userId && !req.session.isAdmin) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "You cannot submit your own task" });
      return;
    }

    const existing = await client.query(
      `SELECT id, status, COALESCE(retry_count, 0) AS retry_count FROM marketplace_submissions WHERE task_id = $1 AND worker_id = $2 LIMIT 1 FOR UPDATE`,
      [taskId, req.session.userId],
    );

    let isRetry = false;
    let existingId: number | null = null;
    let prevRetryCount = 0;
    if (existing.rows[0]) {
      const prev = existing.rows[0];
      prevRetryCount = Number(prev.retry_count ?? 0);
      if (prev.status === "approved") {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "You have already completed and been paid for this task" });
        return;
      }
      if (prev.status === "pending" || prev.status === "submitted") {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "Your submission is already pending review" });
        return;
      }
      if (prev.status === "rejected" && prevRetryCount >= 2) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "You have already used your 2 retries for this task" });
        return;
      }
      isRetry = true;
      existingId = prev.id;
    }

    const approvalType = task.approval_type === "manual" ? "manual" : "auto";
    const reward = Number(task.pay_per_task);

    if (approvalType === "auto") {
      // Immediately set status as 'submitted' before AI starts scanning
      let subId = existingId;
      if (isRetry && existingId) {
        await client.query(
          `UPDATE marketplace_submissions
           SET proof_text = $1, proof_url = $2, screenshot_url = $2, submitted_username = $3,
               status = 'submitted', ai_verified = false, ai_reason = 'Submitted — AI scan running in background'
           WHERE id = $4`,
          [proofText, screenshotUrl, submittedUsername || null, existingId]
        );
      } else {
        const initialSub = await client.query(
          `INSERT INTO marketplace_submissions
           (task_id, worker_id, proof_text, proof_url, screenshot_url, submitted_username, status, amount, ai_verified, ai_reason, retry_count)
           VALUES ($1, $2, $3, $4, $4, $5, 'submitted', $6, false, 'Submitted — AI scan running in background', 0)
           RETURNING id`,
          [taskId, req.session.userId, proofText, screenshotUrl, submittedUsername || null, reward]
        );
        subId = initialSub.rows[0]?.id;
      }
      await client.query("COMMIT");

      // Respond immediately with 'submitted' status so user doesn't wait
      res.status(201).json({
        id: subId,
        status: "submitted",
        verified: null,
        message: "Proof submitted successfully! AI verification is scanning your screenshot in the background.",
      });

      // Run AI scan in background
      const workerUserId = req.session.userId;
      setImmediate(async () => {
        try {
          let aiCheck = { verified: false, reason: "Verification incomplete", imageHash: undefined as string | undefined };
          let needsManual = false;

          const isSocialJob = Boolean(
            task.is_social_task ||
            task.item_type === "microjob" ||
            String(task.task_type || "").toLowerCase().includes("social") ||
            String(task.title || "").toLowerCase().includes("follow") ||
            String(task.title || "").toLowerCase().includes("like") ||
            String(task.title || "").toLowerCase().includes("subscribe")
          );

          if (isSocialJob) {
            const socialCheck = await aiVerifySocialJob(task, {
              submitted_username: submittedUsername,
              screenshot_url: screenshotUrl,
              proofs: submittedProofs,
              proof_text: proofText,
            });

            if (socialCheck.autoApproved) {
              aiCheck = { verified: true, reason: socialCheck.reason, imageHash: undefined };
            } else if (socialCheck.needsManual) {
              if (screenshotUrl) {
                const screenRes = await verifyTaskScreenshotWithExistingAI(
                  task.title,
                  task.description,
                  screenshotUrl,
                  subId ?? undefined,
                  submittedUsername,
                  proofText
                );
                if (screenRes.verified) {
                  aiCheck = screenRes;
                } else {
                  needsManual = true;
                  aiCheck = { verified: false, reason: socialCheck.reason || screenRes.reason, imageHash: screenRes.imageHash };
                }
              } else {
                needsManual = true;
                aiCheck = { verified: false, reason: socialCheck.reason, imageHash: undefined };
              }
            } else {
              aiCheck = { verified: false, reason: socialCheck.reason, imageHash: undefined };
            }
          } else {
            aiCheck = await verifyTaskScreenshotWithExistingAI(
              task.title,
              task.description,
              screenshotUrl,
              subId ?? undefined,
              submittedUsername,
              proofText
            );
          }
          const bgClient = await pool.connect();
          try {
            await bgClient.query("BEGIN");
            if (aiCheck.verified) {
              if (isRetry && existingId) {
                await bgClient.query(
                  `UPDATE marketplace_submissions
                   SET status = 'approved', ai_verified = true, ai_reason = $1, screenshot_hash = $2, retry_count = 1, reviewed_at = now()
                   WHERE id = $3`,
                  [aiCheck.reason, aiCheck.imageHash ?? null, existingId]
                );
              } else {
                await bgClient.query(
                  `UPDATE marketplace_submissions
                   SET status = 'approved', ai_verified = true, ai_reason = $1, screenshot_hash = $2, reviewed_at = now()
                   WHERE id = $3`,
                  [aiCheck.reason, aiCheck.imageHash ?? null, subId]
                );
              }
              await bgClient.query(
                `UPDATE marketplace_tasks
                 SET locked_budget = GREATEST(0, COALESCE(locked_budget, total_cost) - $1),
                     workers_completed = workers_completed + 1,
                     status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
                 WHERE id = $2`,
                [reward, taskId]
              );
              await bgClient.query(
                `UPDATE custom_tasks
                 SET locked_budget = GREATEST(0, COALESCE(locked_budget, total_cost) - $1),
                     workers_completed = workers_completed + 1,
                     status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
                 WHERE id = $2`,
                [reward, taskId]
              );
              await bgClient.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [reward, workerUserId]);
              await bgClient.query(
                `INSERT INTO transactions (user_id, type, amount, status, notes) VALUES ($1, 'task_earning', $2, 'completed', $3)`,
                [workerUserId, reward, `AI Auto-Approved Task: ${task.title}`]
              );
              await bgClient.query(
                `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'reward')`,
                [workerUserId, `You earned $${reward.toFixed(2)}!`, `AI verified your screenshot for "${task.title}" and credited +$${reward.toFixed(2)} to your balance.`]
              );
              await bgClient.query("COMMIT");
              pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [workerUserId])
                .then((uRes) => {
                  const email = uRes.rows[0]?.email;
                  if (!email) return;
                  return import("../lib/email").then(({ sendTaskApprovedPaidEmail }) =>
                    sendTaskApprovedPaidEmail(email, String(task.title || "Task"), reward),
                  );
                })
                .catch(() => {});
            } else if (needsManual) {
              if (isRetry && existingId) {
                await bgClient.query(
                  `UPDATE marketplace_submissions
                   SET status = 'pending', needs_manual = true, ai_verified = false, ai_reason = $1, reviewed_at = NULL
                   WHERE id = $2`,
                  [aiCheck.reason, existingId]
                );
              } else {
                await bgClient.query(
                  `UPDATE marketplace_submissions
                   SET status = 'pending', needs_manual = true, ai_verified = false, ai_reason = $1
                   WHERE id = $2`,
                  [aiCheck.reason, subId]
                );
              }
              await bgClient.query(
                `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
                [
                  workerUserId,
                  `Task Queued for Manual Review`,
                  `Your submission for "${task.title}" is queued for manual advertiser verification: ${aiCheck.reason}.`
                ]
              );
              await bgClient.query("COMMIT");
            } else {
              const newRetryCount = isRetry ? (prevRetryCount + 1) : 0;
              const retriesRemaining = Math.max(0, 2 - newRetryCount);
              if (isRetry && existingId) {
                await bgClient.query(
                  `UPDATE marketplace_submissions
                   SET status = 'rejected', ai_verified = false, ai_reason = $1, retry_count = $2, reviewed_at = now()
                   WHERE id = $3`,
                  [aiCheck.reason, newRetryCount, existingId]
                );
              } else {
                await bgClient.query(
                  `UPDATE marketplace_submissions
                   SET status = 'rejected', ai_verified = false, ai_reason = $1, retry_count = 0, reviewed_at = now()
                   WHERE id = $2`,
                  [aiCheck.reason, subId]
                );
              }
              await bgClient.query(
                `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
                [
                  workerUserId,
                  `Task Proof Verification Update`,
                  `AI rejected proof for "${task.title}": ${aiCheck.reason}. ${
                    retriesRemaining > 0
                      ? `You have ${retriesRemaining} retry attempt${retriesRemaining === 1 ? "" : "s"} remaining.`
                      : "You have used all 2 retries for this task."
                  }`
                ]
              );
              await bgClient.query("COMMIT");
            }
          } catch (bgErr) {
            await bgClient.query("ROLLBACK");
            console.error("[Background Marketplace AI Verification Error]:", bgErr);
          } finally {
            bgClient.release();
          }
        } catch (err) {
          console.error("[Background Marketplace Task Error]:", err);
        }
      });
      return;
    }

    // Manual Approve tasks: status = pending, poster must click Approve/Reject in /my-tasks
    let createdRow: any;
    if (isRetry && existingId) {
      const nextRetryCount = prevRetryCount + 1;
      const updated = await client.query(
        `UPDATE marketplace_submissions
         SET proof_text = $1, proof_url = $2, screenshot_url = $2, submitted_username = $3,
             status = 'pending', retry_count = $4, reviewed_at = NULL
         WHERE id = $5 RETURNING *`,
        [proofText, screenshotUrl, submittedUsername || null, nextRetryCount, existingId]
      );
      createdRow = updated.rows[0];
    } else {
      const created = await client.query(
        `INSERT INTO marketplace_submissions (task_id, worker_id, proof_text, proof_url, screenshot_url, submitted_username, status, amount, retry_count)
         VALUES ($1, $2, $3, $4, $4, $5, 'pending', $6, 0) RETURNING *`,
        [taskId, req.session.userId, proofText, screenshotUrl, submittedUsername || null, reward],
      );
      createdRow = created.rows[0];
    }

    await client.query("COMMIT");
    res.status(201).json({
      id: createdRow.id,
      status: "pending",
      verified: false,
      autoApproved: false,
      message: "Submission pending — the task poster will review and click Approve/Reject in /my-tasks.",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// GET /marketplace/my-tasks — poster views their posted tasks and worker submissions
const handleGetMyTasks = async (req: any, res: any) => {
  const userId = req.session.userId;
  const isAdmin = Boolean(req.session.isAdmin);

  const tasksResult = await pool.query(
    isAdmin
      ? `SELECT t.*, COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email, 'Advertiser') AS creator_name
         FROM marketplace_tasks t LEFT JOIN users u ON u.id = t.creator_id
         ORDER BY t.created_at DESC`
      : `SELECT t.*, COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.email, 'You') AS creator_name
         FROM marketplace_tasks t LEFT JOIN users u ON u.id = t.creator_id
         WHERE t.creator_id = $1
         ORDER BY t.created_at DESC`,
    isAdmin ? [] : [userId]
  );

  const taskIds = tasksResult.rows.map((r: any) => r.id);
  let submissionsByTask: Record<number, any[]> = {};

  if (taskIds.length > 0) {
    const subsResult = await pool.query(
      `SELECT s.*, u.email AS worker_email, u.first_name AS worker_first_name, u.last_name AS worker_last_name
       FROM marketplace_submissions s
       LEFT JOIN users u ON u.id = s.worker_id
       WHERE s.task_id = ANY($1::int[])
       ORDER BY s.created_at DESC`,
      [taskIds]
    );
    for (const s of subsResult.rows) {
      if (!submissionsByTask[s.task_id]) submissionsByTask[s.task_id] = [];
      const parsedProofs = Array.isArray(s.proofs)
        ? s.proofs
        : (typeof s.proofs === "string" ? JSON.parse(s.proofs || "[]") : (s.screenshot_url ? [{ type: "screenshot", image_url: s.screenshot_url, text: s.proof_text }] : []));
      submissionsByTask[s.task_id].push({
        id: s.id,
        taskId: s.task_id,
        workerId: s.worker_id,
        workerEmail: s.worker_email ?? `Worker #${s.worker_id}`,
        workerName: [s.worker_first_name, s.worker_last_name].filter(Boolean).join(" ") || s.submitted_username || s.worker_email || `Worker #${s.worker_id}`,
        submittedUsername: s.submitted_username,
        screenshotUrl: s.screenshot_url ?? s.proof_url,
        proofText: s.proof_text,
        status: s.status,
        amount: Number(s.amount),
        aiVerified: Boolean(s.ai_verified || s.social_ai_verified),
        aiReason: s.ai_reason,
        proofs: parsedProofs,
        needsManual: Boolean(s.needs_manual),
        retryCount: Number(s.retry_count ?? 0),
        createdAt: s.created_at,
        reviewedAt: s.reviewed_at,
      });
    }
  }

  res.json(
    tasksResult.rows.map((row: any) => ({
      ...publicTask(row),
      submissions: submissionsByTask[row.id] ?? [],
    }))
  );
};

router.get("/marketplace/my-tasks", requireAdvertiser, handleGetMyTasks);
router.get("/my-tasks", requireAdvertiser, handleGetMyTasks);

// POST /marketplace/my-tasks/submissions/:id/:decision — poster clicks Approve/Reject in /my-tasks
const handlePosterReviewSubmission = async (req: any, res: any) => {
  const decision = req.params.decision === "approve" ? "approved" : req.params.decision === "reject" ? "rejected" : null;
  if (!decision) {
    res.status(400).json({ error: "Invalid decision" });
    return;
  }

  const submissionId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const subQuery = await client.query(
      `SELECT s.*, t.creator_id, t.title, t.workers_completed, t.workers_needed, t.locked_budget, t.total_cost
       FROM marketplace_submissions s
       JOIN marketplace_tasks t ON t.id = s.task_id
       WHERE s.id = $1 FOR UPDATE`,
      [submissionId]
    );
    if (!subQuery.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Submission not found" });
      return;
    }
    const row = subQuery.rows[0];
    if (row.creator_id !== req.session.userId && !req.session.isAdmin) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "Only the task poster can review this submission" });
      return;
    }
    if (row.status !== "pending") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: `Submission is already ${row.status}` });
      return;
    }

    const rejectionReason = String(req.body?.reason ?? req.body?.rejectionReason ?? "").trim().slice(0, 600);
    if (decision === "rejected" && !rejectionReason) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Please provide a reason for rejecting this proof." });
      return;
    }

    await client.query(
      `UPDATE marketplace_submissions SET status = $1, rejection_reason = $2, reviewed_at = now() WHERE id = $3`,
      [decision, decision === "rejected" ? rejectionReason : null, row.id]
    );
    await client.query(
      `UPDATE task_submissions SET status = $1 WHERE task_id = $2 AND user_id = $3 AND status = 'pending'`,
      [decision, row.task_id, row.worker_id]
    );

    if (decision === "approved") {
      const reward = Number(row.amount);
      const rewardDiamonds = Math.round(reward * 1000);
      await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [reward, row.worker_id]);
      await client.query(
        `UPDATE marketplace_tasks
         SET locked_budget = GREATEST(0, COALESCE(locked_budget, total_cost) - $1),
             workers_completed = workers_completed + 1,
             status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
         WHERE id = $2`,
        [reward, row.task_id]
      );
      await client.query(
        `UPDATE custom_tasks
         SET locked_budget = GREATEST(0, COALESCE(locked_budget, total_cost) - $1),
             workers_completed = workers_completed + 1,
             status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
         WHERE id = $2`,
        [reward, row.task_id]
      );
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, status, notes) VALUES ($1, 'task_earning', $2, 'completed', $3)`,
        [row.worker_id, reward, `Approved Task: ${row.title}`]
      );
      await client.query(
        `INSERT INTO diamond_transactions (user_id, type, diamonds, currency, local_amount, usd_value, status, reference, notes)
         VALUES ($1, 'task_reward', $2, 'USD', $3, $3, 'completed', $4, $5)`,
        [row.worker_id, rewardDiamonds, reward, `TASK-${row.task_id}-${row.id}`, `Approved Task: ${row.title}`]
      ).catch(() => {});
      await client.query(
        `INSERT INTO diamond_transactions (user_id, type, diamonds, currency, local_amount, usd_value, status, reference, notes)
         VALUES ($1, 'task_spend', $2, 'USD', $3, $3, 'completed', $4, $5)`,
        [row.creator_id, rewardDiamonds, reward, `TASK-${row.task_id}-${row.id}`, `Worker approved: ${row.title}`]
      ).catch(() => {});
      await client.query(
        `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'reward')`,
        [row.worker_id, `You earned ${rewardDiamonds.toLocaleString()} Diamonds!`, `Your proof for "${row.title}" was approved and ${rewardDiamonds.toLocaleString()} Diamonds have been credited to your balance.`]
      );
    } else if (decision === "rejected") {
      const retriesLeft = Math.max(0, 2 - Number(row.retry_count ?? 0));
      await client.query(
        `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
        [
          row.worker_id,
          `Task Submission Rejected: ${row.title}`,
          `Your proof for "${row.title}" was rejected. Reason: ${rejectionReason}. ${
            retriesLeft > 0
              ? `You have ${retriesLeft} retry attempt${retriesLeft === 1 ? "" : "s"} remaining.`
              : "You have used all 2 retries for this task."
          }`
        ]
      );
    }

    await client.query("COMMIT");
    if (decision === "approved") {
      pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [row.worker_id])
        .then((uRes) => {
          const email = uRes.rows[0]?.email;
          if (!email) return;
          return import("../lib/email").then(({ sendTaskApprovedPaidEmail }) =>
            sendTaskApprovedPaidEmail(email, String(row.title || "Task"), reward),
          );
        })
        .catch(() => {});
    }
    res.json({ id: row.id, status: decision, rejectionReason: decision === "rejected" ? rejectionReason : null });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

router.post("/marketplace/my-tasks/submissions/:id/:decision", requireAdvertiser, handlePosterReviewSubmission);
router.post("/my-tasks/submissions/:id/:decision", requireAdvertiser, handlePosterReviewSubmission);

// POST /marketplace/my-tasks/:id/pause — Pause an active task
const handlePauseTask = async (req: any, res: any) => {
  const taskId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const taskQuery = await client.query(
      `SELECT * FROM marketplace_tasks WHERE id = $1 FOR UPDATE`,
      [taskId]
    );
    if (!taskQuery.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Task not found" });
      return;
    }
    const task = taskQuery.rows[0];
    if (task.creator_id !== req.session.userId && !req.session.isAdmin) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "Only the task creator or admin can pause this task" });
      return;
    }
    if (task.status === "paused") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Task is already paused" });
      return;
    }
    if (task.status === "cancelled") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Cannot pause a cancelled task" });
      return;
    }
    if (task.status === "completed") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Cannot pause a completed task" });
      return;
    }

    await client.query(`UPDATE marketplace_tasks SET status = 'paused' WHERE id = $1`, [taskId]);
    await client.query(`UPDATE custom_tasks SET status = 'paused' WHERE id = $1`, [taskId]);
    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Task paused successfully. Workers will not see this task until resumed.",
      task: publicTask({ ...task, status: "paused" }),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to pause task" });
  } finally {
    client.release();
  }
};

router.post("/marketplace/my-tasks/:id/pause", requireAdvertiser, handlePauseTask);
router.post("/my-tasks/:id/pause", requireAdvertiser, handlePauseTask);

// POST /marketplace/my-tasks/:id/resume — Resume a paused task
const handleResumeTask = async (req: any, res: any) => {
  const taskId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const taskQuery = await client.query(
      `SELECT * FROM marketplace_tasks WHERE id = $1 FOR UPDATE`,
      [taskId]
    );
    if (!taskQuery.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Task not found" });
      return;
    }
    const task = taskQuery.rows[0];
    if (task.creator_id !== req.session.userId && !req.session.isAdmin) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "Only the task creator or admin can resume this task" });
      return;
    }
    if (task.status !== "paused") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Only paused tasks can be resumed" });
      return;
    }
    if (Number(task.workers_completed) >= Number(task.workers_needed)) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Task has already completed all needed worker spots" });
      return;
    }
    if (Number(task.locked_budget || 0) <= 0) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Task has no remaining budget left" });
      return;
    }

    await client.query(`UPDATE marketplace_tasks SET status = 'approved' WHERE id = $1`, [taskId]);
    await client.query(`UPDATE custom_tasks SET status = 'approved' WHERE id = $1`, [taskId]);
    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Task resumed! Workers can now view and perform this task again.",
      task: publicTask({ ...task, status: "approved" }),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to resume task" });
  } finally {
    client.release();
  }
};

router.post("/marketplace/my-tasks/:id/resume", requireAdvertiser, handleResumeTask);
router.post("/my-tasks/:id/resume", requireAdvertiser, handleResumeTask);

// POST /marketplace/my-tasks/:id/cancel — Cancel task & refund remaining budget to advertising wallet
const handleCancelTask = async (req: any, res: any) => {
  const taskId = Number(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const taskQuery = await client.query(
      `SELECT * FROM marketplace_tasks WHERE id = $1 FOR UPDATE`,
      [taskId]
    );
    if (!taskQuery.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Task not found" });
      return;
    }
    const task = taskQuery.rows[0];
    if (task.creator_id !== req.session.userId && !req.session.isAdmin) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "Only the task creator or admin can cancel this task" });
      return;
    }
    if (task.status === "cancelled") {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Task is already cancelled" });
      return;
    }

    const remainingBudget = Number(task.locked_budget || 0);

    // Refund remaining locked budget to advertiser's advertising_wallet
    if (remainingBudget > 0) {
      if (req.session.isAdmin && task.creator_id === req.session.userId) {
        await client.query(`UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`, [remainingBudget]);
        await client.query(
          `INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('task_refund', $1, $2)`,
          [remainingBudget, `Refund from cancelled task #${taskId}: ${task.title}`]
        );
      } else {
        await client.query(
          `UPDATE users SET advertising_wallet = advertising_wallet + $1 WHERE id = $2`,
          [remainingBudget, task.creator_id]
        );
      }
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, status, notes) VALUES ($1, 'refund', $2, 'approved', $3)`,
        [task.creator_id, remainingBudget, `Refund for cancelled task #${taskId} to Advertising Wallet: ${task.title}`]
      );
    }

    await client.query(`UPDATE marketplace_tasks SET status = 'cancelled', locked_budget = 0 WHERE id = $1`, [taskId]);
    await client.query(`UPDATE custom_tasks SET status = 'cancelled', locked_budget = 0 WHERE id = $1`, [taskId]);
    await client.query("COMMIT");

    res.json({
      success: true,
      message: remainingBudget > 0
        ? `Task cancelled successfully. Unused budget of ${remainingBudget.toFixed(2)} has been refunded to your Advertising Wallet.`
        : "Task cancelled successfully.",
      refundedAmount: remainingBudget,
      task: publicTask({ ...task, status: "cancelled", lockedBudget: 0 }),
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err?.message || "Failed to cancel task" });
  } finally {
    client.release();
  }
};

router.post("/marketplace/my-tasks/:id/cancel", requireAdvertiser, handleCancelTask);
router.post("/my-tasks/:id/cancel", requireAdvertiser, handleCancelTask);

router.post("/payments/nowpayments/deposit", requireAdvertiser, async (req, res) => {
  const rawAmount = getNumber(req.body?.amount);
  const currency = normalizeNowpaymentsCoin(req.body?.currency);
  const apiKey = process.env.NOWPAYMENTS_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: "NowPayments is not configured yet" });
    return;
  }
  const userRow = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
  const userCountry = userRow.rows[0]?.country;
  const [{ rates }, depMin] = await Promise.all([
    fetchLiveExchangeRates(),
    getNowpaymentsDepositMinimumUsd(currency),
  ]);

  const countryInfo = getCurrencyForCountry(userCountry);
  const localRate = getRateSafe(rates, countryInfo.currencyCode);
  const minDepositUsd = depMin.minDepositUsd;
  const minDepositLocal = roundLocalMinimum(minDepositUsd * localRate, countryInfo.currencyCode, localRate);

  const inputCurrency = String(req.body?.inputCurrency || countryInfo.currencyCode).trim().toUpperCase();
  const inputRate = getRateSafe(rates, inputCurrency);
  const usdNet =
    inputCurrency === "USD" ? Number(rawAmount.toFixed(6)) : Number((rawAmount / inputRate).toFixed(6));
  const userLocalAmount =
    inputCurrency === countryInfo.currencyCode
      ? Number(rawAmount.toFixed(2))
      : Number((usdNet * localRate).toFixed(2));

  const belowMin =
    !Number.isFinite(rawAmount) ||
    rawAmount <= 0 ||
    (userLocalAmount + 0.001 < minDepositLocal && usdNet + 0.005 < minDepositUsd);

  if (belowMin) {
    res.status(400).json({
      error: `NOWPayments normal minimum deposit${currency !== "usd" ? ` for ${currency.toUpperCase()}` : ""} is ${formatCurrencyValue(minDepositLocal, countryInfo.currencySymbol, countryInfo.currencyCode, localRate)} ${countryInfo.currencyCode}.`,
    });
    return;
  }

  const feeSettings = await getFeeSettings();
  const effectiveDepositFeePercent =
    feeSettings.depositFeeEnabled && feeSettings.depositFeePercent > 0 ? feeSettings.depositFeePercent : 0;
  const platformFeeUsd =
    effectiveDepositFeePercent > 0 ? roundMoney(usdNet * (effectiveDepositFeePercent / 100)) : 0;
  const totalPayUsd = Number((usdNet + platformFeeUsd).toFixed(2));

  const appBase = getAppBaseUrl(req);
  const invoiceResponse = await fetch("https://api.nowpayments.io/v1/invoice", {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      price_amount: totalPayUsd,
      price_currency: "usd",
      order_id: `advertising-${req.session.userId}-${Date.now()}`,
      order_description: "Task Nest Advertising Wallet deposit",
      ipn_callback_url: `${appBase}/api/webhooks/nowpayments`,
      success_url: `${appBase}/deposit?gateway=nowpayments&status=success`,
      cancel_url: `${appBase}/deposit?gateway=nowpayments&status=cancelled`,
      ...(currency !== "usd" ? { pay_currency: currency } : {}),
    }),
  });
  const invoice = await invoiceResponse.json() as any;
  if (!invoiceResponse.ok || !invoice.id) {
    res.status(502).json({ error: invoice.message || "Could not create payment invoice" });
    return;
  }
  await pool.query(
    `INSERT INTO marketplace_deposits (user_id, invoice_id, amount, user_amount, admin_cut, currency) VALUES ($1, $2, $3, $4, $5, $6)`,
    [req.session.userId, String(invoice.id), totalPayUsd, usdNet, platformFeeUsd, currency],
  );
  res.json({
    invoiceId: invoice.id,
    invoiceUrl: invoice.invoice_url,
    amount: totalPayUsd,
    depositAmountUsd: usdNet,
    platformFeeUsd,
    platformFeePercent: effectiveDepositFeePercent,
    displayCurrency: countryInfo.currencyCode,
    displaySymbol: countryInfo.currencySymbol,
    displayAmount: userLocalAmount,
    displayFee: Number((platformFeeUsd * localRate).toFixed(2)),
    displayTotalToPay: Number((totalPayUsd * localRate).toFixed(2)),
    currency,
  });
});

function sortObject(value: any): any {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((obj, key) => {
      obj[key] = sortObject(value[key]);
      return obj;
    }, {} as Record<string, any>);
  }
  return value;
}

function isValidIpnSignature(body: any, signature: string | undefined) {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha512", secret).update(JSON.stringify(sortObject(body))).digest("hex");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

router.post("/webhooks/nowpayments", async (req, res) => {
  if (!isValidIpnSignature(req.body, req.header("x-nowpayments-sig"))) {
    res.status(401).json({ error: "Invalid webhook signature" });
    return;
  }
  const paymentStatus = String(req.body?.payment_status ?? "");
  if (!["finished", "confirmed"].includes(paymentStatus)) {
    res.json({ received: true });
    return;
  }
  const invoiceId = String(req.body?.invoice_id ?? req.body?.order_id ?? "");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deposit = await client.query(
      `SELECT * FROM marketplace_deposits WHERE invoice_id = $1 FOR UPDATE`,
      [invoiceId],
    );
    if (!deposit.rows[0] || deposit.rows[0].status === "confirmed") {
      await client.query("COMMIT");
      res.json({ received: true });
      return;
    }
    const total = Number(deposit.rows[0].amount);
    const storedUserAmount = deposit.rows[0].user_amount !== null && deposit.rows[0].user_amount !== undefined
      ? Number(deposit.rows[0].user_amount)
      : null;
    const storedAdminCut = deposit.rows[0].admin_cut !== null && deposit.rows[0].admin_cut !== undefined
      ? Number(deposit.rows[0].admin_cut)
      : null;

    let userGets: number;
    let adminCut: number;
    let feePctLabel = 0;

    if (storedUserAmount !== null && storedUserAmount > 0) {
      userGets = storedUserAmount;
      adminCut = storedAdminCut !== null ? storedAdminCut : Math.max(0, roundMoney(total - userGets));
      feePctLabel = userGets > 0 && adminCut > 0 ? roundMoney((adminCut / userGets) * 100) : 0;
    } else {
      const feeSettings = await getFeeSettings();
      feePctLabel = feeSettings.depositFeeEnabled ? feeSettings.depositFeePercent : 0;
      const rate = feePctLabel / 100;
      const split = splitWithRate(total, rate);
      userGets = split.userAmount;
      adminCut = split.adminCut;
    }

    await client.query(
      `UPDATE marketplace_deposits SET status = 'confirmed', payment_id = $1, user_amount = $2, admin_cut = $3, confirmed_at = now() WHERE id = $4`,
      [req.body?.payment_id ? String(req.body.payment_id) : null, userGets, adminCut, deposit.rows[0].id],
    );
    await client.query(`UPDATE users SET advertising_wallet = COALESCE(advertising_wallet, 0) + $1 WHERE id = $2`, [userGets, deposit.rows[0].user_id]);
    await recordAdminCut(client, "deposit", deposit.rows[0].id, total, adminCut, userGets, deposit.rows[0].user_id, feePctLabel);
    await client.query("COMMIT");
    pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [deposit.rows[0].user_id])
      .then((uRes) => {
        const email = uRes.rows[0]?.email;
        if (!email) return;
        return import("../lib/email").then(({ sendDepositCompletedEmail }) =>
          sendDepositCompletedEmail(email, userGets, req.body?.payment_id ? String(req.body.payment_id) : String(deposit.rows[0].id)),
        );
      })
      .catch(() => {});
    res.json({ received: true });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

const handleCryptoPayout = async (req: any, res: any) => {
  const rawAmount = getNumber(req.body?.amount);
  const payCurrency = normalizeNowpaymentsCoin(req.body?.payCurrency ?? req.body?.currency ?? "usdttrc20");
  const payoutAddress = String(req.body?.payoutAddress ?? req.body?.address ?? "").trim();

  const userCountryRow = await pool.query(`SELECT country FROM users WHERE id = $1 LIMIT 1`, [req.session.userId]);
  const userCountry = userCountryRow.rows[0]?.country;
  const [{ rates }, wdMin] = await Promise.all([
    fetchLiveExchangeRates(),
    getNowpaymentsWithdrawMinimumUsd(payCurrency),
  ]);

  const countryInfo = getCurrencyForCountry(userCountry);
  const localRate = getRateSafe(rates, countryInfo.currencyCode);
  const minWithdrawUsd = wdMin.minWithdrawGrossUsd;
  const minWithdrawLocal = roundLocalMinimum(minWithdrawUsd * localRate, countryInfo.currencyCode, localRate);

  const inputCurrency = String(req.body?.inputCurrency || countryInfo.currencyCode).trim().toUpperCase();
  const inputRate = getRateSafe(rates, inputCurrency);
  const usdGross = inputCurrency === "USD" ? roundMoney(rawAmount) : roundMoney(rawAmount / inputRate);
  const userLocalAmount =
    inputCurrency === countryInfo.currencyCode
      ? Number(rawAmount.toFixed(2))
      : Number((usdGross * localRate).toFixed(2));

  const belowMin =
    !Number.isFinite(rawAmount) ||
    rawAmount <= 0 ||
    (userLocalAmount + 0.001 < minWithdrawLocal && usdGross + 0.005 < minWithdrawUsd);

  if (belowMin || !payoutAddress) {
    res.status(400).json({
      error: `NOWPayments normal minimum withdrawal for ${payCurrency.toUpperCase()} is ${formatCurrencyValue(minWithdrawLocal, countryInfo.currencySymbol, countryInfo.currencyCode, localRate)} ${countryInfo.currencyCode} (and requires a valid crypto wallet address).`,
    });
    return;
  }

  const feeSettings = await getFeeSettings();
  const effectiveCommissionRate = feeSettings.withdrawCommissionEnabled
    ? feeSettings.withdrawCommissionPercent / 100
    : 0;
  const effectiveCommissionPercent = feeSettings.withdrawCommissionEnabled
    ? feeSettings.withdrawCommissionPercent
    : 0;

  let total = Number(usdGross.toFixed(2));
  let { adminCut, userAmount: userGets } = splitWithRate(total, effectiveCommissionRate);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query(`SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [req.session.userId]);
    const currentBal = Number(user.rows[0]?.balance || 0);
    if (!user.rows[0] || currentBal < total) {
      if (user.rows[0] && total - currentBal <= 0.02 && currentBal > 0) {
        total = roundMoney(currentBal);
        const recalculated = splitWithRate(total, effectiveCommissionRate);
        adminCut = recalculated.adminCut;
        userGets = recalculated.userAmount;
      } else {
        await client.query("ROLLBACK");
        res.status(402).json({ error: "Insufficient Earning Wallet balance" });
        return;
      }
    }
    const localNet = Number((userGets * localRate).toFixed(2));
    const formattedLocalNet = formatCurrencyValue(localNet, countryInfo.currencySymbol, countryInfo.currencyCode, localRate);
    const formattedLocalFee = formatCurrencyValue(Number((adminCut * localRate).toFixed(2)), countryInfo.currencySymbol, countryInfo.currencyCode, localRate);
    const payoutNote =
      effectiveCommissionPercent > 0
        ? `NOWPayments crypto payout (${payCurrency.toUpperCase()}): ${formattedLocalNet} ${countryInfo.currencyCode} after ${effectiveCommissionPercent}% administrator commission (${formattedLocalFee} fee) [COMMISSION_RATE:${effectiveCommissionPercent}%][ADMIN_FEE:${adminCut.toFixed(2)}][COMMISSION_APPLIED]`
        : `NOWPayments crypto payout (${payCurrency.toUpperCase()}): ${formattedLocalNet} ${countryInfo.currencyCode} (0% commission) [COMMISSION_RATE:0%][ADMIN_FEE:0.00][COMMISSION_APPLIED]`;

    await client.query(`UPDATE users SET balance = balance - $1::numeric, payout_address = $2::text WHERE id = $3`, [total, payoutAddress, req.session.userId]);
    const payout = await client.query(
      `INSERT INTO marketplace_payouts (user_id, amount, user_amount, admin_cut, pay_currency, payout_address)
       VALUES ($1, $2::numeric, $3::numeric, $4::numeric, $5::text, $6::text) RETURNING id`,
      [req.session.userId, total, userGets, adminCut, payCurrency, payoutAddress],
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, notes, bank_name, account_number, account_name)
       VALUES ($1, 'withdrawal', $2::numeric, 'pending', $3::text, $4::text, $5::text, $6::text)`,
      [
        req.session.userId,
        total,
        payoutNote,
        `NOWPayments (${payCurrency.toUpperCase()})`,
        payoutAddress,
        payCurrency.toUpperCase(),
      ],
    );
    await recordAdminCut(client, "payout", payout.rows[0].id, total, adminCut, userGets, req.session.userId, effectiveCommissionPercent);
    await client.query("COMMIT");

    // Attempt automated NOWPayments payout if NOWPAYMENTS_EMAIL & NOWPAYMENTS_PASSWORD are configured
    const apiKey = process.env.NOWPAYMENTS_API_KEY?.trim();
    const npEmail = process.env.NOWPAYMENTS_EMAIL?.trim();
    const npPassword = process.env.NOWPAYMENTS_PASSWORD?.trim();
    let automatedStatus = "pending";
    let externalPayoutId: string | null = null;
    if (apiKey && npEmail && npPassword) {
      try {
        const authRes = await fetch("https://api.nowpayments.io/v1/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: npEmail, password: npPassword }),
          signal: AbortSignal.timeout(10000),
        });
        const authData = (await authRes.json().catch(() => ({}))) as any;
        if (authRes.ok && authData?.token) {
          const estimatedCrypto = await estimateUsdToCrypto(Number(userGets), payCurrency);
          const withdrawalEntry: Record<string, any> = {
            address: payoutAddress,
            currency: payCurrency,
            fiat_amount: Number(userGets.toFixed(2)),
            fiat_currency: "usd",
            amount: estimatedCrypto ?? Number(userGets.toFixed(6)),
          };
          const payoutRes = await fetch("https://api.nowpayments.io/v1/payout", {
            method: "POST",
            headers: {
              "x-api-key": apiKey,
              Authorization: `Bearer ${authData.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              ipn_callback_url: `${req.protocol}://${req.get("host")}/api/webhooks/nowpayments`,
              withdrawals: [withdrawalEntry],
            }),
            signal: AbortSignal.timeout(12000),
          });
          const payoutJson = (await payoutRes.json().catch(() => ({}))) as any;
          if (payoutRes.ok) {
            externalPayoutId = String(payoutJson?.id ?? payoutJson?.batch_withdrawal_id ?? "");
            automatedStatus = "processing";
            await pool.query(
              `UPDATE marketplace_payouts SET status = 'processing', payout_id = $1, processed_at = now() WHERE id = $2`,
              [externalPayoutId || null, payout.rows[0].id],
            );
          }
        }
      } catch (autoErr) {
        console.warn("[NOWPayments Auto-Payout Queue Notice]:", (autoErr as any)?.message);
      }
    }

    res.status(201).json({
      payoutId: payout.rows[0].id,
      externalPayoutId,
      total,
      userGets,
      adminCut,
      localNet,
      currency: countryInfo.currencyCode,
      currencySymbol: countryInfo.currencySymbol,
      status: automatedStatus,
      message: `NOWPayments crypto payout of ${formattedLocalNet} ${countryInfo.currencyCode} (${payCurrency.toUpperCase()}) submitted for processing.`,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
router.post("/marketplace/payouts", requireAuth, handleCryptoPayout);
router.post("/payments/nowpayments/withdraw", requireAuth, handleCryptoPayout);

router.get("/marketplace/preferences", requireAuth, async (req, res) => {
  const prefs = await getUserEmailPreferences(req.session.userId!);
  res.json({
    ...prefs,
    daily_update: prefs.dailyUpdate,
    new_task_alert: prefs.newTaskAlert,
    new_survey_alert: prefs.newSurveyAlert,
    daily_world_news: prefs.dailyWorldNews,
  });
});

router.put("/marketplace/preferences", requireAuth, async (req, res) => {
  const b = req.body || {};
  const prefs = await updateUserEmailPreferences(req.session.userId!, {
    dailyUpdate: b.dailyUpdate ?? b.daily_update,
    newTaskAlert: b.newTaskAlert ?? b.new_task_alert,
    newSurveyAlert: b.newSurveyAlert ?? b.new_survey_alert,
    dailyWorldNews: b.dailyWorldNews ?? b.daily_world_news,
  });
  res.json({
    ...prefs,
    daily_update: prefs.dailyUpdate,
    new_task_alert: prefs.newTaskAlert,
    new_survey_alert: prefs.newSurveyAlert,
    daily_world_news: prefs.dailyWorldNews,
  });
});

router.get("/admin/marketplace/tasks", requireAdmin, async (_req, res) => {
  const result = await pool.query(
    `SELECT t.*, u.email AS creator_email FROM marketplace_tasks t JOIN users u ON u.id = t.creator_id ORDER BY t.created_at DESC`,
  );
  res.json(result.rows.map((row: any) => ({ ...publicTask(row), creatorEmail: row.creator_email })));
});

router.post("/admin/marketplace/tasks/:id/:decision", requireAdmin, async (req, res) => {
  const decision = req.params.decision === "approve" ? "approved" : req.params.decision === "reject" ? "rejected" : null;
  if (!decision) {
    res.status(400).json({ error: "Invalid decision" });
    return;
  }
  const result = await pool.query(`UPDATE marketplace_tasks SET status = $1 WHERE id = $2 RETURNING *`, [decision, Number(req.params.id)]);
  if (!result.rows[0]) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  res.json(publicTask(result.rows[0]));
});

router.get("/admin/marketplace/submissions", requireAdmin, async (_req, res) => {
  const result = await pool.query(
    `SELECT s.*, t.title, t.task_type, u.email AS worker_email
     FROM marketplace_submissions s JOIN marketplace_tasks t ON t.id = s.task_id
     JOIN users u ON u.id = s.worker_id ORDER BY s.created_at DESC`,
  );
  res.json(result.rows.map((row: any) => ({
    id: row.id, taskId: row.task_id, title: row.title, taskType: row.task_type,
    workerEmail: row.worker_email, proofText: row.proof_text, proofUrl: row.proof_url,
    status: row.status, amount: Number(row.amount), createdAt: row.created_at,
  })));
});

router.post("/admin/marketplace/submissions/:id/:decision", requireAdmin, async (req, res) => {
  const decision = req.params.decision === "approve" ? "approved" : req.params.decision === "reject" ? "rejected" : null;
  if (!decision) {
    res.status(400).json({ error: "Invalid decision" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const submission = await client.query(
      `SELECT s.*, t.workers_completed, t.workers_needed FROM marketplace_submissions s
       JOIN marketplace_tasks t ON t.id = s.task_id WHERE s.id = $1 FOR UPDATE`,
      [Number(req.params.id)],
    );
    if (!submission.rows[0] || submission.rows[0].status !== "pending") {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Pending submission not found" });
      return;
    }
    const row = submission.rows[0];
    await client.query(`UPDATE marketplace_submissions SET status = $1, reviewed_at = now() WHERE id = $2`, [decision, row.id]);
    if (decision === "approved") {
      await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [row.amount, row.worker_id]);
      await client.query(
        `UPDATE marketplace_tasks SET workers_completed = workers_completed + 1,
         status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
         WHERE id = $1`,
        [row.task_id],
      );
    }
    await client.query("COMMIT");
    res.json({ id: row.id, status: decision });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

router.get("/admin/marketplace/summary", requireAdmin, async (_req, res) => {
  const [stats, balance] = await Promise.all([
    pool.query(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM marketplace_tasks WHERE status = 'pending') AS pending_tasks,
      (SELECT COUNT(*) FROM marketplace_submissions WHERE status = 'pending') AS pending_submissions,
      (SELECT COALESCE(SUM(total_amount), 0) FROM admin_earnings) AS total_volume,
      (SELECT COALESCE(SUM(admin_cut), 0) FROM admin_earnings) AS total_commission`),
    pool.query(`SELECT balance, COALESCE(commission_balance, 0) AS commission_balance FROM admin_balances WHERE id = 1`),
  ]);
  res.json({
    ...stats.rows[0],
    adminBalance: Number(balance.rows[0]?.balance ?? 0),
    adminCommissionBalance: Number(balance.rows[0]?.commission_balance ?? 0),
  });
});

// POST /admin/marketplace/clear-volume — clear volume balance
router.post("/admin/marketplace/clear-volume", requireAdmin, async (_req, res) => {
  try {
    await pool.query("UPDATE admin_earnings SET total_amount = 0");
    console.log("[Admin Marketplace] Volume balance cleared to $0.00");
    res.json({ success: true, message: "Volume balance cleared to $0.00 successfully." });
  } catch (err: any) {
    console.error("[Admin Clear Volume ERROR]", err);
    res.status(500).json({ error: err?.message || "Failed to clear volume balance" });
  }
});

// POST /admin/marketplace/clear-commission — clear commission balance
router.post("/admin/marketplace/clear-commission", requireAdmin, async (_req, res) => {
  try {
    await pool.query("UPDATE admin_earnings SET admin_cut = 0");
    await pool.query("UPDATE admin_balances SET balance = 0, commission_balance = 0, updated_at = now() WHERE id = 1");
    await pool.query(
      "INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('withdrawal', 0, 'Admin cleared commission balance to $0.00')"
    ).catch(() => {});
    console.log("[Admin Marketplace] Commission balance cleared to $0.00");
    res.json({ success: true, message: "Commission balance cleared to $0.00 successfully." });
  } catch (err: any) {
    console.error("[Admin Clear Commission ERROR]", err);
    res.status(500).json({ error: err?.message || "Failed to clear commission balance" });
  }
});

router.get("/admin/marketplace/payouts", requireAdmin, async (_req, res) => {
  const result = await pool.query(
    `SELECT p.*, u.email FROM marketplace_payouts p JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC`,
  );
  res.json(result.rows.map((row: any) => ({ ...row, amount: Number(row.amount), userAmount: Number(row.user_amount), adminCut: Number(row.admin_cut) })));
});

router.post("/admin/marketplace/payouts/:id/approve", requireAdmin, async (req, res) => {
  const payout = await pool.query(`SELECT * FROM marketplace_payouts WHERE id = $1 AND status = 'pending' LIMIT 1`, [Number(req.params.id)]);
  if (!payout.rows[0]) {
    res.status(404).json({ error: "Pending payout not found" });
    return;
  }
  const row = payout.rows[0];
  const apiKey = process.env.NOWPAYMENTS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({ error: "NowPayments is not configured yet" });
    return;
  }
  const headers: Record<string, string> = { "x-api-key": apiKey, "Content-Type": "application/json" };
  const npEmail = process.env.NOWPAYMENTS_EMAIL?.trim();
  const npPassword = process.env.NOWPAYMENTS_PASSWORD?.trim();
  if (npEmail && npPassword) {
    const authRes = await fetch("https://api.nowpayments.io/v1/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: npEmail, password: npPassword }),
    });
    const authData = (await authRes.json().catch(() => ({}))) as any;
    if (authRes.ok && authData?.token) {
      headers.Authorization = `Bearer ${authData.token}`;
    }
  }
  const estimatedCrypto = await estimateUsdToCrypto(Number(row.user_amount), String(row.pay_currency));
  const apiResponse = await fetch("https://api.nowpayments.io/v1/payout", {
    method: "POST",
    headers,
    body: JSON.stringify({
      ipn_callback_url: `${req.protocol}://${req.get("host")}/api/webhooks/nowpayments`,
      withdrawals: [
        {
          address: row.payout_address,
          currency: row.pay_currency,
          fiat_amount: Number(Number(row.user_amount).toFixed(2)),
          fiat_currency: "usd",
          amount: estimatedCrypto ?? Number(Number(row.user_amount).toFixed(6)),
        },
      ],
    }),
  });
  const result = await apiResponse.json() as any;
  if (!apiResponse.ok) {
    res.status(502).json({ error: result.message || "NowPayments payout failed" });
    return;
  }
  await pool.query(`UPDATE marketplace_payouts SET status = 'processing', payout_id = $1, processed_at = now() WHERE id = $2`, [result.id ?? result.batch_withdrawal_id ?? null, row.id]);
  res.json({ success: true, payoutId: result.id ?? result.batch_withdrawal_id ?? null });
});

// POST /admin/marketplace/payouts/:id/reject — admin rejects a pending payout.
// The withheld user balance is refunded so the worker can request again later.
router.post("/admin/marketplace/payouts/:id/reject", requireAdmin, async (req, res) => {
  const payout = await pool.query(
    `SELECT * FROM marketplace_payouts WHERE id = $1 AND status = 'pending' LIMIT 1`,
    [Number(req.params.id)],
  );
  if (!payout.rows[0]) {
    res.status(404).json({ error: "Pending payout not found" });
    return;
  }
  const row = payout.rows[0];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE marketplace_payouts SET status = 'rejected', processed_at = now() WHERE id = $1`,
      [row.id],
    );
    // Refund the total (user amount + admin cut) back to the user's balance and reverse admin commission.
    const adminCut = row.admin_cut !== null && row.admin_cut !== undefined ? Number(row.admin_cut) : 0;
    await client.query(
      `UPDATE users SET balance = balance + $1::numeric WHERE id = $2`,
      [Number(row.amount), row.user_id],
    );
    if (adminCut > 0) {
      await client.query(
        `UPDATE admin_balances SET balance = GREATEST(0, balance - $1::numeric), commission_balance = GREATEST(0, COALESCE(commission_balance, 0) - $1::numeric), updated_at = now() WHERE id = 1`,
        [adminCut],
      );
      await client.query(
        `UPDATE users SET balance = GREATEST(0, balance - $1::numeric) WHERE is_admin = true AND id != $2`,
        [adminCut, row.user_id],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  res.json({ success: true });
});

export default router;