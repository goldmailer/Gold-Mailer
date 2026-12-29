import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Send,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  Server,
  AlertCircle,
  RotateCcw,
  Globe,
  Briefcase,
  ClipboardList,
  BellRing,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return { "Content-Type": "application/json" };
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token") ||
    "";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

interface ProviderDetails {
  id: "smtp";
  name: string;
  dailyLimit: number;
  sentToday?: number;
  configured: boolean;
  senderEmail: string;
  senderName: string;
  endpoint: string;
  features: string[];
  domainNotice: string;
}

interface SmtpFormState {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
  passConfigured?: boolean;
}

interface EmailSettingsResponse {
  success: boolean;
  activeProvider: "smtp";
  senderEmail: string;
  senderName: string;
  domain: string;
  sentToday: { smtp: number };
  limits: { smtp: number };
  quotaResetDate: string;
  smtpConfig?: SmtpFormState;
  providers: {
    smtp: ProviderDetails;
  };
  updatedAt: string;
}

export default function AdminEmail() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [testRecipient, setTestRecipient] = useState("partner@paygigs.online");
  const [testResult, setTestResult] = useState<any | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ success: boolean; message: string } | null>(null);

  const [smtpForm, setSmtpForm] = useState<SmtpFormState>({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    user: "",
    pass: "",
    fromEmail: "noreply@paygigs.online",
    fromName: "PayGigs",
    passConfigured: false,
  });

  const {
    data: settings,
    isLoading,
    refetch,
  } = useQuery<EmailSettingsResponse>({
    queryKey: ["admin-email-settings"],
    queryFn: async () => {
      const res = await fetch("/api/admin/email-settings", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        throw new Error("Failed to load SMTP settings");
      }
      return res.json();
    },
  });

  useEffect(() => {
    if (settings?.smtpConfig) {
      setSmtpForm((prev) => ({
        ...prev,
        host: settings.smtpConfig?.host || prev.host || "smtp.gmail.com",
        port: settings.smtpConfig?.port || 587,
        secure: Boolean(settings.smtpConfig?.secure),
        user: settings.smtpConfig?.user || "",
        pass: "",
        fromEmail: settings.smtpConfig?.fromEmail || "noreply@paygigs.online",
        fromName: settings.smtpConfig?.fromName || "PayGigs",
        passConfigured: Boolean(settings.smtpConfig?.passConfigured),
      }));
    }
  }, [settings]);

  const saveSmtpMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          activeProvider: "smtp",
          smtpConfig: {
            host: smtpForm.host.trim(),
            port: Number(smtpForm.port) || 587,
            secure: Boolean(smtpForm.secure),
            user: smtpForm.user.trim(),
            pass: smtpForm.pass || undefined,
            fromEmail: smtpForm.fromEmail.trim() || smtpForm.user.trim(),
            fromName: smtpForm.fromName.trim() || "PayGigs",
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save SMTP settings");
      return data;
    },
    onSuccess: () => {
      setSmtpForm((prev) => ({ ...prev, pass: "" }));
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "SMTP Settings Saved",
        description: "Your SMTP server is saved and active for all outgoing emails.",
      });
    },
    onError: (err: any) => {
      toast({
        title: "SMTP Save Failed",
        description: err.message || "Could not save SMTP settings",
        variant: "destructive",
      });
    },
  });

  const verifySmtpMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/email-settings/verify-smtp", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          smtpConfig: {
            host: smtpForm.host.trim(),
            port: Number(smtpForm.port) || 587,
            secure: Boolean(smtpForm.secure),
            user: smtpForm.user.trim(),
            pass: smtpForm.pass || undefined,
            fromEmail: smtpForm.fromEmail.trim() || smtpForm.user.trim(),
            fromName: smtpForm.fromName.trim() || "PayGigs",
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "SMTP connection verification failed");
      return data;
    },
    onSuccess: (data) => {
      setVerifyResult({ success: true, message: data.message || "SMTP connection verified." });
      toast({ title: "SMTP Verified", description: data.message });
    },
    onError: (err: any) => {
      setVerifyResult({ success: false, message: err.message || "SMTP connection failed." });
      toast({
        title: "SMTP Verification Failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const resetQuotaMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/email-settings/reset-quota", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset daily counter");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Daily Counter Reset",
        description: data.message || "SMTP sent counter reset to 0.",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Reset Failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/email-settings/test", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          to: testRecipient.trim(),
          provider: "smtp",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "SMTP test email delivery failed");
      return data;
    },
    onSuccess: (data) => {
      setTestResult(data);
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Test Email Sent!",
        description: data.message || "Message dispatched via SMTP.",
      });
    },
    onError: (err: any) => {
      setTestResult({ success: false, error: err.message });
      toast({
        title: "Test Email Failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const {
    data: notifStatus,
    isLoading: loadingNotifStatus,
    refetch: refetchNotifStatus,
  } = useQuery<{
    subscribers: {
      totalVerified: number;
      surveys: number;
      tasksAndJobs: number;
      worldNews: number;
    };
    recentLogs: Array<{
      id: number;
      key: string;
      category: string;
      title: string;
      recipientCount: number;
      createdAt: string;
    }>;
    previewWorldNews: Array<{
      title: string;
      link: string;
      source: string;
      summary: string;
    }>;
  }>({
    queryKey: ["admin-notifications-status"],
    queryFn: async () => {
      const res = await fetch("/api/admin/notifications/status", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load broadcast status");
      return res.json();
    },
  });

  const broadcastMutation = useMutation({
    mutationFn: async (kind: "surveys" | "tasks-jobs" | "world-news") => {
      const res = await fetch(`/api/admin/notifications/send-${kind}`, {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Broadcast failed");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["admin-notifications-status"] });
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Broadcast Dispatched",
        description: data.message || "Notification emails dispatched successfully.",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Broadcast Failed",
        description: err.message || "Could not send notification broadcast",
        variant: "destructive",
      });
    },
  });

  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushUrl, setPushUrl] = useState("/tasks");

  const { data: pushStats, refetch: refetchPushStats } = useQuery<{
    totalSubscriptions: number;
    distinctUsers: number;
  }>({
    queryKey: ["admin-push-status"],
    queryFn: async () => {
      const res = await fetch("/api/admin/push/status", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load push stats");
      return res.json();
    },
  });

  const sendPushMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/push/send", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          title: pushTitle.trim(),
          body: pushBody.trim(),
          url: pushUrl,
          alsoInbox: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Push broadcast failed");
      return data;
    },
    onSuccess: (data) => {
      setPushTitle("");
      setPushBody("");
      refetchPushStats();
      toast({
        title: "Push Broadcast Sent",
        description: data.message || "Push notifications delivered.",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Push Broadcast Failed",
        description: err.message || "Could not send push notification",
        variant: "destructive",
      });
    },
  });

  const smtpConfigured = Boolean(settings?.providers?.smtp?.configured);
  const sentTodaySmtp = settings?.sentToday?.smtp ?? 0;
  const limitSmtp = settings?.limits?.smtp ?? 500;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Header */}
      <header className="border-b border-border bg-card/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/admin">
              <button className="p-2 rounded-xl bg-muted text-zinc-400 hover:text-foreground border border-[#2e2e2e] transition">
                <ArrowLeft size={17} />
              </button>
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-black text-white">SMTP Email Settings</h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary border border-primary/30">
                  <ShieldCheck size={12} /> SMTP Only
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                All verification codes, password resets, and notifications are sent exclusively via SMTP.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => resetQuotaMutation.mutate()}
              disabled={resetQuotaMutation.isPending}
              className="border-[#2e2e2e] bg-muted text-xs font-semibold hover:border-amber-500/50"
            >
              <RotateCcw size={13} className="mr-1" /> Reset Counter
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="border-[#2e2e2e] bg-muted text-xs font-semibold hover:border-primary/50"
            >
              <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} /> Refresh
            </Button>
            <Link href="/admin">
              <Button size="sm" className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold">
                Back to Admin Panel
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* SMTP Status Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-r from-[#141414] via-[#161616] to-[#121212] p-6 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${smtpConfigured ? "bg-primary animate-pulse" : "bg-amber-400"}`}
                />
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  {smtpConfigured ? "SMTP Ready" : "SMTP Setup Required"}
                </span>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-3xl font-black text-white">Custom SMTP</h2>
                <span className="px-3 py-1 rounded-xl bg-primary/20 text-primary border border-primary/40 text-xs font-black uppercase">
                  {sentTodaySmtp} / {limitSmtp} sent today
                </span>
              </div>
              <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
                {smtpConfigured
                  ? `Connected to ${settings?.smtpConfig?.host}:${settings?.smtpConfig?.port} (${settings?.smtpConfig?.secure ? "SSL/TLS" : "STARTTLS"}) as ${settings?.smtpConfig?.user}.`
                  : "Enter your SMTP host, port, username, and password/app password below to enable email delivery."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs min-w-[260px]">
              <div className="rounded-2xl bg-background/80 border border-[#242424] p-3">
                <span className="text-zinc-500 block">SMTP Host</span>
                <span className="font-mono text-zinc-100 truncate block mt-0.5">
                  {settings?.smtpConfig?.host || "Not set"}
                </span>
              </div>
              <div className="rounded-2xl bg-background/80 border border-[#242424] p-3">
                <span className="text-zinc-500 block">Username</span>
                <span className="font-mono text-zinc-100 truncate block mt-0.5">
                  {settings?.smtpConfig?.user || "Not set"}
                </span>
              </div>
              <div className="rounded-2xl bg-background/80 border border-[#242424] p-3">
                <span className="text-zinc-500 block">Port / TLS</span>
                <span className="font-mono text-zinc-100 block mt-0.5">
                  {settings?.smtpConfig?.port || 587} · {settings?.smtpConfig?.secure ? "SSL/TLS" : "STARTTLS"}
                </span>
              </div>
              <div className="rounded-2xl bg-background/80 border border-[#242424] p-3">
                <span className="text-zinc-500 block">Credentials</span>
                <span className={`font-bold block mt-0.5 ${smtpConfigured ? "text-primary" : "text-amber-400"}`}>
                  {smtpConfigured ? "Configured" : "Incomplete"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SMTP Credentials Configuration Form */}
        <section className="rounded-3xl border border-border bg-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Server size={18} className="text-primary" /> Configure SMTP Credentials
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Supports Gmail SMTP (App Password), Zoho, Namecheap PrivateEmail, cPanel Webmail, and any standard SMTP server.
              </p>
            </div>
            {smtpForm.passConfigured && (
              <span className="text-xs font-bold text-primary bg-primary/10 border border-primary/30 px-3 py-1 rounded-full">
                Password Saved Securely
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">SMTP Host</label>
              <Input
                value={smtpForm.host}
                onChange={(e) => setSmtpForm((p) => ({ ...p, host: e.target.value }))}
                placeholder="smtp.gmail.com"
                className="bg-background border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">SMTP Port</label>
              <Input
                type="number"
                value={smtpForm.port}
                onChange={(e) => {
                  const portVal = Number(e.target.value) || 587;
                  setSmtpForm((p) => ({
                    ...p,
                    port: portVal,
                    secure: portVal === 465 ? true : portVal === 587 || portVal === 2525 ? false : p.secure,
                  }));
                }}
                placeholder="587"
                className="bg-background border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">Encryption Mode</label>
              <select
                value={smtpForm.secure ? "ssl" : "starttls"}
                onChange={(e) => {
                  const isSsl = e.target.value === "ssl";
                  setSmtpForm((p) => ({
                    ...p,
                    secure: isSsl,
                    port: isSsl ? (p.port === 587 || p.port === 2525 ? 465 : p.port) : p.port === 465 ? 587 : p.port,
                  }));
                }}
                className="w-full h-10 bg-background border border-[#2e2e2e] text-white text-xs font-medium rounded-xl px-3"
              >
                <option value="starttls">STARTTLS (Port 587 - Recommended)</option>
                <option value="ssl">SSL / TLS (Port 465)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">SMTP Username / Email</label>
              <Input
                value={smtpForm.user}
                onChange={(e) => setSmtpForm((p) => ({ ...p, user: e.target.value }))}
                placeholder="youraccount@gmail.com"
                className="bg-background border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">
                SMTP Password / Gmail App Password
              </label>
              <Input
                type="password"
                value={smtpForm.pass}
                onChange={(e) => setSmtpForm((p) => ({ ...p, pass: e.target.value }))}
                placeholder={smtpForm.passConfigured ? "•••••••••••• (leave blank to keep)" : "Enter SMTP password"}
                className="bg-background border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">Sender From Email</label>
              <Input
                value={smtpForm.fromEmail}
                onChange={(e) => setSmtpForm((p) => ({ ...p, fromEmail: e.target.value }))}
                placeholder="noreply@paygigs.online"
                className="bg-background border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>
          </div>

          {verifyResult && (
            <div
              className={`rounded-2xl p-3.5 border text-xs ${
                verifyResult.success
                  ? "bg-primary/5 border-primary/30 text-primary"
                  : "bg-red-500/5 border-red-500/30 text-red-300"
              }`}
            >
              {verifyResult.message}
            </div>
          )}

          <p className="text-[11px] text-zinc-400">
            Tip: For Gmail (<span className="font-mono">smtp.gmail.com</span>), enable 2-Step Verification and use a 16-character Google App Password (spaces are stripped automatically) with your Gmail address as the sender. Note: Render Free Tier blocks outbound SMTP ports 25/465/587 — use port 2525 (if supported by your SMTP host) or a paid plan if connections time out.
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={verifySmtpMutation.isPending || !smtpForm.host.trim() || !smtpForm.user.trim()}
              onClick={() => verifySmtpMutation.mutate()}
              className="border-primary/40 text-primary hover:bg-primary/10 font-bold rounded-xl h-10 px-5 text-xs"
            >
              {verifySmtpMutation.isPending ? "Verifying..." : "Verify Connection"}
            </Button>
            <Button
              disabled={saveSmtpMutation.isPending || !smtpForm.host.trim() || !smtpForm.user.trim()}
              onClick={() => saveSmtpMutation.mutate()}
              className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold rounded-xl h-10 px-6 text-xs"
            >
              {saveSmtpMutation.isPending ? "Saving SMTP..." : "Save SMTP Settings"}
            </Button>
          </div>
        </section>

        {/* Live Test Email Dispatcher Console */}
        <section className="rounded-3xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-primary" />
                <h3 className="text-lg font-black text-white">Live SMTP Test</h3>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Send a real test email through your saved SMTP configuration.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2 items-end">
            <div className="space-y-1.5 flex-1 w-full">
              <label className="text-xs font-bold text-zinc-300">Recipient Email Address</label>
              <Input
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="name@example.com"
                className="bg-background border-[#2e2e2e] text-white text-sm h-11 rounded-xl focus:border-primary"
              />
            </div>

            <Button
              disabled={testMutation.isPending || !testRecipient.trim()}
              onClick={() => testMutation.mutate()}
              className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold h-11 px-6 rounded-xl gap-2 shrink-0"
            >
              <Send size={15} className={testMutation.isPending ? "animate-pulse" : ""} />
              {testMutation.isPending ? "Sending..." : "Send SMTP Test"}
            </Button>
          </div>

          {testResult && (
            <div
              className={`mt-4 rounded-2xl p-4 border text-xs font-mono space-y-1.5 ${
                testResult.success
                  ? "bg-primary/5 border-primary/30 text-zinc-200"
                  : "bg-red-500/5 border-red-500/30 text-red-300"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                {testResult.success ? (
                  <CheckCircle2 size={16} className="text-primary" />
                ) : (
                  <AlertCircle size={16} className="text-red-400" />
                )}
                <span>{testResult.success ? "Delivery Succeeded!" : "Delivery Failed"}</span>
              </div>
              <p className="text-zinc-400">{testResult.message || testResult.error}</p>
              {testResult.details && (
                <div className="pt-2 border-t border-zinc-800 text-[11px] text-zinc-400 space-y-1">
                  <p>
                    Provider Used: <strong className="text-white uppercase">SMTP</strong>
                  </p>
                  {testResult.details.messageId && (
                    <p>
                      Message ID: <span className="text-primary">{testResult.details.messageId}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Automated Email Broadcasts & Daily Random Worldwide News */}
        <section className="rounded-3xl border border-border bg-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Globe size={18} className="text-primary" />
                <h3 className="text-lg font-black text-white">
                  Surveys, Tasks &amp; Jobs, and Daily Random World News Emails
                </h3>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Automatically runs on schedule via SMTP and respects each user&apos;s Settings &amp; Unsubscribe preferences.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchNotifStatus()}
              disabled={loadingNotifStatus}
              className="border-[#2e2e2e] bg-muted text-xs font-semibold"
            >
              <RefreshCw size={13} className={loadingNotifStatus ? "animate-spin mr-1" : "mr-1"} /> Refresh Stats
            </Button>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-border bg-[#0f0f11] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-primary uppercase">Survey Alerts</span>
                  <ClipboardList size={16} className="text-primary" />
                </div>
                <p className="text-2xl font-black text-white">{notifStatus?.subscribers?.surveys ?? "—"}</p>
                <p className="text-[11px] text-zinc-400">Subscribed verified users · Auto-runs every 12h</p>
              </div>
              <Button
                size="sm"
                disabled={broadcastMutation.isPending}
                onClick={() => broadcastMutation.mutate("surveys")}
                className="w-full bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold text-xs rounded-xl h-9"
              >
                Send Survey Alert Now
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-[#0f0f11] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-blue-400 uppercase">Tasks &amp; Microjobs</span>
                  <Briefcase size={16} className="text-blue-400" />
                </div>
                <p className="text-2xl font-black text-white">{notifStatus?.subscribers?.tasksAndJobs ?? "—"}</p>
                <p className="text-[11px] text-zinc-400">Subscribed users · Sent on post + digest</p>
              </div>
              <Button
                size="sm"
                disabled={broadcastMutation.isPending}
                onClick={() => broadcastMutation.mutate("tasks-jobs")}
                className="w-full bg-blue-500 hover:bg-blue-600 text-white font-extrabold text-xs rounded-xl h-9"
              >
                Send Tasks &amp; Jobs Digest
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-[#0f0f11] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-amber-400 uppercase">Daily World News</span>
                  <Globe size={16} className="text-amber-400" />
                </div>
                <p className="text-2xl font-black text-white">{notifStatus?.subscribers?.worldNews ?? "—"}</p>
                <p className="text-[11px] text-zinc-400">Subscribed users · Random daily digest at 07:00 UTC</p>
              </div>
              <Button
                size="sm"
                disabled={broadcastMutation.isPending}
                onClick={() => broadcastMutation.mutate("world-news")}
                className="w-full bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs rounded-xl h-9"
              >
                Send Random World News
              </Button>
            </div>
          </div>

          {notifStatus?.previewWorldNews && notifStatus.previewWorldNews.length > 0 && (
            <div className="rounded-2xl border border-[#222] bg-background p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Live Random Worldwide News Preview
              </p>
              <div className="space-y-2">
                {notifStatus.previewWorldNews.slice(0, 4).map((art, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 text-xs border-b border-[#1c1c1c] last:border-0 pb-2 last:pb-0"
                  >
                    <div>
                      <span className="text-[10px] font-bold uppercase text-primary">{art.source}</span>
                      <p className="text-zinc-200 font-semibold leading-snug">{art.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {notifStatus?.recentLogs && notifStatus.recentLogs.length > 0 && (
            <div className="rounded-2xl border border-[#222] bg-background p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Recent Email Broadcasts</p>
              <div className="space-y-1.5 text-xs">
                {notifStatus.recentLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 py-1 border-b border-[#1a1a1a] last:border-0"
                  >
                    <span className="text-zinc-200 truncate">{log.title}</span>
                    <span className="text-primary font-bold shrink-0">{log.recipientCount} sent</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* PayGigs Web Push Notifications Broadcast */}
        <section className="rounded-3xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <BellRing size={18} className="text-primary" />
                <h3 className="text-lg font-black text-white">PayGigs Push Notifications</h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/15 text-primary border border-primary/30">
                  {pushStats?.totalSubscriptions ?? 0} Registered Devices
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Send real background Web Push alerts to subscribed users across desktop, mobile PWA, and browser.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchPushStats()}
              className="border-[#2e2e2e] bg-muted text-xs font-semibold"
            >
              <RefreshCw size={13} className="mr-1" /> Refresh Devices
            </Button>
          </div>

          <div className="grid md:grid-cols-3 gap-3">
            <Input
              value={pushTitle}
              onChange={(e) => setPushTitle(e.target.value)}
              placeholder="Push notification title..."
              className="md:col-span-2 bg-background border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
            />
            <select
              value={pushUrl}
              onChange={(e) => setPushUrl(e.target.value)}
              className="h-10 bg-background border border-[#2e2e2e] text-white text-xs font-medium rounded-xl px-3"
            >
              <option value="/tasks">Open Tasks (/tasks)</option>
              <option value="/microjobs">Open Microjobs (/microjobs)</option>
              <option value="/surveys">Open Surveys (/surveys)</option>
              <option value="/dashboard">Open Dashboard (/dashboard)</option>
              <option value="/inbox">Open Inbox (/inbox)</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={pushBody}
            onChange={(e) => setPushBody(e.target.value)}
            placeholder="Push notification message..."
            className="w-full rounded-xl bg-background border border-[#2e2e2e] text-white text-sm p-3 focus:outline-none focus:border-primary"
          />
          <div className="flex justify-end">
            <Button
              disabled={sendPushMutation.isPending || !pushTitle.trim() || !pushBody.trim()}
              onClick={() => sendPushMutation.mutate()}
              className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold rounded-xl h-10 px-6 text-xs gap-1.5"
            >
              <BellRing size={14} /> {sendPushMutation.isPending ? "Sending Push..." : "Broadcast Push Now"}
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
