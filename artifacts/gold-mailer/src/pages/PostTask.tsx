function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token") ||
    "";
  return token ? { Authorization: `Bearer ${token}` } : {};
}

import { useState, useMemo, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Info,
  Megaphone,
  Sparkles,
  UserCheck,
  BriefcaseBusiness,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  Coins,
  PenTool,
  PlusCircle,
  Trash2,
  HelpCircle,
  ChevronDown,
  Users,
  FileCheck,
  FileText,
  Loader2,
  Zap,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { taskTypes, type Wallets } from "@/lib/marketplace";
import { useLiveCurrency } from "@/lib/currency";
import { AiAutoPostTaskModal, type ParsedTaskItem } from "@/components/AiAutoPostTaskModal";

export interface AdaptedTask {
  id: string;
  url: string;
  title: string;
  taskType: string;
  proofType: "screenshot" | "link" | "text";
  instructions: string;
  workersNeeded: number;
}

export default function PostTask({ initialItemType }: { initialItemType?: "task" | "microjob" } = {}) {
  const [location, setLocation] = useLocation();
  const isMicrojob = initialItemType === "microjob" || location.includes("microjob");
  const itemType = isMicrojob ? "microjob" : "task";

  const { user } = useAuth();
  const { toast } = useToast();
  const { convert } = useLiveCurrency(user?.country);

  // Main Post Tasks Options: "single" or "ai-multi"
  const [postMode, setPostMode] = useState<"single" | "ai-multi">("single");
  const [isAiAutoPostModalOpen, setIsAiAutoPostModalOpen] = useState(false);
  const isMainAdmin = user?.isAdmin || user?.email?.toLowerCase() === "gaway8283@gmail.com";
  const [dashboardMode, setDashboardMode] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("tasknest_dashboard_mode") || "earning";
    }
    return "earning";
  });

  // ── Single Task Form State ──
  const [form, setForm] = useState({
    title: "",
    taskType: isMicrojob ? "Social media engagement" : taskTypes[0],
    description: "",
    proofType: "screenshot",
    taskUrl: "",
    workersNeeded: "10",
    approvalType: "auto" as "auto" | "manual",
  });

  // FIX 5: Multiple proof requirements (up to 5)
  const [proofsRequired, setProofsRequired] = useState<number>(1);
  const [proofRequirements, setProofRequirements] = useState<string[]>([
    "Screenshot of follow",
    "Screenshot of like",
    "Screenshot of comment",
    "Screenshot of profile",
    "Screenshot of completed action",
  ]);

  // Social Task & Auto AI Verification state
  const [isSocialTask, setIsSocialTask] = useState(isMicrojob);
  const [socialPlatform, setSocialPlatform] = useState("instagram");
  const [targetUsername, setTargetUsername] = useState("");
  const [targetLink, setTargetLink] = useState("");
  const [requirementText, setRequirementText] = useState("");
  const [verificationMode, setVerificationMode] = useState<"auto" | "manual">("auto");
  const [customPay, setCustomPay] = useState("");

  // ── AI Multi-Task Form State ──
  const [multiRawText, setMultiRawText] = useState("");
  const [multiWorkersNeeded, setMultiWorkersNeeded] = useState(10);
  const [multiProofType, setMultiProofType] = useState<"screenshot" | "link" | "text">("screenshot");
  const [multiTaskType, setMultiTaskType] = useState<string>("auto");
  const [multiInstructions, setMultiInstructions] = useState<string>(
    "1. Click the task link to open the destination.\n2. Complete the required action.\n3. Submit required proof for review.\n4. Verified proof will receive reward upon approval."
  );
  const [multiApprovalType, setMultiApprovalType] = useState<"auto" | "manual">("auto");
  const [multiAdaptedTasks, setMultiAdaptedTasks] = useState<AdaptedTask[]>([]);
  const [isPublishingMulti, setIsPublishingMulti] = useState(false);
  const [showMultiGuide, setShowMultiGuide] = useState(false);

  // Fetch wallets (including advertising wallet)
  const { data: wallets, isLoading: walletLoading } = useQuery<Wallets>({
    queryKey: ["marketplace-wallets"],
    queryFn: async () => {
      const response = await fetch("/api/marketplace/wallets", { credentials: "include", headers: getAuthHeaders() });
      if (!response.ok) throw new Error("Unable to load wallet");
      return response.json();
    },
  });

  // Fetch admin pricing config (Task vs Microjob separate, blank default)
  const { data: pricingConfig } = useQuery<{ adminPricingTask: string | null; adminPricingMicrojob: string | null }>({
    queryKey: ["admin-pricing-config"],
    queryFn: async () => {
      try {
        const res = await fetch("/api/admin/settings/pricing-config", { credentials: "include", headers: getAuthHeaders() });
        if (res.ok) return res.json();
        return { adminPricingTask: null, adminPricingMicrojob: null };
      } catch {
        return { adminPricingTask: null, adminPricingMicrojob: null };
      }
    },
  });

  // Fetch task pricing
  const { data: pricingData } = useQuery<{ defaultPrice: number; prices: Record<string, number> }>({
    queryKey: ["task-prices"],
    queryFn: async () => {
      try {
        const response = await fetch("/api/marketplace/task-prices", { credentials: "include", headers: getAuthHeaders() });
        if (!response.ok) return { defaultPrice: 0.70, prices: {} };
        return response.json();
      } catch {
        return { defaultPrice: 0.70, prices: {} };
      }
    },
  });

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  // Dynamic budget calculations for Single Task (Respects Admin configured separate price or advertiser custom pay)
  const costPerWorker = useMemo(() => {
    const parsedCustom = parseFloat(customPay);
    if (!isNaN(parsedCustom) && parsedCustom >= 0.01) {
      return parsedCustom;
    }
    if (isMicrojob) {
      if (pricingConfig?.adminPricingMicrojob) {
        const p = parseFloat(pricingConfig.adminPricingMicrojob);
        if (!isNaN(p) && p > 0) return p;
      }
      return 0.50;
    } else {
      if (pricingConfig?.adminPricingTask) {
        const p = parseFloat(pricingConfig.adminPricingTask);
        if (!isNaN(p) && p > 0) return p;
      }
      if (pricingData?.prices && form.taskType in pricingData.prices) {
        return Number(pricingData.prices[form.taskType]) || 0.70;
      }
      return pricingData?.defaultPrice ?? 0.70;
    }
  }, [customPay, isMicrojob, pricingConfig, pricingData, form.taskType]);

  const workersCount = useMemo(() => {
    const n = parseInt(form.workersNeeded, 10);
    return isNaN(n) || n < 1 ? 1 : n;
  }, [form.workersNeeded]);

  const totalBudget = useMemo(() => {
    return Number((workersCount * costPerWorker).toFixed(2));
  }, [workersCount, costPerWorker]);

  const localBudget = useMemo(() => {
    return convert(totalBudget);
  }, [convert, totalBudget]);

  const walletBalance = user?.isAdmin ? wallets?.adminWallet ?? 0 : wallets?.advertisingWallet ?? 0;
  const walletLabel = user?.isAdmin ? "Admin Wallet" : "Advertising Wallet";
  const hasSufficientFunds = walletBalance >= totalBudget;
  const balanceDifference = Number((totalBudget - walletBalance).toFixed(2));

  // ── AI Multi-Task Parsing & Adaptation Helper ──
  const detectedMultiUrls = useMemo(() => {
    if (!multiRawText.trim()) return [];
    return multiRawText
      .split("\n")
      .map((l) => l.trim().split("|")[0].trim())
      .filter((u) => u.length > 0);
  }, [multiRawText]);

  // Adapt links whenever raw text or global multi options change
  useEffect(() => {
    if (detectedMultiUrls.length === 0) {
      setMultiAdaptedTasks([]);
      return;
    }

    const lines = multiRawText.split("\n").map((l) => l.trim()).filter(Boolean);
    const newAdapted: AdaptedTask[] = lines.map((line, idx) => {
      const parts = line.split("|").map((p) => p.trim());
      let u = parts[0];
      if (!u.startsWith("http://") && !u.startsWith("https://")) {
        u = `https://${u}`;
      }
      let host = "Website";
      try {
        const parsed = new URL(u);
        host = parsed.hostname.replace(/^www\./, "");
      } catch {}

      // Resolve Task Type
      let tType = parts[2] || (multiTaskType !== "auto" ? multiTaskType : "");
      if (!tType) {
        if (/youtube|youtu\.be/i.test(u)) {
          tType = /channel|user|c\//i.test(u) ? "Follow on YouTube Channel" : "Watch YouTube Video 60s";
        } else if (/t\.me|telegram/i.test(u)) {
          tType = "Join Telegram Channel";
        } else if (/twitter\.com|x\.com/i.test(u)) {
          tType = "Follow on Twitter / X";
        } else if (/tiktok\.com/i.test(u)) {
          tType = "Follow on TikTok";
        } else if (/facebook\.com|fb\.com/i.test(u)) {
          tType = "Follow on Facebook Page";
        } else if (/instagram\.com/i.test(u)) {
          tType = "Follow on Instagram";
        } else if (/play\.google\.com/i.test(u)) {
          tType = "Download App from Play Store";
        } else {
          tType = "Visit Website 1 Minute";
        }
      }

      // Resolve Title
      let title = parts[1] || "";
      if (!title) {
        if (tType.includes("YouTube")) {
          title = `Watch & Like: ${host} YouTube Video`;
        } else if (tType.includes("Telegram")) {
          title = `Join Official Telegram Channel for ${host}`;
        } else if (tType.includes("Twitter") || tType.includes("X")) {
          title = `Follow ${host} on Twitter / X & Like Post`;
        } else if (tType.includes("TikTok")) {
          title = `Follow ${host} on TikTok & Like Video`;
        } else if (tType.includes("App")) {
          title = `Install & Open ${host} Mobile App`;
        } else {
          title = `Visit & Complete Task on ${host}`;
        }
      }

      // Check if task previously existed to preserve user edits
      const existing = multiAdaptedTasks[idx];
      return {
        id: existing?.id || `task-${idx}-${Date.now()}`,
        url: u,
        title: existing?.title && existing?.url === u ? existing.title : title,
        taskType: existing?.taskType && existing?.url === u ? existing.taskType : tType,
        proofType: existing?.proofType || multiProofType,
        instructions: existing?.instructions || multiInstructions,
        workersNeeded: existing?.workersNeeded || multiWorkersNeeded,
      };
    });

    setMultiAdaptedTasks(newAdapted);
  }, [multiRawText, multiTaskType, multiProofType, multiInstructions, multiWorkersNeeded]);

  // AI Multi-Task Budget Calculations
  const multiTotalWorkers = useMemo(() => {
    return multiAdaptedTasks.reduce((acc, t) => acc + (t.workersNeeded || 10), 0);
  }, [multiAdaptedTasks]);

  const multiTotalBudget = useMemo(() => {
    return multiAdaptedTasks.reduce((acc, t) => {
      const price =
        pricingData?.prices && t.taskType in pricingData.prices
          ? Number(pricingData.prices[t.taskType]) || 0.70
          : pricingData?.defaultPrice ?? 0.70;
      return acc + (t.workersNeeded || 10) * price;
    }, 0);
  }, [multiAdaptedTasks, pricingData]);

  const multiHasSufficientFunds = walletBalance >= multiTotalBudget;
  const multiBalanceDifference = Number((multiTotalBudget - walletBalance).toFixed(2));

  // Single Task Mutation
  const mutation = useMutation({
    mutationFn: async () => {
      const endpoint = isMicrojob ? "/api/marketplace/microjobs" : "/api/marketplace/tasks";
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          ...form,
          item_type: itemType,
          itemType,
          approval_type: form.approvalType,
          workersNeeded: Number(form.workersNeeded),
          payPerTask: costPerWorker,
          isSocialTask,
          platform: isSocialTask ? socialPlatform : undefined,
          targetUsername: isSocialTask ? targetUsername.trim() : undefined,
          targetLink: isSocialTask ? targetLink.trim() : undefined,
          requirementText: isSocialTask ? requirementText.trim() : undefined,
          verificationMode: isSocialTask ? verificationMode : undefined,
          proofs_required: proofsRequired,
          proof_requirements: proofRequirements.slice(0, proofsRequired),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? `Unable to post ${itemType}`);
      return data;
    },
    onSuccess: () => {
      toast({
        title: isMicrojob ? "⚡ Microjob posted successfully!" : "📋 Task posted successfully!",
        description:
          form.approvalType === "auto"
            ? `Total budget of $${totalBudget.toFixed(2)} locked from your ${walletLabel}. Auto Approve (AI Check) is active.`
            : `Total budget of $${totalBudget.toFixed(2)} locked from your ${walletLabel}. Manual Approve is active.`,
      });
      setLocation(isMicrojob ? "/microjobs" : "/tasks");
    },
    onError: (error: Error) =>
      toast({ title: `Could not post ${itemType}`, description: error.message, variant: "destructive" }),
  });

  // AI Multi-Task Publish Handler
  const handlePublishAllMulti = async () => {
    if (multiAdaptedTasks.length === 0) {
      toast({ title: "No links entered", description: "Please enter at least one task link.", variant: "destructive" });
      return;
    }
    if (!multiHasSufficientFunds) {
      toast({
        title: "Insufficient Balance",
        description: `You need $${multiTotalBudget.toFixed(2)} in your ${walletLabel}. Please deposit before publishing.`,
        variant: "destructive",
      });
      return;
    }

    setIsPublishingMulti(true);
    try {
      const response = await fetch("/api/marketplace/ai-auto-post-multi", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          tasks: multiAdaptedTasks,
          workersNeeded: multiWorkersNeeded,
          proofType: multiProofType,
          instructions: multiInstructions,
          taskType: multiTaskType,
          approvalType: multiApprovalType,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to publish AI multi-tasks");
      }

      toast({
        title: "🚀 Tasks Published Successfully!",
        description: `${data.count || multiAdaptedTasks.length} micro-tasks created and funded with AI!`,
      });
      setLocation("/my-tasks");
    } catch (err: any) {
      toast({
        title: "Error publishing tasks",
        description: err.message || "Failed to post tasks",
        variant: "destructive",
      });
    } finally {
      setIsPublishingMulti(false);
    }
  };

  if (dashboardMode === "earning" && !isMainAdmin) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar />
        <main className="px-4 pb-16 pt-24 sm:px-8">
          <div className="mx-auto max-w-xl text-center">
            <div className="rounded-3xl border border-amber-500/30 bg-card p-8 shadow-2xl space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-400/10 text-amber-400 flex items-center justify-center mx-auto border border-amber-400/20">
                <Megaphone size={28} />
              </div>
              <h2 className="text-2xl font-black text-foreground">Advertising Account Required</h2>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
                Earnings accounts cannot post tasks or microjobs. Task and microjob creation is exclusive to Advertising accounts. Switch to Advertising Mode to fund and launch campaigns.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
                <Button
                  onClick={() => {
                    localStorage.setItem("tasknest_dashboard_mode", "advertising");
                    setDashboardMode("advertising");
                    toast({
                      title: "Switched to Advertising Mode",
                      description: "You can now create and fund campaigns.",
                    });
                  }}
                  className="bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs px-5 py-2.5 rounded-xl cursor-pointer"
                >
                  <Megaphone size={14} className="mr-1.5" /> Switch to Advertising Mode
                </Button>
                <Link href="/dashboard">
                  <Button variant="outline" className="border-[#27272a] bg-transparent text-foreground hover:bg-white/5 text-xs px-5 py-2.5 rounded-xl">
                    Return to Dashboard
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="px-4 pb-28 pt-20">
        <div className="mx-auto max-w-5xl">
          {/* Top Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/tasks"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={15} /> Back to tasks
            </Link>
            <div className="flex items-center gap-2">
              <Link href="/my-tasks">
                <Button variant="outline" size="sm" className="gap-2 border-primary/40 text-primary">
                  <BriefcaseBusiness size={14} /> Manage My Tasks (/my-tasks)
                </Button>
              </Link>
              <Button
                type="button"
                onClick={() => setIsAiAutoPostModalOpen(true)}
                className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-extrabold text-xs h-9 px-3 rounded-xl shadow-lg shadow-violet-500/20 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02]"
              >
                <Sparkles size={14} className="text-amber-300 animate-spin" />
                <span>AI Bulk Modal</span>
              </Button>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
              {/* Header Title & Balance */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <p className="text-sm font-bold uppercase tracking-[0.18em] text-primary">
                      {user?.isAdmin ? "Admin marketplace" : "Advertise"}
                    </p>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                      {isMicrojob ? "⚡ Microjob" : "📋 Task"}
                    </span>
                  </div>
                  <h1 className="text-3xl font-black">
                    {isMicrojob ? "Create a Microjob" : "Post a Task"}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {isMicrojob
                      ? "Publish quick-fire microtasks for immediate community execution and rapid proof."
                      : "Reach active workers who will complete actions and submit verified proof."}
                  </p>
                </div>
                <div className="rounded-2xl border border-primary/20 bg-primary/10 px-4 py-2 text-right">
                  <span className="text-[10px] uppercase font-bold text-primary block">Your {walletLabel}</span>
                  <span className="text-lg font-black text-foreground">
                    {walletLoading ? "..." : `$${walletBalance.toFixed(2)}`}
                  </span>
                </div>
              </div>

              {/* Feed Switcher (Tasks vs Microjobs) */}
              <div className="mt-5 flex gap-2 p-1.5 bg-black/40 border border-border rounded-2xl w-fit">
                <Link href="/post-task">
                  <button
                    type="button"
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      !isMicrojob
                        ? "bg-primary text-primary-foreground shadow-md"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <BriefcaseBusiness size={14} /> Post Task (/post-task)
                  </button>
                </Link>
                <Link href="/post-microjob">
                  <button
                    type="button"
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      isMicrojob
                        ? "bg-amber-400 text-black shadow-md"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Zap size={14} /> Post Microjob (/post-microjob)
                  </button>
                </Link>
              </div>

              {/* ── MAIN POST TASKS OPTIONS: SINGLE VS AI MULTI-TASK ── */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 bg-black/40 border border-border rounded-2xl">
                <button
                  type="button"
                  onClick={() => setPostMode("single")}
                  className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                    postMode === "single"
                      ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  <PenTool size={16} />
                  <span>Single Post</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPostMode("ai-multi")}
                  className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                    postMode === "ai-multi"
                      ? "bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 text-white shadow-lg shadow-violet-500/25 ring-2 ring-violet-400/40"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  <Sparkles size={16} className="text-amber-300 animate-spin" />
                  <span>🤖 AI Multi-Post (Bulk Engine)</span>
                </button>
              </div>

              {/* ═══════════════════════════════════════════════════════
                  MODE 1: SINGLE TASK POST FORM
                 ═══════════════════════════════════════════════════════ */}
              {postMode === "single" && (
                <div className="mt-7 space-y-5 animate-in fade-in duration-200">
                  <label className="block text-sm font-bold">
                    {isMicrojob ? "Microjob title" : "Task title"}
                    <input
                      value={form.title}
                      onChange={(event) => update("title", event.target.value)}
                      className="mt-2 w-full rounded-xl border border-border bg-background p-3 outline-none focus:border-primary"
                      placeholder={isMicrojob ? "Example: Follow @paygigs on Instagram" : "Example: Visit website, create account, submit proof"}
                    />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-bold">
                      Category / Task Type
                      <select
                        value={form.taskType}
                        onChange={(event) => update("taskType", event.target.value)}
                        className="mt-2 w-full rounded-xl border border-border bg-background p-3 outline-none focus:border-primary text-sm"
                      >
                        {taskTypes.map((type) => (
                          <option key={type}>{type}</option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-sm font-bold">
                      Pay per Worker (USD)
                      <span className="text-xs font-normal text-muted-foreground block">
                        {pricingConfig?.adminPricingMicrojob || pricingConfig?.adminPricingTask
                          ? `Admin price: $${costPerWorker.toFixed(2)} (or custom)`
                          : `Default: $${costPerWorker.toFixed(2)} (or custom)`}
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={customPay}
                        onChange={(e) => setCustomPay(e.target.value)}
                        placeholder={`$${costPerWorker.toFixed(2)}`}
                        className="mt-2 w-full rounded-xl border border-border bg-background p-3 outline-none focus:border-primary text-sm"
                      />
                    </label>
                  </div>

                  {/* Social Media Task & AI Auto Verification */}
                  <div className="rounded-2xl border border-border bg-white/[0.02] p-4 space-y-3.5">
                    <label className="flex items-center justify-between cursor-pointer">
                      <div>
                        <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
                          <Sparkles size={14} className="text-primary" /> Social Media Task?
                        </span>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Enable AI auto-verification for followers, likes, comments, or subscriptions.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={isSocialTask}
                        onChange={(e) => setIsSocialTask(e.target.checked)}
                        className="w-5 h-5 rounded text-primary focus:ring-0 bg-black cursor-pointer"
                      />
                    </label>

                    {isSocialTask && (
                      <div className="space-y-3 pt-3 border-t border-border animate-in fade-in">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-foreground mb-1">Select Platform</label>
                            <select
                              value={socialPlatform}
                              onChange={(e) => setSocialPlatform(e.target.value)}
                              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-primary"
                            >
                              <option value="instagram">Instagram</option>
                              <option value="tiktok">TikTok</option>
                              <option value="youtube">YouTube</option>
                              <option value="twitter">X / Twitter</option>
                              <option value="facebook">Facebook</option>
                              <option value="telegram">Telegram</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-foreground mb-1">Target Username / Link</label>
                            <input
                              value={targetUsername}
                              onChange={(e) => setTargetUsername(e.target.value)}
                              placeholder="@paygigs_official or full URL"
                              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-primary"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-foreground mb-1">Requirement Instructions</label>
                          <input
                            value={requirementText}
                            onChange={(e) => setRequirementText(e.target.value)}
                            placeholder="e.g. Follow @paygigs_official and like latest 3 posts"
                            className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-primary"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-foreground mb-1.5">Verification Mode</label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setVerificationMode("auto")}
                              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                verificationMode === "auto"
                                  ? "border-primary bg-primary/15 text-primary"
                                  : "border-border bg-white/5 text-muted-foreground"
                              }`}
                            >
                              <Sparkles size={13} /> [Auto AI Check]
                            </button>
                            <button
                              type="button"
                              onClick={() => setVerificationMode("manual")}
                              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                verificationMode === "manual"
                                  ? "border-amber-400 bg-amber-400/15 text-amber-300"
                                  : "border-border bg-white/5 text-muted-foreground"
                              }`}
                            >
                              <UserCheck size={13} /> [Manual Approval]
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <label className="block text-sm font-bold">
                    Task link / URL (optional)
                    <input
                      value={form.taskUrl}
                      onChange={(event) => update("taskUrl", event.target.value)}
                      className="mt-2 w-full rounded-xl border border-border bg-background p-3 outline-none focus:border-primary"
                      placeholder="https://..."
                    />
                  </label>

                  <label className="block text-sm font-bold">
                    Instructions
                    <textarea
                      value={form.description}
                      onChange={(event) => update("description", event.target.value)}
                      rows={4}
                      className="mt-2 w-full resize-none rounded-xl border border-border bg-background p-3 outline-none focus:border-primary"
                      placeholder="Tell workers exactly what to do and what counts as valid proof."
                    />
                  </label>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <label className="block text-sm font-bold">
                      Proof required
                      <select
                        value={form.proofType}
                        onChange={(event) => update("proofType", event.target.value)}
                        className="mt-2 w-full rounded-xl border border-border bg-background p-3 outline-none focus:border-primary"
                      >
                        <option value="screenshot">Screenshot</option>
                        <option value="link">Link</option>
                        <option value="text">Text</option>
                      </select>
                    </label>

                    <label className="block text-sm font-bold">
                      Workers needed
                      <input
                        type="number"
                        min="1"
                        value={form.workersNeeded}
                        onChange={(event) => update("workersNeeded", event.target.value)}
                        className="mt-2 w-full rounded-xl border border-border bg-background p-3 outline-none focus:border-primary"
                      />
                    </label>
                  </div>

                  {/* Budget Card */}
                  <div className="rounded-2xl border-2 border-primary/40 bg-gradient-to-br from-primary/10 via-card to-background p-5 shadow-lg space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
                          <Calculator size={18} />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-foreground uppercase tracking-wide">
                            Total Task Budget Amount
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Calculated based on {workersCount} workers at {convert(costPerWorker).symbol}{convert(costPerWorker).formatted}/worker
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-black text-primary">
                          {localBudget.symbol}{localBudget.formatted}{" "}
                          <span className="text-xs font-semibold text-muted-foreground">{localBudget.currencyCode}</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-border text-xs">
                      <div className="bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Pay per Worker</span>
                        <span className="font-bold text-foreground">{convert(costPerWorker).symbol}{convert(costPerWorker).formatted}</span>
                      </div>
                      <div className="bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Workers Goal</span>
                        <span className="font-bold text-foreground">{workersCount} workers</span>
                      </div>
                      <div className="col-span-2 sm:col-span-1 bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">{walletLabel}</span>
                        <span className="font-bold text-foreground">{convert(walletBalance).symbol}{convert(walletBalance).formatted}</span>
                      </div>
                    </div>

                    {hasSufficientFunds ? (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-400 font-medium">
                        <CheckCircle2 size={16} className="shrink-0" />
                        <span>
                          Sufficient funds available in your {walletLabel}. {localBudget.symbol}{localBudget.formatted} will be locked when you publish.
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-300">
                        <div className="flex items-center gap-2">
                          <AlertTriangle size={18} className="shrink-0 text-amber-400" />
                          <div>
                            <p className="font-bold">Insufficient {walletLabel} balance</p>
                            <p className="text-[11px] text-amber-200/80">
                              You need an additional {convert(balanceDifference).symbol}{convert(balanceDifference).formatted} to fund this task.
                            </p>
                          </div>
                        </div>
                        <Link href="/deposit">
                          <Button size="sm" className="bg-amber-400 text-black hover:bg-amber-300 font-bold text-xs h-8 px-4 rounded-lg">
                            Deposit ${balanceDifference.toFixed(2)}
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Task Approval Type */}
                  <div className="space-y-3 pt-2">
                    <p className="text-sm font-bold text-foreground">Task Approval Type</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label
                        onClick={() => update("approvalType", "auto")}
                        className={`flex items-start gap-3.5 rounded-2xl border p-4 cursor-pointer transition-all ${
                          form.approvalType === "auto"
                            ? "border-primary bg-primary/10 shadow-[0_0_20px_rgba(0,255,136,0.1)]"
                            : "border-border bg-background hover:border-white/25"
                        }`}
                      >
                        <input
                          type="radio"
                          name="approval_type"
                          value="auto"
                          checked={form.approvalType === "auto"}
                          onChange={() => update("approvalType", "auto")}
                          className="mt-1 h-4 w-4 accent-[#0ea5e9]"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-foreground flex items-center gap-1.5">
                              <Sparkles size={15} className="text-primary" />
                              Auto Approve (AI Check) - Recommended
                            </span>
                            <span className="rounded-md bg-primary/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-primary">
                              [AI Auto]
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            AI will check screenshot and auto pay worker instantly from your locked budget
                          </p>
                        </div>
                      </label>

                      <label
                        onClick={() => update("approvalType", "manual")}
                        className={`flex items-start gap-3.5 rounded-2xl border p-4 cursor-pointer transition-all ${
                          form.approvalType === "manual"
                            ? "border-amber-400 bg-amber-400/10"
                            : "border-border bg-background hover:border-white/25"
                        }`}
                      >
                        <input
                          type="radio"
                          name="approval_type"
                          value="manual"
                          checked={form.approvalType === "manual"}
                          onChange={() => update("approvalType", "manual")}
                          className="mt-1 h-4 w-4 accent-amber-400"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-foreground flex items-center gap-1.5">
                              <UserCheck size={15} className="text-amber-400" />
                              Manual Approve (You Check)
                            </span>
                            <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                              [Manual Review]
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            You will review each worker screenshot and click Approve/Reject
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  <Button
                    disabled={
                      mutation.isPending ||
                      !form.title.trim() ||
                      form.description.trim().length < 10 ||
                      Number(form.workersNeeded) < 1 ||
                      !hasSufficientFunds
                    }
                    onClick={() => mutation.mutate()}
                    className="mt-3 w-full bg-primary py-6 text-primary-foreground font-black text-base shadow-xl"
                  >
                    {mutation.isPending
                      ? "Posting task..."
                      : !hasSufficientFunds
                      ? `Insufficient Balance ($${walletBalance.toFixed(2)} / $${totalBudget.toFixed(2)})`
                      : `Post Task — Fund $${totalBudget.toFixed(2)} Budget`}
                  </Button>
                </div>
              )}

              {/* ═══════════════════════════════════════════════════════
                  MODE 2: AI MULTI-TASK POST (ADAPTIVE BULK ENGINE)
                 ═══════════════════════════════════════════════════════ */}
              {postMode === "ai-multi" && (
                <div className="mt-7 space-y-6 animate-in fade-in duration-200">
                  {/* AI Banner */}
                  <div className="rounded-2xl bg-gradient-to-r from-violet-950/40 via-purple-950/30 to-emerald-950/40 border border-violet-500/30 p-4 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-xl bg-violet-600/30 border border-violet-500/50 flex items-center justify-center text-violet-300">
                        <Sparkles size={16} className="text-amber-300 animate-spin" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-foreground">AI Multi-Task Batch Engine</h3>
                        <p className="text-xs text-foreground">
                          Paste multiple links at once. The AI automatically adapts: Workers needed, Proof required, Instructions, and Task type!
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Multi-Link Textarea Input */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-extrabold text-foreground flex items-center gap-1.5">
                        <PlusCircle size={15} className="text-emerald-400" />
                        <span>Enter Multi Task Links (One link per line)</span>
                      </label>
                      <span className="text-[11px] font-mono text-foreground bg-white/5 border border-border px-2 py-0.5 rounded-md">
                        {detectedMultiUrls.length} link{detectedMultiUrls.length === 1 ? "" : "s"} detected
                      </span>
                    </div>
                    <textarea
                      value={multiRawText}
                      onChange={(e) => setMultiRawText(e.target.value)}
                      rows={5}
                      placeholder="https://youtube.com/watch?v=sample&#10;https://t.me/channel_join&#10;https://twitter.com/profile/status&#10;https://instagram.com/p/abc&#10;https://example.com/signup"
                      className="w-full bg-background border border-border focus:border-violet-500 rounded-2xl p-3.5 text-xs text-foreground placeholder-zinc-500 outline-none font-mono leading-relaxed transition"
                    />

                    {/* Quick Guide Toggle */}
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => setShowMultiGuide(!showMultiGuide)}
                        className="flex items-center gap-1 text-[11px] hover:text-foreground transition cursor-pointer"
                      >
                        <HelpCircle size={13} className="text-violet-400" />
                        <span>Optional line format: URL | Custom Title | Task Type</span>
                        <ChevronDown size={12} className={`transform transition ${showMultiGuide ? "rotate-180" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMultiRawText(
                            "https://youtube.com/watch?v=sample-video | Watch & Like Our Video | Watch YouTube Video 60s\nhttps://t.me/official_crypto | Join Official Community | Join Telegram Channel\nhttps://x.com/crypto_brand | Follow on X & Repost | Follow on Twitter / X"
                          )
                        }
                        className="text-[11px] text-primary hover:underline cursor-pointer"
                      >
                        Fill Sample Links
                      </button>
                    </div>

                    {showMultiGuide && (
                      <div className="bg-[#101010] border border-border rounded-xl p-3 text-[11px] text-muted-foreground space-y-1 font-mono">
                        <div>https://youtube.com/watch?v=xyz</div>
                        <div>https://t.me/mychannel | Join Telegram Channel</div>
                        <div>https://mysite.com/register | Custom Title | Sign Up on Website</div>
                      </div>
                    )}
                  </div>

                  {/* ── ADAPT TO: WORKERS NEEDED, PROOF REQUIRED, TASK TYPE, INSTRUCTIONS ── */}
                  <div className="rounded-2xl border border-border bg-background/50 p-5 space-y-4">
                    <h3 className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <Sparkles size={14} /> Batch Settings (Adapts to All Tasks)
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Workers Needed */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Users size={14} className="text-primary" />
                          Workers Needed
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={multiWorkersNeeded}
                          onChange={(e) => setMultiWorkersNeeded(Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-violet-500"
                        />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {[10, 25, 50, 100, 250].map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() => setMultiWorkersNeeded(num)}
                              className={`text-[10px] px-2 py-0.5 rounded-md font-mono transition cursor-pointer ${
                                multiWorkersNeeded === num
                                  ? "bg-violet-600 text-white font-bold"
                                  : "bg-white/5 hover:bg-white/10 text-muted-foreground"
                              }`}
                            >
                              {num}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Proof Required */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <FileCheck size={14} className="text-primary" />
                          Proof Required
                        </label>
                        <select
                          value={multiProofType}
                          onChange={(e) => setMultiProofType(e.target.value as any)}
                          className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-violet-500"
                        >
                          <option value="screenshot">Screenshot (AI Vision Verification)</option>
                          <option value="link">Link (Worker Submits Proof URL)</option>
                          <option value="text">Text (Username / Details)</option>
                        </select>
                        <p className="text-[10px] text-muted-foreground pt-1">
                          Defines what proof workers must upload.
                        </p>
                      </div>

                      {/* Task Type */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Coins size={14} className="text-amber-400" />
                          Task Type
                        </label>
                        <select
                          value={multiTaskType}
                          onChange={(e) => setMultiTaskType(e.target.value)}
                          className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-violet-500 truncate"
                        >
                          <option value="auto">🤖 Auto-Detect by AI from URL</option>
                          {taskTypes.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-muted-foreground pt-1">
                          Auto-detects YouTube, Telegram, X, Apps, Web.
                        </p>
                      </div>
                    </div>

                    {/* Instructions */}
                    <div className="space-y-1.5 pt-2">
                      <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <FileText size={14} className="text-amber-400" />
                        Instructions (Directions for Workers)
                      </label>
                      <textarea
                        value={multiInstructions}
                        onChange={(e) => setMultiInstructions(e.target.value)}
                        rows={3}
                        className="w-full rounded-xl border border-border bg-background p-2.5 text-xs outline-none focus:border-violet-500 resize-none font-sans leading-relaxed"
                        placeholder="Step-by-step instructions for workers..."
                      />
                    </div>

                    {/* Approval Type */}
                    <div className="space-y-1.5 pt-1">
                      <label className="text-xs font-bold text-foreground">Task Approval Mode</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label
                          onClick={() => setMultiApprovalType("auto")}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs transition ${
                            multiApprovalType === "auto"
                              ? "border-primary bg-primary/10 text-foreground font-bold"
                              : "border-border text-muted-foreground hover:border-white/20"
                          }`}
                        >
                          <input
                            type="radio"
                            name="multi_approval"
                            checked={multiApprovalType === "auto"}
                            onChange={() => setMultiApprovalType("auto")}
                            className="accent-[#0ea5e9]"
                          />
                          <span>⚡ Auto Approve (AI Check & Instant Payout)</span>
                        </label>
                        <label
                          onClick={() => setMultiApprovalType("manual")}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs transition ${
                            multiApprovalType === "manual"
                              ? "border-amber-400 bg-amber-400/10 text-white font-bold"
                              : "border-border text-muted-foreground hover:border-white/20"
                          }`}
                        >
                          <input
                            type="radio"
                            name="multi_approval"
                            checked={multiApprovalType === "manual"}
                            onChange={() => setMultiApprovalType("manual")}
                            className="accent-amber-400"
                          />
                          <span>👤 Manual Approve (Review Each Submission)</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* ── ADAPTED TASKS INTERACTIVE PREVIEW & BULK EDIT ── */}
                  {multiAdaptedTasks.length > 0 && (
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                          <CheckCircle2 size={16} className="text-primary" />
                          <span>Adapted Tasks ({multiAdaptedTasks.length})</span>
                        </h3>
                        <span className="text-xs text-muted-foreground">
                          Edit titles, instructions, or types below before publishing:
                        </span>
                      </div>

                      <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                        {multiAdaptedTasks.map((t, idx) => (
                          <div
                            key={t.id}
                            className="rounded-2xl border border-border bg-background/80 p-4 space-y-3 transition hover:border-violet-500/40"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono text-muted-foreground font-bold">Task #{idx + 1}</span>
                              <div className="flex items-center gap-2">
                                <span className="bg-primary/15 text-primary px-2 py-0.5 rounded-md font-bold text-[10px]">
                                  {t.taskType}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMultiAdaptedTasks((prev) => prev.filter((_, i) => i !== idx));
                                  }}
                                  className="text-muted-foreground hover:text-rose-400 p-1 transition"
                                  title="Remove task"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            {/* Task Title */}
                            <div>
                              <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">
                                Task Title
                              </label>
                              <input
                                type="text"
                                value={t.title}
                                onChange={(e) => {
                                  const updated = [...multiAdaptedTasks];
                                  updated[idx].title = e.target.value;
                                  setMultiAdaptedTasks(updated);
                                }}
                                className="w-full bg-card border border-border rounded-lg px-3 py-1.5 text-xs text-foreground outline-none focus:border-violet-500"
                              />
                            </div>

                            {/* URL, Task Type, Proof Type */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                              <div>
                                <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">
                                  Task URL
                                </label>
                                <input
                                  type="url"
                                  value={t.url}
                                  onChange={(e) => {
                                    const updated = [...multiAdaptedTasks];
                                    updated[idx].url = e.target.value;
                                    setMultiAdaptedTasks(updated);
                                  }}
                                  className="w-full bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-mono outline-none focus:border-violet-500 truncate"
                                />
                              </div>

                              <div>
                                <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">
                                  Task Type
                                </label>
                                <select
                                  value={t.taskType}
                                  onChange={(e) => {
                                    const updated = [...multiAdaptedTasks];
                                    updated[idx].taskType = e.target.value;
                                    setMultiAdaptedTasks(updated);
                                  }}
                                  className="w-full bg-card border border-border rounded-lg px-2 py-1.5 text-xs text-foreground outline-none focus:border-violet-500"
                                >
                                  {taskTypes.map((type) => (
                                    <option key={type} value={type}>
                                      {type}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">
                                  Proof Required
                                </label>
                                <select
                                  value={t.proofType}
                                  onChange={(e) => {
                                    const updated = [...multiAdaptedTasks];
                                    updated[idx].proofType = e.target.value as any;
                                    setMultiAdaptedTasks(updated);
                                  }}
                                  className="w-full bg-card border border-border rounded-lg px-2 py-1.5 text-xs text-foreground outline-none focus:border-violet-500"
                                >
                                  <option value="screenshot">Screenshot</option>
                                  <option value="link">Link</option>
                                  <option value="text">Text</option>
                                </select>
                              </div>
                            </div>

                            {/* Workers Needed & Instructions */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                              <div className="sm:col-span-1">
                                <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">
                                  Workers Needed
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  value={t.workersNeeded}
                                  onChange={(e) => {
                                    const updated = [...multiAdaptedTasks];
                                    updated[idx].workersNeeded = Math.max(1, parseInt(e.target.value, 10) || 1);
                                    setMultiAdaptedTasks(updated);
                                  }}
                                  className="w-full bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-violet-500"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">
                                  Instructions
                                </label>
                                <input
                                  type="text"
                                  value={t.instructions}
                                  onChange={(e) => {
                                    const updated = [...multiAdaptedTasks];
                                    updated[idx].instructions = e.target.value;
                                    setMultiAdaptedTasks(updated);
                                  }}
                                  className="w-full bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-violet-500"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Multi-Task Total Budget Card */}
                  <div className="rounded-2xl border-2 border-violet-500/40 bg-gradient-to-br from-violet-950/30 via-card to-background p-5 shadow-lg space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-violet-600/20 text-violet-400 flex items-center justify-center">
                          <Calculator size={18} />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-foreground uppercase tracking-wide">
                            Total Batch Budget Amount
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {multiAdaptedTasks.length} tasks · {multiTotalWorkers} total worker slots
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-black text-primary">
                          ${multiTotalBudget.toFixed(2)} <span className="text-xs font-semibold text-muted-foreground">USD</span>
                        </div>
                        <div className="text-xs font-bold text-muted-foreground">
                          {walletLabel}: ${walletBalance.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border text-xs">
                      <div className="bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Tasks Count</span>
                        <span className="font-bold text-foreground">{multiAdaptedTasks.length} tasks</span>
                      </div>
                      <div className="bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Total Workers</span>
                        <span className="font-bold text-foreground">{multiTotalWorkers} completions</span>
                      </div>
                      <div className="bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">Est. Pay Rate</span>
                        <span className="font-bold text-foreground">$0.70 / worker</span>
                      </div>
                      <div className="bg-background/80 rounded-xl p-2.5 border border-border">
                        <span className="text-muted-foreground block text-[11px]">{walletLabel}</span>
                        <span className="font-bold text-foreground">${walletBalance.toFixed(2)}</span>
                      </div>
                    </div>

                    {multiHasSufficientFunds ? (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-400 font-medium">
                        <CheckCircle2 size={16} className="shrink-0" />
                        <span>
                          Sufficient funds in {walletLabel}. ${multiTotalBudget.toFixed(2)} will be locked to fund all {multiAdaptedTasks.length} tasks upon publishing.
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-300">
                        <div className="flex items-center gap-2">
                          <AlertTriangle size={18} className="shrink-0 text-amber-400" />
                          <div>
                            <p className="font-bold">Insufficient {walletLabel} balance</p>
                            <p className="text-[11px] text-amber-200/80">
                              You need an additional ${multiBalanceDifference.toFixed(2)} to fund this batch of tasks.
                            </p>
                          </div>
                        </div>
                        <Link href="/deposit">
                          <Button size="sm" className="bg-amber-400 text-black hover:bg-amber-300 font-bold text-xs h-8 px-4 rounded-lg">
                            Deposit ${multiBalanceDifference.toFixed(2)}
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Submit All Multi-Tasks Button */}
                  <Button
                    disabled={
                      isPublishingMulti ||
                      multiAdaptedTasks.length === 0 ||
                      !multiHasSufficientFunds
                    }
                    onClick={handlePublishAllMulti}
                    className="mt-3 w-full bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 py-6 text-white font-black text-base shadow-xl shadow-violet-500/25 cursor-pointer transition-all hover:scale-[1.01]"
                  >
                    {isPublishingMulti ? (
                      <span className="flex items-center gap-2">
                        <Loader2 size={18} className="animate-spin" />
                        Publishing {multiAdaptedTasks.length} Tasks with AI...
                      </span>
                    ) : !multiHasSufficientFunds ? (
                      `Insufficient Balance ($${walletBalance.toFixed(2)} / $${multiTotalBudget.toFixed(2)})`
                    ) : (
                      <span className="flex items-center gap-2">
                        <Zap size={18} className="text-amber-300" />
                        🚀 Post All {multiAdaptedTasks.length} Tasks with AI — Fund ${multiTotalBudget.toFixed(2)}
                      </span>
                    )}
                  </Button>
                </div>
              )}
            </section>

            {/* Sidebar */}
            <aside className="space-y-4">
              {/* Wallet Card */}
              <div className="rounded-3xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 text-primary">
                  <Megaphone size={18} />
                  <span className="font-bold">{walletLabel}</span>
                </div>
                <p className="mt-4 text-3xl font-black">
                  {walletLoading ? "—" : `$${walletBalance.toFixed(2)}`}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {user?.isAdmin
                    ? "Task funding is deducted from the admin wallet."
                    : "Every deposit goes straight to your Advertising Wallet to fund marketing tasks."}
                </p>
                <Link href="/deposit">
                  <Button variant="outline" className="mt-4 w-full border-primary/30 text-primary font-bold">
                    Deposit to Advertising Wallet
                  </Button>
                </Link>
              </div>

              {/* Live Budget Breakdown Card */}
              <div className="rounded-3xl border border-primary/20 bg-primary/5 p-5 space-y-3">
                <div className="flex items-center gap-2 text-primary">
                  <Coins size={18} />
                  <span className="font-bold">
                    {postMode === "ai-multi" ? "AI Batch Budget Overview" : "Total Budget Overview"}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  {postMode === "ai-multi" ? (
                    <>
                      <div className="flex justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Mode:</span>
                        <span className="font-bold text-violet-400">AI Multi-Task Batch</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Tasks:</span>
                        <span className="font-medium text-foreground">{multiAdaptedTasks.length} tasks</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Total Workers:</span>
                        <span className="font-medium text-foreground">{multiTotalWorkers}</span>
                      </div>
                      <div className="flex justify-between py-1 font-bold text-sm">
                        <span className="text-primary">Batch Budget:</span>
                        <span className="text-primary">${multiTotalBudget.toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between py-1 text-[11px] text-muted-foreground">
                        <span>Remaining Wallet:</span>
                        <span className="font-mono">
                          ${Math.max(0, walletBalance - multiTotalBudget).toFixed(2)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Task:</span>
                        <span className="font-medium text-foreground truncate max-w-[140px]">{form.taskType}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Rate:</span>
                        <span className="font-medium text-foreground">${costPerWorker.toFixed(2)} / completion</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Workers:</span>
                        <span className="font-medium text-foreground">{workersCount}</span>
                      </div>
                      <div className="flex justify-between py-1 font-bold text-sm">
                        <span className="text-primary">Total Budget:</span>
                        <span className="text-primary">${totalBudget.toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between py-1 text-[11px] text-muted-foreground">
                        <span>Remaining Wallet:</span>
                        <span className="font-mono">
                          ${Math.max(0, walletBalance - totalBudget).toFixed(2)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* How approval works */}
              <div className="rounded-3xl border border-border bg-card p-5">
                <div className="flex items-center gap-2">
                  <Info size={17} className="text-primary" />
                  <span className="font-bold">How approval works</span>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  <strong>Auto Approve (AI Check):</strong> Our AI inspects the worker&apos;s screenshot against your task instructions. Verified proofs are paid immediately from your locked budget.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  <strong>Manual Approve:</strong> Proofs stay pending until you review and click Approve or Reject in{" "}
                  <Link href="/my-tasks" className="text-primary underline">
                    My Tasks
                  </Link>
                  .
                </p>
              </div>
            </aside>
          </div>
        </div>

        {/* AI Auto Post Modal fallback */}
        <AiAutoPostTaskModal
          isOpen={isAiAutoPostModalOpen}
          onClose={() => setIsAiAutoPostModalOpen(false)}
          onSuccess={() => {
            toast({
              title: "🚀 Tasks Published!",
              description: "All multi-link micro-tasks have been created and published to Marketplace.",
            });
            setLocation("/my-tasks");
          }}
          getAuthHeaders={getAuthHeaders}
        />
      </main>
    </div>
  );
}
