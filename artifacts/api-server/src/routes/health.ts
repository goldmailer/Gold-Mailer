import { Router, type IRouter } from "express";
import { requireAdmin } from "../lib/auth-middleware";
import {
  createOrUpdateCronJobMonitor,
  getKeepAliveStatus,
  runKeepAliveCycle,
  saveKeepAliveSettings,
} from "../lib/keep-alive";

const router: IRouter = Router();

function healthResponse() {
  return {
    status: "ok",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

router.head("/healthz", (_req, res) => {
  res.status(200).end();
});

router.get("/healthz", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache");
  res.json(healthResponse());
});

router.head("/health", (_req, res) => {
  res.status(200).end();
});

router.get("/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache");
  res.json(healthResponse());
});

router.head("/ping", (_req, res) => {
  res.status(200).end();
});

router.get("/ping", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache");
  res.json({ ok: true, alive: true, timestamp: new Date().toISOString() });
});

// GET /admin/keep-alive — Live 24/7 keep-alive telemetry, uptime & targets
router.get("/admin/keep-alive", requireAdmin, async (_req, res) => {
  try {
    const status = await getKeepAliveStatus();
    res.json({ success: true, ...status });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load keep-alive status" });
  }
});

// POST /admin/keep-alive — Update keep-alive interval, custom URLs, enabled toggle, or cron-job.org API key
router.post("/admin/keep-alive", requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const customUrls = Array.isArray(body.customUrls)
      ? body.customUrls.map((u: any) => String(u || "").trim()).filter(Boolean)
      : typeof body.customUrlsText === "string"
        ? body.customUrlsText
            .split(/[\n,]+/)
            .map((u: string) => u.trim())
            .filter(Boolean)
        : undefined;

    const status = await saveKeepAliveSettings({
      enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      intervalMinutes:
        body.intervalMinutes !== undefined ? Number(body.intervalMinutes) : undefined,
      customUrls,
      cronjobApiKey: typeof body.cronjobApiKey === "string" ? body.cronjobApiKey : undefined,
    });
    res.json({ success: true, ...status });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to save keep-alive settings" });
  }
});

// POST /admin/keep-alive/ping-now — Immediately ping all public health URLs and PostgreSQL
router.post("/admin/keep-alive/ping-now", requireAdmin, async (_req, res) => {
  try {
    const cycle = await runKeepAliveCycle("manual");
    const status = await getKeepAliveStatus();
    res.json({ success: true, cycle, ...status });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Keep-alive ping failed" });
  }
});

// POST /admin/keep-alive/setup-cronjob — Register/update free 5-min external monitor via cron-job.org API
router.post("/admin/keep-alive/setup-cronjob", requireAdmin, async (req, res) => {
  try {
    const targetUrl = typeof req.body?.targetUrl === "string" ? req.body.targetUrl : undefined;
    const created = await createOrUpdateCronJobMonitor(targetUrl);
    const status = await getKeepAliveStatus();
    res.json({ success: true, created, ...status });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to configure cron-job.org monitor" });
  }
});

export default router;
