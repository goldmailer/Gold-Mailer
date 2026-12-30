/**
 * ============================================================================
 * PayGigs Email System (Brevo HTTPS API + Custom SMTP)
 * ============================================================================
 *
 * Primary: Brevo Transactional Email API over HTTPS (port 443) — works on
 * Render Free Tier where outbound SMTP ports (25, 465, 587) are blocked.
 * Fallback: Custom SMTP via Nodemailer (Gmail App Password, Zoho,
 * Namecheap PrivateEmail, cPanel Webmail, Mailgun/Postmark SMTP, etc.).
 * Daily sent counters automatically reset at 00:00 UTC.
 */

import nodemailer from "nodemailer";

export type EmailProvider = "brevo" | "smtp";

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  source: "database" | "memory" | "env" | "none";
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}

export interface EmailFailoverState {
  activeProvider: EmailProvider;
  providerOrder: EmailProvider[];
  fallbackEnabled: boolean;
  senderEmail: string;
  senderName: string;
  limits: Record<"smtp", number> & Partial<Record<"brevo", number>>;
  sentToday: Record<"smtp", number> & Partial<Record<"brevo", number>>;
  exhaustedProviders: EmailProvider[];
  quotaResetDate: string;
  lastFailoverReason: string | null;
  lastFailoverAt: string | null;
  brevo: {
    configured: boolean;
    keyConfigured: boolean;
    keyPreview: string;
    senderEmail: string;
    senderName: string;
    source: "database" | "memory" | "env" | "none";
  };
  smtp: Omit<SmtpConfig, "pass"> & { passConfigured: boolean };
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  fromEmail?: string;
  fromName?: string;
  headers?: Record<string, string>;
  replyTo?: string;
  bcc?: string | string[];
}

export interface EmailSendResult {
  success: boolean;
  provider: EmailProvider;
  messageId?: string;
  fallbackUsed: boolean;
  switchedTo?: EmailProvider;
  attempts?: Array<{ provider: EmailProvider; error: string }>;
  primaryError?: string;
  data?: any;
}

export const SENDER_EMAIL = "noreply@paygigs.online";
export const SENDER_NAME = "PayGigs";
export const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
export const BREVO_ACCOUNT_URL = "https://api.brevo.com/v3/account";
export const DEFAULT_PROVIDER_ORDER: EmailProvider[] = ["brevo", "smtp"];

function getUtcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// In-memory cache & fallback when DB isn't attached
const memoryState: {
  activeProvider: EmailProvider;
  providerOrder: EmailProvider[];
  fallbackEnabled: boolean;
  limits: { smtp: number };
  sentToday: { smtp: number };
  exhaustedProviders: EmailProvider[];
  quotaResetDate: string;
  lastFailoverReason: string | null;
  lastFailoverAt: string | null;
  brevo: {
    apiKey: string;
    senderEmail: string;
    senderName: string;
  };
  smtp: {
    host: string;
    port?: number;
    secure?: boolean;
    user: string;
    pass: string;
    fromEmail: string;
    fromName: string;
  };
} = {
  activeProvider: "smtp",
  providerOrder: ["brevo", "smtp"],
  fallbackEnabled: false,
  limits: { smtp: 500 },
  sentToday: { smtp: 0 },
  exhaustedProviders: [],
  quotaResetDate: getUtcToday(),
  lastFailoverReason: null,
  lastFailoverAt: null,
  brevo: {
    apiKey: "",
    senderEmail: "",
    senderName: "",
  },
  smtp: {
    host: "",
    port: undefined,
    secure: undefined,
    user: "",
    pass: "",
    fromEmail: "",
    fromName: "",
  },
};

export function maskApiKey(raw: string): string {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  if (clean.length <= 10) return "••••";
  return `${clean.slice(0, 8)}••••${clean.slice(-4)}`;
}

export function setMemoryBrevoConfig(partial: Partial<{ apiKey: string; senderEmail: string; senderName: string }>): void {
  if (partial.apiKey !== undefined) {
    const clean = String(partial.apiKey).trim();
    if (clean && !/^[•*]+/.test(clean) && !clean.includes("••••")) {
      memoryState.brevo.apiKey = clean;
    } else if (clean === "") {
      memoryState.brevo.apiKey = "";
    }
  }
  if (partial.senderEmail !== undefined) {
    memoryState.brevo.senderEmail = String(partial.senderEmail).trim();
  }
  if (partial.senderName !== undefined) {
    memoryState.brevo.senderName = String(partial.senderName).trim();
  }
}

