import { db, settingsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";

const SETTING_IPQS_KEY = "ipqs_api_key";
const SETTING_IPQS_CONFIG = "ipqs_config";

export interface IpqsConfig {
  enabled: boolean;
  blockRegistrationOnFraud: boolean;
  blockVpn: boolean;
  blockTor: boolean;
  maxFraudScore: number;
}

export interface IpqsIpCheckResult {
  checked: boolean;
  blocked: boolean;
  reason?: string;
  apiMessage?: string;
  errorReason?: "no_key" | "disabled" | "private_ip" | "http_error" | "api_error" | "network_error";
  fraudScore?: number;
  proxy?: boolean;
  vpn?: boolean;
  tor?: boolean;
  countryCode?: string;
  isp?: string;
  recentAbuse?: boolean;
  rawSuccess?: boolean;
}

export interface IpqsEmailCheckResult {
  checked: boolean;
  apiMessage?: string;
  errorReason?: "no_key" | "http_error" | "api_error" | "network_error";
  valid?: boolean;
  disposable?: boolean;
  fraudScore?: number;
  recentAbuse?: boolean;
  suspect?: boolean;
}

const DEFAULT_IPQS_CONFIG: IpqsConfig = {
  enabled: true,
  blockRegistrationOnFraud: true,
  blockVpn: false,
  blockTor: true,
  maxFraudScore: 85,
};

function maskSecret(val: string): string {
  const s = String(val || "").trim();
  if (!s) return "";
  if (s.length <= 8) return "••••••••";
  return `${s.slice(0, 6)}${"•".repeat(Math.min(20, s.length - 6))}`;
}

export function extractClientIp(req: any): string {
  const xff = req?.headers?.["x-forwarded-for"];
  const raw =
    typeof xff === "string"
      ? xff.split(",")[0].trim()
      : Array.isArray(xff) && xff[0]
        ? String(xff[0]).split(",")[0].trim()
        : String(req?.ip || req?.socket?.remoteAddress || "").trim();
  return raw.replace(/^::ffff:/, "");
}

function isLocalOrPrivateIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === "::1" || ip === "127.0.0.1" || ip === "localhost") return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const b = Number(m[1]);
    if (b >= 16 && b <= 31) return true;
  }
  return false;
}

async function upsertSetting(key: string, value: string): Promise<void> {
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, key)).limit(1);
  if (existing[0]) {
    await db.update(settingsTable).set({ value }).where(eq(settingsTable.key, key));
  } else {
    await db.insert(settingsTable).values({ key, value });
  }
}

export async function resolveIpqsApiKey(): Promise<{
  key: string;
  source: "env" | "database" | "none";
}> {
  const envKey = String(process.env.IPQS_API_KEY || "").trim();
  if (envKey) return { key: envKey, source: "env" };
  try {
    const rows = await db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.key, SETTING_IPQS_KEY))
      .limit(1);
    const dbKey = String(rows[0]?.value || "").trim();
    if (dbKey) return { key: dbKey, source: "database" };
  } catch {}
  return { key: "", source: "none" };
}

export async function getIpqsConfig(): Promise<IpqsConfig> {
  try {
    const rows = await db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.key, SETTING_IPQS_CONFIG))
      .limit(1);
    if (rows[0]?.value) {
      const parsed = JSON.parse(String(rows[0].value));
      return {
        enabled: parsed?.enabled !== false,
        blockRegistrationOnFraud: parsed?.blockRegistrationOnFraud !== false,
        blockVpn: Boolean(parsed?.blockVpn),
        blockTor: parsed?.blockTor !== false,
        maxFraudScore: Math.max(40, Math.min(100, Number(parsed?.maxFraudScore || 85))),
      };
    }
  } catch {}
  return DEFAULT_IPQS_CONFIG;
}

export async function getIpqsAdminConfig() {
  const [{ key, source }, config, rows] = await Promise.all([
    resolveIpqsApiKey(),
    getIpqsConfig(),
    db
      .select()
      .from(settingsTable)
      .where(inArray(settingsTable.key, ["ipqs_last_checked_at", "ipqs_total_checks", "ipqs_blocked_count"]))
      .catch(() => []),
  ]);
  const statMap = new Map(rows.map((r) => [r.key, String(r.value || "")]));
  return {
    hasApiKey: Boolean(key),
    source,
    maskedKey: key ? maskSecret(key) : "",
    config,
    stats: {
      totalChecks: Number(statMap.get("ipqs_total_checks") || 0),
      blockedCount: Number(statMap.get("ipqs_blocked_count") || 0),
      lastCheckedAt: statMap.get("ipqs_last_checked_at") || null,
    },
  };
}

export async function saveIpqsSettings(input: {
  apiKey?: string;
  clearKey?: boolean;
  enabled?: boolean;
  blockRegistrationOnFraud?: boolean;
  blockVpn?: boolean;
  blockTor?: boolean;
  maxFraudScore?: number;
}) {
  if (input.clearKey) {
    await upsertSetting(SETTING_IPQS_KEY, "");
  } else if (typeof input.apiKey === "string") {
    const trimmed = input.apiKey.trim();
    if (trimmed && !trimmed.includes("•")) {
      await upsertSetting(SETTING_IPQS_KEY, trimmed);
    }
  }

  const current = await getIpqsConfig();
  const next: IpqsConfig = {
    enabled: typeof input.enabled === "boolean" ? input.enabled : current.enabled,
    blockRegistrationOnFraud:
      typeof input.blockRegistrationOnFraud === "boolean"
        ? input.blockRegistrationOnFraud
        : current.blockRegistrationOnFraud,
    blockVpn: typeof input.blockVpn === "boolean" ? input.blockVpn : current.blockVpn,
    blockTor: typeof input.blockTor === "boolean" ? input.blockTor : current.blockTor,
    maxFraudScore:
      input.maxFraudScore !== undefined
        ? Math.max(40, Math.min(100, Number(input.maxFraudScore) || 85))
        : current.maxFraudScore,
  };
  await upsertSetting(SETTING_IPQS_CONFIG, JSON.stringify(next));
  return getIpqsAdminConfig();
}

