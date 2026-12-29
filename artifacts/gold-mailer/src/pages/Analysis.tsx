import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";
import {
  BarChart3,
  Megaphone,
  Wallet,
  TrendingUp,
  Users,
  CheckCircle2,
  Clock3,
  PlusCircle,
  ArrowDownCircle,
  ExternalLink,
} from "lucide-react";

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

export default function Analysis() {
  const { user } = useAuth();
  const { convert: convertCurrency } = useLiveCurrency(user?.country);
  const [timeframe, setTimeframe] = useState<"7d" | "30d">("7d");

  const { data: campaigns = [], isLoading: loadingCampaigns } = useQuery<any[]>({
    queryKey: ["analysis-my-campaigns"],
    queryFn: async () => {
      const res = await fetch("/api/marketplace/my-tasks", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
  });

  const { data: transactions = [], isLoading: loadingTx } = useQuery<any[]>({
    queryKey: ["analysis-transactions"],
    queryFn: async () => {
      const res = await fetch("/api/transactions", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
  });

  const advWallet = Number((user as any)?.advertisingWallet || (user as any)?.advertising_wallet || 0);
  const advWalletConv = convertCurrency(advWallet);

  const stats = useMemo(() => {
    const activeCampaigns = campaigns.filter(
      (c) => c.status === "approved" || c.status === "active"
    ).length;
    const totalBudget = campaigns.reduce((s, c) => s + (Number(c.totalCost) || 0), 0);
    const lockedBudget = campaigns.reduce((s, c) => s + (Number(c.lockedBudget) || 0), 0);
    const totalNeeded = campaigns.reduce((s, c) => s + (Number(c.workersNeeded) || 0), 0);
    const totalCompleted = campaigns.reduce((s, c) => s + (Number(c.workersCompleted) || 0), 0);

    let totalSubmissions = 0;
    let approvedSubs = 0;
    let pendingSubs = 0;
    let rejectedSubs = 0;

    for (const c of campaigns) {
      const subs = Array.isArray(c.submissions) ? c.submissions : [];
      totalSubmissions += subs.length;
      for (const s of subs) {
        if (s.status === "approved") approvedSubs += 1;
        else if (s.status === "rejected") rejectedSubs += 1;
        else pendingSubs += 1;
      }
    }

    const deposits = transactions.filter(
      (t) => t.type === "deposit" && (t.status === "approved" || t.status === "completed")
    );
    const totalDeposited = deposits.reduce((s, t) => s + (parseFloat(t.amount) || 0), 0);
    const completionRate = totalNeeded > 0 ? Math.min(100, Math.round((totalCompleted / totalNeeded) * 100)) : 0;

    return {
      activeCampaigns,
      totalCampaigns: campaigns.length,
      totalBudget,
      lockedBudget,
      totalNeeded,
      totalCompleted,
      completionRate,
      totalSubmissions,
      approvedSubs,
      pendingSubs,
      rejectedSubs,
      totalDeposited,
      deposits,
    };
  }, [campaigns, transactions]);

  const dailySeries = useMemo(() => {
    const days = timeframe === "30d" ? 14 : 7;
    const out: Array<{ label: string; dateStr: string; deposited: number; campaignSpend: number }> = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const label =
        days > 7
          ? `${d.getMonth() + 1}/${d.getDate()}`
          : d.toLocaleDateString("en-US", { weekday: "short" });

      const deposited = stats.deposits
        .filter((t: any) => String(t.createdAt || t.date || "").startsWith(dateStr))
        .reduce((s: number, t: any) => s + (parseFloat(t.amount) || 0), 0);

      const campaignSpend = campaigns
        .filter((c: any) => String(c.createdAt || "").startsWith(dateStr))
        .reduce((s: number, c: any) => s + (Number(c.totalCost) || 0), 0);

      out.push({
        label,
        dateStr,
        deposited: Math.round(deposited * 100) / 100,
        campaignSpend: Math.round(campaignSpend * 100) / 100,
      });
    }
    return out;
  }, [stats.deposits, campaigns, timeframe]);

  const maxChartVal = Math.max(
    1,
    ...dailySeries.map((d) => Math.max(d.deposited, d.campaignSpend))
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Sidebar />
      <main className="flex-1 pb-28 md:pb-12 pt-20 md:pt-24 px-4 sm:px-6 max-w-6xl mx-auto w-full space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 mb-2">
              <BarChart3 size={12} /> Advertising Account Analysis
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Campaign &amp; Ad Spend Analysis
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Track your advertising budget, deposit inflows, worker completions, and campaign ROI in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/deposit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-card border border-amber-400/30 text-amber-300 hover:bg-amber-400/10 text-xs font-bold transition-colors"
            >
              <ArrowDownCircle size={14} /> Fund Ads Wallet
            </Link>
            <Link
              href="/post-task"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black transition-colors"
            >
              <PlusCircle size={14} /> Launch Campaign
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-b from-[#201910] to-[#141414] p-4">
            <div className="flex items-center justify-between text-xs text-amber-300 font-bold">
              <span>Ads Balance</span>
              <Megaphone size={15} />
            </div>
            <p className="text-2xl font-black mt-2 tabular-nums">
              {advWalletConv.symbol}{advWalletConv.formatted}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              Locked: ${stats.lockedBudget.toFixed(2)}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-emerald-400 font-bold">
              <span>Total Deposited</span>
              <Wallet size={15} />
            </div>
            <p className="text-2xl font-black mt-2 tabular-nums">
              ${stats.totalDeposited.toFixed(2)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              Total Campaign Spend: ${stats.totalBudget.toFixed(2)}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-primary font-bold">
              <span>Task Completion</span>
              <TrendingUp size={15} />
            </div>
            <p className="text-2xl font-black mt-2 tabular-nums">
              {stats.completionRate}%
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              {stats.totalCompleted} / {stats.totalNeeded} workers filled
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-cyan-400 font-bold">
              <span>Worker Proofs</span>
              <Users size={15} />
            </div>
            <p className="text-2xl font-black mt-2 tabular-nums">
              {stats.totalSubmissions}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              {stats.approvedSubs} approved · {stats.pendingSubs} pending
            </p>
          </div>
        </div>

        {/* Spend & Deposit Chart */}
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-foreground">Deposit vs Campaign Budget Activity</h2>
              <p className="text-xs text-muted-foreground">
                Green bars show approved deposits; amber bars show new campaign spend.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-background border border-border p-1 text-xs">
              <button
                type="button"
                onClick={() => setTimeframe("7d")}
                className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  timeframe === "7d" ? "bg-primary hover:bg-sky-600 text-primary-foreground" : "text-zinc-400 hover:text-foreground"
                }`}
              >
                7D
              </button>
              <button
                type="button"
                onClick={() => setTimeframe("30d")}
                className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  timeframe === "30d" ? "bg-primary hover:bg-sky-600 text-primary-foreground" : "text-zinc-400 hover:text-foreground"
                }`}
              >
                14D
              </button>
            </div>
          </div>

          {loadingCampaigns || loadingTx ? (
            <div className="h-44 flex items-center justify-center text-xs text-muted-foreground">
              Loading analytics...
            </div>
          ) : (
            <div className="grid grid-cols-7 sm:grid-cols-7 gap-2 items-end h-44 pt-4 px-1 border-b border-border" style={{ gridTemplateColumns: `repeat(${dailySeries.length}, minmax(0, 1fr))` }}>
              {dailySeries.map((day) => {
                const depPct = day.deposited > 0 ? Math.max(8, Math.round((day.deposited / maxChartVal) * 100)) : 2;
                const spendPct = day.campaignSpend > 0 ? Math.max(8, Math.round((day.campaignSpend / maxChartVal) * 100)) : 2;
                return (
                  <div key={day.dateStr} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div className="w-full flex-1 flex items-end justify-center gap-1">
                      <div
                        title={`${day.dateStr}: $${day.deposited.toFixed(2)} deposited`}
                        className="w-2.5 sm:w-3 rounded-t bg-primary/85 transition-all"
                        style={{ height: `${depPct}%` }}
                      />
                      <div
                        title={`${day.dateStr}: $${day.campaignSpend.toFixed(2)} campaign spend`}
                        className="w-2.5 sm:w-3 rounded-t bg-amber-400/90 transition-all"
                        style={{ height: `${spendPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-muted-foreground font-semibold truncate">{day.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Campaigns Performance List */}
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-foreground">
                Campaign Performance ({stats.totalCampaigns})
              </h2>
              <p className="text-xs text-muted-foreground">
                {stats.activeCampaigns} active · {stats.totalCampaigns - stats.activeCampaigns} paused/completed
              </p>
            </div>
            <Link
              href="/my-tasks"
              className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
            >
              Manage Campaigns <ExternalLink size={12} />
            </Link>
          </div>

          {campaigns.length === 0 ? (
            <div className="rounded-xl border border-border bg-background p-8 text-center space-y-2">
              <p className="text-sm font-bold text-foreground">No campaigns launched yet</p>
              <p className="text-xs text-muted-foreground">
                Create a Task or Microjob campaign to start tracking real worker completions and ROI here.
              </p>
              <Link
                href="/post-task"
                className="inline-flex items-center gap-1.5 mt-2 px-4 py-2 rounded-xl bg-amber-400 text-black font-black text-xs"
              >
                <PlusCircle size={14} /> Post Your First Campaign
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.map((c: any) => {
                const needed = Math.max(1, Number(c.workersNeeded || 1));
                const done = Number(c.workersCompleted || 0);
                const pct = Math.min(100, Math.round((done / needed) * 100));
                const subs = Array.isArray(c.submissions) ? c.submissions : [];
                const pending = subs.filter((s: any) => s.status === "pending").length;
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-border bg-card p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-foreground truncate">{c.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {c.taskType} · ${Number(c.payPerTask || 0).toFixed(2)}/worker · Budget ${Number(c.totalCost || 0).toFixed(2)}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                          c.status === "approved" || c.status === "active"
                            ? "bg-primary/10 text-primary border-primary/30"
                            : "bg-zinc-800 text-foreground border-zinc-700"
                        }`}
                      >
                        {c.status || "active"}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-sky-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 size={12} className="text-primary" /> {done}/{needed} completed ({pct}%)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 size={12} className="text-amber-300" /> {subs.length} submissions ({pending} pending)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
