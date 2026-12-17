import { Request, Response, NextFunction } from "express";
import { pool } from "@workspace/db";

export function extractUserIdFromReq(req: Request): number | undefined {
  if (req.session?.userId) return Number(req.session.userId);
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.startsWith("usr_")) {
      try {
        const decoded = Buffer.from(token.slice(4), "base64").toString("utf-8");
        const parts = decoded.split(":");
        const id = parseInt(parts[0], 10);
        if (!isNaN(id) && id > 0) return id;
      } catch {}
    } else if (token.startsWith("adm_")) {
      try {
        const decoded = Buffer.from(token.slice(4), "base64").toString("utf-8");
        const parts = decoded.split(":");
        const id = parseInt(parts[0], 10);
        if (!isNaN(id) && id > 0) return id;
      } catch {}
    } else if (/^\d+$/.test(token)) {
      const id = parseInt(token, 10);
      if (!isNaN(id) && id > 0) return id;
    }
  }
  return undefined;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  (req as any).user = { id: userId };
  if (!req.session) (req as any).session = {};
  req.session.userId = userId;
  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  try {
    const result = await pool.query(`SELECT is_admin FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const isDbAdmin = Boolean(result.rows[0]?.is_admin);
    if (!isDbAdmin) {
      res.status(403).json({ error: "Admin access required" });
      return;
    }
    (req as any).user = { id: userId, isAdmin: true };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = true;
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify admin privileges" });
  }
}
