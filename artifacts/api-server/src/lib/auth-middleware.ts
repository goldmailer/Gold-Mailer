import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { pool } from "@workspace/db";

const TOKEN_SECRET =
  process.env.TOKEN_SECRET ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString("hex");

const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function signAuthToken(userId: number, isAdmin = false): string {
  const prefix = isAdmin ? "adm_" : "usr_";
  const payload = Buffer.from(`${userId}:${Date.now()}`, "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(`${prefix}${payload}`)
    .digest("base64url");
  return `${prefix}${payload}.${sig}`;
}

export function verifyAuthToken(token: string): number | undefined {
  if (!token || (!token.startsWith("usr_") && !token.startsWith("adm_"))) {
    return undefined;
  }
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 4) return undefined;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sig) return undefined;
  try {
    const expected = crypto
      .createHmac("sha256", TOKEN_SECRET)
      .update(body)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return undefined;
    }
    const payload = Buffer.from(body.slice(4), "base64url").toString("utf-8");
    const [idStr, tsStr] = payload.split(":");
    const id = parseInt(idStr, 10);
    const ts = parseInt(tsStr, 10);
    if (!Number.isFinite(id) || id <= 0) return undefined;
    if (Number.isFinite(ts) && ts > 0 && Date.now() - ts > TOKEN_MAX_AGE_MS) {
      return undefined;
    }
    return id;
  } catch {
    return undefined;
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  const parts = raw.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return undefined;
}

export function extractUserIdFromReq(req: Request): number | undefined {
  if (req.session?.userId) return Number(req.session.userId);
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const verified = verifyAuthToken(token);
    if (verified) return verified;
  }
  const cookieToken = readCookie(req, "token") || readCookie(req, "sb-access-token");
  if (cookieToken) {
    const verified = verifyAuthToken(cookieToken);
    if (verified) return verified;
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

export async function requireAdvertiser(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const result = await pool.query(`SELECT account_type, is_admin FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: "Account not found" });
      return;
    }
    const accountType = String(row.account_type || "earner").toLowerCase();
    if (accountType !== "advertiser" && !row.is_admin) {
      res.status(403).json({
        error: "Access denied. This action is only available to Advertiser accounts.",
        code: "FORBIDDEN_ACCOUNT_TYPE",
      });
      return;
    }
    (req as any).user = { id: userId, accountType, isAdmin: Boolean(row.is_admin) };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = Boolean(row.is_admin);
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify account permissions" });
  }
}

export async function requireHirer(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const result = await pool.query(`SELECT account_type, is_admin FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: "Account not found" });
      return;
    }
    const accountType = String(row.account_type || "earner").toLowerCase();
    if (accountType !== "hirer" && !row.is_admin) {
      res.status(403).json({
        error: "Access denied. This action is only available to Freelancer Hiring accounts.",
        code: "FORBIDDEN_ACCOUNT_TYPE",
      });
      return;
    }
    (req as any).user = { id: userId, accountType, isAdmin: Boolean(row.is_admin) };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = Boolean(row.is_admin);
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify account permissions" });
  }
}

export async function requireAdvertiserOrHirer(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const result = await pool.query(`SELECT account_type, is_admin FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: "Account not found" });
      return;
    }
    const accountType = String(row.account_type || "earner").toLowerCase();
    if (accountType !== "advertiser" && accountType !== "hirer" && !row.is_admin) {
      res.status(403).json({
        error: "Access denied. This action is only available to Advertiser or Freelancer Hiring accounts.",
        code: "FORBIDDEN_ACCOUNT_TYPE",
      });
      return;
    }
    (req as any).user = { id: userId, accountType, isAdmin: Boolean(row.is_admin) };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = Boolean(row.is_admin);
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify account permissions" });
  }
}

export async function requireMessagingAccess(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const result = await pool.query(
      `SELECT u.account_type, u.is_admin,
              EXISTS(SELECT 1 FROM freelancer_profiles fp WHERE fp.user_id = u.id AND fp.is_active = true) AS has_fp
       FROM users u WHERE u.id = $1 LIMIT 1`,
      [userId]
    );
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: "Account not found" });
      return;
    }
    const accountType = String(row.account_type || "earner").toLowerCase();
    const hasFp = Boolean(row.has_fp);
    const isAdmin = Boolean(row.is_admin);
    // Strict policy: messaging is ONLY between Freelancers and Freelancer Hiring accounts (never pure Advertiser accounts)
    if (!isAdmin && accountType !== "hirer" && accountType !== "freelancer" && !hasFp) {
      res.status(403).json({
        error: "Messaging is only available to Freelancers and Freelancer Hiring accounts.",
        code: "MESSAGING_FORBIDDEN",
      });
      return;
    }
    (req as any).user = { id: userId, accountType, isAdmin, hasFreelancerProfile: hasFp };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = isAdmin;
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify messaging permissions" });
  }
}

export async function requireEarner(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const result = await pool.query(`SELECT account_type, is_admin FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: "Account not found" });
      return;
    }
    const accountType = String(row.account_type || "earner").toLowerCase();
    if (accountType !== "earner" && !row.is_admin) {
      res.status(403).json({
        error: "Access denied. This action is only available to Earner accounts.",
        code: "FORBIDDEN_ACCOUNT_TYPE",
      });
      return;
    }
    (req as any).user = { id: userId, accountType, isAdmin: Boolean(row.is_admin) };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = Boolean(row.is_admin);
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify account permissions" });
  }
}

export async function requireFreelancer(req: Request, res: Response, next: NextFunction) {
  const userId = extractUserIdFromReq(req);
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const result = await pool.query(`SELECT account_type, is_admin FROM users WHERE id = $1 LIMIT 1`, [userId]);
    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: "Account not found" });
      return;
    }
    const accountType = String(row.account_type || "earner").toLowerCase();
    if (accountType !== "freelancer" && !row.is_admin) {
      res.status(403).json({
        error: "Access denied. This action is only available to Freelancer accounts.",
        code: "FORBIDDEN_ACCOUNT_TYPE",
      });
      return;
    }
    (req as any).user = { id: userId, accountType, isAdmin: Boolean(row.is_admin) };
    if (!req.session) (req as any).session = {};
    req.session.userId = userId;
    req.session.isAdmin = Boolean(row.is_admin);
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify account permissions" });
  }
}
