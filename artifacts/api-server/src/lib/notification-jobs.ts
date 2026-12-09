import crypto from "crypto";
import { pool } from "@workspace/db";
import {
  sendDailyWorldNewsEmail,
  sendNewSurveyBroadcastEmail,
  sendTasksAndJobsDigestEmail,
} from "./email";
import { sendWebPushToAll } from "./web-push";

export interface WorldNewsArticle {
  title: string;
  link: string;
  source: string;
  summary: string;
  publishedAt: string;
}

export interface LiveSurveyHighlight {
  id: string;
  title: string;
  category: string;
  reward: string;
  time: string;
  provider: string;
}

const WORLD_NEWS_FEEDS = [
  { name: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { name: "NPR World", url: "https://feeds.npr.org/1004/rss.xml" },
  { name: "DW World", url: "https://rss.dw.com/xml/rss-en-world" },
  {
    name: "Google World News",
    url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en",
  },
];

let cachedNewsPreview: { articles: WorldNewsArticle[]; expiresAt: number } | null = null;
let cachedPublicIp: { ip: string; expiresAt: number } | null = null;

function decodeXmlEntities(input: string): string {
  return String(input || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    });
}

function stripHtmlTags(input: string): string {
  return decodeXmlEntities(input)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function sanitizeNewsUrl(raw: string): string | null {
  const clean = decodeXmlEntities(raw).trim();
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return null;
}

function parseRssXml(xml: string, sourceName: string): WorldNewsArticle[] {
  const items: WorldNewsArticle[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];

  for (const block of itemMatches.slice(0, 12)) {
    const rawTitle = extractXmlTag(block, "title");
    const title = stripHtmlTags(rawTitle);
    if (!title || title.length < 12) continue;

    let rawLink = extractXmlTag(block, "link");
    if (!rawLink) {
      const atomLink = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      rawLink = atomLink ? atomLink[1] : "";
    }
    const link = sanitizeNewsUrl(rawLink);
    if (!link) continue;

    const rawDesc =
      extractXmlTag(block, "description") ||
      extractXmlTag(block, "summary") ||
      extractXmlTag(block, "content");
    let summary = stripHtmlTags(rawDesc);
    if (summary.length > 180) {
      summary = summary.slice(0, 177).trimEnd() + "...";
    }
    if (summary.toLowerCase() === title.toLowerCase()) {
      summary = "";
    }

    const rawDate =
      extractXmlTag(block, "pubDate") ||
      extractXmlTag(block, "published") ||
      extractXmlTag(block, "updated");

    items.push({
      title,
      link,
      source: sourceName,
      summary,
      publishedAt: rawDate ? stripHtmlTags(rawDate) : new Date().toUTCString(),
    });
  }

  return items;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function fetchRandomWorldNews(limit = 6, useCache = false): Promise<WorldNewsArticle[]> {
  if (useCache && cachedNewsPreview && cachedNewsPreview.expiresAt > Date.now()) {
    return cachedNewsPreview.articles.slice(0, limit);
  }

  const results = await Promise.allSettled(
    WORLD_NEWS_FEEDS.map(async (feed) => {
      const res = await fetch(feed.url, {
        headers: {
          "User-Agent": "TaskNestWorldNewsBot/1.0 (+https://tasknest.name.ng)",
          Accept: "application/rss+xml, application/xml, text/xml",
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) return [] as WorldNewsArticle[];
      const xml = await res.text();
      return parseRssXml(xml, feed.name);
    })
  );

  const buckets: WorldNewsArticle[][] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && r.value.length > 0) {
      buckets.push(shuffleArray(r.value));
    }
  }

  const picked: WorldNewsArticle[] = [];
  const seenTitles = new Set<string>();

  // Round-robin across shuffled buckets so headlines span multiple global sources
  let round = 0;
  while (picked.length < limit && round < 12) {
    for (const bucket of shuffleArray(buckets)) {
      const candidate = bucket[round];
      if (!candidate) continue;
      const key = candidate.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 48);
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      picked.push(candidate);
      if (picked.length >= limit) break;
    }
    round += 1;
  }

  if (picked.length > 0) {
    cachedNewsPreview = {
      articles: picked,
      expiresAt: Date.now() + 20 * 60 * 1000,
    };
  }

  return picked;
}

async function getServerPublicIp(): Promise<string> {
  if (cachedPublicIp && cachedPublicIp.expiresAt > Date.now()) {
    return cachedPublicIp.ip;
  }
  try {
    const resp = await fetch("https://api.ipify.org?format=json", {
      signal: AbortSignal.timeout(3000),
    });
    const data: any = await resp.json().catch(() => null);
    if (data?.ip) {
      cachedPublicIp = { ip: String(data.ip), expiresAt: Date.now() + 15 * 60 * 1000 };
      return cachedPublicIp.ip;
    }
  } catch {}
  return "8.8.8.8";
}

export async function fetchLiveSurveyHighlights(): Promise<LiveSurveyHighlight[]> {
  const highlights: LiveSurveyHighlight[] = [];
  try {
    const cpxAppId = process.env.CPX_APP_ID || "36554";
    const cpxSecret = process.env.CPX_SECRET || "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
    const userId = "1";
    const cpxHash =
      process.env.CPX_HASH ||
      crypto.createHash("md5").update(`${userId}-${cpxSecret}`).digest("hex");
    const ip = await getServerPublicIp();
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36";

    const liveUrl = `https://live-api.cpx-research.com/api/get-surveys.php?app_id=${encodeURIComponent(
      cpxAppId
    )}&ext_user_id=${encodeURIComponent(userId)}&output_method=api&ip_user=${encodeURIComponent(
      ip
    )}&user_agent=${encodeURIComponent(ua)}&secure_hash=${encodeURIComponent(cpxHash)}`;

    const res = await fetch(liveUrl, {
      headers: { "User-Agent": ua, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    const cpx: any = await res.json().catch(() => null);
    const list =
      cpx?.status === "error" || cpx?.error
        ? []
        : cpx?.surveys || cpx?.data || (Array.isArray(cpx) ? cpx : []);

    if (Array.isArray(list)) {
      for (const [idx, s] of list.slice(0, 4).entries()) {
        const rawP = parseFloat(String(s.payout_publisher_usd || s.payout || s.cpi || "0"));
        if (!rawP || rawP <= 0) continue;
        const pubUsd = parseFloat(String(s.payout_publisher_usd || "0"));
        const payoutUsd = pubUsd > 0 ? pubUsd : rawP > 10 ? rawP / 700 : rawP;
        const loi = Math.max(1, Math.round(Number(s.loi || s.durationMinutes || s.time || 10)));
        const category = s.category && s.category !== "General" ? String(s.category) : "Consumer Research";
        const sId = String(s.id || s.survey_id || idx + 1);
        highlights.push({
          id: `cpx-${sId}`,
          title: s.title || `${category} Survey #${sId.slice(-4) || idx + 1}`,
          category,
          reward: `$${payoutUsd.toFixed(2)}`,
          time: `${loi} mins`,
          provider: "CPX Research",
        });
      }
    }
  } catch (err: any) {
    console.warn("[NotificationJobs] CPX live survey check skipped:", err?.message);
  }

  // Always include active Prime Surveys partner offerwall
  highlights.push({
    id: "prime-offerwall",
    title: "Prime Surveys Daily Research Offerwall",
    category: "Partner Surveys",
    reward: "Up to $2.50",
    time: "5–15 mins",
    provider: "Prime Surveys",
  });

  return highlights;
}

async function acquireNotificationLock(
  notificationKey: string,
  category: string,
  title: string,
  metadata: Record<string, any> = {}
): Promise<number | null> {
  const res = await pool.query(
    `INSERT INTO email_notification_logs (notification_key, category, title, recipient_count, metadata)
     VALUES ($1, $2, $3, 0, $4)
     ON CONFLICT (notification_key) DO NOTHING
     RETURNING id`,
    [notificationKey, category, title, JSON.stringify(metadata)]
  );
  return res.rows[0]?.id ? Number(res.rows[0].id) : null;
}

async function finalizeNotificationLog(logId: number, recipientCount: number, metadata?: Record<string, any>) {
  await pool.query(
    `UPDATE email_notification_logs
     SET recipient_count = $1, metadata = COALESCE($2::jsonb, metadata)
     WHERE id = $3`,
    [recipientCount, metadata ? JSON.stringify(metadata) : null, logId]
  );
}

export async function runNewSurveyNotificationJob(options?: {
  force?: boolean;
  initiatedBy?: string;
}): Promise<{ skipped?: boolean; reason?: string; sentCount: number; surveysCount: number }> {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const windowHalf = now.getUTCHours() < 12 ? "am" : "pm";
  const key = options?.force
    ? `surveys:manual:${Date.now()}`
    : `surveys:${dateStr}:${windowHalf}`;

  const surveys = await fetchLiveSurveyHighlights();
  if (surveys.length === 0) {
    return { skipped: true, reason: "No surveys returned", sentCount: 0, surveysCount: 0 };
  }

  const lockId = await acquireNotificationLock(
    key,
    "surveys",
    `New Surveys Alert (${surveys.length} active)`,
    { initiatedBy: options?.initiatedBy || "scheduler", surveyIds: surveys.map((s) => s.id) }
  );
  if (!lockId) {
    return { skipped: true, reason: "Already dispatched for this window", sentCount: 0, surveysCount: surveys.length };
  }

  const usersRes = await pool.query(
    `SELECT u.email, u.first_name
     FROM users u
     LEFT JOIN email_preferences ep ON ep.user_id = u.id
     WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL
       AND COALESCE(ep.new_survey_alert, true) = true
     LIMIT 1000`
  );
  const recipients = usersRes.rows.map((r: any) => ({ email: r.email, firstName: r.first_name }));
  const { sentCount } = await sendNewSurveyBroadcastEmail(recipients, surveys);
  sendWebPushToAll({
    title: `New Paid Surveys Ready (${surveys[0]?.reward || "Instant Rewards"})`,
    body: `${surveys.length} survey opportunities from active partners are ready to complete now on TaskNest.`,
    url: "/surveys",
    category: "surveys",
    tag: `surveys-${dateStr}-${windowHalf}`,
  }).catch(() => {});
  await finalizeNotificationLog(lockId, sentCount, {
    initiatedBy: options?.initiatedBy || "scheduler",
    surveysCount: surveys.length,
  });

  return { sentCount, surveysCount: surveys.length };
}

export async function runTasksAndJobsDigestJob(options?: {
  initiatedBy?: string;
}): Promise<{ sentCount: number; itemsCount: number }> {
  const tasksRes = await pool.query(
    `SELECT id, title, task_type, COALESCE(item_type, 'task') AS item_type, pay_per_task, description
     FROM marketplace_tasks
     WHERE status = 'approved' AND COALESCE(workers_completed, 0) < COALESCE(total_workers_needed, 1)
     ORDER BY created_at DESC
     LIMIT 6`
  );

  const items = tasksRes.rows.map((r: any) => ({
    id: Number(r.id),
    title: String(r.title || "Paid Task"),
    taskType: String(r.task_type || "Engagement"),
    itemType: (r.item_type === "microjob" ? "microjob" : "task") as "task" | "microjob",
    payPerTask: Number(r.pay_per_task || 0.5),
    description: String(r.description || "Complete this verified TaskNest assignment and upload proof to earn."),
  }));

  if (items.length === 0) {
    return { sentCount: 0, itemsCount: 0 };
  }

  const key = `tasks_jobs:manual:${Date.now()}`;
  const lockId = await acquireNotificationLock(
    key,
    "tasks_jobs",
    `Tasks & Microjobs Alert (${items.length} open)`,
    { initiatedBy: options?.initiatedBy || "admin" }
  );

  const usersRes = await pool.query(
    `SELECT u.email, u.first_name
     FROM users u
     LEFT JOIN email_preferences ep ON ep.user_id = u.id
     WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL
       AND COALESCE(ep.new_task_alert, true) = true
     LIMIT 1000`
  );
  const recipients = usersRes.rows.map((r: any) => ({ email: r.email, firstName: r.first_name }));
  const { sentCount } = await sendTasksAndJobsDigestEmail(recipients, items);
  sendWebPushToAll({
    title: `${items.length} Paid Tasks & Microjobs Open Now`,
    body: `Top reward: +$${Math.max(...items.map((i) => i.payPerTask)).toFixed(2)}. Claim your spot before slots fill up!`,
    url: "/tasks",
    category: "tasks",
    tag: `tasks-digest-${Date.now()}`,
  }).catch(() => {});

  if (lockId) {
    await finalizeNotificationLog(lockId, sentCount, {
      initiatedBy: options?.initiatedBy || "admin",
      itemsCount: items.length,
    });
  }

  return { sentCount, itemsCount: items.length };
}

export async function runDailyWorldNewsJob(options?: {
  force?: boolean;
  initiatedBy?: string;
}): Promise<{ skipped?: boolean; reason?: string; sentCount: number; articlesCount: number }> {
  const now = new Date();
  if (!options?.force && now.getUTCHours() < 7) {
    return { skipped: true, reason: "Waiting until 07:00 UTC daily schedule", sentCount: 0, articlesCount: 0 };
  }

  const dateStr = now.toISOString().slice(0, 10);
  const key = options?.force
    ? `world_news:manual:${Date.now()}`
    : `world_news:${dateStr}`;

  const articles = await fetchRandomWorldNews(6, false);
  if (articles.length === 0) {
    return { skipped: true, reason: "No world news articles fetched", sentCount: 0, articlesCount: 0 };
  }

  const lockId = await acquireNotificationLock(
    key,
    "world_news",
    `Daily World News (${dateStr})`,
    { initiatedBy: options?.initiatedBy || "scheduler", headlines: articles.map((a) => a.title) }
  );
  if (!lockId) {
    return { skipped: true, reason: "Already dispatched today", sentCount: 0, articlesCount: articles.length };
  }

  const [countsRes, usersRes] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE COALESCE(item_type, 'task') = 'task')::int AS open_tasks,
         COUNT(*) FILTER (WHERE item_type = 'microjob')::int AS open_microjobs
       FROM marketplace_tasks
       WHERE status = 'approved' AND COALESCE(workers_completed, 0) < COALESCE(total_workers_needed, 1)`
    ),
    pool.query(
      `SELECT u.email, u.first_name
       FROM users u
       LEFT JOIN email_preferences ep ON ep.user_id = u.id
       WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL
         AND COALESCE(ep.daily_world_news, true) = true
       LIMIT 1000`
    ),
  ]);

  const counts = countsRes.rows[0] || { open_tasks: 0, open_microjobs: 0 };
  const recipients = usersRes.rows.map((r: any) => ({ email: r.email, firstName: r.first_name }));

  const { sentCount } = await sendDailyWorldNewsEmail(recipients, articles, {
    openTasksCount: Number(counts.open_tasks || 0),
    openMicrojobsCount: Number(counts.open_microjobs || 0),
  });

  sendWebPushToAll({
    title: `Daily World News: ${articles[0]?.source || "Global Briefing"}`,
    body: articles[0]?.title || "Your daily random worldwide news briefing and earning highlights are ready.",
    url: "/dashboard",
    category: "news",
    tag: `world-news-${dateStr}`,
  }).catch(() => {});

  await finalizeNotificationLog(lockId, sentCount, {
    initiatedBy: options?.initiatedBy || "scheduler",
    articlesCount: articles.length,
    headlines: articles.map((a) => ({ title: a.title, source: a.source })),
  });

  return { sentCount, articlesCount: articles.length };
}

export async function getNotificationJobsStatus() {
  const [countsRes, logsRes, previewNews] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL)::int AS verified_users,
         COUNT(*) FILTER (WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL AND COALESCE(ep.new_survey_alert, true) = true)::int AS survey_subscribers,
         COUNT(*) FILTER (WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL AND COALESCE(ep.new_task_alert, true) = true)::int AS task_subscribers,
         COUNT(*) FILTER (WHERE u.is_verified = true AND u.is_banned = false AND u.email IS NOT NULL AND COALESCE(ep.daily_world_news, true) = true)::int AS news_subscribers
       FROM users u
       LEFT JOIN email_preferences ep ON ep.user_id = u.id`
    ),
    pool.query(
      `SELECT id, notification_key, category, title, recipient_count, metadata, created_at
       FROM email_notification_logs
       ORDER BY created_at DESC
       LIMIT 15`
    ),
    fetchRandomWorldNews(5, true).catch(() => [] as WorldNewsArticle[]),
  ]);

  const counts = countsRes.rows[0] || {
    verified_users: 0,
    survey_subscribers: 0,
    task_subscribers: 0,
    news_subscribers: 0,
  };

  return {
    subscribers: {
      totalVerified: Number(counts.verified_users || 0),
      surveys: Number(counts.survey_subscribers || 0),
      tasksAndJobs: Number(counts.task_subscribers || 0),
      worldNews: Number(counts.news_subscribers || 0),
    },
    recentLogs: logsRes.rows.map((r: any) => ({
      id: r.id,
      key: r.notification_key,
      category: r.category,
      title: r.title,
      recipientCount: Number(r.recipient_count || 0),
      createdAt: r.created_at,
    })),
    previewWorldNews: previewNews,
  };
}
