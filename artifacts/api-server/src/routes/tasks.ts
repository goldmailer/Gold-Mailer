import { Router } from "express";
import { db, usersTable, taskSubmissionsTable } from "@workspace/db";
import { eq, sql, and, inArray } from "drizzle-orm";
import { requireAuth, requireAdmin, requireEarner } from "../lib/auth-middleware";
import { checkTelegramChannelMember } from "../lib/telegram";
import { verifyTaskScreenshotWithExistingAI } from "../lib/ai-verify";
import { pool } from "@workspace/db";

const router = Router();

export const TASK_WEBSITES = [
  { id: 1, name: "SurveyMonkey", url: "https://www.surveymonkey.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 2, name: "Google Forms", url: "https://forms.google.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 3, name: "Typeform", url: "https://www.typeform.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 4, name: "Qualtrics", url: "https://www.qualtrics.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 5, name: "Jotform", url: "https://www.jotform.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 6, name: "Microsoft Forms", url: "https://forms.microsoft.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 7, name: "SurveySparrow", url: "https://surveysparrow.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 8, name: "LimeSurvey", url: "https://www.limesurvey.org", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 9, name: "Prime Surveys", url: "https://theoremreach.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 10, name: "Prolific", url: "https://www.prolific.com", earn: 0.70, forNG: false, taskType: "Survey/Questionnaire" },
  { id: 11, name: "Freecash", url: "https://freecash.com", earn: 0.70, forNG: false, taskType: "App & Web tasks" },
  { id: 12, name: "Socialearning", url: "https://socialearning.com", earn: 0.70, forNG: true, taskType: "Engagement & Reviews" },
  { id: 13, name: "SproutGigs", url: "https://sproutgigs.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 14, name: "Microworkers", url: "https://microworkers.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 15, name: "RapidWorkers", url: "https://rapidworkers.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 16, name: "Clickworker", url: "https://www.clickworker.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 17, name: "Amazon Mechanical Turk", url: "https://www.mturk.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 18, name: "Hive Micro", url: "https://hivemicro.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 19, name: "Appen", url: "https://appen.com", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 20, name: "Toloka", url: "https://toloka.ai", earn: 0.70, forNG: true, taskType: "App & Web tasks" },
  { id: 21, name: "Telegram Community Channel", url: "https://t.me/tasknestcommunity", earn: 0.50, forNG: false, taskType: "Join Telegram Channel" },
];

// GET /tasks — list available tasks for user (excludes tasks user has already performed)
router.get("/tasks", requireAuth, async (req, res) => {
  const userId = req.session.userId!;
  const users = await db.select({ country: usersTable.country })
    .from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  const isNG = !users.length || (users[0].country ?? "NG") === "NG";
  const tasks = isNG ? TASK_WEBSITES : TASK_WEBSITES.filter(t => !t.forNG);

  try {
    const userSubs = await pool.query(
      `SELECT task_id, website_name, status, COALESCE(retry_count, 0) as retry_count FROM task_submissions WHERE user_id = $1`,
      [userId]
    );
    const completedOrMaxRetriedIds = new Set(
      userSubs.rows
        .filter((r: any) => r.status === "approved" || r.status === "pending" || (r.status === "rejected" && Number(r.retry_count ?? 0) >= 2))
        .map((r: any) => Number(r.task_id))
        .filter((id: number) => !isNaN(id) && id > 0)
    );
    const completedOrMaxRetriedNames = new Set(
      userSubs.rows
        .filter((r: any) => r.status === "approved" || r.status === "pending" || (r.status === "rejected" && Number(r.retry_count ?? 0) >= 2))
        .map((r: any) => String(r.website_name || "").toLowerCase().trim())
        .filter(Boolean)
    );
    const availableTasks = tasks.filter(
      (t) => !completedOrMaxRetriedIds.has(t.id) && !completedOrMaxRetriedNames.has(t.name.toLowerCase().trim())
    );
    res.json(availableTasks);
  } catch (err) {
    res.json(tasks);
  }
});

// GET /tasks/my — user's task submission history
router.get("/tasks/my", requireEarner, async (req, res) => {
  const userId = req.session.userId!;
  const subs = await db.select().from(taskSubmissionsTable)
    .where(eq(taskSubmissionsTable.userId, userId))
    .orderBy(sql`${taskSubmissionsTable.createdAt} DESC`);

  res.json(subs.map(s => ({
    id: s.id,
    taskId: s.taskId,
    websiteName: s.websiteName,
    websiteUrl: s.websiteUrl,
    screenshotUrl: s.screenshotUrl,
    submittedUsername: s.submittedUsername,
    proofText: s.proofText,
    status: s.status,
    earnedAmount: parseFloat(s.earnedAmount ?? "0.70"),
    telegramVerified: s.telegramVerified,
    createdAt: s.createdAt,
  })));
});

// POST /tasks/submit — user submits proof with Screenshot (required) & Username (required)
router.post("/tasks/submit", requireEarner, async (req, res) => {
  const userId = req.session.userId!;
  const {
    taskId,
    websiteName,
    websiteUrl,
    screenshotUrl,
    submittedUsername,
    proofText = "",
  } = req.body;

  if (!screenshotUrl || !screenshotUrl.trim()) {
    res.status(400).json({ error: "Upload Screenshot is required to verify task completion" });
    return;
  }
  if (!submittedUsername || !submittedUsername.trim()) {
    res.status(400).json({ error: "Please enter the username you used to perform the task" });
    return;
  }

  const cleanName = String(websiteName || "Task #" + (taskId || "1")).trim();
  const cleanUrl = String(websiteUrl || "").trim();
  const parsedTaskId = taskId ? parseInt(String(taskId)) : null;

  // Check if this taskId belongs to marketplace_tasks / custom_tasks
  if (parsedTaskId) {
    const mpTaskRes = await pool.query(
      `SELECT * FROM marketplace_tasks WHERE id = $1 LIMIT 1`,
      [parsedTaskId]
    );
    if (mpTaskRes.rows[0]) {
      const mpTask = mpTaskRes.rows[0];
      if (mpTask.creator_id === userId && !req.session.isAdmin) {
        res.status(400).json({ error: "You cannot submit your own task" });
        return;
      }
      if (mpTask.status !== "approved" || Number(mpTask.workers_completed) >= Number(mpTask.workers_needed)) {
        res.status(404).json({ error: "Task is no longer available" });
        return;
      }

      const existingRes = await pool.query(
        `SELECT id, status, COALESCE(retry_count, 0) AS retry_count FROM marketplace_submissions WHERE task_id = $1 AND worker_id = $2 LIMIT 1`,
        [parsedTaskId, userId]
      );

      let isRetry = false;
      let existingId: number | null = null;
      let prevRetryCount = 0;
      if (existingRes.rows[0]) {
        const prev = existingRes.rows[0];
        prevRetryCount = Number(prev.retry_count ?? 0);
        if (prev.status === "approved") {
          res.status(409).json({ error: "You have already completed and been paid for this task" });
          return;
        }
        if (prev.status === "pending" || prev.status === "submitted") {
          res.status(409).json({ error: "Your submission is already pending review" });
          return;
        }
        if (prev.status === "rejected" && prevRetryCount >= 2) {
          res.status(409).json({ error: "You have already used your 2 retries for this task" });
          return;
        }
        isRetry = true;
        existingId = prev.id;
      }

      const approvalType = mpTask.approval_type === "manual" ? "manual" : "auto";
      const reward = Number(mpTask.pay_per_task);
      const finalProofText = proofText.trim() || `Submitted by ${submittedUsername.trim()}`;

      if (approvalType === "auto") {
        // Immediately set status as 'submitted' before AI starts scanning
        let subId = existingId;
        if (isRetry && existingId) {
          await pool.query(
            `UPDATE marketplace_submissions
             SET proof_text = $1, proof_url = $2, screenshot_url = $2, submitted_username = $3,
                 status = 'submitted', ai_verified = false, ai_reason = 'Submitted — AI scan running in background'
             WHERE id = $4`,
            [finalProofText, screenshotUrl.trim(), submittedUsername.trim(), existingId]
          );
        } else {
          const initSub = await pool.query(
            `INSERT INTO marketplace_submissions
             (task_id, worker_id, proof_text, proof_url, screenshot_url, submitted_username, status, amount, ai_verified, ai_reason, retry_count)
             VALUES ($1, $2, $3, $4, $4, $5, 'submitted', $6, false, 'Submitted — AI scan running in background', 0)
             RETURNING id`,
            [parsedTaskId, userId, finalProofText, screenshotUrl.trim(), submittedUsername.trim(), reward]
          );
          subId = initSub.rows[0]?.id;
        }

        // Respond immediately with 'submitted' status
        res.json({
          success: true,
          status: "submitted",
          verified: null,
          message: "Proof submitted successfully! AI verification is scanning your screenshot in the background.",
        });

        // Run AI scan in background
        setImmediate(async () => {
          try {
            const aiCheck = await verifyTaskScreenshotWithExistingAI(
              mpTask.title,
              mpTask.description,
              screenshotUrl.trim(),
              subId ?? undefined,
              submittedUsername.trim(),
              finalProofText
            );
            const client = await pool.connect();
            try {
              await client.query("BEGIN");
              if (aiCheck.verified) {
                if (isRetry && existingId) {
                  await client.query(
                    `UPDATE marketplace_submissions
                     SET proof_text = $1, proof_url = $2, screenshot_url = $2, submitted_username = $3,
                         status = 'approved', ai_verified = true, ai_reason = $4, retry_count = 1, reviewed_at = now()
                     WHERE id = $5`,
                    [finalProofText, screenshotUrl.trim(), submittedUsername.trim(), aiCheck.reason, existingId]
                  );
                } else {
                  await client.query(
                    `UPDATE marketplace_submissions
                     SET status = 'approved', ai_verified = true, ai_reason = $1, screenshot_hash = $2, reviewed_at = now()
                     WHERE id = $3`,
                    [aiCheck.reason, aiCheck.imageHash ?? null, subId]
                  );
                }
                await client.query(
                  `UPDATE marketplace_tasks
                   SET locked_budget = GREATEST(0, COALESCE(locked_budget, total_cost) - $1),
                       workers_completed = workers_completed + 1,
                       status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
                   WHERE id = $2`,
                  [reward, parsedTaskId]
                );
                await client.query(
                  `UPDATE custom_tasks
                   SET locked_budget = GREATEST(0, COALESCE(locked_budget, total_cost) - $1),
                       workers_completed = workers_completed + 1,
                       status = CASE WHEN workers_completed + 1 >= workers_needed THEN 'completed' ELSE status END
                   WHERE id = $2`,
                  [reward, parsedTaskId]
                );
                await client.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [reward, userId]);
                await client.query(
                  `INSERT INTO transactions (user_id, type, amount, status, notes) VALUES ($1, 'task_earning', $2, 'completed', $3)`,
                  [userId, reward, `AI Auto-Approved Task: ${mpTask.title}`]
                );
                await client.query(
                  `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'reward')`,
                  [userId, `You earned $${reward.toFixed(2)}!`, `AI verified your screenshot for "${mpTask.title}" and credited +$${reward.toFixed(2)} to your balance.`]
                );
                await client.query("COMMIT");
              } else {
                const newRetryCount = isRetry ? (prevRetryCount + 1) : 0;
                const retriesRemaining = Math.max(0, 2 - newRetryCount);
                if (isRetry && existingId) {
                  await client.query(
                    `UPDATE marketplace_submissions
                     SET proof_text = $1, proof_url = $2, screenshot_url = $2, submitted_username = $3,
                         status = 'rejected', ai_verified = false, ai_reason = $4, retry_count = $5, reviewed_at = now()
                     WHERE id = $6`,
                    [finalProofText, screenshotUrl.trim(), submittedUsername.trim(), aiCheck.reason, newRetryCount, existingId]
                  );
                } else {
                  await client.query(
                    `UPDATE marketplace_submissions
                     SET status = 'rejected', ai_verified = false, ai_reason = $1, retry_count = 0, reviewed_at = now()
                     WHERE id = $2`,
                    [aiCheck.reason, subId]
                  );
                }
                await client.query(
                  `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
                  [
                    userId,
                    `Task Proof Verification Update`,
                    `AI rejected screenshot for "${mpTask.title}": ${aiCheck.reason}. ${
                      retriesRemaining > 0
                        ? `You have ${retriesRemaining} retry attempt${retriesRemaining === 1 ? "" : "s"} remaining.`
                        : "You have used all 2 retries for this task."
                    }`
                  ]
                );
                await client.query("COMMIT");
              }
            } catch (bgErr) {
              await client.query("ROLLBACK");
              console.error("[Background Task AI Verification Error]:", bgErr);
            } finally {
              client.release();
            }
          } catch (err) {
            console.error("[Background Task Error]:", err);
          }
        });
        return;
      } else {
        // Manual Approve task -> status = pending, poster must click Approve/Reject in /my-tasks
        if (isRetry && existingId) {
          const nextRetryCount = prevRetryCount + 1;
          await pool.query(
            `UPDATE marketplace_submissions
             SET proof_text = $1, proof_url = $2, screenshot_url = $2, submitted_username = $3,
                 status = 'pending', retry_count = $4, reviewed_at = NULL
             WHERE id = $5`,
            [finalProofText, screenshotUrl.trim(), submittedUsername.trim(), nextRetryCount, existingId]
          );
        } else {
          await pool.query(
            `INSERT INTO marketplace_submissions
             (task_id, worker_id, proof_text, proof_url, screenshot_url, submitted_username, status, amount, retry_count)
             VALUES ($1, $2, $3, $4, $4, $5, 'pending', $6, 0)`,
            [parsedTaskId, userId, finalProofText, screenshotUrl.trim(), submittedUsername.trim(), reward]
          );
        }
        res.json({
          success: true,
          verified: false,
          autoApproved: false,
          status: "pending",
          message: "Proof submitted! Waiting for task poster to review and click Approve/Reject in /my-tasks.",
        });
        return;
      }
    }
  }

  // Standard partner tasks fallback
  let reward = 0.70;
  const standardTask = TASK_WEBSITES.find(t => (parsedTaskId && t.id === parsedTaskId) || t.name === cleanName);
  if (standardTask) {
    reward = standardTask.earn;
  }

  const isTelegramTask = cleanName.toLowerCase().includes("telegram") ||
    cleanUrl.toLowerCase().includes("t.me") ||
    (req.body.taskType && String(req.body.taskType).toLowerCase().includes("telegram"));

  let isAutoApproved = false;
  let telegramStatus = "no";
  if (isTelegramTask) {
    const check = await checkTelegramChannelMember(cleanUrl, submittedUsername.trim());
    if (check.joined) {
      isAutoApproved = true;
      telegramStatus = "verified";
    } else {
      telegramStatus = check.status;
    }
  }

  const initialStatus = isAutoApproved ? "approved" : "pending";

  const inserted = await db.insert(taskSubmissionsTable).values({
    taskId: parsedTaskId,
    userId,
    websiteName: cleanName,
    websiteUrl: cleanUrl,
    screenshotUrl: screenshotUrl.trim(),
    submittedUsername: submittedUsername.trim(),
    proofText: proofText.trim() || `Submitted by ${submittedUsername.trim()}`,
    status: initialStatus,
    earnedAmount: String(reward),
    telegramVerified: telegramStatus,
  }).returning();

  if (isAutoApproved) {
    await db.update(usersTable)
      .set({ balance: sql`${usersTable.balance} + ${reward}` })
      .where(eq(usersTable.id, userId));

    res.json({
      success: true,
      autoApproved: true,
      verified: true,
      message: `Telegram membership verified automatically! $${reward.toFixed(2)} credited to your balance.`,
      submission: inserted[0],
    });
    return;
  }

  res.json({
    success: true,
    autoApproved: false,
    status: "submitted",
    message: "Proof submitted successfully! TaskNest AI is verifying your screenshot in the background.",
    submission: inserted[0],
  });

  // Run TaskNest AI Screenshot Verification in background for standard tasks too
  const subRow = inserted[0];
  if (subRow?.id) {
    setImmediate(async () => {
      try {
        const aiCheck = await verifyTaskScreenshotWithExistingAI(
          cleanName,
          cleanUrl || cleanName,
          screenshotUrl.trim(),
          subRow.id,
          submittedUsername.trim(),
          proofText.trim()
        );
        if (aiCheck.verified) {
          await pool.query(
            `UPDATE task_submissions SET status = 'approved', screenshot_hash = $1 WHERE id = $2`,
            [aiCheck.imageHash ?? null, subRow.id]
          ).catch(() => {
            return pool.query(`UPDATE task_submissions SET status = 'approved' WHERE id = $1`, [subRow.id]);
          });
          await pool.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [reward, userId]);
          await pool.query(
            `INSERT INTO transactions (user_id, type, amount, status, notes) VALUES ($1, 'task_earning', $2, 'completed', $3)`,
            [userId, reward, `AI Verified Task: ${cleanName}`]
          ).catch(() => {});
          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'reward')`,
            [userId, `You earned $${reward.toFixed(2)}!`, `${aiCheck.reason} (+$${reward.toFixed(2)} credited to your balance)`]
          ).catch(() => {});
        } else {
          await pool.query(
            `UPDATE task_submissions SET status = 'rejected' WHERE id = $1`,
            [subRow.id]
          ).catch(() => {});
          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
            [userId, `Task Proof Update: ${cleanName}`, aiCheck.reason]
          ).catch(() => {});
        }
      } catch (err) {
        console.error("[Standard Task AI Verify Error]:", err);
      }
    });
  }
});

// GET /admin/tasks — admin views all task submissions
router.get("/admin/tasks", requireAdmin, async (req, res) => {
  const subs = await db.select().from(taskSubmissionsTable)
    .orderBy(sql`${taskSubmissionsTable.createdAt} DESC`);

  const userIds = [...new Set(subs.map(s => s.userId))];
  let usersMap: Record<number, any> = {};
  if (userIds.length > 0) {
    const usersData = await db.select({
      id: usersTable.id,
      email: usersTable.email,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      balance: usersTable.balance,
      telegramHandle: usersTable.telegramHandle,
    }).from(usersTable).where(inArray(usersTable.id, userIds));
    for (const u of usersData) usersMap[u.id] = u;
  }

  res.json(subs.map(s => ({
    id: s.id,
    taskId: s.taskId,
    userId: s.userId,
    websiteName: s.websiteName,
    websiteUrl: s.websiteUrl,
    screenshotUrl: s.screenshotUrl,
    submittedUsername: s.submittedUsername,
    proofText: s.proofText,
    status: s.status,
    earnedAmount: parseFloat(s.earnedAmount ?? "0.70"),
    telegramVerified: s.telegramVerified,
    createdAt: s.createdAt,
    user: usersMap[s.userId] ?? null,
  })));
});

// POST /admin/tasks/:id/approve — admin approves task submission and adds reward to user balance
router.post("/admin/tasks/:id/approve", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const subs = await db.select().from(taskSubmissionsTable)
    .where(eq(taskSubmissionsTable.id, id)).limit(1);

  if (subs.length === 0) {
    res.status(404).json({ error: "Task submission not found" });
    return;
  }
  if (subs[0].status === "approved") {
    res.status(400).json({ error: "Submission already approved" });
    return;
  }

  const earned = parseFloat(subs[0].earnedAmount ?? "0.70");
  await db.update(taskSubmissionsTable).set({ status: "approved" }).where(eq(taskSubmissionsTable.id, id));
  await db.update(usersTable)
    .set({ balance: sql`${usersTable.balance} + ${earned}` })
    .where(eq(usersTable.id, subs[0].userId));

  res.json({ success: true, message: `Submission approved. $${earned.toFixed(2)} added to user balance.` });
});

// POST /admin/tasks/:id/decline / reject
router.post("/admin/tasks/:id/decline", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const subs = await db.select().from(taskSubmissionsTable)
    .where(eq(taskSubmissionsTable.id, id)).limit(1);

  if (subs.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  await db.update(taskSubmissionsTable).set({ status: "rejected" }).where(eq(taskSubmissionsTable.id, id));
  res.json({ success: true, message: "Task submission rejected." });
});

router.post("/admin/tasks/:id/reject", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const subs = await db.select().from(taskSubmissionsTable)
    .where(eq(taskSubmissionsTable.id, id)).limit(1);

  if (subs.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  await db.update(taskSubmissionsTable).set({ status: "rejected" }).where(eq(taskSubmissionsTable.id, id));
  res.json({ success: true, message: "Task submission rejected." });
});

// POST /admin/tasks/:id/check-telegram — run live Telegram Bot check
router.post("/admin/tasks/:id/check-telegram", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const subs = await db.select().from(taskSubmissionsTable)
    .where(eq(taskSubmissionsTable.id, id)).limit(1);

  if (subs.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const sub = subs[0];
  const target = sub.websiteUrl;
  const username = sub.submittedUsername || "";

  const check = await checkTelegramChannelMember(target, username);
  if (check.joined) {
    await db.update(taskSubmissionsTable).set({ telegramVerified: "verified" }).where(eq(taskSubmissionsTable.id, id));
  }

  res.json(check);
});

export default router;
