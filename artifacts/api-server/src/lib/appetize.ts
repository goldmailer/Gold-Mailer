import { db, settingsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";

const APPETIZE_API_BASE = "https://api.appetize.io/v1";

export interface AppetizeAppSummary {
  publicKey: string;
  name: string;
  appDisplayName: string;
  bundle: string;
  platform: string;
  appVersionName: string;
  appVersionCode: string;
  updated: string;
  created: string;
  playUrl: string;
  embedUrl: string;
}

export interface AppetizePublicConfig {
  configured: boolean;
  publicKey: string;
  playUrl: string;
  embedUrl: string;
  embedEnabled: boolean;
  appName: string;
  bundle: string;
  platform: string;
  versionName: string;
  updated: string;
}

const SETTING_KEYS = [
  "appetize_api_token",
  "appetize_public_key",
  "appetize_embed_enabled",
  "appetize_app_meta",
  "appetize_apps_cache",
] as const;

export function extractAppetizePublicKey(raw: unknown): string {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (/^[a-zA-Z0-9_-]{6,64}$/.test(val)) return val;
  try {
    const parsed = new URL(val);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      (parsed.hostname === "appetize.io" || parsed.hostname.endsWith(".appetize.io"))
    ) {
      const parts = parsed.pathname.split("/").filter(Boolean);
      const last = parts[parts.length - 1] || "";
      if (/^[a-zA-Z0-9_-]{6,64}$/.test(last)) return last;
    }
  } catch {}
  return "";
}

export function maskSecretToken(token: string): string {
  const clean = String(token || "").trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 6)}${"•".repeat(Math.min(18, clean.length - 6))}`;
}

export function buildPlayUrl(publicKey: string): string {
  return publicKey ? `https://appetize.io/app/${encodeURIComponent(publicKey)}` : "";
}

export function buildEmbedUrl(publicKey: string): string {
  return publicKey ? `https://appetize.io/embed/${encodeURIComponent(publicKey)}` : "";
}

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

export function sanitizeExternalAppDownloadUrl(raw: unknown): string {
  const val = String(raw || "").trim();
  if (!val) return "";
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    if (isDisallowedHostname(parsed.hostname)) return "";
    return parsed.toString().slice(0, 1000);
  } catch {
    return "";
  }
}

async function readAppetizeSettingsMap(): Promise<Map<string, string>> {
  const rows = await db
    .select()
    .from(settingsTable)
    .where(inArray(settingsTable.key, [...SETTING_KEYS]));
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.key, String(r.value || ""));
  }
  return map;
}

async function upsertSetting(key: string, value: string): Promise<void> {
  const existing = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, key))
    .limit(1);
  if (existing[0]) {
    await db.update(settingsTable).set({ value }).where(eq(settingsTable.key, key));
  } else {
    await db.insert(settingsTable).values({ key, value });
  }
}

function normalizeAppRecord(raw: any): AppetizeAppSummary | null {
  const publicKey = extractAppetizePublicKey(raw?.publicKey);
  if (!publicKey) return null;
  return {
    publicKey,
    name: String(raw?.name || raw?.appDisplayName || "TaskNest").slice(0, 120),
    appDisplayName: String(raw?.appDisplayName || raw?.name || "Task Nest - Earn by Completing").slice(0, 120),
    bundle: String(raw?.bundle || "").slice(0, 160),
    platform: String(raw?.platform || "android").toLowerCase().slice(0, 32),
    appVersionName: String(raw?.appVersionName || "").slice(0, 40),
    appVersionCode: String(raw?.appVersionCode || "").slice(0, 40),
    updated: String(raw?.updated || "").slice(0, 64),
    created: String(raw?.created || "").slice(0, 64),
    playUrl: buildPlayUrl(publicKey),
    embedUrl: buildEmbedUrl(publicKey),
  };
}

export function pickBestTaskNestApp(
  apps: AppetizeAppSummary[],
  preferredPublicKey?: string
): AppetizeAppSummary | null {
  if (apps.length === 0) return null;
  if (preferredPublicKey) {
    const exact = apps.find((a) => a.publicKey === preferredPublicKey);
    if (exact) return exact;
  }
  const byBundleOrName = apps.find((a) => {
    const bundle = a.bundle.toLowerCase();
    const label = `${a.appDisplayName} ${a.name}`.toLowerCase();
    return (
      bundle.includes("wnapp") ||
      bundle.includes("tasknest") ||
      label.includes("task nest") ||
      label.includes("tasknest")
    );
  });
  return byBundleOrName || apps[0];
}