export function isGmailSmtpHost(host: string): boolean {
  const h = String(host || "").toLowerCase().trim();
  return h === "smtp.gmail.com" || h === "smtp.googlemail.com" || h.endsWith(".gmail.com");
}

export function normalizeSmtpHost(rawHost: string): string {
  const h = String(rawHost || "").trim();
  if (!h) return "";
  if (h.includes("@")) {
    const domain = h.split("@").pop()?.toLowerCase().trim() || "";
    if (domain === "gmail.com" || domain === "googlemail.com") {
      return "smtp.gmail.com";
    }
    return h;
  }
  return h.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").trim();
}

export function normalizeSmtpPort(rawPort: unknown, fallback = 587): number {
  const n = Number(rawPort);
  if (Number.isFinite(n) && n >= 1 && n <= 65535) return Math.round(n);
  return fallback;
}

export function normalizeSmtpSecure(port: number, rawSecure?: boolean): boolean {
  // Port 465 always requires implicit SSL/TLS; 587/2525/25 use STARTTLS (secure: false)
  if (port === 465) return true;
  if (port === 587 || port === 2525 || port === 25) return false;
  return Boolean(rawSecure);
}

export function normalizeSmtpPassword(host: string, rawPass: string): string {
  const trimmed = String(rawPass || "").trim();
  if (!trimmed) return "";
  // Google App Passwords are displayed with spaces (e.g. "abcd efgh ijkl mnop")
  if (isGmailSmtpHost(host)) {
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed;
}

export function resolveSmtpFromEmail(cfg: SmtpConfig, override?: string): string {
  const candidate = String(override || cfg.fromEmail || "").trim();
  if (
    isGmailSmtpHost(cfg.host) &&
    cfg.user &&
    (!candidate ||
      candidate.toLowerCase() === "noreply@paygigs.online" ||
      candidate.toLowerCase() === "noreply@tasknest.name.ng")
  ) {
    return cfg.user;
  }
  return candidate || cfg.user || SENDER_EMAIL;
}

export function setMemorySmtpConfig(partial: Partial<SmtpConfig>): void {
  if (partial.host !== undefined) {
    const rawHost = String(partial.host).trim();
    if (rawHost.includes("@") && !partial.user && !memoryState.smtp.user) {
      memoryState.smtp.user = rawHost;
    }
    memoryState.smtp.host = normalizeSmtpHost(rawHost);
  }
  if (partial.port !== undefined) memoryState.smtp.port = normalizeSmtpPort(partial.port);
  if (partial.secure !== undefined) memoryState.smtp.secure = Boolean(partial.secure);
  if (partial.user !== undefined) memoryState.smtp.user = String(partial.user).trim();
  if (partial.pass !== undefined && partial.pass !== "") {
    const targetHost = partial.host ? normalizeSmtpHost(partial.host) : memoryState.smtp.host ?? "";
    memoryState.smtp.pass = normalizeSmtpPassword(targetHost, partial.pass);
  }
  if (partial.fromEmail !== undefined) memoryState.smtp.fromEmail = String(partial.fromEmail).trim();
  if (partial.fromName !== undefined) memoryState.smtp.fromName = String(partial.fromName).trim();
}

export function normalizeProvider(val: unknown): EmailProvider | null {
  const s = String(val || "").toLowerCase().trim();
  if (s === "brevo") return "brevo";
  if (s === "smtp") return "smtp";
  return null;
}

export function parseProviderOrder(_raw?: unknown): EmailProvider[] {
  return ["brevo", "smtp"];
}

function isPlaceholderSender(email: string): boolean {
  const lower = String(email || "").trim().toLowerCase();
  return !lower || lower === "noreply@paygigs.online" || lower === "noreply@tasknest.name.ng";
}

function parseFromHeader(raw: string): { name: string; email: string } {
  const cleaned = String(raw || "").trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return { name: "", email: "" };
  const match = cleaned.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  if (cleaned.includes("@")) {
    return { name: "", email: cleaned };
  }
  return { name: "", email: "" };
}

export async function getBrevoConfig(): Promise<BrevoConfig> {
  const envKey = (process.env.BREVO_API_KEY || "").trim();
  const envSenderRaw = (process.env.BREVO_SENDER_EMAIL || "").trim();
  const envSenderParsed = parseFromHeader(envSenderRaw);
  const envFromRaw = (process.env.SMTP_FROM || process.env.FROM_EMAIL || "").trim();
  const envFromParsed = parseFromHeader(envFromRaw);
  const envGoogleEmail = (process.env.GOOGLE_EMAIL || process.env.SMTP_USER || "").trim();
  const envSenderName = (process.env.BREVO_SENDER_NAME || envSenderParsed.name || envFromParsed.name || "").trim();

  let dbKey = "";
  let dbSenderEmail = "";
  let dbSenderName = "";
  let dbSmtpFromEmail = "";
  let dbSmtpFromName = "";
  let dbSmtpUser = "";

  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        const res = await pool
          .query(
            `SELECT brevo_api_key, brevo_sender_email, brevo_sender_name,
                    smtp_from_email, smtp_from_name, smtp_user, sender_email, sender_name
             FROM email_settings WHERE id = 1 LIMIT 1`
          )
          .catch(() =>
            pool
              .query(
                `SELECT smtp_from_email, smtp_from_name, smtp_user, sender_email, sender_name
                 FROM email_settings WHERE id = 1 LIMIT 1`
              )
              .catch(() => null)
          );
        const row = res?.rows?.[0];
        if (row) {
          dbKey = row.brevo_api_key ? String(row.brevo_api_key).trim() : "";
          dbSenderEmail = row.brevo_sender_email ? String(row.brevo_sender_email).trim() : "";
          dbSenderName = row.brevo_sender_name ? String(row.brevo_sender_name).trim() : "";
          dbSmtpFromEmail = String(row.smtp_from_email || row.sender_email || "").trim();
          dbSmtpFromName = String(row.smtp_from_name || row.sender_name || "").trim();
          dbSmtpUser = String(row.smtp_user || "").trim();
        }
      }
    } catch {
      // fall through
    }
  }

  let apiKey = "";
  let source: BrevoConfig["source"] = "none";
  if (dbKey) {
    apiKey = dbKey;
    source = "database";
  } else if (memoryState.brevo.apiKey) {
    apiKey = memoryState.brevo.apiKey;
    source = "memory";
  } else if (envKey) {
    apiKey = envKey;
    source = "env";
  }

  const candidateSender =
    dbSenderEmail ||
    memoryState.brevo.senderEmail ||
    envSenderParsed.email ||
    (!isPlaceholderSender(dbSmtpFromEmail) ? dbSmtpFromEmail : "") ||
    (!isPlaceholderSender(envFromParsed.email) ? envFromParsed.email : "") ||
    envGoogleEmail ||
    dbSmtpUser ||
    dbSmtpFromEmail ||
    envFromParsed.email ||
    SENDER_EMAIL;

  const senderName =
    dbSenderName ||
    memoryState.brevo.senderName ||
    envSenderName ||
    dbSmtpFromName ||
    SENDER_NAME;

  return {
    apiKey,
    senderEmail: candidateSender,
    senderName,
    source,
  };
}

