import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowUpFromLine, Briefcase, CheckSquare, ClipboardList, Clock, FileCheck, XCircle } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function EarnerDashboard() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      pgFetch("/api/wallet/diamonds").catch(() => null),
      pgFetch("/api/marketplace/submissions").catch(() => []),
      pgFetch("/api/tasks/public").catch(() => ({ tasks: [] })),
    ]).then(([w, subs, tk]) => {
      setWallet(w);
      setSubmissions(Array.isArray(subs) ? subs : []);
      setTasks((tk?.tasks || []).slice(0, 6));
      setLoading(false);
    });
  }, []);

  const earnerDiamonds = wallet?.earnerDiamonds ?? Math.round((Number(user?.balance || 0)) * 1000);
  const earnerLocal = wallet?.earnerLocalValue ?? 0;
  const currency = wallet?.currency || user?.preferredCurrency || "USD";

  const approvedCount = submissions.filter((s) => s.status === "approved").length;
  const pendingCount = submissions.filter((s) => s.status === "pending").length;
  const rejectedSubs = submissions.filter((s) => s.status === "rejected");

  return (
    <DashboardLayout
      title="Earner Dashboard"
      subtitle="Complete social media tasks, browse freelance jobs, and withdraw Diamonds in your currency"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Diamond Balance</span>
            <DiamondIcon className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">
            {formatDiamonds(earnerDiamonds)}
          </div>
          <div className="text-[11px] font-medium text-primary tabular-nums">
            ≈ {formatCurrency(earnerLocal, currency)}
          </div>
        </div>

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Approved Tasks</span>
            <CheckSquare className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">{approvedCount}</div>
          <Link href="/tasks" className="text-[11px] font-semibold text-primary hover:underline">Find more tasks</Link>
        </div>

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pending Proofs</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">{pendingCount}</div>
          <span className="text-[11px] text-muted-foreground">Awaiting review</span>
        </div>

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Rejected Proofs</span>
            <XCircle className="h-4 w-4 text-destructive" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">{rejectedSubs.length}</div>
          <span className="text-[11px] text-muted-foreground">Reasons shown below</span>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-6">
        <Link href="/tasks" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <CheckSquare className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Social Tasks</span>
        </Link>
        <Link href="/surveys" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <ClipboardList className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Surveys & Offers</span>
        </Link>
        <Link href="/jobs" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Freelance Jobs</span>
        </Link>
        <Link href="/submissions" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <FileCheck className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">My Submissions</span>
        </Link>
        <Link href="/withdraw" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <ArrowUpFromLine className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Withdraw</span>
        </Link>
      </div>

      {/* Freelancer Profile CTA */}
      <div className="pg-card p-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-foreground">
            {user?.hasFreelancerProfile ? "Manage your Freelancer Profile" : "Offer your skills as a Freelancer"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {user?.hasFreelancerProfile
              ? "Update your skills, portfolio, rates, and availability."
              : "Create a linked freelancer profile to get hired directly on PayGigs."}
          </div>
        </div>
        <a
          href={user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
        >
          <Briefcase className="h-3.5 w-3.5" />
          {user?.hasFreelancerProfile ? "Open Freelancer Dashboard" : "Create Freelancer Profile"}
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Available Tasks */}
        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Available Social Tasks</h2>
            <Link href="/tasks" className="text-xs font-semibold text-primary hover:underline">See all</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : tasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No tasks available yet. Check back soon.</p>
          ) : (
            <div className="space-y-2">
              {tasks.map((t) => (
                <Link key={t.id} href={`/tasks/${t.id}`} className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{t.title}</div>
                    <div className="text-[11px] text-muted-foreground">{t.platform || t.taskType}</div>
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-bold text-primary tabular-nums shrink-0 ml-2">
                    <DiamondIcon className="h-3.5 w-3.5" />
                    {formatDiamonds(t.diamonds)}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Submission Status & Rejection Reasons */}
        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Recent Proof Submissions</h2>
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
                    <span className={`text-[11px] font-bold uppercase ${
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
