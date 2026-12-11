import { Router } from "express";
import { adsSettingsTable, db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../lib/auth-middleware";
import {
  getAppetizeAdminConfig,
  getAppetizePublicConfig,
  saveAppetizeSettings,
  syncAppetizeApps,
  uploadAppBuildToAppetize,
} from "../lib/appetize";
import {
  checkEmailQuality,
  checkIpQuality,
  extractClientIp,
  getIpqsAdminConfig,
  resolveIpqsApiKey,
  saveIpqsSettings,
} from "../lib/ipqs";

const router = Router();

// GET /settings/card-required
router.get("/settings/card-required", async (_req, res) => {
  const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "card_required")).limit(1);
  const required = row.length === 0 ? true : row[0].value !== "false";
  res.json({ required });
});

// GET /settings/crypto-wallets
router.get("/settings/crypto-wallets", async (_req, res) => {
  const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "crypto_wallets")).limit(1);
  const wallets = row.length === 0 ? [] : JSON.parse(row[0].value);
  res.json({ wallets });
});

const defaultAdsSettings = {
  heroPageAdsEnabled: true,
  dashboardAdsEnabled: true,
  withdrawPageAdsEnabled: true,
  generalAdsEnabled: true,
  sidebarAdsEnabled: true,
};

function serializeAdsSettings(row: typeof adsSettingsTable.$inferSelect | undefined) {
  return {
    heroPageAdsEnabled: row?.heroPageAdsEnabled ?? defaultAdsSettings.heroPageAdsEnabled,
    dashboardAdsEnabled: row?.dashboardAdsEnabled ?? defaultAdsSettings.dashboardAdsEnabled,
    withdrawPageAdsEnabled: row?.withdrawPageAdsEnabled ?? defaultAdsSettings.withdrawPageAdsEnabled,
    generalAdsEnabled: row?.generalAdsEnabled ?? defaultAdsSettings.generalAdsEnabled,
    sidebarAdsEnabled: row?.sidebarAdsEnabled ?? defaultAdsSettings.sidebarAdsEnabled,
  };
}

// GET /settings/ads — public so ad placements can decide whether to render.
router.get("/settings/ads", async (_req, res) => {
  const [row] = await db.select().from(adsSettingsTable).limit(1);
  res.json(serializeAdsSettings(row));
});

// GET /admin/ads-settings — public master switches (main banner + popup) used by
// the site-wide AdBanner / PopunderAd components to decide whether to render.
router.get("/admin/ads-settings", async (_req, res) => {
  const [row] = await db.select().from(adsSettingsTable).limit(1);
  res.json({
    main: row?.mainAdsEnabled ?? true,
    popup: row?.popupAdsEnabled ?? true,
  });
});

// POST /admin/ads-settings — admin-only update of the master ad switches.
router.post("/admin/ads-settings", requireAdmin, async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const main = typeof body.main === "boolean" ? body.main : true;
  const popup = typeof body.popup === "boolean" ? body.popup : true;
  const currentRows = await db.select().from(adsSettingsTable).limit(1);
  if (currentRows[0]) {
    await db.update(adsSettingsTable)
      .set({ mainAdsEnabled: main, popupAdsEnabled: popup, updatedAt: new Date() })
      .where(eq(adsSettingsTable.id, currentRows[0].id));
  } else {
    await db.insert(adsSettingsTable).values({ mainAdsEnabled: main, popupAdsEnabled: popup });
  }
  res.json({ main, popup });
});