function getEnvSmtpConfig(): SmtpConfig {
  const googleEmail = (process.env.GOOGLE_EMAIL || "").trim();
  const googlePass = (process.env.GOOGLE_PASSWORD || "").trim();
  const rawSmtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();

  const user = smtpUser || googleEmail;
  const pass = smtpPass || googlePass;
  const resolvedHost = rawSmtpHost
    ? normalizeSmtpHost(rawSmtpHost)
    : googleEmail && googlePass
    ? "smtp.gmail.com"
    : user.toLowerCase().endsWith("@gmail.com") || user.toLowerCase().endsWith("@googlemail.com")
    ? "smtp.gmail.com"
    : "";

  const rawFrom = (process.env.SMTP_FROM || process.env.FROM_EMAIL || "").trim().replace(/^["']|["']$/g, "");
  let fromEmail = user || SENDER_EMAIL;
  let fromName = SENDER_NAME;
  if (rawFrom) {
    const match = rawFrom.match(/^(.*)<([^>]+)>$/);
    if (match) {
      fromName = match[1].trim() || SENDER_NAME;
      fromEmail = match[2].trim() || user || SENDER_EMAIL;
    } else if (rawFrom.includes("@")) {
      fromEmail = rawFrom;
    }
  }
  const port = normalizeSmtpPort(process.env.SMTP_PORT || 587, 587);
  const secureEnv = String(process.env.SMTP_SECURE || "").toLowerCase().trim();
  const secure = normalizeSmtpSecure(port, secureEnv === "true" || secureEnv === "1" || port === 465);

  return {
    host: resolvedHost,
    port,
    secure,
    user,
    pass,
    fromEmail,
    fromName,
  };
}

export async function getSmtpConfig(): Promise<SmtpConfig> {
  const envCfg = getEnvSmtpConfig();
  let dbCfg: Partial<SmtpConfig> = {};

  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        const res = await pool
          .query(
            `SELECT smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from_email, smtp_from_name, sender_email, sender_name
             FROM email_settings WHERE id = 1 LIMIT 1`
          )
          .catch(() => null);
        const row = res?.rows?.[0];
        if (row) {
          const rawDbHost = row.smtp_host ? String(row.smtp_host).trim() : "";
          const rawDbUser = row.smtp_user ? String(row.smtp_user).trim() : "";
          const normalizedHost = normalizeSmtpHost(rawDbHost);
          const inferredUser =
            rawDbUser ||
            (rawDbHost.includes("@") ? rawDbHost : "");

          // Auto-heal mistakenly saved Gmail address in smtp_host column
          if (rawDbHost.includes("@") && normalizedHost === "smtp.gmail.com" && normalizedHost !== rawDbHost) {
            pool
              .query(
                `UPDATE email_settings SET smtp_host = $1, smtp_user = COALESCE(NULLIF(smtp_user, ''), $2), updated_at = now() WHERE id = 1`,
                [normalizedHost, rawDbHost]
              )
              .catch(() => null);
          }

          dbCfg = {
            host: normalizedHost,
            port: row.smtp_port ? Number(row.smtp_port) : undefined,
            secure: typeof row.smtp_secure === "boolean" ? row.smtp_secure : undefined,
            user: inferredUser,
            pass: row.smtp_pass ? String(row.smtp_pass) : "",
            fromEmail: row.smtp_from_email ? String(row.smtp_from_email).trim() : row.sender_email || undefined,
            fromName: row.smtp_from_name ? String(row.smtp_from_name).trim() : row.sender_name || undefined,
          };
        }
      }
    } catch {
      // fall through
    }
  }

  const host = normalizeSmtpHost(dbCfg.host || memoryState.smtp.host || envCfg.host);
  const port = normalizeSmtpPort(dbCfg.port ?? memoryState.smtp.port ?? envCfg.port, 587);
  const rawSecure = dbCfg.host
    ? dbCfg.secure
    : memoryState.smtp.host
    ? memoryState.smtp.secure
    : envCfg.secure;
  const secure = normalizeSmtpSecure(port, rawSecure);
  const user = dbCfg.user || memoryState.smtp.user || envCfg.user;
  const pass = normalizeSmtpPassword(host, dbCfg.pass || memoryState.smtp.pass || envCfg.pass);
  const fromEmail = dbCfg.fromEmail || memoryState.smtp.fromEmail || envCfg.fromEmail || user || SENDER_EMAIL;
  const fromName = dbCfg.fromName || memoryState.smtp.fromName || envCfg.fromName || SENDER_NAME;

  return { host, port, secure, user, pass, fromEmail, fromName };
}

