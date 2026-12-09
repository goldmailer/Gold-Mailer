import { db, pool, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface KeepAlivePingResult {
  url: string;
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  checkedAt: string;
  error?: string;
}

export interface KeepAliveConfig {
  enabled: boolean;
  intervalMinutes: number;
  customUrls: string[];
  cronjobId?: number | null;
  cronjobEnabled?: boolean;
}

const SETTING_CONFIG_KEY = "keep_alive_config";
const SETTING_CRONJOB_KEY = "cronjob_api_key";

let timerHandle: ReturnType<typeof setInterval> | null = null;
let startedAtIso = new Date().toISOString();
let isRunning = false;
let isPingingNow = false;
let lastPingAt: string | null = null;
let lastDbPingAt: string | null = null;
let lastDbOk = true;
let lastDbLatencyMs: number | null = null;
let totalPings = 0;
let failedPings = 0;
let lastResults: KeepAlivePingResult[] = [];
let cachedConfig: KeepAliveConfig = {
  enabled: true,
  intervalMinutes: 4,
  customUrls: [],
  cronjobId: null,
  cronjobEnabled: false,
};

function isDisallowedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export function normalizePublicPingUrl(raw: unknown): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    if (isDisallowedHostname(parsed.hostname)) return "";
    if (!parsed.pathname || parsed.pathname === "/") {
      parsed.pathname = "/api/healthz";
    }
    return parsed.toString().slice(0, 300);
  } catch {
    return "";
  }
}

function maskKey(k: string): string {
  const s = String(k || "").trim();
  if (!s) return "";
  if (s.length <= 8) return "••••••••";
  return `${s.slice(0, 4)}${"•".repeat(Math.min(18, s.length - 4))}`;
}

async function readSetting(key: string): Promise<string> {
  try {
    const rows = await db.select().from(settingsTable).where(eq(settingsTable.key, key)).limit(1);
    return String(rows[0]?.value || "");
  } catch {
    return "";
  }
}

async function upsertSetting(key: string, value: string): Promise<void> {
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, key)).limit(1);
  if (existing[0]) {
    await db.update(settingsTable).set({ value }).where(eq(settingsTable.key, key));
  } else {
    await db.insert(settingsTable).values({ key, value });
  }
}

export async function loadKeepAliveConfig(): Promise<KeepAliveConfig> {
  try {
    const raw = await readSetting(SETTING_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      cachedConfig = {
        enabled: parsed?.enabled !== false,
        intervalMinutes: Math.max(1, Math.min(14, Number(parsed?.intervalMinutes || 4))),
        customUrls: Array.isArray(parsed?.customUrls)
          ? parsed.customUrls.map(normalizePublicPingUrl).filter(Boolean).slice(0, 8)
          : [],
        cronjobId: parsed?.cronjobId ? Number(parsed.cronjobId) : null,
        cronjobEnabled: Boolean(parsed?.cronjobEnabled),
      };
    }
  } catch {}
  return cachedConfig;
}

export function getResolvedTargetUrls(config: KeepAliveConfig = cachedConfig): string[] {
  const set = new Set<string>();
  const candidates = [
    process.env.KEEP_ALIVE_URL,
    process.env.RENDER_EXTERNAL_URL,
    process.env.APP_URL,
    "https://tasknest.name.ng",
    ...(config.customUrls || []),
  ];
  for (const candidate of candidates) {
    const normalized = normalizePublicPingUrl(candidate);
    if (normalized) set.add(normalized);
  }
  return Array.from(set);
}

export async function resolveCronJobApiKey(): Promise<{
  key: string;
  source: "env" | "database" | "none";
}> {
  const envKey = String(process.env.CRONJOB_API_KEY || "").trim();
  if (envKey) return { key: envKey, source: "env" };
  const dbKey = (await readSetting(SETTING_CRONJOB_KEY)).trim();
  if (dbKey) return { key: dbKey, source: "database" };
  return { key: "", source: "none" };
}