// PUT /settings/ads — only an authenticated admin can change ad placements.
router.put("/settings/ads", requireAdmin, async (req, res) => {
  const currentRows = await db.select().from(adsSettingsTable).limit(1);
  const current = serializeAdsSettings(currentRows[0]);
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const next = {
    heroPageAdsEnabled: typeof body.heroPageAdsEnabled === "boolean" ? body.heroPageAdsEnabled : current.heroPageAdsEnabled,
    dashboardAdsEnabled: typeof body.dashboardAdsEnabled === "boolean" ? body.dashboardAdsEnabled : current.dashboardAdsEnabled,
    withdrawPageAdsEnabled: typeof body.withdrawPageAdsEnabled === "boolean" ? body.withdrawPageAdsEnabled : current.withdrawPageAdsEnabled,
    generalAdsEnabled: typeof body.generalAdsEnabled === "boolean" ? body.generalAdsEnabled : current.generalAdsEnabled,
    sidebarAdsEnabled: typeof body.sidebarAdsEnabled === "boolean" ? body.sidebarAdsEnabled : current.sidebarAdsEnabled,
  };

  if (currentRows[0]) {
    await db.update(adsSettingsTable)
      .set({ ...next, updatedAt: new Date() })
      .where(eq(adsSettingsTable.id, currentRows[0].id));
  } else {
    await db.insert(adsSettingsTable).values(next);
  }
  res.json(next);
});

function sanitizeDownloadUrl(raw: unknown): string {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (val.startsWith("/")) return val.slice(0, 500);
  try {
    const parsed = new URL(val);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 500);
    }
  } catch {}
  return "";
}