export async function isProviderConfigured(provider?: EmailProvider): Promise<boolean> {
  if (provider === "brevo") {
    const brevo = await getBrevoConfig();
    return Boolean(brevo.apiKey);
  }
  if (provider === "smtp") {
    const smtp = await getSmtpConfig();
    return Boolean(smtp.host && smtp.user && smtp.pass);
  }
  const [brevo, smtp] = await Promise.all([getBrevoConfig(), getSmtpConfig()]);
  return Boolean(brevo.apiKey || (smtp.host && smtp.user && smtp.pass));
}

async function resetDailyCountersIfNewDay(row: any): Promise<{
  sentToday: Record<EmailProvider, number>;
  exhaustedProviders: EmailProvider[];
  activeProvider: EmailProvider;
  quotaResetDate: string;
}> {
  const today = getUtcToday();
  const dbDate = row?.quota_reset_date ? String(row.quota_reset_date) : "";

  if (dbDate !== today) {
    memoryState.sentToday = { smtp: 0 };
    memoryState.exhaustedProviders = [];
    memoryState.quotaResetDate = today;
    memoryState.activeProvider = "smtp";

    if (process.env.DATABASE_URL) {
      try {
        const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
        if (pool) {
          await pool
            .query(
              `UPDATE email_settings
               SET smtp_sent_today = 0,
                   exhausted_providers = '',
                   quota_reset_date = $1,
                   provider_order = 'brevo,smtp',
                   updated_at = now()
               WHERE id = 1`,
              [today]
            )
            .catch(() => null);
        }
      } catch {}
    }

    return {
      sentToday: { smtp: 0 },
      exhaustedProviders: [],
      activeProvider: "smtp",
      quotaResetDate: today,
    };
  }

  return {
    sentToday: {
      smtp: Number(row?.smtp_sent_today || 0),
    },
    exhaustedProviders: [],
    activeProvider: "smtp",
    quotaResetDate: today,
  };
}

