/**
 * ============================================================================
 * PayGigs SMTP Email System
 * ============================================================================
 *
 * Uses custom SMTP via Nodemailer exclusively (Gmail App Password, Zoho,
 * Namecheap PrivateEmail, cPanel Webmail, Mailgun/Postmark SMTP, etc.).
 * Daily sent counters automatically reset at 00:00 UTC.
 */

import nodemailer from "nodemailer";

export type EmailProvider = "smtp";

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
  limits: Record<EmailProvider, number>;
  sentToday: Record<EmailProvider, number>;
  exhaustedProviders: EmailProvider[];
  quotaResetDate: string;
  lastFailoverReason: string | null;
  lastFailoverAt: string | null;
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
export const DEFAULT_PROVIDER_ORDER: EmailProvider[] = ["smtp"];

function getUtcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// In-memory cache & fallback when DB isn't attached
const memoryState: {
  activeProvider: EmailProvider;
  providerOrder: EmailProvider[];
  fallbackEnabled: boolean;
  limits: Record<EmailProvider, number>;
  sentToday: Record<EmailProvider, number>;
  exhaustedProviders: EmailProvider[];
  quotaResetDate: string;
  lastFailoverReason: string | null;
  lastFailoverAt: string | null;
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
  providerOrder: ["smtp"],
  fallbackEnabled: false,
  limits: { smtp: 500 },
  sentToday: { smtp: 0 },
  exhaustedProviders: [],
  quotaResetDate: getUtcToday(),
  lastFailoverReason: null,
  lastFailoverAt: null,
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
  if (s === "smtp") return "smtp";
  return null;
}

export function parseProviderOrder(_raw?: unknown): EmailProvider[] {
  return ["smtp"];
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

export async function isProviderConfigured(_provider: EmailProvider = "smtp"): Promise<boolean> {
  const smtp = await getSmtpConfig();
  return Boolean(smtp.host && smtp.user && smtp.pass);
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
                   active_provider = 'smtp',
                   provider_order = 'smtp',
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

  const smtp = await getSmtpConfig();

  if (row) {
    const daily = await resetDailyCountersIfNewDay(row);
    memoryState.activeProvider = "smtp";
    memoryState.providerOrder = ["smtp"];
    memoryState.fallbackEnabled = false;
    memoryState.limits = {
      smtp: Number(row.smtp_daily_limit || 500),
    };
    memoryState.sentToday = daily.sentToday;
    memoryState.exhaustedProviders = [];
    memoryState.lastFailoverReason = null;
    memoryState.lastFailoverAt = null;

    return {
      activeProvider: "smtp",
      providerOrder: ["smtp"],
      fallbackEnabled: false,
      senderEmail: smtp.fromEmail || row.sender_email || SENDER_EMAIL,
      senderName: smtp.fromName || row.sender_name || SENDER_NAME,
      limits: memoryState.limits,
      sentToday: daily.sentToday,
      exhaustedProviders: [],
      quotaResetDate: daily.quotaResetDate,
      lastFailoverReason: null,
      lastFailoverAt: null,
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
    activeProvider: "smtp",
    providerOrder: ["smtp"],
    fallbackEnabled: false,
    senderEmail: smtp.fromEmail || SENDER_EMAIL,
    senderName: smtp.fromName || SENDER_NAME,
    limits: memoryState.limits,
    sentToday: memoryState.sentToday,
    exhaustedProviders: [],
    quotaResetDate: memoryState.quotaResetDate,
    lastFailoverReason: null,
    lastFailoverAt: null,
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
  return "smtp";
}

export async function setActiveEmailProvider(
  _provider: EmailProvider = "smtp",
  _options?: { clearExhaustedForProvider?: boolean; failoverReason?: string | null }
): Promise<void> {
  memoryState.activeProvider = "smtp";
  memoryState.providerOrder = ["smtp"];
  memoryState.exhaustedProviders = [];

  if (process.env.DATABASE_URL) {
    try {
      const { pool } = await import("@workspace/db" as any).catch(() => ({ pool: null }));
      if (pool) {
        await pool
          .query(
            `INSERT INTO email_settings (id, active_provider, provider_order, fallback_enabled, exhausted_providers, quota_reset_date, updated_at)
             VALUES (1, 'smtp', 'smtp', false, '', $1, now())
             ON CONFLICT (id) DO UPDATE SET
               active_provider = 'smtp',
               provider_order = 'smtp',
               fallback_enabled = false,
               exhausted_providers = '',
               quota_reset_date = COALESCE(email_settings.quota_reset_date, $1),
               updated_at = now()`,
            [getUtcToday()]
          )
          .catch(() => null);

        await pool
          .query(
            `INSERT INTO settings (key, value, updated_at)
             VALUES ('active_email_provider', 'smtp', now())
             ON CONFLICT (key) DO UPDATE SET value = 'smtp', updated_at = now()`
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

/**
 * Dispatches email exclusively through the configured SMTP server.
 */
export async function sendEmail(options: SendEmailOptions): Promise<EmailSendResult> {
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
  sendWithSmtp,
  sendEmail,
  getActiveEmailProvider,
  setActiveEmailProvider,
  getEmailFailoverState,
  resetEmailQuotaCounters,
  getSmtpConfig,
  verifySmtpConnection,
  SENDER_EMAIL,
  SENDER_NAME,
};
