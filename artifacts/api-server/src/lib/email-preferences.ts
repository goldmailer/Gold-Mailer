import crypto from "crypto";
import { pool } from "@workspace/db";

export interface EmailPreferences {
  dailyUpdate: boolean;
  newTaskAlert: boolean;
  newSurveyAlert: boolean;
  dailyWorldNews: boolean;
}

export type UnsubscribeCategory = "all" | "surveys" | "tasks" | "news";

function getUnsubscribeSecret(): string {
  return (
    process.env.EMAIL_UNSUBSCRIBE_SECRET ||
    process.env.SESSION_SECRET ||
    "tasknest-dev-unsubscribe-secret-key"
  ).trim();
}

export function normalizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

export function signUnsubscribeToken(email: string): string {
  const clean = normalizeEmail(email);
  return crypto
    .createHmac("sha256", getUnsubscribeSecret())
    .update(clean)
    .digest("hex");
}

export function verifyUnsubscribeToken(email: string, signature: string): boolean {
  const clean = normalizeEmail(email);
  const cleanSig = String(signature || "").trim().toLowerCase();
  if (!clean || !cleanSig || !/^[a-f0-9]{64}$/.test(cleanSig)) {
    return false;
  }
  const expected = signUnsubscribeToken(clean);
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(cleanSig, "hex")
    );
  } catch {
    return false;
  }
}

export function buildUnsubscribeUrl(
  email: string,
  category?: UnsubscribeCategory
): string {
  const clean = normalizeEmail(email);
  if (!clean) return "https://tasknest.name.ng/unsubscribe";
  const sig = signUnsubscribeToken(clean);
  const catParam = category && category !== "all" ? `&cat=${encodeURIComponent(category)}` : "";
  return `https://tasknest.name.ng/unsubscribe?e=${encodeURIComponent(clean)}&sig=${sig}${catParam}`;
}

export async function getUserEmailPreferences(userId: number): Promise<EmailPreferences> {
  const result = await pool.query(
    `SELECT daily_update, new_task_alert, COALESCE(new_survey_alert, true) AS new_survey_alert, COALESCE(daily_world_news, true) AS daily_world_news
     FROM email_preferences WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  const row = result.rows[0];
  return {
    dailyUpdate: row ? row.daily_update !== false : true,
    newTaskAlert: row ? row.new_task_alert !== false : true,
    newSurveyAlert: row ? row.new_survey_alert !== false : true,
    dailyWorldNews: row ? row.daily_world_news !== false : true,
  };
}

export async function updateUserEmailPreferences(
  userId: number,
  input: Partial<EmailPreferences>
): Promise<EmailPreferences> {
  const current = await getUserEmailPreferences(userId);
  const next: EmailPreferences = {
    dailyUpdate:
      input.dailyUpdate !== undefined ? Boolean(input.dailyUpdate) : current.dailyUpdate,
    newTaskAlert:
      input.newTaskAlert !== undefined ? Boolean(input.newTaskAlert) : current.newTaskAlert,
    newSurveyAlert:
      input.newSurveyAlert !== undefined ? Boolean(input.newSurveyAlert) : current.newSurveyAlert,
    dailyWorldNews:
      input.dailyWorldNews !== undefined ? Boolean(input.dailyWorldNews) : current.dailyWorldNews,
  };

  await pool.query(
    `INSERT INTO email_preferences (user_id, daily_update, new_task_alert, new_survey_alert, daily_world_news, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (user_id) DO UPDATE SET
       daily_update = EXCLUDED.daily_update,
       new_task_alert = EXCLUDED.new_task_alert,
       new_survey_alert = EXCLUDED.new_survey_alert,
       daily_world_news = EXCLUDED.daily_world_news,
       updated_at = now()`,
    [userId, next.dailyUpdate, next.newTaskAlert, next.newSurveyAlert, next.dailyWorldNews]
  );

  return next;
}

export async function applyEmailUnsubscribe(
  email: string,
  category: UnsubscribeCategory = "all"
): Promise<{ found: boolean; preferences?: EmailPreferences }> {
  const clean = normalizeEmail(email);
  if (!clean) return { found: false };
  const userRes = await pool.query(
    `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
    [clean]
  );
  const userId = userRes.rows[0]?.id;
  if (!userId) return { found: false };

  const patch: Partial<EmailPreferences> = {};
  if (category === "all") {
    patch.dailyUpdate = false;
    patch.newTaskAlert = false;
    patch.newSurveyAlert = false;
    patch.dailyWorldNews = false;
  } else if (category === "surveys") {
    patch.newSurveyAlert = false;
  } else if (category === "tasks") {
    patch.newTaskAlert = false;
  } else if (category === "news") {
    patch.dailyWorldNews = false;
    patch.dailyUpdate = false;
  }

  const preferences = await updateUserEmailPreferences(Number(userId), patch);
  return { found: true, preferences };
}