export async function getEmailFailoverState(): Promise<EmailFailoverState> {
  const today = getUtcToday();
  if (memoryState.quotaResetDate !== today) {
    memoryState.sentToday = { smtp: 0 };
    memoryState.exhaustedProviders = [];
    memoryState.quotaResetDate = today;
  }

  let row: any = null;
  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        const res = await pool.query("SELECT * FROM email_settings WHERE id = 1 LIMIT 1").catch(() => null);
        row = res?.rows?.[0] || null;
      }
    } catch {}
  }

  const [smtp, brevo] = await Promise.all([getSmtpConfig(), getBrevoConfig()]);
  const effectiveProvider: EmailProvider = brevo.apiKey ? "brevo" : "smtp";
  const brevoSummary = {
    configured: Boolean(brevo.apiKey),
    keyConfigured: Boolean(brevo.apiKey),
    keyPreview: maskApiKey(brevo.apiKey),
    senderEmail: brevo.senderEmail,
    senderName: brevo.senderName,
    source: brevo.source,
  };

  if (row) {
    const daily = await resetDailyCountersIfNewDay(row);
    memoryState.activeProvider = effectiveProvider;
    memoryState.providerOrder = ["brevo", "smtp"];
    memoryState.fallbackEnabled = false;
    memoryState.limits = {
      smtp: Number(row.smtp_daily_limit || 500),
    };
    memoryState.sentToday = daily.sentToday;
    memoryState.exhaustedProviders = [];
    memoryState.lastFailoverReason = null;
    memoryState.lastFailoverAt = null;

    return {
      activeProvider: effectiveProvider,
      providerOrder: ["brevo", "smtp"],
      fallbackEnabled: false,
      senderEmail: effectiveProvider === "brevo" ? brevo.senderEmail : smtp.fromEmail || row.sender_email || SENDER_EMAIL,
      senderName: effectiveProvider === "brevo" ? brevo.senderName : smtp.fromName || row.sender_name || SENDER_NAME,
      limits: memoryState.limits,
      sentToday: daily.sentToday,
      exhaustedProviders: [],
      quotaResetDate: daily.quotaResetDate,
      lastFailoverReason: null,
      lastFailoverAt: null,
      brevo: brevoSummary,
      smtp: {
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        user: smtp.user,
        fromEmail: smtp.fromEmail,
        fromName: smtp.fromName,
        passConfigured: Boolean(smtp.pass),
      },
    };
  }

  return {
    activeProvider: effectiveProvider,
    providerOrder: ["brevo", "smtp"],
    fallbackEnabled: false,
    senderEmail: effectiveProvider === "brevo" ? brevo.senderEmail : smtp.fromEmail || SENDER_EMAIL,
    senderName: effectiveProvider === "brevo" ? brevo.senderName : smtp.fromName || SENDER_NAME,
    limits: memoryState.limits,
    sentToday: memoryState.sentToday,
    exhaustedProviders: [],
    quotaResetDate: memoryState.quotaResetDate,
    lastFailoverReason: null,
    lastFailoverAt: null,
    brevo: brevoSummary,
    smtp: {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      user: smtp.user,
      fromEmail: smtp.fromEmail,
      fromName: smtp.fromName,
      passConfigured: Boolean(smtp.pass),
    },
  };
}

export async function getActiveEmailProvider(): Promise<EmailProvider> {
  const brevo = await getBrevoConfig();
  return brevo.apiKey ? "brevo" : "smtp";
}

export async function setActiveEmailProvider(
  provider: EmailProvider = "brevo",
  _options?: { clearExhaustedForProvider?: boolean; failoverReason?: string | null }
): Promise<void> {
  const normalized: EmailProvider = provider === "brevo" ? "brevo" : "smtp";
  memoryState.activeProvider = normalized;
  memoryState.providerOrder = ["brevo", "smtp"];
  memoryState.exhaustedProviders = [];

  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        await pool
          .query(
            `INSERT INTO email_settings (id, active_provider, provider_order, fallback_enabled, exhausted_providers, quota_reset_date, updated_at)
             VALUES (1, $2, 'brevo,smtp', false, '', $1, now())
             ON CONFLICT (id) DO UPDATE SET
               active_provider = $2,
               provider_order = 'brevo,smtp',
               fallback_enabled = false,
               exhausted_providers = '',
               quota_reset_date = COALESCE(email_settings.quota_reset_date, $1),
               updated_at = now()`,
            [getUtcToday(), normalized]
          )
          .catch(() => null);

        await pool
          .query(
            `INSERT INTO settings (key, value, updated_at)
             VALUES ('active_email_provider', $1, now())
             ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`,
            [normalized]
          )
          .catch(() => null);
      }
    } catch {
      // Continue even if database write fails
    }
  }
}

