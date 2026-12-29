import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Briefcase, ExternalLink, FileCheck, ListChecks, PlusCircle, Wallet } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function AdvertiserDashboard() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<any>(null);
  const [myTasks, setMyTasks] = useState<any[]>([]);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      pgFetch("/api/wallet/diamonds").catch(() => null),
      pgFetch("/api/marketplace/my-tasks").catch(() => ({ tasks: [], submissions: [] })),
      pgFetch("/api/my-jobs").catch(() => ({ jobs: [] })),
    ]).then(([w, mt, mj]) => {
      setWallet(w);
      setMyTasks(Array.isArray(mt) ? mt : mt?.tasks || []);
      setMyJobs(mj?.jobs || []);
      setLoading(false);
    });
  }, []);

  const advDiamonds = wallet?.advertiserDiamonds ?? Math.round((Number(user?.advertisingWallet || 0)) * 1000);
  const advLocal = wallet?.advertiserLocalValue ?? 0;
  const currency = wallet?.currency || user?.preferredCurrency || "USD";
  const freelancerHref = user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup";

  return (
    <DashboardLayout
      title="Advertiser Dashboard"
      subtitle="Post social media tasks and jobs for earners, and review proof submissions"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Task Balance</span>
            <DiamondIcon className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">
            {formatDiamonds(advDiamonds)}
          </div>
          <div className="text-[11px] font-medium text-primary tabular-nums">
            ≈ {formatCurrency(advLocal, currency)}
          </div>
        </div>

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Posted Tasks</span>
            <ListChecks className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">{myTasks.length}</div>
          <Link href="/my-tasks" className="text-[11px] font-semibold text-primary hover:underline">Manage tasks</Link>
        </div>

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Posted Jobs</span>
            <Briefcase className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">{myJobs.length}</div>
          <Link href="/my-jobs" className="text-[11px] font-semibold text-primary hover:underline">Manage jobs</Link>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
        <Link href="/post-task" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <PlusCircle className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Post Task</span>
        </Link>
        <Link href="/post-job" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Post Job</span>
        </Link>
        <Link href="/my-tasks" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <FileCheck className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Proof Submissions</span>
        </Link>
        <Link href="/deposit" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Wallet className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Deposit Funds</span>
        </Link>
      </div>

      {/* Freelancer Profile CTA (always opens in a new tab) */}
      <div className="pg-card p-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-foreground">
            {user?.hasFreelancerProfile ? "Open your Freelancer Dashboard" : "Also offer services as a Freelancer"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {user?.hasFreelancerProfile
              ? "Opens your separate Freelancer Studio in a new tab."
              : "Create a separate Freelancer Profile and dashboard in a new tab."}
          </div>
        </div>
        <a
          href={freelancerHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
        >
          <Briefcase className="h-3.5 w-3.5" />
          {user?.hasFreelancerProfile ? "Open Freelancer Dashboard" : "Create Freelancer Profile"}
          <ExternalLink className="h-3 w-3 opacity-80" />
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Social Tasks */}
        <section className="pg-card p-4">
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
        <section className="pg-card p-4">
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
