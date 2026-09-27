import { useState } from "react";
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
  ExternalLink,
  ChevronDown,
  ChevronUp,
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
  id: "brevo" | "resend";
  name: string;
  dailyLimit: number;
  configured: boolean;
  senderEmail: string;
  senderName: string;
  endpoint: string;
  features: string[];
  domainNotice: string;
}

interface EmailSettingsResponse {
  success: boolean;
  activeProvider: "brevo" | "resend";
  fallbackEnabled: boolean;
  senderEmail: string;
  senderName: string;
  domain: string;
  providers: {
    brevo: ProviderDetails;
    resend: ProviderDetails;
  };
  updatedAt: string;
}

export default function AdminEmail() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [testRecipient, setTestRecipient] = useState("1xemailsupportbox@gmail.com");
  const [testProviderChoice, setTestProviderChoice] = useState<"auto" | "brevo" | "resend">("auto");
  const [testResult, setTestResult] = useState<any | null>(null);
  const [showDnsGuide, setShowDnsGuide] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
    toast({ title: "Copied to clipboard", description: text });
  };

  // 1. Fetch current email settings
  const {
    data: settings,
    isLoading,
    isError,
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

  // 2. Mutation to switch active provider
  const toggleMutation = useMutation({
    mutationFn: async (newProvider: "brevo" | "resend") => {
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
    onSuccess: (data, newProvider) => {
      queryClient.invalidateQueries({ queryKey: ["admin-email-settings"] });
      toast({
        title: "Active Provider Updated",
        description: `Successfully switched active provider to ${newProvider === "brevo" ? "Brevo (300/day)" : "Resend"}.`,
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

  // 3. Mutation to dispatch test email
  const testMutation = useMutation({
    mutationFn: async () => {
      const targetProvider = testProviderChoice === "auto" ? undefined : testProviderChoice;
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

  const activeProvider = settings?.activeProvider || "brevo";
  const isBrevoActive = activeProvider === "brevo";
  const isResendActive = activeProvider === "resend";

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
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-white">Email Provider Toggle</h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#00ff88]/15 px-2.5 py-0.5 text-xs font-bold text-[#00ff88] border border-[#00ff88]/30">
                  <ShieldCheck size={12} /> Auto-Failover Enabled
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Manage transactional mail routing between Brevo and Resend for TaskNest
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-[#00ff88]/5 blur-3xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#00ff88] animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#00ff88]">
                  Currently Active Provider
                </span>
              </div>
              <div className="flex items-center gap-3">
                <h2 className="text-3xl font-black text-white">
                  {isBrevoActive ? "Brevo (Sendinblue)" : "Resend"}
                </h2>
                <span className="px-3 py-1 rounded-xl bg-[#00ff88]/20 text-[#00ff88] border border-[#00ff88]/40 text-xs font-black uppercase">
                  {isBrevoActive ? "300 Daily Emails" : "100 Daily Emails"}
                </span>
              </div>
              <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
                Transactional messages (email verification codes, KYC alerts, deposit and withdrawal notifications)
                are dispatched primarily using <strong>{isBrevoActive ? "Brevo" : "Resend"}</strong> from{" "}
                <code className="text-[#00ff88] font-mono font-bold">noreply@tasknest.name.ng</code>.
                If any delivery error occurs, auto-fallback instantly switches to{" "}
                <strong>{isBrevoActive ? "Resend" : "Brevo"}</strong>.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <Button
                disabled={toggleMutation.isPending || isBrevoActive}
                onClick={() => toggleMutation.mutate("brevo")}
                className={`w-full sm:w-auto font-black px-5 py-2.5 rounded-xl transition ${
                  isBrevoActive
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1f1f1f] text-zinc-300 hover:text-white hover:border-[#00ff88]/50 border border-[#333]"
                }`}
              >
                {isBrevoActive ? <Check size={16} /> : null}
                {isBrevoActive ? "Brevo Active (300/day)" : "Switch to Brevo"}
              </Button>

              <Button
                disabled={toggleMutation.isPending || isResendActive}
                onClick={() => toggleMutation.mutate("resend")}
                className={`w-full sm:w-auto font-black px-5 py-2.5 rounded-xl transition ${
                  isResendActive
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1f1f1f] text-zinc-300 hover:text-white hover:border-[#00ff88]/50 border border-[#333]"
                }`}
              >
                {isResendActive ? <Check size={16} /> : null}
                {isResendActive ? "Resend Active" : "Switch to Resend"}
              </Button>
            </div>
          </div>
        </section>

        {/* Two Provider Cards Grid */}
        <div className="grid md:grid-cols-2 gap-6">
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
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center justify-center font-black text-xl">
                    <Mail size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white">Brevo (Sendinblue)</h3>
                    <p className="text-xs text-zinc-400">Direct Transactional REST API v3</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-blue-500/15 text-blue-400 border border-blue-500/30">
                    300 / day
                  </span>
                  {isBrevoActive && (
                    <p className="text-[10px] text-[#00ff88] font-bold mt-1">● Active Primary</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender Address:</span>
                  <span className="font-mono text-zinc-200">noreply@tasknest.name.ng</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender Name:</span>
                  <span className="font-semibold text-zinc-200">TaskNest</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Endpoint:</span>
                  <span className="font-mono text-zinc-400 truncate max-w-[200px]">api.brevo.com/v3/smtp/email</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-500">Free Tier Allowance:</span>
                  <span className="font-bold text-blue-400">300 emails / day (9,000 / month)</span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-zinc-400">
                <p className="flex items-center gap-2">
                  <Check size={14} className="text-[#00ff88]" /> Generous 300 free emails every 24 hours
                </p>
                <p className="flex items-center gap-2">
                  <Check size={14} className="text-[#00ff88]" /> Automatic failover to Resend if quota is exceeded
                </p>
                <p className="flex items-center gap-2">
                  <Check size={14} className="text-[#00ff88]" /> Configured with BREVO_API_KEY environment variable
                </p>
              </div>

              {/* Domain authentication notice */}
              <div className="rounded-2xl bg-amber-500/5 border border-amber-500/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <Info size={14} /> Brevo Domain Authentication
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDnsGuide(!showDnsGuide)}
                    className="text-[11px] underline text-amber-400 hover:text-amber-200 flex items-center gap-0.5"
                  >
                    {showDnsGuide ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    {showDnsGuide ? "Hide DNS" : "View DNS records"}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Brevo requires domain authentication for <code className="text-zinc-200">tasknest.name.ng</code>.
                  If not authenticated, our auto-failover automatically forwards emails via Resend.
                </p>

                {showDnsGuide && (
                  <div className="mt-2 space-y-2 pt-2 border-t border-amber-500/20 font-mono text-[10px]">
                    <div className="p-2 rounded bg-black/50 border border-zinc-800 flex justify-between items-center">
                      <div>
                        <span className="text-zinc-500">SPF TXT:</span> v=spf1 include:spf.brevo.com ~all
                      </div>
                      <button
                        onClick={() => copyToClipboard("v=spf1 include:spf.brevo.com ~all", "spf")}
                        className="text-zinc-400 hover:text-white ml-2"
                      >
                        {copiedKey === "spf" ? <Check size={12} className="text-[#00ff88]" /> : <Copy size={12} />}
                      </button>
                    </div>
                    <div className="p-2 rounded bg-black/50 border border-zinc-800 flex justify-between items-center">
                      <div>
                        <span className="text-zinc-500">DKIM Host:</span> mail._domainkey.tasknest.name.ng
                      </div>
                      <button
                        onClick={() => copyToClipboard("mail._domainkey.tasknest.name.ng", "dkim")}
                        className="text-zinc-400 hover:text-white ml-2"
                      >
                        {copiedKey === "dkim" ? <Check size={12} className="text-[#00ff88]" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-[#222] flex gap-2">
              <Button
                disabled={isBrevoActive || toggleMutation.isPending}
                onClick={() => toggleMutation.mutate("brevo")}
                className={`flex-1 font-black rounded-xl h-11 ${
                  isBrevoActive
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1c1c1c] text-white hover:border-[#00ff88]/50 border border-[#333]"
                }`}
              >
                {isBrevoActive ? "✓ Active Provider" : "Set Brevo as Active"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTestProviderChoice("brevo");
                  testMutation.mutate();
                }}
                disabled={testMutation.isPending}
                className="border-[#2e2e2e] bg-[#141414] hover:border-blue-500/50 text-xs px-3"
              >
                Test Brevo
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
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-[#00ff88] border border-[#00ff88]/20 flex items-center justify-center font-black text-xl">
                    <Zap size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white">Resend</h3>
                    <p className="text-xs text-zinc-400">Developer-First Email API & Node SDK</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-[#00ff88] border border-[#00ff88]/30">
                    100 / day
                  </span>
                  {isResendActive && (
                    <p className="text-[10px] text-[#00ff88] font-bold mt-1">● Active Primary</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender Address:</span>
                  <span className="font-mono text-zinc-200">noreply@tasknest.name.ng</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Sender Name:</span>
                  <span className="font-semibold text-zinc-200">TaskNest</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1c1c1c]">
                  <span className="text-zinc-500">Endpoint:</span>
                  <span className="font-mono text-zinc-400 truncate max-w-[200px]">api.resend.com/emails</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-zinc-500">Free Tier Allowance:</span>
                  <span className="font-bold text-[#00ff88]">100 emails / day (3,000 / month)</span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-zinc-400">
                <p className="flex items-center gap-2">
                  <Check size={14} className="text-[#00ff88]" /> Clean REST API and official Node SDK client
                </p>
                <p className="flex items-center gap-2">
                  <Check size={14} className="text-[#00ff88]" /> Automatic failover to Brevo if Resend encounters errors
                </p>
                <p className="flex items-center gap-2">
                  <Check size={14} className="text-[#00ff88]" /> Configured with RESEND_API_KEY environment variable
                </p>
              </div>

              <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-3.5 space-y-1 text-xs">
                <p className="font-bold text-zinc-300 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#00ff88]" /> Backup Failover Protection
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  When Resend is active, if you reach the daily quota or any temporary downtime occurs,
                  TaskNest immediately attempts delivery using Brevo so your users always receive their OTPs.
                </p>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-[#222] flex gap-2">
              <Button
                disabled={isResendActive || toggleMutation.isPending}
                onClick={() => toggleMutation.mutate("resend")}
                className={`flex-1 font-black rounded-xl h-11 ${
                  isResendActive
                    ? "bg-[#00ff88] text-black hover:bg-[#00dd77] cursor-default"
                    : "bg-[#1c1c1c] text-white hover:border-[#00ff88]/50 border border-[#333]"
                }`}
              >
                {isResendActive ? "✓ Active Provider" : "Set Resend as Active"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTestProviderChoice("resend");
                  testMutation.mutate();
                }}
                disabled={testMutation.isPending}
                className="border-[#2e2e2e] bg-[#141414] hover:border-[#00ff88]/50 text-xs px-3"
              >
                Test Resend
              </Button>
            </div>
          </div>
        </div>

        {/* Live Test Email Dispatcher Console */}
        <section className="rounded-3xl border border-[#262626] bg-[#141414] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#00ff88]" />
                <h3 className="text-lg font-black text-white">Live Email Dispatch Test</h3>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Send a real test email from TaskNest to verify deliverability, response codes, and failover behavior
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
                <option value="auto">Auto (Active Provider + Failover)</option>
                <option value="brevo">Direct Brevo Only</option>
                <option value="resend">Direct Resend Only</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              disabled={testMutation.isPending || !testRecipient.trim()}
              onClick={() => testMutation.mutate()}
              className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-11 px-6 rounded-xl gap-2"
            >
              <Send size={15} className={testMutation.isPending ? "animate-pulse" : ""} />
              {testMutation.isPending ? "Dispatching Test Email..." : "Send Test Email"}
            </Button>
          </div>

          {/* Test Result Display */}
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
              <p className="text-zinc-400">
                {testResult.message || testResult.error}
              </p>
              {testResult.details && (
                <div className="pt-2 border-t border-zinc-800 text-[11px] text-zinc-400 space-y-1">
                  <p>Provider Used: <strong className="text-white uppercase">{testResult.details.provider}</strong></p>
                  {testResult.details.messageId && (
                    <p>Message ID: <span className="text-[#00ff88]">{testResult.details.messageId}</span></p>
                  )}
                  {testResult.details.fallbackUsed && (
                    <p className="text-amber-400 font-bold">⚠️ Automatic fallback was triggered to complete this delivery.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Failover Workflow Diagram */}
        <section className="rounded-3xl border border-[#262626] bg-[#121212] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Server size={18} className="text-[#00ff88]" />
            <h3 className="text-lg font-black text-white">How TaskNest Automatic Email Failover Works</h3>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            TaskNest protects your users and advertisers from missed OTP codes, delayed payment approvals, and rate-limit drops.
          </p>

          <div className="grid sm:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-4 space-y-1.5">
              <span className="text-[11px] font-mono text-[#00ff88] font-bold">STEP 1</span>
              <h4 className="font-bold text-white">Database Active Selection</h4>
              <p className="text-zinc-400 text-[11px] leading-relaxed">
                When an email is queued, TaskNest checks the database for your active provider (Brevo or Resend).
              </p>
            </div>

            <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-4 space-y-1.5">
              <span className="text-[11px] font-mono text-[#00ff88] font-bold">STEP 2</span>
              <h4 className="font-bold text-white">Primary Delivery Attempt</h4>
              <p className="text-zinc-400 text-[11px] leading-relaxed">
                The message is formatted with responsive HTML and dispatched via the chosen provider's REST API or SDK.
              </p>
            </div>

            <div className="rounded-2xl bg-[#0a0a0a] border border-[#222] p-4 space-y-1.5">
              <span className="text-[11px] font-mono text-[#00ff88] font-bold">STEP 3</span>
              <h4 className="font-bold text-white">Instant Failover</h4>
              <p className="text-zinc-400 text-[11px] leading-relaxed">
                If the provider returns a quota limit, unverified domain, or timeout error, TaskNest automatically reroutes to the backup provider.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function Info({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}