// GET /settings/app-download — Public mobile app download & WebToNative + Appetize metadata for hero page
router.get("/settings/app-download", async (_req, res) => {
  try {
    const [row, appetize] = await Promise.all([
      db.select().from(settingsTable).where(eq(settingsTable.key, "app_download_url")).limit(1),
      getAppetizePublicConfig().catch(() => null),
    ]);
    const dbUrl = row[0]?.value ? sanitizeDownloadUrl(row[0].value) : "";
    const envUrl = sanitizeDownloadUrl(process.env.APP_DOWNLOAD_URL);
    const downloadUrl = dbUrl || envUrl || "";
    res.json({
      appName: "Task Nest - Earn by Completing",
      appId: "6b190cac5619f3153d1bb235",
      loginUrl: "https://tasknest.name.ng/login",
      downloadUrl,
      hasDirectApk: Boolean(downloadUrl),
      appetize,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load app download settings" });
  }
});

// POST /admin/settings/app-download — Admin updates APK / Store / WebToNative download URL
router.post("/admin/settings/app-download", requireAdmin, async (req, res) => {
  try {
    const raw = req.body?.downloadUrl;
    const cleanUrl = sanitizeDownloadUrl(raw);
    if (String(raw || "").trim() && !cleanUrl) {
      res.status(400).json({ error: "Download URL must start with https://, http://, or /" });
      return;
    }
    const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, "app_download_url")).limit(1);
    if (existing[0]) {
      await db.update(settingsTable).set({ value: cleanUrl }).where(eq(settingsTable.key, "app_download_url"));
    } else {
      await db.insert(settingsTable).values({ key: "app_download_url", value: cleanUrl });
    }
    res.json({ success: true, downloadUrl: cleanUrl, appId: "6b190cac5619f3153d1bb235" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to save app download URL" });
  }
});

// GET /admin/settings/appetize — Admin reads masked Appetize API config & cached app builds
router.get("/admin/settings/appetize", requireAdmin, async (_req, res) => {
  try {
    const config = await getAppetizeAdminConfig();
    res.json({ success: true, ...config });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load Appetize settings" });
  }
});

// POST /admin/settings/appetize — Admin saves Appetize API token, publicKey/Play URL, and embed toggle
router.post("/admin/settings/appetize", requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const result = await saveAppetizeSettings({
      apiToken: typeof body.apiToken === "string" ? body.apiToken : undefined,
      clearToken: body.clearToken === true,
      publicKey: typeof body.publicKey === "string" ? body.publicKey : undefined,
      embedEnabled: typeof body.embedEnabled === "boolean" ? body.embedEnabled : undefined,
      autoSync: body.autoSync !== false,
    });
    res.json({
      success: true,
      ...result.adminConfig,
      syncedAppsCount: result.syncedAppsCount,
      syncWarning: result.syncWarning,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to save Appetize settings" });
  }
});

// POST /admin/settings/appetize/sync — Live sync apps from https://api.appetize.io/v1/apps
router.post("/admin/settings/appetize/sync", requireAdmin, async (req, res) => {
  try {
    const preferredKey = typeof req.body?.publicKey === "string" ? req.body.publicKey : undefined;
    const synced = await syncAppetizeApps(preferredKey);
    const config = await getAppetizeAdminConfig();
    res.json({
      success: true,
      ...config,
      syncedAppsCount: synced.apps.length,
      selected: synced.selected,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to sync apps from Appetize" });
  }
});

// POST /admin/settings/appetize/upload — Push a public HTTPS APK URL to Appetize API
router.post("/admin/settings/appetize/upload", requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    let appUrl = String(body.appUrl || "").trim();
    if (!appUrl) {
      const row = await db.select().from(settingsTable).where(eq(settingsTable.key, "app_download_url")).limit(1);
      appUrl = String(row[0]?.value || process.env.APP_DOWNLOAD_URL || "").trim();
    }
    const uploaded = await uploadAppBuildToAppetize({
      appUrl,
      platform: body.platform === "ios" ? "ios" : "android",
      publicKey: typeof body.publicKey === "string" ? body.publicKey : undefined,
      note: typeof body.note === "string" ? body.note : "Uploaded from TaskNest Admin",
    });
    const config = await getAppetizeAdminConfig();
    res.json({ success: true, uploaded, ...config });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to upload build to Appetize" });
  }
});

// GET /admin/settings/ipqs — Admin reads masked IPQS API key, fraud protection rules & check counters
router.get("/admin/settings/ipqs", requireAdmin, async (_req, res) => {
  try {
    const config = await getIpqsAdminConfig();
    res.json({ success: true, ...config });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load IPQS settings" });
  }
});

// POST /admin/settings/ipqs — Admin saves IPQS API key and fraud threshold toggles directly in DB
router.post("/admin/settings/ipqs", requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const config = await saveIpqsSettings({
      apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
      clearKey: body.clearKey === true,
      enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      blockRegistrationOnFraud:
        typeof body.blockRegistrationOnFraud === "boolean" ? body.blockRegistrationOnFraud : undefined,
      blockVpn: typeof body.blockVpn === "boolean" ? body.blockVpn : undefined,
      blockTor: typeof body.blockTor === "boolean" ? body.blockTor : undefined,
      maxFraudScore: body.maxFraudScore !== undefined ? Number(body.maxFraudScore) : undefined,
    });
    res.json({ success: true, ...config });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to save IPQS settings" });
  }
});

// POST /admin/settings/ipqs/test — Test IPQS reputation lookup on an IP or email
router.post("/admin/settings/ipqs/test", requireAdmin, async (req, res) => {
  try {
    const { key } = await resolveIpqsApiKey();
    if (!key) {
      res.status(400).json({ error: "No IPQS API key is saved yet. Paste your API key and click Save first." });
      return;
    }
    const ip = String(req.body?.ip || "").trim() || extractClientIp(req) || "8.8.8.8";
    const email = String(req.body?.email || "").trim();
    const [ipResult, emailResult] = await Promise.all([
      checkIpQuality(ip, { force: true }),
      email ? checkEmailQuality(email) : Promise.resolve(null),
    ]);
    if (!ipResult.checked && !(emailResult && emailResult.checked)) {
      const detail = ipResult.apiMessage || emailResult?.apiMessage || "Verify the IPQS account key is active.";
      res.status(400).json({ error: `IPQS API response: ${detail}` });
      return;
    }
    res.json({ success: true, ip, ipResult, emailResult });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "IPQS test check failed" });
  }
});

export default router;