export async function resolveAppetizeToken(): Promise<{
  token: string;
  source: "env" | "database" | "none";
}> {
  const envToken = String(process.env.APPETIZE_API_TOKEN || "").trim();
  if (envToken) return { token: envToken, source: "env" };
  const map = await readAppetizeSettingsMap();
  const dbToken = String(map.get("appetize_api_token") || "").trim();
  if (dbToken) return { token: dbToken, source: "database" };
  return { token: "", source: "none" };
}

export async function fetchAppetizeApps(apiToken: string): Promise<AppetizeAppSummary[]> {
  const collected: AppetizeAppSummary[] = [];
  let nextKey = "";
  let guard = 0;

  while (guard < 5) {
    guard += 1;
    const url = nextKey
      ? `${APPETIZE_API_BASE}/apps?nextKey=${encodeURIComponent(nextKey)}`
      : `${APPETIZE_API_BASE}/apps`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        "X-API-KEY": apiToken,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let parsedMsg = errText;
      try {
        const j = JSON.parse(errText);
        parsedMsg = j?.message || j?.error || errText;
      } catch {}
      throw new Error(`Appetize API error (${res.status}): ${parsedMsg || res.statusText}`);
    }

    const body: any = await res.json().catch(() => ({}));
    const list = Array.isArray(body?.data) ? body.data : [];
    for (const item of list) {
      const normalized = normalizeAppRecord(item);
      if (normalized) collected.push(normalized);
    }

    if (body?.hasMore && body?.nextKey) {
      nextKey = String(body.nextKey);
    } else {
      break;
    }
  }

  return collected;
}

export async function syncAppetizeApps(preferredPublicKey?: string): Promise<{
  apps: AppetizeAppSummary[];
  selected: AppetizeAppSummary | null;
}> {
  const { token } = await resolveAppetizeToken();
  if (!token) {
    throw new Error("Appetize API token is not configured yet.");
  }

  const apps = await fetchAppetizeApps(token);
  const map = await readAppetizeSettingsMap();
  const currentKey =
    extractAppetizePublicKey(preferredPublicKey) ||
    extractAppetizePublicKey(map.get("appetize_public_key")) ||
    extractAppetizePublicKey(process.env.APPETIZE_PUBLIC_KEY);

  const selected = pickBestTaskNestApp(apps, currentKey);
  await upsertSetting("appetize_apps_cache", JSON.stringify(apps.slice(0, 25)));

  if (selected) {
    await upsertSetting("appetize_public_key", selected.publicKey);
    await upsertSetting("appetize_app_meta", JSON.stringify(selected));
  }

  return { apps, selected };
}

export async function uploadAppBuildToAppetize(params: {
  appUrl: string;
  platform?: "android" | "ios";
  publicKey?: string;
  note?: string;
}): Promise<AppetizeAppSummary> {
  const { token } = await resolveAppetizeToken();
  if (!token) {
    throw new Error("Appetize API token is not configured yet.");
  }

  const cleanUrl = sanitizeExternalAppDownloadUrl(params.appUrl);
  if (!cleanUrl) {
    throw new Error("Valid public https:// APK/IPA URL is required for Appetize upload.");
  }

  const platform = params.platform === "ios" ? "ios" : "android";
  const existingKey = extractAppetizePublicKey(params.publicKey);
  const endpoint = existingKey
    ? `${APPETIZE_API_BASE}/apps/${encodeURIComponent(existingKey)}`
    : `${APPETIZE_API_BASE}/apps`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "X-API-KEY": token,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      url: cleanUrl,
      platform,
      ...(params.note ? { note: String(params.note).slice(0, 120) } : {}),
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let parsedMsg = errText;
    try {
      const j = JSON.parse(errText);
      parsedMsg = j?.message || j?.error || errText;
    } catch {}
    throw new Error(`Appetize upload error (${res.status}): ${parsedMsg || res.statusText}`);
  }

  const data: any = await res.json().catch(() => ({}));
  const normalized = normalizeAppRecord(data);
  if (!normalized) {
    throw new Error("Appetize upload succeeded but returned no publicKey.");
  }

  await upsertSetting("appetize_public_key", normalized.publicKey);
  await upsertSetting("appetize_app_meta", JSON.stringify(normalized));
  return normalized;
}