export async function runKeepAliveCycle(trigger: "scheduler" | "manual" = "scheduler"): Promise<{
  dbOk: boolean;
  dbLatencyMs: number;
  results: KeepAlivePingResult[];
}> {
  if (isPingingNow) {
    return {
      dbOk: lastDbOk,
      dbLatencyMs: lastDbLatencyMs ?? 0,
      results: lastResults,
    };
  }
  isPingingNow = true;

  try {
    const config = await loadKeepAliveConfig();
    // Always run DB heartbeat even if external HTTP ping is manually paused
    const dbStart = Date.now();
    let dbOk = false;
    try {
      await pool.query("SELECT 1");
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const dbLatencyMs = Date.now() - dbStart;
    lastDbOk = dbOk;
    lastDbLatencyMs = dbLatencyMs;
    lastDbPingAt = new Date().toISOString();

    const targets = getResolvedTargetUrls(config);
    const results: KeepAlivePingResult[] = [];

    if (config.enabled || trigger === "manual") {
      await Promise.all(
        targets.map(async (url) => {
          const started = Date.now();
          try {
            const resp = await fetch(url, {
              method: "GET",
              headers: {
                "User-Agent": "TaskNest-KeepAlive/1.0",
                Accept: "application/json, text/plain, */*",
              },
              signal: AbortSignal.timeout(10_000),
            });
            const latencyMs = Date.now() - started;
            results.push({
              url,
              ok: resp.ok,
              statusCode: resp.status,
              latencyMs,
              checkedAt: new Date().toISOString(),
              ...(resp.ok ? {} : { error: `HTTP ${resp.status}` }),
            });
          } catch (err: any) {
            const latencyMs = Date.now() - started;
            results.push({
              url,
              ok: false,
              statusCode: null,
              latencyMs,
              checkedAt: new Date().toISOString(),
              error: String(err?.message || "Connection failed").slice(0, 140),
            });
          }
        })
      );
    }

    lastPingAt = new Date().toISOString();
    totalPings += 1;
    if (results.some((r) => !r.ok)) failedPings += 1;
    if (results.length > 0) lastResults = results;

    return { dbOk, dbLatencyMs, results };
  } finally {
    isPingingNow = false;
  }
}

export async function rescheduleKeepAliveTimer(): Promise<void> {
  const config = await loadKeepAliveConfig();
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  const intervalMs = Math.max(1, Math.min(14, config.intervalMinutes || 4)) * 60 * 1000;
  timerHandle = setInterval(() => {
    runKeepAliveCycle("scheduler").catch((err) => {
      console.warn("[KeepAlive Notice]:", err?.message || err);
    });
  }, intervalMs);
  if (typeof timerHandle.unref === "function") {
    // Keep server process alive only via Express listen loop, cleanly unref timer on shutdown
    timerHandle.unref();
  }
}

export async function startKeepAliveService(): Promise<void> {
  if (isRunning) return;
  isRunning = true;
  startedAtIso = new Date().toISOString();
  await loadKeepAliveConfig();
  await rescheduleKeepAliveTimer();

  // Run first warm-up check shortly after boot
  setTimeout(() => {
    runKeepAliveCycle("scheduler").catch(() => {});
  }, 15_000);
}

export async function saveKeepAliveSettings(input: {
  enabled?: boolean;
  intervalMinutes?: number;
  customUrls?: string[];
  cronjobApiKey?: string;
}): Promise<Awaited<ReturnType<typeof getKeepAliveStatus>>> {
  const current = await loadKeepAliveConfig();
  const next: KeepAliveConfig = {
    ...current,
    enabled: typeof input.enabled === "boolean" ? input.enabled : current.enabled,
    intervalMinutes:
      input.intervalMinutes !== undefined
        ? Math.max(1, Math.min(14, Math.round(Number(input.intervalMinutes) || 4)))
        : current.intervalMinutes,
    customUrls: Array.isArray(input.customUrls)
      ? input.customUrls.map(normalizePublicPingUrl).filter(Boolean).slice(0, 8)
      : current.customUrls,
  };

  await upsertSetting(SETTING_CONFIG_KEY, JSON.stringify(next));
  cachedConfig = next;

  if (typeof input.cronjobApiKey === "string") {
    const trimmed = input.cronjobApiKey.trim();
    if (trimmed && !trimmed.includes("•")) {
      await upsertSetting(SETTING_CRONJOB_KEY, trimmed);
    }
  }

  await rescheduleKeepAliveTimer();
  return getKeepAliveStatus();
}

export async function createOrUpdateCronJobMonitor(targetUrl?: string): Promise<{
  jobId: number;
  url: string;
}> {
  const { key } = await resolveCronJobApiKey();
  if (!key) {
    throw new Error("Enter your free cron-job.org API key first (from console.cron-job.org -> Settings -> API).");
  }

  const pingUrl = normalizePublicPingUrl(
    targetUrl || process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || "https://tasknest.name.ng/api/healthz"
  );
  if (!pingUrl) {
    throw new Error("A valid public https:// URL is required for external 24/7 monitoring.");
  }

  const current = await loadKeepAliveConfig();
  const jobPayload = {
    job: {
      url: pingUrl,
      title: "TaskNest 24/7 Always-On Keep-Alive",
      enabled: true,
      saveResponses: false,
      requestMethod: 0,
      schedule: {
        timezone: "UTC",
        expiresAt: 0,
        hours: [-1],
        mdays: [-1],
        minutes: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55],
        months: [-1],
        wdays: [-1],
      },
    },
  };

  const method = current.cronjobId ? "PATCH" : "PUT";
  const endpoint = current.cronjobId
    ? `https://api.cron-job.org/jobs/${encodeURIComponent(String(current.cronjobId))}`
    : "https://api.cron-job.org/jobs";

  const resp = await fetch(endpoint, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(jobPayload),
    signal: AbortSignal.timeout(15_000),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => "");
    throw new Error(`cron-job.org API error (${resp.status}): ${txt || resp.statusText}`);
  }

  const data: any = await resp.json().catch(() => ({}));
  const jobId = Number(data?.jobId || current.cronjobId || 0);
  const next: KeepAliveConfig = {
    ...current,
    cronjobId: jobId || current.cronjobId || null,
    cronjobEnabled: true,
  };
  await upsertSetting(SETTING_CONFIG_KEY, JSON.stringify(next));
  cachedConfig = next;
  return { jobId, url: pingUrl };
}

export async function getKeepAliveStatus() {
  const [config, cronKey] = await Promise.all([loadKeepAliveConfig(), resolveCronJobApiKey()]);
  const targets = getResolvedTargetUrls(config);

  return {
    running: isRunning,
    startedAt: startedAtIso,
    uptimeSeconds: Math.floor(process.uptime()),
    enabled: config.enabled,
    intervalMinutes: config.intervalMinutes,
    customUrls: config.customUrls,
    targets,
    lastPingAt,
    lastDbPingAt,
    lastDbOk,
    lastDbLatencyMs,
    totalPings,
    failedPings,
    lastResults,
    cronjob: {
      hasApiKey: Boolean(cronKey.key),
      source: cronKey.source,
      maskedKey: cronKey.key ? maskKey(cronKey.key) : "",
      jobId: config.cronjobId || null,
      enabled: Boolean(config.cronjobEnabled),
    },
  };
}
