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

  const [testRecipient, setTestRecipient] = useState("1xemailsupportbox@gmail.com");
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
    fromEmail: "noreply@tasknest.name.ng",
    fromName: "TaskNest",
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
        fromEmail: settings.smtpConfig?.fromEmail || "noreply@tasknest.name.ng",
        fromName: settings.smtpConfig?.fromName || "TaskNest",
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
            fromName: smtpForm.fromName.trim() || "TaskNest",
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

  const activeProvider: EmailProviderId = settings?.activeProvider || "brevo";
  const isBrevoActive = activeProvider === "brevo";
  const isResendActive = activeProvider === "resend";
  const isSmtpActive = activeProvider === "smtp";
  const providerOrder = settings?.providerOrder || ["brevo", "resend", "smtp"];
  const sentToday = settings?.sentToday || { brevo: 0, resend: 0, smtp: 0 };
  const limits = settings?.limits || { brevo: 300, resend: 100, smtp: 500 };
  const exhausted = settings?.exhaustedProviders || [];

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Top Header */}
      <header className="border-b border-[#262626] bg-[#121212]/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/admin">
              <button className="p-2 rounded-xl bg-[#1c1c1c] text-zinc-400 hover:text-white border border-[#2e2e2e] transition">
                <ArrowLeft size={17} />
              </button>
            </Link>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-black text-white">Email & SMTP Failover Manager</h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#00ff88]/15 px-2.5 py-0.5 text-xs font-bold text-[#00ff88] border border-[#00ff88]/30">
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
              className="border-[#2e2e2e] bg-[#181818] text-xs font-semibold hover:border-amber-500/50"
            >
              <RotateCcw size={13} className="mr-1" /> Reset Quotas
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="border-[#2e2e2e] bg-[#181818] text-xs font-semibold hover:border-[#00ff88]/50"
            >
              <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} /> Refresh
            </Button>
            <Link href="/admin">
              <Button size="sm" className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77]">
                Back to Admin Panel
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* Active Provider Status Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-[#262626] bg-gradient-to-r from-[#141414] via-[#161616] to-[#121212] p-6 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#00ff88] animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#00ff88]">
                  Currently Active Verification Provider
                </span>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-3xl font-black text-white">
                  {isBrevoActive ? "Brevo (Provider 1)" : isResendActive ? "Resend (Provider 2)" : "Custom SMTP (Provider 3)"}
                </h2>
                <span className="px-3 py-1 rounded-xl bg-[#00ff88]/20 text-[#00ff88] border border-[#00ff88]/40 text-xs font-black uppercase">
                  {sentToday[activeProvider]} / {limits[activeProvider]} sent today
                </span>
              </div>
              <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
                Failover chain: <strong className="text-white">{providerOrder.map((p) => PROVIDER_LABELS[p]).join(" → ")}</strong>.
                When Provider 1 finishes its daily quota, TaskNest automatically switches to Provider 2; when Provider 2 finishes its quota, it automatically switches to Provider 3 (SMTP).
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
                        ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                        : "bg-[#1f1f1f] text-zinc-300 hover:text-white hover:border-[#00ff88]/50 border border-[#333]"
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
                ? "bg-[#141414] border-[#00ff88]/50 shadow-[0_0_30px_rgba(0,255,136,0.1)] ring-1 ring-[#00ff88]/30"
                : "bg-[#121212] border-[#262626] hover:border-[#383838]"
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
                    <p className="text-[10px] text-[#00ff88] font-bold mt-1">● Active Primary</p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender:</span>
                  <span className="font-mono text-zinc-200">noreply@tasknest.name.ng</span>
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
                        className="text-zinc-400 hover:text-white ml-2"
                      >
                        {copiedKey === "spf" ? <Check size={12} className="text-[#00ff88]" /> : <Copy size={12} />}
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
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1c1c1c] text-white hover:border-[#00ff88]/50 border border-[#333]"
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
                className="border-[#2e2e2e] bg-[#141414] hover:border-blue-500/50 text-xs px-3 h-10"
              >
                Test
              </Button>
            </div>
          </div>

          {/* Card 2: Resend */}
          <div
            className={`rounded-3xl p-6 border transition-all flex flex-col justify-between ${
              isResendActive
                ? "bg-[#141414] border-[#00ff88]/50 shadow-[0_0_30px_rgba(0,255,136,0.1)] ring-1 ring-[#00ff88]/30"
                : "bg-[#121212] border-[#262626] hover:border-[#383838]"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-[#00ff88] border border-[#00ff88]/20 flex items-center justify-center">
                    <Zap size={22} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#00ff88]">Provider 2</span>
                    <h3 className="text-lg font-black text-white">Resend</h3>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-[#00ff88] border border-[#00ff88]/30">
                    {sentToday.resend} / {limits.resend}
                  </span>
                  {exhausted.includes("resend") ? (
                    <p className="text-[10px] text-amber-400 font-bold mt-1">Quota Finished</p>
                  ) : isResendActive ? (
                    <p className="text-[10px] text-[#00ff88] font-bold mt-1">● Active Primary</p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender:</span>
                  <span className="font-mono text-zinc-200">noreply@tasknest.name.ng</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-500">Auto-Next:</span>
                  <span className="font-bold text-purple-300">Custom SMTP (Provider 3)</span>
                </div>
              </div>

              <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-3 space-y-1 text-xs">
                <p className="font-bold text-zinc-300 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#00ff88]" /> Mid-Tier Failover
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
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1c1c1c] text-white hover:border-[#00ff88]/50 border border-[#333]"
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
                className="border-[#2e2e2e] bg-[#141414] hover:border-[#00ff88]/50 text-xs px-3 h-10"
              >
                Test
              </Button>
            </div>
          </div>

          {/* Card 3: Custom SMTP */}
          <div
            className={`rounded-3xl p-6 border transition-all flex flex-col justify-between ${
              isSmtpActive
                ? "bg-[#141414] border-[#00ff88]/50 shadow-[0_0_30px_rgba(0,255,136,0.1)] ring-1 ring-[#00ff88]/30"
                : "bg-[#121212] border-[#262626] hover:border-[#383838]"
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
                    <p className="text-[10px] text-[#00ff88] font-bold mt-1">● Configured</p>
                  ) : (
                    <p className="text-[10px] text-amber-400 font-bold mt-1">Setup Needed</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-3.5 space-y-2 text-xs">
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
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1c1c1c] text-white hover:border-[#00ff88]/50 border border-[#333]"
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
                className="border-[#2e2e2e] bg-[#141414] hover:border-purple-500/50 text-xs px-3 h-10"
              >
                Test
              </Button>
            </div>
          </div>
        </div>

        {/* SMTP Credentials Configuration Form */}
        <section className="rounded-3xl border border-[#262626] bg-[#141414] p-6 space-y-5">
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
              <span className="text-xs font-bold text-[#00ff88] bg-[#00ff88]/10 border border-[#00ff88]/30 px-3 py-1 rounded-full">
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
                className="bg-[#0a0a0a] border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">SMTP Port</label>
              <Input
                type="number"
                value={smtpForm.port}
                onChange={(e) => {
                  const portVal = Number(e.target.value) || 587;
                  setSmtpForm((p) => ({ ...p, port: portVal, secure: portVal === 465 ? true : p.secure }));
                }}
                placeholder="587"
                className="bg-[#0a0a0a] border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">Encryption Mode</label>
              <select
                value={smtpForm.secure ? "ssl" : "starttls"}
                onChange={(e) => setSmtpForm((p) => ({ ...p, secure: e.target.value === "ssl" }))}
                className="w-full h-10 bg-[#0a0a0a] border border-[#2e2e2e] text-white text-xs font-medium rounded-xl px-3"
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
                className="bg-[#0a0a0a] border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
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
                className="bg-[#0a0a0a] border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">Sender From Email</label>
              <Input
                value={smtpForm.fromEmail}
                onChange={(e) => setSmtpForm((p) => ({ ...p, fromEmail: e.target.value }))}
                placeholder="noreply@tasknest.name.ng"
                className="bg-[#0a0a0a] border-[#2e2e2e] text-white text-sm h-10 rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end">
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
        <section className="rounded-3xl border border-[#262626] bg-[#141414] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#00ff88]" />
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
                className="bg-[#0a0a0a] border-[#2e2e2e] text-white text-sm h-11 rounded-xl focus:border-[#00ff88]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">Dispatch Routing Mode</label>
              <select
                value={testProviderChoice}
                onChange={(e) => setTestProviderChoice(e.target.value as any)}
                className="w-full h-11 bg-[#0a0a0a] border border-[#2e2e2e] text-white text-xs font-medium rounded-xl px-3 outline-none focus:border-[#00ff88]"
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
              className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-11 px-6 rounded-xl gap-2"
            >
              <Send size={15} className={testMutation.isPending ? "animate-pulse" : ""} />
              {testMutation.isPending ? "Dispatching Test Email..." : "Send Test Email"}
            </Button>
          </div>

          {testResult && (
            <div
              className={`mt-4 rounded-2xl p-4 border text-xs font-mono space-y-1.5 ${
                testResult.success
                  ? "bg-[#00ff88]/5 border-[#00ff88]/30 text-zinc-200"
                  : "bg-red-500/5 border-red-500/30 text-red-300"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                {testResult.success ? (
                  <CheckCircle2 size={16} className="text-[#00ff88]" />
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
                      Message ID: <span className="text-[#00ff88]">{testResult.details.messageId}</span>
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
      </main>
    </div>
  );
}