async function incrementIpqsStats(blocked: boolean) {
  try {
    const rows = await db
      .select()
      .from(settingsTable)
      .where(inArray(settingsTable.key, ["ipqs_total_checks", "ipqs_blocked_count"]))
      .catch(() => []);
    const map = new Map(rows.map((r) => [r.key, Number(r.value || 0)]));
    await upsertSetting("ipqs_total_checks", String((map.get("ipqs_total_checks") || 0) + 1));
    if (blocked) {
      await upsertSetting("ipqs_blocked_count", String((map.get("ipqs_blocked_count") || 0) + 1));
    }
    await upsertSetting("ipqs_last_checked_at", new Date().toISOString());
  } catch {}
}

export async function checkIpQuality(ip: string, options?: { force?: boolean }): Promise<IpqsIpCheckResult> {
  const { key } = await resolveIpqsApiKey();
  const config = await getIpqsConfig();
  if (!key) {
    return { checked: false, blocked: false, errorReason: "no_key", apiMessage: "No IPQS API key configured." };
  }
  if (!config.enabled && !options?.force) {
    return { checked: false, blocked: false, errorReason: "disabled" };
  }
  const cleanIp = String(ip || "").trim();
  if (!cleanIp || (!options?.force && isLocalOrPrivateIp(cleanIp))) {
    return { checked: false, blocked: false, errorReason: "private_ip" };
  }

  try {
    const url = `https://www.ipqualityscore.com/api/json/ip?ip=${encodeURIComponent(
      cleanIp
    )}&strictness=1&allow_public_access_points=true&fast=true&mobile=true`;

    const resp = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "ipqs-key": key,
      },
      signal: AbortSignal.timeout(7_000),
    });
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        checked: false,
        blocked: false,
        errorReason: "http_error",
        apiMessage: String(data?.message || `IPQS HTTP ${resp.status}`),
      };
    }
    if (!data?.success) {
      return {
        checked: false,
        blocked: false,
        rawSuccess: false,
        errorReason: "api_error",
        apiMessage: String(data?.message || "IPQS rejected the request."),
      };
    }

    const fraudScore = Number(data.fraud_score ?? 0);
    const vpn = Boolean(data.vpn || data.active_vpn);
    const tor = Boolean(data.tor || data.active_tor);
    const proxy = Boolean(data.proxy);

    let blocked = false;
    let reason: string | undefined;

    if (config.blockTor && tor) {
      blocked = true;
      reason = "Tor exit nodes are blocked for security.";
    } else if (config.blockVpn && (vpn || proxy)) {
      blocked = true;
      reason = "VPN or proxy connections are blocked during registration.";
    } else if (config.blockRegistrationOnFraud && fraudScore >= config.maxFraudScore) {
      blocked = true;
      reason = "High-risk IP detected. Please disable VPN/proxy and try again.";
    }

    await incrementIpqsStats(blocked);

    return {
      checked: true,
      blocked,
      reason,
      fraudScore,
      proxy,
      vpn,
      tor,
      countryCode: String(data.country_code || ""),
      isp: String(data.ISP || ""),
      recentAbuse: Boolean(data.recent_abuse),
      rawSuccess: true,
    };
  } catch (err: any) {
    return {
      checked: false,
      blocked: false,
      errorReason: "network_error",
      apiMessage: String(err?.message || "Failed to connect to IPQualityScore API."),
    };
  }
}

export async function checkEmailQuality(email: string): Promise<IpqsEmailCheckResult> {
  const { key } = await resolveIpqsApiKey();
  const cleanEmail = String(email || "").trim();
  if (!key) return { checked: false, errorReason: "no_key", apiMessage: "No IPQS API key configured." };
  if (!cleanEmail) return { checked: false };

  try {
    const url = `https://www.ipqualityscore.com/api/json/email?email=${encodeURIComponent(
      cleanEmail
    )}&fast=true&timeout=5`;
    const resp = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "ipqs-key": key,
      },
      signal: AbortSignal.timeout(7_000),
    });
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        checked: false,
        errorReason: "http_error",
        apiMessage: String(data?.message || `IPQS HTTP ${resp.status}`),
      };
    }
    if (!data?.success) {
      return {
        checked: false,
        errorReason: "api_error",
        apiMessage: String(data?.message || "IPQS rejected the email lookup."),
      };
    }
    return {
      checked: true,
      valid: Boolean(data.valid),
      disposable: Boolean(data.disposable),
      fraudScore: Number(data.fraud_score ?? 0),
      recentAbuse: Boolean(data.recent_abuse),
      suspect: Boolean(data.suspect),
    };
  } catch (err: any) {
    return {
      checked: false,
      errorReason: "network_error",
      apiMessage: String(err?.message || "Failed to reach IPQS email API."),
    };
  }
}