async function recordSuccessfulSend(): Promise<void> {
  const today = getUtcToday();
  if (memoryState.quotaResetDate !== today) {
    memoryState.sentToday = { smtp: 0 };
    memoryState.quotaResetDate = today;
  }
  memoryState.sentToday.smtp = (memoryState.sentToday.smtp || 0) + 1;

  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        await pool
          .query(
            `UPDATE email_settings
             SET smtp_sent_today = CASE WHEN quota_reset_date = $1 THEN COALESCE(smtp_sent_today, 0) + 1 ELSE 1 END,
                 quota_reset_date = $1,
                 updated_at = now()
             WHERE id = 1`,
            [today]
          )
          .catch(() => null);
      }
    } catch {}
  }
}

function normalizeBccList(bcc: string | string[] | undefined, toList: string[]): string[] {
  if (!bcc) return [];
  const rawList = Array.isArray(bcc) ? bcc : [bcc];
  const toLower = new Set(toList.map((t) => String(t || "").trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = String(item || "").trim();
    const lower = clean.toLowerCase();
    if (!clean || !clean.includes("@") || toLower.has(lower) || seen.has(lower)) continue;
    seen.add(lower);
    out.push(clean);
  }
  return out;
}

function createSmtpTransporter(cfg: SmtpConfig) {
  const port = normalizeSmtpPort(cfg.port, 587);
  const secure = normalizeSmtpSecure(port, cfg.secure);
  const pass = normalizeSmtpPassword(cfg.host, cfg.pass);
  return nodemailer.createTransport({
    host: cfg.host,
    port,
    secure,
    requireTLS: !secure && (port === 587 || port === 2525),
    auth: {
      user: cfg.user,
      pass,
    },
    family: 4,
    connectionTimeout: 20000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    tls: {
      rejectUnauthorized: true,
      minVersion: "TLSv1.2",
      servername: cfg.host,
    },
  } as any);
}

export function formatSmtpError(err: any, cfg: Partial<SmtpConfig>): string {
  const raw = String(err?.response || err?.message || err || "SMTP connection failed");
  const lower = raw.toLowerCase();
  const code = String(err?.code || "").toUpperCase();
  const host = String(cfg.host || "");
  const port = cfg.port || 587;

  if (
    code === "EAUTH" ||
    lower.includes("535") ||
    lower.includes("username and password not accepted") ||
    lower.includes("invalid login")
  ) {
    if (isGmailSmtpHost(host)) {
      return `SMTP authentication failed (${raw}). For Gmail, enable 2-Step Verification and use a 16-character App Password instead of your regular password.`;
    }
    return `SMTP authentication failed (${raw}). Double-check your SMTP username and password.`;
  }
  if (
    lower.includes("wrong version number") ||
    lower.includes("ssl routines") ||
    (lower.includes("tls") && lower.includes("handshake"))
  ) {
    return `SMTP encryption mismatch on ${host}:${port} (${raw}). Use Port 465 with SSL/TLS or Port 587 with STARTTLS.`;
  }
  if (code === "ETIMEDOUT" || code === "ENETUNREACH" || code === "ECONNREFUSED" || lower.includes("timeout")) {
    return `Could not reach ${host}:${port} (${raw}). Some hosts (including Render Free Tier) block outbound SMTP ports 25, 465, and 587 — try port 2525 (if your SMTP host supports it) or upgrade your hosting plan.`;
  }
  if (code === "ENOTFOUND" || lower.includes("enotfound")) {
    if (host.includes("@")) {
      return `Invalid SMTP Host "${host}" — enter a mail server hostname like smtp.gmail.com, not an email address.`;
    }
    return `Could not resolve SMTP Host "${host}" (${raw}). Check for typos (for Gmail, use smtp.gmail.com).`;
  }
  if (
    lower.includes("550") ||
    lower.includes("553") ||
    lower.includes("sender address rejected") ||
    lower.includes("mail from")
  ) {
    return `SMTP sender rejected (${raw}). Set "Sender From Email" to match your authenticated SMTP username (${cfg.user || "your email"}).`;
  }
  return raw;
}

export async function verifySmtpConnection(override?: Partial<SmtpConfig>): Promise<{
  ok: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  fromEmail: string;
  latencyMs: number;
}> {
  const saved = await getSmtpConfig();
  const rawHost = String(override?.host || saved.host || "").trim();
  const host = normalizeSmtpHost(rawHost);
  const port = normalizeSmtpPort(override?.port ?? saved.port, 587);
  const secure = normalizeSmtpSecure(port, override?.secure ?? saved.secure);
  const overrideUser = override?.user !== undefined ? String(override.user).trim() : "";
  const user = overrideUser || saved.user || (rawHost.includes("@") ? rawHost : "");
  const passInput =
    override?.pass && !/^[•*]+$/.test(String(override.pass).trim()) ? String(override.pass) : saved.pass;
  const pass = normalizeSmtpPassword(host, passInput);
  const overrideFromEmail = override?.fromEmail !== undefined ? String(override.fromEmail).trim() : "";
  const overrideFromName = override?.fromName !== undefined ? String(override.fromName).trim() : "";
  const cfg: SmtpConfig = {
    host,
    port,
    secure,
    user,
    pass,
    fromEmail: overrideFromEmail || saved.fromEmail || user || SENDER_EMAIL,
    fromName: overrideFromName || saved.fromName || SENDER_NAME,
  };

  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error("SMTP is not configured (host, username, and password are required)");
  }

  const started = Date.now();
  const transporter = createSmtpTransporter(cfg);
  try {
    await transporter.verify();
  } catch (err: any) {
    throw new Error(formatSmtpError(err, cfg));
  } finally {
    try {
      transporter.close();
    } catch {}
  }

  return {
    ok: true,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromEmail: resolveSmtpFromEmail(cfg),
    latencyMs: Date.now() - started,
  };
}