export async function saveAppetizeSettings(input: {
  apiToken?: string;
  clearToken?: boolean;
  publicKey?: string;
  embedEnabled?: boolean;
  autoSync?: boolean;
}): Promise<{
  adminConfig: Awaited<ReturnType<typeof getAppetizeAdminConfig>>;
  syncedAppsCount?: number;
  syncWarning?: string;
}> {
  if (input.clearToken) {
    await upsertSetting("appetize_api_token", "");
  } else if (typeof input.apiToken === "string") {
    const trimmed = input.apiToken.trim();
    if (trimmed && !trimmed.includes("•")) {
      await upsertSetting("appetize_api_token", trimmed);
    }
  }

  let explicitPublicKey = "";
  if (typeof input.publicKey === "string") {
    const rawKey = input.publicKey.trim();
    if (!rawKey) {
      await upsertSetting("appetize_public_key", "");
      await upsertSetting("appetize_app_meta", "");
    } else {
      explicitPublicKey = extractAppetizePublicKey(rawKey);
      if (!explicitPublicKey) {
        throw new Error("Invalid Appetize public key or Play URL.");
      }
      await upsertSetting("appetize_public_key", explicitPublicKey);
    }
  }

  if (typeof input.embedEnabled === "boolean") {
    await upsertSetting("appetize_embed_enabled", input.embedEnabled ? "true" : "false");
  }

  let syncedAppsCount: number | undefined;
  let syncWarning: string | undefined;
  const { token } = await resolveAppetizeToken();

  if (token && input.autoSync !== false) {
    try {
      const result = await syncAppetizeApps(explicitPublicKey || undefined);
      syncedAppsCount = result.apps.length;
    } catch (err: any) {
      syncWarning = err?.message || "Saved settings, but Appetize API sync failed.";
    }
  }

  const adminConfig = await getAppetizeAdminConfig();
  return { adminConfig, syncedAppsCount, syncWarning };
}

export async function getAppetizePublicConfig(): Promise<AppetizePublicConfig> {
  const map = await readAppetizeSettingsMap();
  const publicKey =
    extractAppetizePublicKey(map.get("appetize_public_key")) ||
    extractAppetizePublicKey(process.env.APPETIZE_PUBLIC_KEY);
  const embedEnabled = map.get("appetize_embed_enabled") === "true";

  let meta: Partial<AppetizeAppSummary> = {};
  const rawMeta = map.get("appetize_app_meta");
  if (rawMeta) {
    try {
      meta = JSON.parse(rawMeta);
    } catch {}
  }

  return {
    configured: Boolean(publicKey),
    publicKey,
    playUrl: buildPlayUrl(publicKey),
    embedUrl: buildEmbedUrl(publicKey),
    embedEnabled,
    appName: String(meta.appDisplayName || meta.name || "Task Nest - Earn by Completing"),
    bundle: String(meta.bundle || ""),
    platform: String(meta.platform || "android"),
    versionName: String(meta.appVersionName || ""),
    updated: String(meta.updated || ""),
  };
}

export async function getAppetizeAdminConfig() {
  const [{ token, source }, map, publicConfig] = await Promise.all([
    resolveAppetizeToken(),
    readAppetizeSettingsMap(),
    getAppetizePublicConfig(),
  ]);

  let cachedApps: AppetizeAppSummary[] = [];
  const rawCache = map.get("appetize_apps_cache");
  if (rawCache) {
    try {
      const parsed = JSON.parse(rawCache);
      if (Array.isArray(parsed)) cachedApps = parsed;
    } catch {}
  }

  return {
    hasToken: Boolean(token),
    tokenSource: source,
    maskedToken: token ? maskSecretToken(token) : "",
    ...publicConfig,
    apps: cachedApps,
  };
}
