import crypto from "crypto";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "@workspace/db";

const PgSession = connectPgSimple(session);
const isProd = process.env.NODE_ENV === "production";
const fallbackSecret = crypto.randomBytes(32).toString("hex");

export const sessionMiddleware = session({
  store: new PgSession({
    pool,
    tableName: "user_sessions",
    createTableIfMissing: true,
  }),
  secret: process.env.SESSION_SECRET || fallbackSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: isProd,
    httpOnly: true,
    sameSite: isProd ? "none" : "lax",
    partitioned: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
});

declare module "express-session" {
  interface SessionData {
    userId: number;
    isAdmin: boolean;
    pendingAccountTypeChoice?: boolean;
  }
}
