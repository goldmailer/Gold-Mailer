import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowUpFromLine, Briefcase, CheckSquare, ClipboardList, Clock, FileCheck, RefreshCw, XCircle } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { readCached, writeCached } from "@/lib/cache";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function EarnerDashboard() {
  const { user, wallet, walletRefreshing, refreshWallet } = useAuth();
  const subsCacheKey = `earner_subs_${user?.id || 0}`;
  const tasksCacheKey = `earner_tasks_public`;

  const [submissions, setSubmissions] = useState<any[]>(() => readCached<any[]>(subsCacheKey, []));
  const [tasks, setTasks] = useState<any[]>(() => readCached<any[]>(tasksCacheKey, []));
  const [loading, setLoading] = useState(
    () => readCached<any[]>(subsCacheKey, []).length === 0 && readCached<any[]>(tasksCacheKey, []).length === 0
  );

  useEffect(() => {
    let active = true;
    refreshWallet();
    Promise.all([
      pgFetch("/api/marketplace/submissions").catch(() => null),
      pgFetch("/api/tasks/public").catch(() => null),
    ]).then(([subs, tk]) => {
      if (!active) return;
      if (Array.isArray(subs)) {
        setSubmissions(subs);
        writeCached(subsCacheKey, subs);
      }
      if (tk && Array.isArray(tk.tasks)) {
        const sliced = tk.tasks.slice(0, 8);
        setTasks(sliced);
        writeCached(tasksCacheKey, sliced);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id, subsCacheKey, tasksCacheKey, refreshWallet]);

  const earnerDiamonds = wallet?.earnerDiamonds ?? Math.round((Number(user?.balance || 0)) * 1000);
  const earnerLocal = Number(wallet?.earnerLocalValue ?? 0);
  const currency = String(wallet?.currency || user?.preferredCurrency || "USD");

  const approvedCount = submissions.filter((s) => s.status === "approved").length;
  const pendingCount = submissions.filter((s) => s.status === "pending").length;
  const rejectedSubs = submissions.filter((s) => s.status === "rejected");

  return (
    <DashboardLayout
      title="Earner Dashboard"
      subtitle="Complete social tasks, answer surveys, and withdraw Diamonds in your currency"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3 mb-5">
        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Balance</span>
            {walletRefreshing ? (
              <RefreshCw className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
            ) : (
              <DiamondIcon className="h-3.5 w-3.5 shrink-0" />
            )}
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground truncate">
            {formatDiamonds(earnerDiamonds)}
          </div>
          <div className="text-[10px] sm:text-[11px] font-medium text-primary tabular-nums truncate">
            ≈ {formatCurrency(earnerLocal, currency)}
          </div>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Approved</span>
            <CheckSquare className="h-3.5 w-3.5 text-primary shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{approvedCount}</div>
          <Link href="/tasks" className="text-[10px] sm:text-[11px] font-semibold text-primary hover:underline truncate block">
            Find tasks
          </Link>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Pending</span>
            <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{pendingCount}</div>
          <span className="text-[10px] sm:text-[11px] text-muted-foreground truncate block">In review</span>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px] hidden md:block">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Rejected</span>
            <XCircle className="h-3.5 w-3.5 text-destructive shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{rejectedSubs.length}</div>
          <span className="text-[10px] sm:text-[11px] text-muted-foreground truncate block">See notes below</span>
        </div>
      </div>

      {/* Compact Quick Actions (3 cols mobile / 4 cols desktop) — ZERO post options for Earners */}
      <div className="grid grid-cols-3 md:grid-cols-4 gap-2 mb-5">
        <Link href="/tasks" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <CheckSquare className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Social Tasks</span>
        </Link>
        <Link href="/surveys" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <ClipboardList className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Surveys</span>
        </Link>
        <Link href="/jobs" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Jobs</span>
        </Link>
        <Link href="/submissions" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <FileCheck className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Submissions</span>
        </Link>
        <Link href="/withdraw" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <ArrowUpFromLine className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Withdraw</span>
        </Link>
      </div>

      {/* Freelancer Profile CTA */}
      <div className="pg-card p-3.5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-foreground">
            {user?.hasFreelancerProfile ? "Freelancer Studio" : "Also offer services as a Freelancer"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {user?.hasFreelancerProfile
              ? "Update your skills, portfolio, rates, and orders."
              : "Offer your skills, bid on projects, and get paid securely."}
          </div>
        </div>
        <a
          href={user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
        >
          <Briefcase className="h-3.5 w-3.5" />
          {user?.hasFreelancerProfile ? "Open Freelancer Studio" : "Create Freelancer Profile"}
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Available Tasks — compact 3/4 col grid */}
        <section className="pg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Available Tasks</h2>
            <Link href="/tasks" className="text-xs font-semibold text-primary hover:underline">See all</Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-muted/60" />)}
            </div>
          ) : tasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No tasks available yet. Check back soon.</p>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {tasks.map((t) => (
                <Link key={t.id} href={`/earner/tasks/${t.id}/perform`} className="rounded-lg border border-border p-2 hover:border-primary/50 flex flex-col justify-between min-h-[88px] min-w-0">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-muted-foreground truncate">{t.platform || t.taskType}</div>
                    <div className="text-[11px] font-bold line-clamp-2 leading-tight mt-0.5">{t.title}</div>
                  </div>
                  <div className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-primary tabular-nums mt-1.5">
                    <DiamondIcon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{formatDiamonds(t.diamonds)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Submission Status & Rejection Reasons */}
        <section className="pg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Recent Submissions</h2>
            <Link href="/submissions" className="text-xs font-semibold text-primary hover:underline">See all</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : submissions.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">You haven&apos;t submitted any task proofs yet.</p>
          ) : (
            <div className="space-y-2">
              {submissions.slice(0, 6).map((s) => (
                <div key={s.id} className="rounded-lg border border-border p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold truncate">{s.title}</div>
                    <span className={`text-[10px] font-bold uppercase shrink-0 ${
                      s.status === "approved" ? "text-emerald-600 dark:text-emerald-400" :
                      s.status === "rejected" ? "text-destructive" : "text-amber-600 dark:text-amber-400"
                    }`}>
                      {s.status}
                    </span>
                  </div>
                  {s.status === "rejected" && (s.rejectionReason || s.aiReason) && (
                    <p className="mt-1 text-[11px] text-destructive">
                      Reason: {s.rejectionReason || s.aiReason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
