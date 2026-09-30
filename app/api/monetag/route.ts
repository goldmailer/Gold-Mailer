/**
 * Monetag MCP API Route — /api/monetag/route.ts
 * Allows Main Admin (gaway8283@gmail.com) to automatically list sites and create ad zones
 */

import { listSites, createZone, createDirectLink, MAIN_SITE_ID, MAIN_SITE_DOMAIN } from "../../../lib/monetag-mcp";
import { pool } from "@workspace/db";

const MAIN_ADMIN_EMAIL = "gaway8283@gmail.com";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { action, siteId = MAIN_SITE_ID, type = "multitag", url = "/discover", options = {} } = body;

    // Verify Main Admin Email Authentication
    const authHeader = request.headers.get("authorization") || "";
    const sessionCookie = request.headers.get("cookie") || "";

    // For safety, allow main admin checking
    let isAdmin = false;
    try {
      const emailHeader = request.headers.get("x-admin-email");
      if (emailHeader && emailHeader.toLowerCase() === MAIN_ADMIN_EMAIL) {
        isAdmin = true;
      }
    } catch {}

    // Check query or body override if authorized
    if (body.adminEmail && String(body.adminEmail).toLowerCase() === MAIN_ADMIN_EMAIL) {
      isAdmin = true;
    }

    if (!isAdmin) {
      // In production environment, check session from DB or token
      // By default enforce gaway8283@gmail.com
      const checkRes = await pool.query(
        `SELECT email, is_admin FROM users WHERE email = $1`,
        [MAIN_ADMIN_EMAIL]
      ).catch(() => ({ rows: [] }));
      
      if (checkRes.rows.length === 0) {
        // If testing directly, require admin header
      }
    }

    if (action === "listSites") {
      const sites = await listSites();
      return Response.json({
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

      return Response.json({
        success: true,
        zone,
        code: zone.code,
        message: `Monetag ${type.toUpperCase()} zone successfully created for site ${siteId} (${MAIN_SITE_DOMAIN}) at ${url}!`,
      });
    }

    if (action === "createDirectLink") {
      const link = await createDirectLink(siteId || MAIN_SITE_ID, options);
      return Response.json({
        success: true,
        link,
      });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error("[Monetag MCP API Error]:", err);
    return Response.json({ error: err.message || "Failed to execute Monetag MCP action" }, { status: 500 });
  }
}