/**
 * Custom SMTP via Nodemailer (Gmail SMTP, Zoho, PrivateEmail, cPanel, etc.)
 */
export async function sendWithSmtp(options: SendEmailOptions): Promise<EmailSendResult> {
  const cfg = await getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error("SMTP is not configured (host, username, and password are required)");
  }

  const toList = Array.isArray(options.to) ? options.to : [options.to];
  const fromEmail = resolveSmtpFromEmail(cfg, options.fromEmail);
  const fromName = options.fromName || cfg.fromName || SENDER_NAME;

  const transporter = createSmtpTransporter(cfg);
  const bccList = normalizeBccList(options.bcc, toList);

  try {
    const info = await transporter.sendMail({
      from: `"${fromName.replace(/"/g, "")}" <${fromEmail}>`,
      to: toList.join(", "),
      subject: options.subject,
      html: options.html || (options.text ? `<p>${options.text}</p>` : undefined),
      text: options.text,
      headers: options.headers,
      replyTo: options.replyTo,
      ...(bccList.length > 0 ? { bcc: bccList } : {}),
    });

    await recordSuccessfulSend();

    return {
      success: true,
      provider: "smtp",
      messageId: info.messageId,
      fallbackUsed: false,
      data: {
        id: info.messageId,
        accepted: info.accepted,
        response: info.response,
        from: fromEmail,
        port: cfg.port,
        secure: cfg.secure,
      },
    };
  } catch (err: any) {
    throw new Error(formatSmtpError(err, cfg));
  } finally {
    try {
      transporter.close();
    } catch {}
  }
}

export function formatBrevoError(status: number, body: any, senderEmail?: string): string {
  const raw = String(body?.message || body?.code || body || `Brevo API error (${status})`).trim();
  const lower = raw.toLowerCase();

  if (status === 401 || status === 403 || lower.includes("key not found") || lower.includes("unauthorized")) {
    return `Brevo authentication failed (${raw}). Make sure you are using a Brevo v3 API key (starts with "xkeysib-"), not an SMTP key ("xsmtpsib-").`;
  }
  if (lower.includes("sender") || lower.includes("not valid") || lower.includes("not verified")) {
    return `Brevo sender rejected (${raw}). Verify "${senderEmail || "your sender email"}" in Brevo → Settings → Senders & IP, then try again.`;
  }
  return `Brevo API error (${status}): ${raw}`;
}

function escapeBasicHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Verifies Brevo HTTPS API connectivity (port 443) via GET /v3/account.
 */
