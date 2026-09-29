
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
import { useState, useMemo } from "react";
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
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { taskTypes, type Wallets } from "@/lib/marketplace";
import { useLiveCurrency } from "@/lib/currency";
import { AiAutoPostTaskModal } from "@/components/AiAutoPostTaskModal";

export default function PostTask() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const { convert } = useLiveCurrency(user?.country);

  const [isAiAutoPostOpen, setIsAiAutoPostOpen] = useState(false);
  const isMainAdmin = user?.isAdmin || user?.email?.toLowerCase() === "gaway8283@gmail.com";
  const [form, setForm] = useState({
    title: "",
    taskType: taskTypes[0],
    description: "",
    proofType: "screenshot",
    taskUrl: "",
    workersNeeded: "10",
    approvalType: "auto" as "auto" | "manual",
  });

  // Fetch wallets (including advertising wallet)
  const { data: wallets, isLoading: walletLoading } = useQuery<Wallets>({
    queryKey: ["marketplace-wallets"],
    queryFn: async () => {
      const response = await fetch("/api/marketplace/wallets", { credentials: "include", headers: getAuthHeaders() });
      if (!response.ok) throw new Error("Unable to load wallet");
      return response.json();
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

  // Dynamic budget calculations
  const costPerWorker = useMemo(() => {
    if (pricingData?.prices && form.taskType in pricingData.prices) {
      return Number(pricingData.prices[form.taskType]) || 0.70;
    }
    return pricingData?.defaultPrice ?? 0.70;
  }, [pricingData, form.taskType]);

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

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/marketplace/tasks", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          ...form,
          approval_type: form.approvalType,
          workersNeeded: Number(form.workersNeeded),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to post task");
      return data;
    },
    onSuccess: () => {
      toast({
        title: "Task posted successfully!",
        description:
          form.approvalType === "auto"
            ? `Total budget of $${totalBudget.toFixed(2)} locked from your ${walletLabel}. Auto Approve (AI Check) is active.`
            : `Total budget of $${totalBudget.toFixed(2)} locked from your ${walletLabel}. Manual Approve is active.`,
      });
      setLocation("/my-tasks");
    },
    onError: (error: Error) =>
      toast({ title: "Could not post task", description: error.message, variant: "destructive" }),
  });

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="px-4 pb-16 pt-20 sm:ml-16">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/tasks"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={15} /> Back to tasks
            </Link>
            <Link href="/my-tasks">
              <Button variant="outline" size="sm" className="gap-2 border-primary/40 text-primary">
                <BriefcaseBusiness size={14} /> Manage My Tasks (/my-tasks)
              </Button>
            </Link>
            {isMainAdmin && (
              <Button
                type="button"
                onClick={() => setIsAiAutoPostOpen(true)}
                className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-extrabold text-xs h-9 px-4 rounded-xl shadow-lg shadow-violet-500/20 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02]"
              >
                <Sparkles size={14} className="text-amber-300 animate-spin" />
                <span>🤖 IA Auto-Post Multi-Task</span>
              </Button>
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <section className="rounded-3xl border border-white/5 bg-card p-6 sm:p-8">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.18em] text-primary">
                    {user?.isAdmin ? "Admin marketplace" : "Advertise"}
                  </p>
                  <h1 className="mt-2 text-3xl font-black">Post a task</h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Reach workers who will complete actions and submit verified proof.
                  </p>
                </div>
                <div className="rounded-2xl border border-primary/20 bg-primary/10 px-4 py-2 text-right">
                  <span className="text-[10px] uppercase font-bold text-primary block">Your {walletLabel}</span>
                  <span className="text-lg font-black text-foreground">
                    {walletLoading ? "..." : `$${walletBalance.toFixed(2)}`}
                  </span>
                </div>
              </div>

              <div className="mt-8 space-y-5">
                <label className="block text-sm font-bold">
                  Task title
                  <input
                    value={form.title}
                    onChange={(event) => update("title", event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    placeholder="Example: Follow our Instagram page"
                  />
                </label>

                <label className="block text-sm font-bold">
                  Task type
                  <select
                    value={form.taskType}
                    onChange={(event) => update("taskType", event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                  >
                    {taskTypes.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-bold">
                  Task link / URL (optional)
                  <input
                    value={form.taskUrl}
                    onChange={(event) => update("taskUrl", event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    placeholder="https://..."
                  />
                </label>

                <label className="block text-sm font-bold">
                  Instructions
                  <textarea
                    value={form.description}
                    onChange={(event) => update("description", event.target.value)}
                    rows={5}
                    className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    placeholder="Tell workers exactly what to do and what counts as valid proof."
                  />
                </label>

                <div className="grid gap-5 sm:grid-cols-2">
                  <label className="block text-sm font-bold">
                    Proof required
                    <select
                      value={form.proofType}
                      onChange={(event) => update("proofType", event.target.value)}
                      className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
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
                      className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    />
                  </label>
                </div>

                {/* ── TOTAL BUDGET (BOGET) DISPLAY CARD ── */}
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
                          Calculated based on {workersCount} workers at ${costPerWorker.toFixed(2)}/worker
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-2xl font-black text-primary">
                        ${totalBudget.toFixed(2)} <span className="text-xs font-semibold text-muted-foreground">USD</span>
                      </div>
                      <div className="text-xs font-bold text-muted-foreground">
                        ≈ {localBudget.symbol}{localBudget.formatted} {localBudget.currencyCode}
                      </div>
                    </div>
                  </div>

                  {/* Budget details breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs">
                    <div className="bg-background/80 rounded-xl p-2.5 border border-white/5">
                      <span className="text-muted-foreground block text-[11px]">Pay per Worker</span>
                      <span className="font-bold text-foreground">${costPerWorker.toFixed(2)}</span>
                    </div>
                    <div className="bg-background/80 rounded-xl p-2.5 border border-white/5">
                      <span className="text-muted-foreground block text-[11px]">Workers Goal</span>
                      <span className="font-bold text-foreground">{workersCount} workers</span>
                    </div>
                    <div className="col-span-2 sm:col-span-1 bg-background/80 rounded-xl p-2.5 border border-white/5">
                      <span className="text-muted-foreground block text-[11px]">{walletLabel}</span>
                      <span className="font-bold text-foreground">${walletBalance.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Sufficiency Status Banner */}
                  {hasSufficientFunds ? (
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-400 font-medium">
                      <CheckCircle2 size={16} className="shrink-0" />
                      <span>
                        Sufficient funds available in your {walletLabel}. ${totalBudget.toFixed(2)} will be locked when you publish.
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-300">
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={18} className="shrink-0 text-amber-400" />
                        <div>
                          <p className="font-bold">Insufficient {walletLabel} balance</p>
                          <p className="text-[11px] text-amber-200/80">
                            You need an additional ${balanceDifference.toFixed(2)} to fund this task.
                          </p>
                        </div>
                      </div>
                      <Link href="/deposit">
                        <Button size="sm" className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0">
                          Deposit to {walletLabel}
                        </Button>
                      </Link>
                    </div>
                  )}
                </div>

                {/* Approval Type Choice - 2 Radio Buttons (Default: Auto Approve) */}
                <div className="space-y-3 pt-1">
                  <span className="block text-sm font-bold">Approval Type</span>
                  <div className="grid gap-3">
                    <label
                      onClick={() => update("approvalType", "auto")}
                      className={`flex items-start gap-3.5 rounded-2xl border p-4 cursor-pointer transition-all ${
                        form.approvalType === "auto"
                          ? "border-[#00ff88] bg-[#00ff88]/10"
                          : "border-white/10 bg-background hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name="approval_type"
                        value="auto"
                        checked={form.approvalType === "auto"}
                        onChange={() => update("approvalType", "auto")}
                        className="mt-1 h-4 w-4 accent-[#00ff88]"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-white flex items-center gap-1.5">
                            <Sparkles size={15} className="text-[#00ff88]" />
                            Auto Approve (AI Check) - Recommended
                          </span>
                          <span className="rounded-md bg-[#00ff88]/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#00ff88]">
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
                          : "border-white/10 bg-background hover:border-white/25"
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
                          <span className="text-sm font-black text-white flex items-center gap-1.5">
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

                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                  Task pricing is controlled by the Task Nest admin panel. Every deposit credits directly to your Advertising Wallet. Your task budget is locked upon posting and released to verified workers.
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
            </section>

            <aside className="space-y-4">
              {/* Wallet Card */}
              <div className="rounded-3xl border border-white/5 bg-card p-5">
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
                  <span className="font-bold">Total Budget Overview</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-muted-foreground">Task:</span>
                    <span className="font-medium text-foreground truncate max-w-[140px]">{form.taskType}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-muted-foreground">Rate:</span>
                    <span className="font-medium text-foreground">${costPerWorker.toFixed(2)} / completion</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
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
                </div>
              </div>

              {/* How approval works */}
              <div className="rounded-3xl border border-white/5 bg-card p-5">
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
        <AiAutoPostTaskModal
          isOpen={isAiAutoPostOpen}
          onClose={() => setIsAiAutoPostOpen(false)}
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
