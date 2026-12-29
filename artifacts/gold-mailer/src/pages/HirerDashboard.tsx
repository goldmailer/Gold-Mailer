import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Briefcase, MessageSquare, Users, Wallet, ClipboardList, ExternalLink } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function HirerDashboard() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<any>(null);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  const [myProjects, setMyProjects] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      pgFetch("/api/wallet/diamonds").catch(() => null),
      pgFetch("/api/my-jobs").catch(() => ({ jobs: [] })),
      pgFetch("/api/contracts").catch(() => ({ contracts: [] })),
      pgFetch("/api/mp/my-projects").catch(() => ({ projects: [] })),
      pgFetch("/api/mp/workspaces").catch(() => ({ workspaces: [] })),
    ]).then(([w, mj, ct, mp, ws]) => {
      setWallet(w);
      setMyJobs(mj?.jobs || []);
      setContracts((ct?.contracts || []).filter((c: any) => c.role === "client"));
      setMyProjects(mp?.projects || []);
      setWorkspaces(ws?.workspaces || []);
      setLoading(false);
    });
  }, []);

  const advDiamonds = wallet?.advertiserDiamonds ?? Math.round((Number(user?.advertisingWallet || 0)) * 1000);
  const advLocal = wallet?.advertiserLocalValue ?? 0;
  const currency = wallet?.currency || user?.preferredCurrency || "USD";
  const freelancerHref = user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup";

  return (
    <DashboardLayout
      title="Freelancer Hiring Dashboard"
      subtitle="Browse freelancers, manage job posts, contracts, and direct freelancer messages"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Hiring Balance</span>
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

        <div className="pg-card p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Freelancer Chat</span>
            <MessageSquare className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-foreground">Messages</div>
          <Link href="/messages" className="text-[11px] font-semibold text-primary hover:underline">Open inbox</Link>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-6">
        <Link href="/post-project" className="pg-card p-3 flex items-center gap-2 border-primary/40 hover:bg-primary/5 transition-colors">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Post Project</span>
        </Link>
        <Link href="/projects" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <ClipboardList className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Projects</span>
        </Link>
        <Link href="/contests" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Users className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Run Contest</span>
        </Link>
        <a href="/freelancers" target="_blank" rel="noopener noreferrer" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Users className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Freelancers</span>
        </a>
        <Link href="/messages" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <MessageSquare className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Messages</span>
        </Link>
        <Link href="/deposit" className="pg-card p-3 flex items-center gap-2 hover:border-primary/50 transition-colors">
          <Wallet className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-bold truncate">Deposit Funds</span>
        </Link>
      </div>

      {/* Marketplace Projects & Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">My Marketplace Projects ({myProjects.length})</h2>
            <Link href="/post-project" className="text-xs font-semibold text-primary hover:underline">+ Post Project</Link>
          </div>
          {myProjects.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">No marketplace projects yet. Post a project to receive bids.</p>
          ) : (
            <div className="space-y-2">
              {myProjects.slice(0, 5).map((p: any) => (
                <Link key={p.id} href={p.workspaceId ? `/workspace/${p.workspaceId}` : `/projects/${p.id}`} className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{p.title}</div>
                    <div className="text-[11px] text-muted-foreground capitalize">{p.status} · {p.bidsCount || 0} bids</div>
                  </div>
                  <div className="text-xs font-bold tabular-nums shrink-0 ml-2 text-primary">
                    {formatCurrency(p.budgetMin, p.currency)}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Active Project Workspaces ({workspaces.length})</h2>
            <Link href="/contests" className="text-xs font-semibold text-primary hover:underline">Contests</Link>
          </div>
          {workspaces.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">No active workspaces yet. Award a bid to launch escrow workspace.</p>
          ) : (
            <div className="space-y-2">
              {workspaces.slice(0, 5).map((ws: any) => (
                <Link key={ws.id} href={`/workspace/${ws.id}`} className="flex items-center justify-between rounded-lg border border-border p-2.5 hover:bg-muted/50">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{ws.title}</div>
                    <div className="text-[11px] text-muted-foreground capitalize">{ws.status} · {ws.freelancerName || "Freelancer"}</div>
                  </div>
                  <span className="text-[11px] font-bold text-primary shrink-0">Open →</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Freelancer Profile CTA (always opens in a new tab) */}
      <div className="pg-card p-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-foreground">
            {user?.hasFreelancerProfile ? "Open your Freelancer Dashboard" : "Also offer services as a Freelancer"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {user?.hasFreelancerProfile
              ? "Manage your freelancer services, orders, earnings wallet, reviews, and settings in a separate tab."
              : "Set up a separate Freelancer Profile and dashboard in a new tab."}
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
        {/* Active Contracts */}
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
            <p className="py-6 text-center text-xs text-muted-foreground">
              No freelancer contracts yet. Browse freelancers to send a hire offer.
            </p>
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

        {/* Recent Jobs */}
        <section className="pg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Your Posted Freelance Jobs</h2>
            <Link href="/my-jobs" className="text-xs font-semibold text-primary hover:underline">Manage all</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : myJobs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No jobs posted yet. Post a job to connect with skilled freelancers.
            </p>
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