export async function verifyBrevoConnection(override?: Partial<{ apiKey: string; senderEmail: string; senderName: string }>): Promise<{
  ok: boolean;
  accountEmail: string;
  companyName: string;
  planType: string;
  senderEmail: string;
  senderName: string;
  latencyMs: number;
}> {
  const saved = await getBrevoConfig();
  const overrideKey = override?.apiKey !== undefined ? String(override.apiKey).trim() : "";
  const apiKey =
    overrideKey && !/^[•*]+/.test(overrideKey) && !overrideKey.includes("••••")
      ? overrideKey
      : saved.apiKey;
  const senderEmail = (override?.senderEmail !== undefined ? String(override.senderEmail).trim() : "") || saved.senderEmail;
  const senderName = (override?.senderName !== undefined ? String(override.senderName).trim() : "") || saved.senderName;

  if (!apiKey) {
    throw new Error(
      "Brevo API key is not configured. Add BREVO_API_KEY in Render Environment or paste your xkeysib-... key in Admin → Email Settings."
    );
  }

  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(BREVO_ACCOUNT_URL, {
      method: "GET",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (err: any) {
    throw new Error(`Could not reach Brevo HTTPS API (api.brevo.com:443): ${err?.message || err}`);
  }

  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(formatBrevoError(res.status, data, senderEmail));
  }

  return {
    ok: true,
    accountEmail: String(data?.email || ""),
    companyName: String(data?.companyName || ""),
    planType: String(data?.plan?.[0]?.type || "free"),
    senderEmail,
    senderName,
    latencyMs: Date.now() - started,
  };
}

/**
 * Sends transactional email via Brevo HTTPS API (port 443).
 * Works on Render Free Tier where outbound SMTP ports (25, 465, 587) are blocked.
 */
export async function sendWithBrevo(options: SendEmailOptions): Promise<EmailSendResult> {
  const cfg = await getBrevoConfig();
  if (!cfg.apiKey) {
    throw new Error(
      "Brevo API key is not configured. Add BREVO_API_KEY in Render Environment or save it in Admin → Email Settings."
    );
  }

  const toRaw = Array.isArray(options.to) ? options.to : [options.to];
  const toList = toRaw.map((t) => String(t || "").trim()).filter((t) => t && t.includes("@"));
  if (toList.length === 0) {
    throw new Error("At least one valid recipient email address is required.");
  }

  const fromEmail = String(options.fromEmail || cfg.senderEmail || SENDER_EMAIL).trim();
  const fromName = String(options.fromName || cfg.senderName || SENDER_NAME).trim();
  const bccList = normalizeBccList(options.bcc, toList);

  const payload: Record<string, any> = {
    sender: { name: fromName, email: fromEmail },
    to: toList.map((email) => ({ email })),
    subject: options.subject,
    htmlContent: options.html || (options.text ? `<p>${escapeBasicHtml(options.text)}</p>` : "<p></p>"),
  };
  if (options.text) {
    payload.textContent = options.text;
  }
  if (bccList.length > 0) {
    payload.bcc = bccList.map((email) => ({ email }));
  }
  if (options.replyTo && String(options.replyTo).includes("@")) {
    payload.replyTo = { email: String(options.replyTo).trim() };
  }
  if (options.headers && Object.keys(options.headers).length > 0) {
    payload.headers = options.headers;
  }

  let res: Response;
  try {
    res = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": cfg.apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    throw new Error(`Could not reach Brevo HTTPS API (api.brevo.com:443): ${err?.message || err}`);
  }

  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(formatBrevoError(res.status, data, fromEmail));
  }

  await recordSuccessfulSend();

  return {
    success: true,
    provider: "brevo",
    messageId: data?.messageId,
    fallbackUsed: false,
    data: {
      id: data?.messageId,
      from: fromEmail,
      transport: "https-api",
    },
  };
}

/**
 * Dispatches email via Brevo HTTPS API (port 443) when BREVO_API_KEY is
 * configured; otherwise falls back to custom SMTP.
 */
export async function sendEmail(options: SendEmailOptions): Promise<EmailSendResult> {
  const brevo = await getBrevoConfig();
  if (brevo.apiKey) {
    return await sendWithBrevo(options);
  }
  return await sendWithSmtp(options);
}

export async function resetEmailQuotaCounters(_targetProvider?: EmailProvider): Promise<void> {
  const today = getUtcToday();
  memoryState.sentToday = { smtp: 0 };
  memoryState.exhaustedProviders = [];
  memoryState.lastFailoverReason = null;
  memoryState.lastFailoverAt = null;
  memoryState.quotaResetDate = today;

  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        await pool.query(
          `UPDATE email_settings
           SET smtp_sent_today = 0,
               exhausted_providers = '',
               last_failover_reason = NULL,
               last_failover_at = NULL,
               quota_reset_date = $1,
               updated_at = now()
           WHERE id = 1`,
          [today]
        );
      }
    } catch {}
  }
}

export default {
  sendWithBrevo,
  sendWithSmtp,
  sendEmail,
  getActiveEmailProvider,
  setActiveEmailProvider,
  getEmailFailoverState,
  resetEmailQuotaCounters,
  getBrevoConfig,
  verifyBrevoConnection,
  getSmtpConfig,
  verifySmtpConnection,
  SENDER_EMAIL,
  SENDER_NAME,
};
