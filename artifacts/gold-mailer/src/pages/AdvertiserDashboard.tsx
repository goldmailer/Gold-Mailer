import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Briefcase, ExternalLink, FileCheck, ListChecks, PlusCircle, RefreshCw, Wallet } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { readCached, writeCached } from "@/lib/cache";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function AdvertiserDashboard() {
  const { user, wallet, walletRefreshing, refreshWallet } = useAuth();
  const tasksCacheKey = `adv_tasks_${user?.id || 0}`;
  const jobsCacheKey = `adv_jobs_${user?.id || 0}`;

  const [myTasks, setMyTasks] = useState<any[]>(() => readCached<any[]>(tasksCacheKey, []));
  const [myJobs, setMyJobs] = useState<any[]>(() => readCached<any[]>(jobsCacheKey, []));
  const [loading, setLoading] = useState(() => readCached<any[]>(tasksCacheKey, []).length === 0 && readCached<any[]>(jobsCacheKey, []).length === 0);

  useEffect(() => {
    let active = true;
    refreshWallet();
    Promise.all([
      pgFetch("/api/marketplace/my-tasks").catch(() => null),
      pgFetch("/api/my-jobs").catch(() => null),
    ]).then(([mt, mj]) => {
      if (!active) return;
      if (mt) {
        const nextTasks = Array.isArray(mt) ? mt : mt?.tasks || [];
        setMyTasks(nextTasks);
        writeCached(tasksCacheKey, nextTasks);
      }
      if (mj && Array.isArray(mj.jobs)) {
        setMyJobs(mj.jobs);
        writeCached(jobsCacheKey, mj.jobs);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id, tasksCacheKey, jobsCacheKey, refreshWallet]);

  const advDiamonds = wallet?.advertiserDiamonds ?? Math.round((Number(user?.advertisingWallet || 0)) * 1000);
  const advLocal = Number(wallet?.advertiserLocalValue ?? 0);
  const currency = String(wallet?.currency || user?.preferredCurrency || "USD");
  const freelancerHref = user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup";

  return (
    <DashboardLayout
      title="Advertiser Dashboard"
      subtitle="Post social tasks and jobs for earners, and review proof submissions"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-3 md:grid-cols-3 gap-2 sm:gap-3 mb-5">
        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Task Balance</span>
            {walletRefreshing ? (
              <RefreshCw className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
            ) : (
              <DiamondIcon className="h-3.5 w-3.5 shrink-0" />
            )}
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground truncate">
            {formatDiamonds(advDiamonds)}
          </div>
          <div className="text-[10px] sm:text-[11px] font-medium text-primary tabular-nums truncate">
            ≈ {formatCurrency(advLocal, currency)}
          </div>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Posted Tasks</span>
            <ListChecks className="h-3.5 w-3.5 text-primary shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{myTasks.length}</div>
          <Link href="/my-tasks" className="text-[10px] sm:text-[11px] font-semibold text-primary hover:underline truncate block">
            Manage tasks
          </Link>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Posted Jobs</span>
            <Briefcase className="h-3.5 w-3.5 text-primary shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{myJobs.length}</div>
          <Link href="/my-jobs" className="text-[10px] sm:text-[11px] font-semibold text-primary hover:underline truncate block">
            Manage jobs
          </Link>
        </div>
      </div>

      {/* Compact Quick Actions (3 cols mobile / 4 cols desktop) */}
      <div className="grid grid-cols-3 md:grid-cols-4 gap-2 mb-5">
        <Link href="/post-task" className="pg-card p-2.5 flex flex-col sm:flex-row items-center sm:items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <PlusCircle className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Post Task</span>
        </Link>
        <Link href="/post-job" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Post Job</span>
        </Link>
        <Link href="/my-tasks" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <FileCheck className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Proofs</span>
        </Link>
        <Link href="/deposit" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <Wallet className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Deposit Funds</span>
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
              ? "Manage your services, bids, orders, and earnings."
              : "Offer your skills, bid on projects, and get paid securely."}
          </div>
        </div>
        <a
          href={freelancerHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
        >
          <Briefcase className="h-3.5 w-3.5" />
          {user?.hasFreelancerProfile ? "Open Freelancer Studio" : "Create Freelancer Profile"}
          <ExternalLink className="h-3 w-3 opacity-80" />
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Social Tasks */}
        <section className="pg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Your Social Tasks</h2>
            <Link href="/my-tasks" className="text-xs font-semibold text-primary hover:underline">Manage all</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : myTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No tasks posted yet. Create a task to reach earners.</p>
          ) : (
            <div className="space-y-2">
              {myTasks.slice(0, 5).map((t) => (
                <Link key={t.id} href="/my-tasks" className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{t.title}</div>
                    <div className="text-[11px] text-muted-foreground">{t.platform || t.taskType} · {t.status}</div>
                  </div>
                  <div className="text-xs font-bold tabular-nums shrink-0 ml-2">{formatDiamonds(t.diamondReward || t.diamonds || 0)}</div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Jobs */}
        <section className="pg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Your Posted Jobs</h2>
            <Link href="/my-jobs" className="text-xs font-semibold text-primary hover:underline">Manage all</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : myJobs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No jobs posted yet. Post a job for earners.</p>
          ) : (
            <div className="space-y-2">
              {myJobs.slice(0, 5).map((j) => (
                <Link key={j.id} href={`/jobs/${j.id}`} className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{j.title}</div>
                    <div className="text-[11px] text-muted-foreground">{j.category} · {j.status}</div>
                  </div>
                  <div className="text-xs font-bold tabular-nums shrink-0 ml-2">{formatCurrency(j.budget, j.currency)}</div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
