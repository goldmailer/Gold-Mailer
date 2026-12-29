import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Briefcase, ListChecks, MessageSquare, PlusCircle, Users, Wallet } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function AdvertiserDashboard() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<any>(null);
  const [myTasks, setMyTasks] = useState<any[]>([]);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      pgFetch("/api/wallet/diamonds").catch(() => null),
      pgFetch("/api/marketplace/my-tasks").catch(() => ({ tasks: [], submissions: [] })),
      pgFetch("/api/my-jobs").catch(() => ({ jobs: [] })),
      pgFetch("/api/contracts").catch(() => ({ contracts: [] })),
    ]).then(([w, mt, mj, ct]) => {
      setWallet(w);
      setMyTasks(Array.isArray(mt) ? mt : mt?.tasks || []);
      setMyJobs(mj?.jobs || []);
      setContracts(ct?.contracts || []);
      setLoading(false);
    });
  }, []);

  const advDiamonds = wallet?.advertiserDiamonds ?? Math.round((Number(user?.advertisingWallet || 0)) * 1000);
  const advLocal = wallet?.advertiserLocalValue ?? 0;
  const currency = wallet?.currency || user?.preferredCurrency || "USD";

  return (
    <DashboardLayout
      title="Advertiser / Hire Dashboard"
      subtitle="Post jobs and social media tasks, hire freelancers, and review submissions"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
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

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Hire Contracts</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">{contracts.length}</div>
          <Link href="/messages" className="text-[11px] font-semibold text-primary hover:underline">View contracts</Link>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-6">
        <Link href="/post-task" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <PlusCircle className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Post Task</span>
        </Link>
        <Link href="/post-job" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Post Job</span>
        </Link>
        <Link href="/my-tasks" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <ListChecks className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Proof Submissions</span>
        </Link>
        <Link href="/freelancers" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Users className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Hire Freelancer</span>
        </Link>
        <Link href="/deposit" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Wallet className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Deposit Funds</span>
        </Link>
      </div>

      {/* Freelancer Profile CTA */}
      <div className="pg-card p-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-foreground">
            {user?.hasFreelancerProfile ? "Manage your Freelancer Profile" : "Also offer services as a Freelancer"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {user?.hasFreelancerProfile
              ? "Update your skills, portfolio, rates, and availability."
              : "Create a linked freelancer profile on PayGigs."}
          </div>
        </div>
        <Link
          href="/freelancer/setup"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
        >
          <Briefcase className="h-3.5 w-3.5" />
          {user?.hasFreelancerProfile ? "Edit Freelancer Profile" : "Create Freelancer Profile"}
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Jobs */}
        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Your Posted Freelance Jobs</h2>
            <Link href="/my-jobs" className="text-xs font-semibold text-primary hover:underline">Manage all</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : myJobs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No jobs posted yet. Post a job to hire skilled freelancers.</p>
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

        {/* Recent Freelancer Contracts */}
        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Active Freelancer Contracts</h2>
            <Link href="/messages" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              <MessageSquare className="h-3.5 w-3.5" /> Messages
            </Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : contracts.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No freelancer contracts yet. Browse /freelancers to send a hire offer.</p>
          ) : (
            <div className="space-y-2">
              {contracts.slice(0, 5).map((c) => (
                <Link key={c.id} href="/messages" className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{c.title}</div>
                    <div className="text-[11px] text-muted-foreground">{c.freelancerName} · {c.status.replace(/_/g, " ")}</div>
                  </div>
                  <div className="text-xs font-bold tabular-nums shrink-0 ml-2">{formatCurrency(c.budget, c.currency)}</div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
