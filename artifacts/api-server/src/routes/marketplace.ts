import { Router } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "@workspace/db";
import { requireAdmin, requireAuth } from "../lib/auth-middleware";
import { sendNewTaskBroadcastEmail } from "../lib/email";
import { verifyTaskScreenshotWithExistingAI } from "../lib/ai-verify";

const router = Router();
export function roundMoney(val: any): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return 0;
  return Math.round(num * 100) / 100;
}
(globalThis as any).roundMoney = roundMoney;

export const DEPOSIT_COMMISSION_RATE = 0.03; // 3% deposit fee (e.g. $0.15 on $5.00)
export const WITHDRAW_COMMISSION_RATE = 0.30; // 30% commission on every withdrawal -> admin balance
const COMMISSION_RATE = DEPOSIT_COMMISSION_RATE;
const MIN_PAYOUT = 1;

function splitCommission(
  amount: number,
  type: "deposit" | "withdrawal" = "deposit",
): { adminCut: number; userAmount: number } {
  const rate = type === "withdrawal" ? WITHDRAW_COMMISSION_RATE : DEPOSIT_COMMISSION_RATE;
  const adminCut = roundMoney(amount * rate);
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
) {
  try {
    await client.query(
      `UPDATE admin_balances SET balance = balance + $1, updated_at = now() WHERE id = 1`,
      [adminCut],
    );
    if (userId) {
      await client.query(
        `UPDATE users SET balance = balance + $1 WHERE is_admin = true AND id != $2`,
        [adminCut, userId],
      );
    } else {
      await client.query(
        `UPDATE users SET balance = balance + $1 WHERE is_admin = true`,
        [adminCut],
      );
    }
    await client.query(
      `INSERT INTO admin_earnings (user_id, type, total_amount, admin_cut, user_gets)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId ?? null, type, grossAmount, adminCut, netAmount],
    );
    const rateLabel = type === "deposit" ? "10% deposit fee" : "30% withdrawal commission";
    await client.query(
      `INSERT INTO admin_wallet_transactions (type, amount, description)
       VALUES ('commission', $1, $2)`,
      [adminCut, `Administrator commission (${rateLabel}) — ref #${referenceId}`],
    );
  } catch (err) {
    // Graceful no-op if table does not exist
  }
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
  return {
    id: row.id,
    creatorId: row.creator_id,
    title: row.title,
    taskType: row.task_type,
    description: row.description,
    proofType: row.proof_type,
    taskUrl: row.task_url ?? null,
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

router.get("/marketplace/tasks", async (req, res) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const type = String(req.query.type ?? "").trim();

    const values: unknown[] = [];
    const clauses: string[] = [
      `t.status IN ('approved', 'active')`,
      `t.workers_completed < t.workers_needed`
    ];

    if (search) {
      values.push(`%${search}%`);
      const searchParam = values.length;
      clauses.push(`(t.title ILIKE $${searchParam} OR t.description ILIKE $${searchParam})`);
    }

    if (type && taskTypeSet.has(type)) {
      values.push(type);
      clauses.push(`t.task_type = $${values.length}`);
    }

    const query = `
      SELECT t.*, COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), 'Verified advertiser') AS creator_name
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

router.get("/marketplace/tasks/:id", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.*, COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), 'Verified advertiser') AS creator_name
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
  const { title, taskType, description, proofType, workersNeeded, approvalType, approval_type, taskUrl, url } = req.body ?? {};
  const workers = getNumber(workersNeeded);
  const resolvedApprovalType = (approvalType ?? approval_type) === "manual" ? "manual" : "auto";
  const resolvedTaskUrl = String(taskUrl ?? url ?? "").trim() || null;

  const pricing = await pool.query(`SELECT key, value FROM settings WHERE key IN ('task_price', 'task_prices')`);
  const pricingMap = Object.fromEntries(pricing.rows.map((row: any) => [row.key, row.value]));
  let priceByType: Record<string, number> = {};
  try { priceByType = JSON.parse(pricingMap.task_prices ?? "{}"); } catch { priceByType = {}; }
  const pay = getNumber(priceByType[taskType] ?? pricingMap.task_price ?? "0.70");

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
      await client.query(`INSERT INTO admin_wallet_transactions (type, amount, description) VALUES ('task_spend', $1, $2)`, [totalCost, `Funding task: ${title.trim()}`]);
    } else {
      await client.query(`UPDATE users SET advertising_wallet = advertising_wallet - $1 WHERE id = $2`, [totalCost, req.session.userId]);
    }

    const created = await client.query(
      `INSERT INTO marketplace_tasks
       (creator_id, title, task_type, description, proof_type, task_url, workers_needed, pay_per_task, total_cost, locked_budget, approval_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'approved') RETURNING *`,
      [req.session.userId, title.trim(), taskType, description.trim(), proofType, resolvedTaskUrl, workers, pay, totalCost, totalCost, resolvedApprovalType],
    );

    const taskRecord = created.rows[0];

    // Also save in custom_tasks table with approval_type = "auto" or "manual" and locked_budget
    await client.query(
      `INSERT INTO custom_tasks
       (id, creator_id, title, task_type, description, proof_type, task_url, workers_needed, workers_completed, pay_per_task, total_cost, locked_budget, approval_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9, $10, $11, $12, 'approved')
       ON CONFLICT (id) DO UPDATE SET approval_type = EXCLUDED.approval_type, locked_budget = EXCLUDED.locked_budget`,
      [taskRecord.id, req.session.userId, title.trim(), taskType, description.trim(), proofType, resolvedTaskUrl, workers, pay, totalCost, totalCost, resolvedApprovalType]
    );

    await client.query("COMMIT");
    res.status(201).json(publicTask(taskRecord));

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

        const usersResult = await pool.query(
          `SELECT email, first_name FROM users WHERE is_verified = true AND is_banned = false AND email IS NOT NULL LIMIT 500`
        );
        if (usersResult.rows.length > 0) {
          await sendNewTaskBroadcastEmail(
            usersResult.rows.map((r: any) => ({ email: r.email, firstName: r.first_name })),
            {
              id: taskRecord.id,
              title: taskRecord.title,
              taskType: taskRecord.task_type,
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

          const usersResult = await pool.query(
            `SELECT email, first_name FROM users WHERE is_verified = true AND is_banned = false AND email IS NOT NULL LIMIT 500`
          );
          if (usersResult.rows.length > 0) {
            sendNewTaskBroadcastEmail(
              usersResult.rows.map((r: any) => ({ email: r.email, firstName: r.first_name })),
              {
                id: first.id,
                title: count === 1 ? first.title : `${count} New Tasks Available to Earn`,
                taskType: first.task_type,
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

router.post("/marketplace/ai-auto-post-multi", requireAuth, handleAiAutoPostMultiTasks);
router.post("/admin/tasks/ai-auto-post-multi", requireAuth, handleAiAutoPostMultiTasks);
router.post("/marketplace/tasks", requireAuth, handleCreateTask);
router.post("/custom-tasks", requireAuth, handleCreateTask);

router.get("/marketplace/submissions", requireAuth, async (req, res) => {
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
    retryCount: Number(row.retry_count ?? 0),
    amount: Number(row.amount),
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  })));
});

router.post("/marketplace/tasks/:id/submit", requireAuth, async (req, res) => {
  const taskId = Number(req.params.id);
  const screenshotUrl = String(req.body?.screenshotUrl ?? req.body?.proofUrl ?? "").trim();
  const submittedUsername = String(req.body?.submittedUsername ?? "").trim();
  const proofText = String(req.body?.proofText ?? (submittedUsername ? `Submitted by ${submittedUsername}` : "")).trim();

  if (!screenshotUrl && proofText.length < 5) {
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
          const aiCheck = await verifyTaskScreenshotWithExistingAI(task.title, task.description, screenshotUrl, subId ?? undefined);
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
                  `AI rejected screenshot for "${task.title}": ${aiCheck.reason}. ${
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
        aiVerified: s.ai_verified,
        aiReason: s.ai_reason,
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

router.get("/marketplace/my-tasks", requireAuth, handleGetMyTasks);
router.get("/my-tasks", requireAuth, handleGetMyTasks);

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

    await client.query(
      `UPDATE marketplace_submissions SET status = $1, reviewed_at = now() WHERE id = $2`,
      [decision, row.id]
    );
    await client.query(
      `UPDATE task_submissions SET status = $1 WHERE task_id = $2 AND user_id = $3 AND status = 'pending'`,
      [decision, row.task_id, row.worker_id]
    );

    if (decision === "approved") {
      const reward = Number(row.amount);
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
        `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'reward')`,
        [row.worker_id, `You earned $${reward.toFixed(2)}!`, `Your proof for "${row.title}" was approved by the poster and +$${reward.toFixed(2)} has been added to your balance.`]
      );
    } else if (decision === "rejected") {
      const retriesLeft = Math.max(0, 2 - Number(row.retry_count ?? 0));
      await client.query(
        `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
        [
          row.worker_id,
          `Task Submission Rejected: ${row.title}`,
          `Your proof for "${row.title}" was rejected by the task creator. ${
            retriesLeft > 0
              ? `You have ${retriesLeft} retry attempt${retriesLeft === 1 ? "" : "s"} remaining.`
              : "You have used all 2 retries for this task."
          }`
        ]
      );
    }

    await client.query("COMMIT");
    res.json({ id: row.id, status: decision });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

router.post("/marketplace/my-tasks/submissions/:id/:decision", requireAuth, handlePosterReviewSubmission);
router.post("/my-tasks/submissions/:id/:decision", requireAuth, handlePosterReviewSubmission);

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

router.post("/marketplace/my-tasks/:id/pause", requireAuth, handlePauseTask);
router.post("/my-tasks/:id/pause", requireAuth, handlePauseTask);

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

router.post("/marketplace/my-tasks/:id/resume", requireAuth, handleResumeTask);
router.post("/my-tasks/:id/resume", requireAuth, handleResumeTask);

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

router.post("/marketplace/my-tasks/:id/cancel", requireAuth, handleCancelTask);
router.post("/my-tasks/:id/cancel", requireAuth, handleCancelTask);



// ── Stripe Gateway (2nd Payment Gateway for Deposit & Payout) ────────
function getStripeSecretKey(): string {
  return (process.env.STRIPE_SECRET_KEY || "").trim();
}
function getStripePublishableKey(): string {
  return (process.env.STRIPE_PUBLISHABLE_KEY || process.env.VITE_STRIPE_PUBLISHABLE_KEY || "").trim();
}
function isStripeConfigured(key: string): boolean {
  return Boolean(
    key &&
      (key.startsWith("sk_live_") ||
        key.startsWith("sk_test_") ||
        key.startsWith("rk_live_") ||
        key.startsWith("rk_test_")),
  );
}

async function confirmStripeDepositBySessionId(sessionId: string): Promise<{ credited: boolean; amountUsd?: number }> {
  if (!sessionId) return { credited: false };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deposit = await client.query(
      "SELECT * FROM marketplace_deposits WHERE payment_id = $1 FOR UPDATE",
      [String(sessionId)],
    );
    if (!deposit.rows[0]) {
      await client.query("ROLLBACK");
      return { credited: false };
    }
    const row = deposit.rows[0];
    const grossAmount = roundMoney(row.amount);
    const defaultSplit = splitCommission(grossAmount, "deposit");
    const adminCut = roundMoney(row.admin_cut ?? defaultSplit.adminCut);
    const creditedUsd = roundMoney(row.user_amount ?? defaultSplit.userAmount);
    if (row.status === "finished" || row.status === "confirmed") {
      await client.query("COMMIT");
      return { credited: true, amountUsd: creditedUsd };
    }
    await client.query(
      "UPDATE marketplace_deposits SET status = $1, confirmed_at = now() WHERE id = $2",
      ["finished", row.id],
    );
    await client.query("UPDATE users SET advertising_wallet = advertising_wallet + $1 WHERE id = $2", [creditedUsd, row.user_id]);
    await client.query(
      "INSERT INTO transactions (user_id, type, amount, status, notes, transaction_id) VALUES ($1, $2, $3, $4, $5, $6)",
      [
        row.user_id,
        "deposit",
        grossAmount,
        "approved",
        `Stripe Checkout deposit (${grossAmount.toFixed(2)} with deposit fee of ${adminCut.toFixed(2)} — ${creditedUsd.toFixed(2)} credited to Advertising Wallet)`,
        String(sessionId),
      ],
    );
    await recordAdminCut(client, "deposit", row.id, grossAmount, adminCut, creditedUsd, row.user_id);
    await client.query("COMMIT");
    return { credited: true, amountUsd: creditedUsd };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

router.post("/payments/stripe/deposit", requireAuth, async (req, res) => {
  try {
    const stripeKey = getStripeSecretKey();
    if (!isStripeConfigured(stripeKey)) {
      res.status(503).json({
        error: "Stripe payment gateway is currently not configured. Please use Bank Transfer or NowPayments Crypto.",
        stripeAvailable: false,
      });
      return;
    }
    const amount = roundMoney(req.body?.amount);
    if (!Number.isFinite(amount) || amount < 2) {
      res.status(400).json({ error: "Minimum Stripe deposit is $2 USD" });
      return;
    }
  const { adminCut, userAmount } = splitCommission(amount, "deposit");
  const invoiceId = "inv_stripe_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
  
  // Ensure table columns exist
  try {
    await pool.query(`
      ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "user_amount" numeric(15,2);
      ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "admin_cut" numeric(15,2);
      ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "pay_currency" text DEFAULT 'usd';
      ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "invoice_url" text;
      ALTER TABLE "marketplace_deposits" ALTER COLUMN "invoice_id" DROP NOT NULL;
    `);
  } catch {}

  let inserted: any;
  try {
    inserted = await pool.query(
      "INSERT INTO marketplace_deposits (user_id, invoice_id, amount, user_amount, admin_cut, currency, pay_currency, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
      [(req as any).user!.id, invoiceId, amount, userAmount, adminCut, "usd", "stripe", "waiting"],
    );
  } catch (err: any) {
    console.warn("Marketplace deposits full insert failed, using fallback:", err.message);
    inserted = await pool.query(
      "INSERT INTO marketplace_deposits (user_id, invoice_id, amount, currency, status) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [(req as any).user!.id, invoiceId, amount, "stripe", "waiting"],
    );
  }
  const depositId = inserted.rows[0].id;
  const origin = (req.headers.origin as string) || (req.protocol + "://" + req.get("host"));
  const amountCents = Math.max(200, Math.round(amount * 100));

  const params = new URLSearchParams();
  params.append("mode", "payment");
  params.append("payment_method_types[0]", "card");
  params.append("success_url", origin + "/deposit?status=success&gateway=stripe&session_id={CHECKOUT_SESSION_ID}");
  params.append("cancel_url", origin + "/deposit?status=cancelled&gateway=stripe");
  params.append("client_reference_id", String((req as any).user!.id));
  params.append("line_items[0][price_data][currency]", "usd");
  params.append("line_items[0][price_data][unit_amount]", String(amountCents));
  params.append("line_items[0][price_data][product_data][name]", "Task Nest Wallet Deposit ($" + amount.toFixed(2) + " USD)");
  params.append("line_items[0][quantity]", "1");
  params.append("metadata[deposit_id]", String(depositId));
  params.append("metadata[user_id]", String((req as any).user!.id));
  params.append("metadata[amount_usd]", String(amount));

  const stripeResp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + stripeKey,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  const sessionData = (await stripeResp.json()) as any;
  if (!stripeResp.ok || !sessionData?.url) {
    res.status(502).json({ error: sessionData?.error?.message || "Failed to create Stripe Checkout session" });
    return;
  }

  await pool.query(
    "UPDATE marketplace_deposits SET payment_id = $1, invoice_url = $2 WHERE id = $3",
    [String(sessionData.id), sessionData.url, depositId],
  );

  res.json({
    depositId,
    sessionId: sessionData.id,
    invoiceUrl: sessionData.url,
    publishableKey: getStripePublishableKey(),
    amount,
    creditedAmount: userAmount,
    adminCut,
  });
  } catch (err: any) {
    console.error("Stripe deposit error:", err);
    res.status(500).json({
      error: "Stripe service is temporarily unavailable: " + (err.message || "Please use Bank Transfer or Crypto"),
      stripeAvailable: false,
    });
  }
});

router.post("/payments/stripe/verify-session", requireAuth, async (req, res) => {
  const sessionId = String(req.body?.sessionId || "").trim();
  if (!sessionId) {
    res.status(400).json({ error: "Missing Stripe session_id" });
    return;
  }
  const stripeKey = getStripeSecretKey();
  if (!isStripeConfigured(stripeKey)) {
    res.status(503).json({ error: "Stripe is not configured" });
    return;
  }
  const stripeResp = await fetch("https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(sessionId), {
    method: "GET",
    headers: { Authorization: "Bearer " + stripeKey },
  });
  const sessionData = (await stripeResp.json()) as any;
  if (!stripeResp.ok) {
    res.status(502).json({ error: sessionData?.error?.message || "Could not verify Stripe session" });
    return;
  }
  if (sessionData.payment_status === "paid" || sessionData.status === "complete") {
    const result = await confirmStripeDepositBySessionId(sessionId);
    res.json({ ok: true, status: "paid", ...result });
    return;
  }
  res.json({ ok: false, status: sessionData.payment_status || sessionData.status || "pending" });
});

router.post("/webhooks/stripe", async (req, res) => {
  try {
    const event = req.body || {};
    const eventType = String(event.type || "");
    const obj = event.data?.object || {};

    if (eventType === "checkout.session.completed" && obj.id) {
      if (obj.payment_status === "paid" || obj.status === "complete") {
        await confirmStripeDepositBySessionId(String(obj.id));
      }
    } else if (eventType === "payout.paid" && obj.id) {
      await pool.query(
        "UPDATE marketplace_payouts SET status = $1, processed_at = now() WHERE payout_id = $2",
        ["finished", String(obj.id)],
      );
    } else if (eventType === "payout.failed" && obj.id) {
      await pool.query(
        "UPDATE marketplace_payouts SET status = $1 WHERE payout_id = $2",
        ["failed", String(obj.id)],
      );
    }
    res.json({ received: true });
  } catch (err: any) {
    console.error("[Stripe Webhook Error]", err);
    res.status(500).json({ error: err?.message || "Webhook handler failed" });
  }
});

router.post("/payments/stripe/withdraw", requireAuth, async (req, res) => {
  const amount = roundMoney(req.body?.amount);
  const payoutType = String(req.body?.payoutType || "stripe_connect").trim();
  const destination = String(req.body?.destination || "").trim();
  const accountHolderName = String(req.body?.accountHolderName || "").trim();

  if (!Number.isFinite(amount) || amount < 1) {
    res.status(400).json({ error: "Minimum Stripe withdrawal is $1.00 USD" });
    return;
  }
  if (!destination || destination.length < 4) {
    res.status(400).json({ error: "Please enter a valid Stripe Connect ID, email, card, or bank IBAN/account." });
    return;
  }

  const { adminCut, userAmount } = splitCommission(amount, "withdrawal");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userResult = await client.query("SELECT balance FROM users WHERE id = $1 FOR UPDATE", [(req as any).user!.id]);
    const balance = Number(userResult.rows[0]?.balance ?? 0);
    if (balance < amount) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Insufficient USD balance" });
      return;
    }

    const payoutLabel =
      payoutType === "instant_card"
        ? "Stripe Instant Card"
        : payoutType === "bank_account"
        ? "Stripe Bank Payout"
        : "Stripe Connect";
    const fullAddress = accountHolderName ? destination + " (" + accountHolderName + ")" : destination;

    await client.query("UPDATE users SET balance = balance - $1 WHERE id = $2", [amount, (req as any).user!.id]);
    const inserted = await client.query(
      "INSERT INTO marketplace_payouts (user_id, amount, user_amount, admin_cut, pay_currency, payout_address, status) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *",
      [(req as any).user!.id, amount, userAmount, adminCut, "stripe:" + payoutType, fullAddress, "pending"],
    );
    await client.query(
      "INSERT INTO transactions (user_id, type, amount, status, notes, bank_name, account_number, account_name) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [
        (req as any).user!.id,
        "withdrawal",
        amount,
        "pending",
        payoutLabel + " payout ($" + userAmount.toFixed(2) + " after 30% administrator commission of $" + adminCut.toFixed(2) + ") [COMMISSION_APPLIED]",
        payoutLabel,
        destination,
        accountHolderName || (req as any).user!.email || "Stripe Recipient",
      ],
    );
    await recordAdminCut(client, "withdrawal", inserted.rows[0].id, amount, adminCut, userAmount, (req as any).user!.id);
    await client.query("COMMIT");
    res.status(201).json(inserted.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

router.post("/payments/nowpayments/deposit", requireAuth, async (req, res) => {
  const amount = getNumber(req.body?.amount);
  const currency = String(req.body?.currency ?? "usd").toLowerCase();
  const apiKey = process.env.NOWPAYMENTS_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: "NowPayments is not configured yet" });
    return;
  }
  if (!Number.isFinite(amount) || amount < 5) {
    res.status(400).json({ error: "Deposit must be at least $5" });
    return;
  }
  const invoiceResponse = await fetch("https://api.nowpayments.io/v1/invoice", {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      price_amount: Number(amount.toFixed(2)),
      price_currency: "usd",
      order_id: `advertising-${req.session.userId}-${Date.now()}`,
      order_description: "Task Nest Advertising Wallet deposit",
      ipn_callback_url: `${req.protocol}://${req.get("host")}/api/webhooks/nowpayments`,
      success_url: `${req.protocol}://${req.get("host")}/deposit?status=success`,
      cancel_url: `${req.protocol}://${req.get("host")}/deposit?status=cancelled`,
      ...(currency !== "usd" ? { pay_currency: currency } : {}),
    }),
  });
  const invoice = await invoiceResponse.json() as any;
  if (!invoiceResponse.ok || !invoice.id) {
    res.status(502).json({ error: invoice.message || "Could not create payment invoice" });
    return;
  }
  await pool.query(
    `INSERT INTO marketplace_deposits (user_id, invoice_id, amount, currency) VALUES ($1, $2, $3, $4)`,
    [req.session.userId, String(invoice.id), amount, currency],
  );
  res.json({ invoiceId: invoice.id, invoiceUrl: invoice.invoice_url, amount, currency });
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
    const { adminCut, userAmount: userGets } = splitCommission(total, "deposit");
    await client.query(
      `UPDATE marketplace_deposits SET status = 'confirmed', payment_id = $1, user_amount = $2, admin_cut = $3, confirmed_at = now() WHERE id = $4`,
      [req.body?.payment_id ? String(req.body.payment_id) : null, userGets, adminCut, deposit.rows[0].id],
    );
    await client.query(`UPDATE users SET advertising_wallet = advertising_wallet + $1 WHERE id = $2`, [userGets, deposit.rows[0].user_id]);
    await recordAdminCut(client, "deposit", deposit.rows[0].id, total, adminCut, userGets, deposit.rows[0].user_id);
    await client.query("COMMIT");
    res.json({ received: true });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

const handleCryptoPayout = async (req: any, res: any) => {
  const amount = getNumber(req.body?.amount);
  const payCurrency = String(req.body?.payCurrency ?? req.body?.currency ?? "usdttrc20").toLowerCase();
  const payoutAddress = String(req.body?.payoutAddress ?? req.body?.address ?? "").trim();
  if (!Number.isFinite(amount) || amount < MIN_PAYOUT || !payoutAddress) {
    res.status(400).json({ error: `Payouts require at least $${MIN_PAYOUT} and a crypto address` });
    return;
  }
  const total = Number(amount.toFixed(2));
  const { adminCut, userAmount: userGets } = splitCommission(total, "withdrawal");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query(`SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [req.session.userId]);
    if (!user.rows[0] || Number(user.rows[0].balance) < total) {
      await client.query("ROLLBACK");
      res.status(402).json({ error: "Insufficient Earning Wallet balance" });
      return;
    }
    await client.query(`UPDATE users SET balance = balance - $1, payout_address = $2 WHERE id = $3`, [total, payoutAddress, req.session.userId]);
    const payout = await client.query(
      `INSERT INTO marketplace_payouts (user_id, amount, user_amount, admin_cut, pay_currency, payout_address)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [req.session.userId, total, userGets, adminCut, payCurrency, payoutAddress],
    );
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, notes, bank_name, account_number, account_name)
       VALUES ($1, 'withdrawal', $2, 'pending', $3, $4, $5, $6)`,
      [
        req.session.userId,
        total,
        `Crypto payout (${payCurrency.toUpperCase()}): $${userGets.toFixed(2)} after 30% administrator commission ($${adminCut.toFixed(2)} fee) [COMMISSION_APPLIED]`,
        `Crypto (${payCurrency.toUpperCase()})`,
        payoutAddress,
        payCurrency.toUpperCase(),
      ],
    );
    await recordAdminCut(client, "payout", payout.rows[0].id, total, adminCut, userGets, req.session.userId);
    await client.query("COMMIT");
    res.status(201).json({ payoutId: payout.rows[0].id, total, userGets, adminCut, status: "pending" });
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
  const result = await pool.query(`SELECT daily_update, new_task_alert FROM email_preferences WHERE user_id = $1`, [req.session.userId]);
  res.json(result.rows[0] ?? { daily_update: true, new_task_alert: true });
});

router.put("/marketplace/preferences", requireAuth, async (req, res) => {
  const daily = req.body?.dailyUpdate !== false;
  const alerts = req.body?.newTaskAlert !== false;
  await pool.query(
    `INSERT INTO email_preferences (user_id, daily_update, new_task_alert) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET daily_update = EXCLUDED.daily_update, new_task_alert = EXCLUDED.new_task_alert, updated_at = now()`,
    [req.session.userId, daily, alerts],
  );
  res.json({ dailyUpdate: daily, newTaskAlert: alerts });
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
    pool.query(`SELECT balance FROM admin_balances WHERE id = 1`),
  ]);
  res.json({ ...stats.rows[0], adminBalance: Number(balance.rows[0]?.balance ?? 0) });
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
    await pool.query("UPDATE admin_balances SET balance = 0, updated_at = now() WHERE id = 1");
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
  if (String(row.pay_currency || "").startsWith("stripe")) {
    const stripeKey = getStripeSecretKey();
    if (!isStripeConfigured(stripeKey)) {
      res.status(503).json({ error: "Stripe is not configured yet (missing STRIPE_SECRET_KEY)" });
      return;
    }
    const rawDest = String(row.payout_address || "").split(" (")[0].trim();
    const amountCents = Math.max(100, Math.round(Number(row.user_amount) * 100));
    let payoutId = "po_stripe_" + row.id + "_" + Date.now();
    if (rawDest.startsWith("acct_")) {
      const params = new URLSearchParams();
      params.append("amount", String(amountCents));
      params.append("currency", "usd");
      params.append("destination", rawDest);
      params.append("description", "Task Nest Worker Payout #" + row.id);
      const trResp = await fetch("https://api.stripe.com/v1/transfers", {
        method: "POST",
        headers: { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      });
      const trData = (await trResp.json()) as any;
      if (!trResp.ok) {
        res.status(502).json({ error: trData?.error?.message || "Stripe Connect transfer failed" });
        return;
      }
      payoutId = trData.id || payoutId;
    } else {
      const params = new URLSearchParams();
      params.append("amount", String(amountCents));
      params.append("currency", "usd");
      params.append("description", "Task Nest Payout #" + row.id + " to " + rawDest);
      const poResp = await fetch("https://api.stripe.com/v1/payouts", {
        method: "POST",
        headers: { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      });
      const poData = (await poResp.json()) as any;
      if (poResp.ok && poData?.id) {
        payoutId = poData.id;
      }
    }
    await pool.query(`UPDATE marketplace_payouts SET status = 'processing', payout_id = $1, processed_at = now() WHERE id = $2`, [payoutId, row.id]);
    res.json({ success: true, gateway: "stripe", payoutId });
    return;
  }
  const apiKey = process.env.NOWPAYMENTS_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: "NowPayments is not configured yet" });
    return;
  }
  const apiResponse = await fetch("https://api.nowpayments.io/v1/payout", {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      ipn_callback_url: `${req.protocol}://${req.get("host")}/api/webhooks/nowpayments`,
      withdrawals: [{ address: row.payout_address, currency: row.pay_currency, amount: Number(row.user_amount) }],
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
    const adminCut = Number(row.admin_cut || Number(row.amount) * WITHDRAW_COMMISSION_RATE);
    await client.query(
      `UPDATE users SET balance = balance + $1 WHERE id = $2`,
      [Number(row.amount), row.user_id],
    );
    await client.query(
      `UPDATE admin_balances SET balance = GREATEST(0, balance - $1), updated_at = now() WHERE id = 1`,
      [adminCut],
    );
    await client.query(
      `UPDATE users SET balance = GREATEST(0, balance - $1) WHERE is_admin = true AND id != $2`,
      [adminCut, row.user_id],
    );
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