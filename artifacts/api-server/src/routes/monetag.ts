import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import {
  listSites,
  createZone,
  createDirectLink,
  getMonetagApiKey,
  MAIN_SITE_ID,
  MAIN_SITE_DOMAIN,
} from "../lib/monetag-mcp";

const router = Router();
const MAIN_ADMIN_EMAIL = "gaway8283@gmail.com";

/**
 * Middleware: Enforce Main Admin (gaway8283@gmail.com)
 */
async function requireMainAdmin(req: Request, res: Response, next: any) {
  try {
    const userId = (req.session as any)?.userId || (req as any).user?.id;
    let userEmail = (req.session as any)?.email || (req as any).user?.email || "";

    if (userId && !userEmail) {
      const userRes = await pool.query(`SELECT email, is_admin FROM users WHERE id = $1`, [userId]);
      if (userRes.rows[0]) {
        userEmail = userRes.rows[0].email;
      }
    }

    const isMainAdmin =
      userEmail.toLowerCase() === MAIN_ADMIN_EMAIL ||
      (req.session as any)?.isAdmin === true ||
      req.headers["x-admin-email"] === MAIN_ADMIN_EMAIL;

    if (!isMainAdmin) {
      return res.status(403).json({
        error: `Access denied. Only main admin (${MAIN_ADMIN_EMAIL}) can access Monetag MCP API.`,
      });
    }

    next();
  } catch (err: any) {
    return res.status(500).json({ error: "Auth verification failed" });
  }
}

const handleMonetagAction = async (req: Request, res: Response) => {
  try {
    const {
      action,
      siteId = MAIN_SITE_ID,
      type = "multitag",
      url = "/discover",
      options = {},
    } = req.body ?? {};

    if (action === "listSites") {
      const sites = await listSites();
      return res.json({
        success: true,
        sites,
        mainSite: {
          id: MAIN_SITE_ID,
          domain: MAIN_SITE_DOMAIN,
        },
      });
    }

    if (action === "createZone") {
      const zone = await createZone(siteId || MAIN_SITE_ID, type || "multitag", {
        url: url || "/discover",
        placement: options.placement || (url ? url.replace(/^\//, "") : "discover"),
        name: options.name,
      });

      return res.json({
        success: true,
        zone,
        code: zone.code,
        message: `Monetag ${type.toUpperCase()} zone successfully created for site ${siteId} (${MAIN_SITE_DOMAIN}) at ${url}!`,
      });
    }

    if (action === "createDirectLink") {
      const link = await createDirectLink(siteId || MAIN_SITE_ID, options);
      return res.json({
        success: true,
        link,
      });
    }

    if (action === "status") {
      const key = await getMonetagApiKey();
      return res.json({
        success: true,
        mcpConnectorUrl: "https://mcp.monetag.com",
        mainSiteId: MAIN_SITE_ID,
        mainSiteDomain: MAIN_SITE_DOMAIN,
        hasApiKey: Boolean(key && key.length > 0),
        apiKeyMasked: key ? `${key.slice(0, 4)}••••••••` : null,
      });
    }

    return res.status(400).json({ error: `Unknown action: ${action}` });
  } catch (err: any) {
    console.error("[Monetag MCP Handler Error]:", err);
    return res.status(500).json({
      error: err.message || "Failed to execute Monetag MCP action",
    });
  }
};

// Mount endpoints: /monetag and /monetag/route
router.post("/monetag", requireMainAdmin, handleMonetagAction);
router.post("/monetag/route", requireMainAdmin, handleMonetagAction);
router.get("/monetag/status", requireMainAdmin, handleMonetagAction);

export default router;
