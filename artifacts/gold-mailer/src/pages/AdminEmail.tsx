import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  Send,
  Sparkles,
  Zap,
  ShieldCheck,
  RefreshCw,
  Server,
  AlertCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Lock,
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

type EmailProviderId = "brevo" | "resend" | "smtp";

interface ProviderDetails {
  id: EmailProviderId;
  name: string;
  dailyLimit: number;
  sentToday?: number;
  exhausted?: boolean;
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
  activeProvider: EmailProviderId;
  providerOrder: EmailProviderId[];
  fallbackEnabled: boolean;
  senderEmail: string;
  senderName: string;
  domain: string;
  sentToday: Record<EmailProviderId, number>;
  limits: Record<EmailProviderId, number>;
  exhaustedProviders: EmailProviderId[];
  quotaResetDate: string;
  lastFailoverReason: string | null;
  lastFailoverAt: string | null;
  smtpConfig?: SmtpFormState;
  providers: {
    brevo: ProviderDetails;
    resend: ProviderDetails;
    smtp: ProviderDetails;
  };
  updatedAt: string;
}

const PROVIDER_LABELS: Record<EmailProviderId, string> = {
  brevo: "Brevo",
  resend: "Resend",
  smtp: "Custom SMTP",
};

export default function AdminEmail() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [testRecipient, setTestRecipient] = useState("partner@paygigs.online");
  const [testProviderChoice, setTestProviderChoice] = useState<"auto" | EmailProviderId>("auto");
  const [testResult, setTestResult] = useState<any | null>(null);
  const [showDnsGuide, setShowDnsGuide] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
    toast({ title: "Copied to clipboard", description: text });
  };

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
        throw new Error("Failed to load email settings");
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

  const toggleMutation = useMutation({
    mutationFn: async (newProvider: EmailProviderId) => {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({ activeProvider: newProvider, fallbackEnabled: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to switch provider");
      return data;
    },
    onSuccess: (_data, newProvider) => {
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Active Provider Updated",
        description: `Successfully switched active provider to ${PROVIDER_LABELS[newProvider]}.`,
      });
    },
    onError: (err: any) => {
      toast({
        title: "Update Failed",
        description: err.message || "Could not switch provider",
        variant: "destructive",
      });
    },
  });

  const saveSmtpMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          fallbackEnabled: true,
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
        title: "SMTP Configuration Saved",
        description: "Provider 3 (Custom SMTP) is ready for OTP verification failover.",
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

  const [verifyResult, setVerifyResult] = useState<{ success: boolean; message: string } | null>(null);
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
      if (!res.ok) throw new Error(data.error || "Failed to reset quotas");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Daily Quotas Reset",
        description: data.message || "All providers reset to 0 sent today.",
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
    mutationFn: async (overrideProvider?: "auto" | EmailProviderId) => {
      const choice = overrideProvider ?? testProviderChoice;
      const targetProvider = choice === "auto" ? undefined : choice;
      const res = await fetch("/api/admin/email-settings/test", {
        method: "POST",
        credentials: "include",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          to: testRecipient.trim(),
          provider: targetProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test email delivery failed");
      return data;
    },
    onSuccess: (data) => {
      setTestResult(data);
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Test Email Dispatched!",
        description: data.message || "Message processed successfully.",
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

  const activeProvider: EmailProviderId = settings?.activeProvider || "brevo";
  const isBrevoActive = activeProvider === "brevo";
  const isResendActive = activeProvider === "resend";
  const isSmtpActive = activeProvider === "smtp";
  const providerOrder = settings?.providerOrder || ["brevo", "resend", "smtp"];
  const sentToday = settings?.sentToday || { brevo: 0, resend: 0, smtp: 0 };
  const limits = settings?.limits || { brevo: 300, resend: 100, smtp: 500 };
  const exhausted = settings?.exhaustedProviders || [];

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
                <h1 className="text-xl font-black text-white">Email & SMTP Failover Manager</h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary border border-primary/30">
                  <ShieldCheck size={12} /> 3-Step Auto-Switch Active
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Provider 1 (Brevo) &rarr; Provider 2 (Resend) &rarr; Provider 3 (Custom SMTP) automatic quota failover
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
              <RotateCcw size={13} className="mr-1" /> Reset Quotas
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
              <Button size="sm" className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600">
                Back to Admin Panel
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* Active Provider Status Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-r from-[#141414] via-[#161616] to-[#121212] p-6 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-primary animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Currently Active Verification Provider
                </span>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-3xl font-black text-white">
                  {isBrevoActive ? "Brevo (Provider 1)" : isResendActive ? "Resend (Provider 2)" : "Custom SMTP (Provider 3)"}
                </h2>
                <span className="px-3 py-1 rounded-xl bg-primary/20 text-primary border border-primary/40 text-xs font-black uppercase">
                  {sentToday[activeProvider]} / {limits[activeProvider]} sent today
                </span>
              </div>
              <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
                Failover chain: <strong className="text-white">{providerOrder.map((p) => PROVIDER_LABELS[p]).join(" → ")}</strong>.
                When Provider 1 finishes its daily quota, PayGigs automatically switches to Provider 2; when Provider 2 finishes its quota, it automatically switches to Provider 3 (SMTP).
              </p>
              {settings?.lastFailoverReason && (
                <p className="text-xs text-amber-400 font-medium">
                  Last auto-switch: {settings.lastFailoverReason}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["brevo", "resend", "smtp"] as EmailProviderId[]).map((pid) => {
                const isAct = activeProvider === pid;
                return (
                  <Button
                    key={pid}
                    disabled={toggleMutation.isPending || isAct}
                    onClick={() => toggleMutation.mutate(pid)}
                    className={`font-black px-4 py-2 rounded-xl transition text-xs ${
                      isAct
                        ? "bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 cursor-default"
                        : "bg-[#1f1f1f] text-zinc-300 hover:text-foreground hover:border-primary/50 border border-[#333]"
                    }`}
                  >
                    {isAct && <Check size={14} className="mr-1" />}
                    {isAct ? `${PROVIDER_LABELS[pid]} Active` : `Use ${PROVIDER_LABELS[pid]}`}
                  </Button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Three Provider Cards Grid */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Card 1: Brevo */}
          <div
            className={`rounded-3xl p-6 border transition-all flex flex-col justify-between ${
              isBrevoActive
                ? "bg-card border-primary/50 shadow-[0_0_30px_rgba(0,255,136,0.1)] ring-1 ring-primary/30"
                : "bg-card border-border hover:border-[#383838]"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center">
                    <Mail size={22} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-blue-400">Provider 1</span>
                    <h3 className="text-lg font-black text-white">Brevo</h3>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-black bg-blue-500/15 text-blue-400 border border-blue-500/30">
                    {sentToday.brevo} / {limits.brevo}
                  </span>
                  {exhausted.includes("brevo") ? (
                    <p className="text-[10px] text-amber-400 font-bold mt-1">Quota Finished</p>
                  ) : isBrevoActive ? (
                    <p className="text-[10px] text-primary font-bold mt-1">● Active Primary</p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl bg-background border border-[#222] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender:</span>
                  <span className="font-mono text-zinc-200">noreply@paygigs.online</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-500">Auto-Next:</span>
                  <span className="font-bold text-zinc-200">Resend (Provider 2)</span>
                </div>
              </div>

              <div className="rounded-2xl bg-amber-500/5 border border-amber-500/20 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>Brevo DNS Records</span>
                  <button
                    type="button"
                    onClick={() => setShowDnsGuide(!showDnsGuide)}
                    className="text-[11px] underline text-amber-400 hover:text-amber-200 flex items-center gap-0.5"
                  >
                    {showDnsGuide ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    {showDnsGuide ? "Hide" : "Show"}
                  </button>
                </div>
                {showDnsGuide && (
                  <div className="space-y-2 pt-1 font-mono text-[10px]">
                    <div className="p-2 rounded bg-black/50 border border-zinc-800 flex justify-between items-center">
                      <span className="truncate">v=spf1 include:spf.brevo.com ~all</span>
                      <button
                        onClick={() => copyToClipboard("v=spf1 include:spf.brevo.com ~all", "spf")}
                        className="text-zinc-400 hover:text-foreground ml-2"
                      >
                        {copiedKey === "spf" ? <Check size={12} className="text-primary" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-[#222] flex gap-2">
              <Button
                disabled={isBrevoActive || toggleMutation.isPending}
                onClick={() => toggleMutation.mutate("brevo")}
                className={`flex-1 font-black rounded-xl h-10 text-xs ${
                  isBrevoActive
                    ? "bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 cursor-default"
                    : "bg-muted text-white hover:border-primary/50 border border-[#333]"
                }`}
              >
                {isBrevoActive ? "✓ Active" : "Activate Brevo"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTestProviderChoice("brevo");
                  testMutation.mutate("brevo");
                }}
                disabled={testMutation.isPending}
                className="border-[#2e2e2e] bg-card hover:border-blue-500/50 text-xs px-3 h-10"
              >
                Test
              </Button>
            </div>
          </div>

          {/* Card 2: Resend */}
          <div
            className={`rounded-3xl p-6 border transition-all flex flex-col justify-between ${
              isResendActive
                ? "bg-card border-primary/50 shadow-[0_0_30px_rgba(0,255,136,0.1)] ring-1 ring-primary/30"
                : "bg-card border-border hover:border-[#383838]"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-primary border border-primary/20 flex items-center justify-center">
                    <Zap size={22} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-primary">Provider 2</span>
                    <h3 className="text-lg font-black text-white">Resend</h3>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-primary border border-primary/30">
                    {sentToday.resend} / {limits.resend}
                  </span>
                  {exhausted.includes("resend") ? (
                    <p className="text-[10px] text-amber-400 font-bold mt-1">Quota Finished</p>
                  ) : isResendActive ? (
                    <p className="text-[10px] text-primary font-bold mt-1">● Active Primary</p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl bg-background border border-[#222] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender:</span>
                  <span className="font-mono text-zinc-200">noreply@paygigs.online</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-500">Auto-Next:</span>
                  <span className="font-bold text-purple-300">Custom SMTP (Provider 3)</span>
                </div>
              </div>

              <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-3 space-y-1 text-xs">
                <p className="font-bold text-zinc-300 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-primary" /> Mid-Tier Failover
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Automatically takes over when Brevo reaches its 300/day limit, and auto-switches to SMTP when Resend hits 100/day.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-[#222] flex gap-2">
              <Button
                disabled={isResendActive || toggleMutation.isPending}
                onClick={() => toggleMutation.mutate("resend")}
                className={`flex-1 font-black rounded-xl h-10 text-xs ${
                  isResendActive
                    ? "bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 cursor-default"
                    : "bg-muted text-white hover:border-primary/50 border border-[#333]"
                }`}
              >
                {isResendActive ? "✓ Active" : "Activate Resend"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTestProviderChoice("resend");
                  testMutation.mutate("resend");
                }}
                disabled={testMutation.isPending}
                className="border-[#2e2e2e] bg-card hover:border-primary/50 text-xs px-3 h-10"
              >
                Test
              </Button>
            </div>
          </div>

          {/* Card 3: Custom SMTP */}
          <div
            className={`rounded-3xl p-6 border transition-all flex flex-col justify-between ${
              isSmtpActive
                ? "bg-card border-primary/50 shadow-[0_0_30px_rgba(0,255,136,0.1)] ring-1 ring-primary/30"
                : "bg-card border-border hover:border-[#383838]"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center justify-center">
                    <Server size={22} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-purple-400">Provider 3</span>
                    <h3 className="text-lg font-black text-white">Custom SMTP</h3>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-black bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    {sentToday.smtp} / {limits.smtp}
                  </span>
                  {settings?.providers?.smtp?.configured ? (
                    <p className="text-[10px] text-primary font-bold mt-1">● Configured</p>
                  ) : (
                    <p className="text-[10px] text-amber-400 font-bold mt-1">Setup Needed</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-background border border-[#222] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">SMTP Host:</span>
                  <span className="font-mono text-zinc-200 truncate max-w-[160px]">
                    {settings?.smtpConfig?.host || "Not set"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-500">Username:</span>
                  <span className="font-mono text-zinc-200 truncate max-w-[160px]">
                    {settings?.smtpConfig?.user || "Not set"}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-purple-500/5 border border-purple-500/20 p-3 space-y-1 text-xs">
                <p className="font-bold text-purple-300 flex items-center gap-1.5">
                  <Lock size={13} /> 3rd Failover Safety Net
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Supports Gmail SMTP (smtp.gmail.com, App Password), Namecheap PrivateEmail, Zoho, or cPanel Webmail.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-[#222] flex gap-2">
              <Button
                disabled={isSmtpActive || toggleMutation.isPending || !settings?.providers?.smtp?.configured}
                onClick={() => toggleMutation.mutate("smtp")}
                className={`flex-1 font-black rounded-xl h-10 text-xs ${
                  isSmtpActive
                    ? "bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 cursor-default"
                    : "bg-muted text-white hover:border-primary/50 border border-[#333]"
                }`}
              >
                {isSmtpActive ? "✓ Active" : "Activate SMTP"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTestProviderChoice("smtp");
                  testMutation.mutate("smtp");
                }}
                disabled={testMutation.isPending || !settings?.providers?.smtp?.configured}
                className="border-[#2e2e2e] bg-card hover:border-purple-500/50 text-xs px-3 h-10"
              >
                Test
              </Button>
            </div>
          </div>
        </div>

        {/* SMTP Credentials Configuration Form */}
        <section className="rounded-3xl border border-border bg-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Server size={18} className="text-purple-400" /> Configure Provider 3 (SMTP Credentials)
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Used automatically for verification OTPs when Provider 1 and Provider 2 run out of quota.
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
            Tip: For Gmail (<span className="font-mono">smtp.gmail.com</span>), use a 16-character Google App Password (spaces are stripped automatically) and your Gmail address as the sender. Note: Render Free Tier blocks outbound SMTP ports 25/465/587 — use Brevo/Resend HTTP APIs or a paid plan if connections time out.
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={verifySmtpMutation.isPending || !smtpForm.host.trim() || !smtpForm.user.trim()}
              onClick={() => verifySmtpMutation.mutate()}
              className="border-purple-500/40 text-purple-300 hover:bg-purple-500/10 font-bold rounded-xl h-10 px-5 text-xs"
            >
              {verifySmtpMutation.isPending ? "Verifying..." : "Verify Connection"}
            </Button>
            <Button
              disabled={saveSmtpMutation.isPending || !smtpForm.host.trim() || !smtpForm.user.trim()}
              onClick={() => saveSmtpMutation.mutate()}
              className="bg-purple-600 hover:bg-purple-700 text-white font-extrabold rounded-xl h-10 px-6 text-xs"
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
                <h3 className="text-lg font-black text-white">Live Email Dispatch Test</h3>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Test individual providers or verify 3-tier automatic quota failover in real time
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4 pt-2">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-zinc-300">Recipient Email Address</label>
              <Input
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="name@example.com"
                className="bg-background border-[#2e2e2e] text-white text-sm h-11 rounded-xl focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">Dispatch Routing Mode</label>
              <select
                value={testProviderChoice}
                onChange={(e) => setTestProviderChoice(e.target.value as any)}
                className="w-full h-11 bg-background border border-[#2e2e2e] text-white text-xs font-medium rounded-xl px-3 outline-none focus:border-primary"
              >
                <option value="auto">Auto (Provider 1 → 2 → 3 Failover)</option>
                <option value="brevo">Direct Brevo Only</option>
                <option value="resend">Direct Resend Only</option>
                <option value="smtp">Direct Custom SMTP Only</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              disabled={testMutation.isPending || !testRecipient.trim()}
              onClick={() => testMutation.mutate(undefined)}
              className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 h-11 px-6 rounded-xl gap-2"
            >
              <Send size={15} className={testMutation.isPending ? "animate-pulse" : ""} />
              {testMutation.isPending ? "Dispatching Test Email..." : "Send Test Email"}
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
                    Provider Used: <strong className="text-white uppercase">{testResult.details.provider}</strong>
                  </p>
                  {testResult.details.messageId && (
                    <p>
                      Message ID: <span className="text-primary">{testResult.details.messageId}</span>
                    </p>
                  )}
                  {testResult.details.fallbackUsed && (
                    <p className="text-amber-400 font-bold">
                      ⚠️ Automatic failover switched provider to complete delivery.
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
                Automatically runs on schedule and respects each user&apos;s Settings &amp; Unsubscribe preferences.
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
                className="w-full bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-extrabold text-xs rounded-xl h-9"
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
                  <div key={i} className="flex items-start justify-between gap-3 text-xs border-b border-[#1c1c1c] last:border-0 pb-2 last:pb-0">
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
                  <div key={log.id} className="flex items-center justify-between gap-2 py-1 border-b border-[#1a1a1a] last:border-0">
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
              className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-extrabold rounded-xl h-10 px-6 text-xs gap-1.5"
            >
              <BellRing size={14} /> {sendPushMutation.isPending ? "Sending Push..." : "Broadcast Push Now"}
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
