import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Briefcase, ClipboardList, ExternalLink, MessageSquare, RefreshCw, Trophy, Users, Wallet } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { readCached, writeCached } from "@/lib/cache";
import { formatCurrency, formatDiamonds, pgFetch } from "@/lib/paygigs-api";

export default function HirerDashboard() {
  const { user, wallet, walletRefreshing, refreshWallet } = useAuth();
  const projectsCacheKey = `hirer_projects_${user?.id || 0}`;
  const workspacesCacheKey = `hirer_workspaces_${user?.id || 0}`;
  const contractsCacheKey = `hirer_contracts_${user?.id || 0}`;

  const [myProjects, setMyProjects] = useState<any[]>(() => readCached<any[]>(projectsCacheKey, []));
  const [workspaces, setWorkspaces] = useState<any[]>(() => readCached<any[]>(workspacesCacheKey, []));
  const [contracts, setContracts] = useState<any[]>(() => readCached<any[]>(contractsCacheKey, []));
  const [loading, setLoading] = useState(
    () =>
      readCached<any[]>(projectsCacheKey, []).length === 0 &&
      readCached<any[]>(workspacesCacheKey, []).length === 0 &&
      readCached<any[]>(contractsCacheKey, []).length === 0
  );

  useEffect(() => {
    let active = true;
    refreshWallet();
    Promise.all([
      pgFetch("/api/contracts").catch(() => null),
      pgFetch("/api/mp/my-projects").catch(() => null),
      pgFetch("/api/mp/workspaces").catch(() => null),
    ]).then(([ct, mp, ws]) => {
      if (!active) return;
      if (ct && Array.isArray(ct.contracts)) {
        const clientContracts = ct.contracts.filter((c: any) => c.role === "client");
        setContracts(clientContracts);
        writeCached(contractsCacheKey, clientContracts);
      }
      if (mp && Array.isArray(mp.projects)) {
        setMyProjects(mp.projects);
        writeCached(projectsCacheKey, mp.projects);
      }
      if (ws && Array.isArray(ws.workspaces)) {
        setWorkspaces(ws.workspaces);
        writeCached(workspacesCacheKey, ws.workspaces);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id, projectsCacheKey, workspacesCacheKey, contractsCacheKey, refreshWallet]);

  const advDiamonds = wallet?.advertiserDiamonds ?? Math.round((Number(user?.advertisingWallet || 0)) * 1000);
  const advLocal = Number(wallet?.advertiserLocalValue ?? 0);
  const currency = String(wallet?.currency || user?.preferredCurrency || "USD");
  const freelancerHref = user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup";

  return (
    <DashboardLayout
      title="Hiring Dashboard"
      subtitle="Post projects, launch contests, hire freelancers, and manage active workspaces"
    >
      {/* Compact Stats Grid */}
      <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3 mb-5">
        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Hiring Balance</span>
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
            <span className="truncate">Projects</span>
            <Briefcase className="h-3.5 w-3.5 text-primary shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{myProjects.length}</div>
          <Link href="/post-project" className="text-[10px] sm:text-[11px] font-semibold text-primary hover:underline truncate block">
            Post project
          </Link>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px]">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Contracts</span>
            <Users className="h-3.5 w-3.5 text-primary shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold tabular-nums text-foreground">{contracts.length}</div>
          <Link href="/messages" className="text-[10px] sm:text-[11px] font-semibold text-primary hover:underline truncate block">
            View contracts
          </Link>
        </div>

        <div className="pg-card p-2.5 sm:p-3.5 min-h-[82px] hidden md:block">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-1">
            <span className="truncate">Workspaces</span>
            <MessageSquare className="h-3.5 w-3.5 text-primary shrink-0" />
          </div>
          <div className="mt-1 text-sm sm:text-lg font-extrabold text-foreground tabular-nums">{workspaces.length}</div>
          <Link href="/messages" className="text-[10px] sm:text-[11px] font-semibold text-primary hover:underline truncate block">
            Open inbox
          </Link>
        </div>
      </div>

      {/* Compact Quick Actions (3 cols mobile / 4 cols desktop) — ONLY Projects & Contests for Hirer */}
      <div className="grid grid-cols-3 md:grid-cols-4 gap-2 mb-5">
        <Link href="/post-project" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 border-primary/40 hover:bg-primary/5 transition-colors text-center sm:text-left min-w-0">
          <Briefcase className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Post Project</span>
        </Link>
        <Link href="/contests" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <Trophy className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Create Contest</span>
        </Link>
        <Link href="/projects" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <ClipboardList className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Projects</span>
        </Link>
        <Link href="/freelancers" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <Users className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Freelancers</span>
        </Link>
        <Link href="/messages" className="pg-card p-2.5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 hover:border-primary/50 transition-colors text-center sm:text-left min-w-0">
          <MessageSquare className="h-4 w-4 text-primary shrink-0" />
          <span className="text-[11px] sm:text-xs font-bold line-clamp-2 leading-tight">Messages</span>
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
              ? "Manage your services, orders, earnings wallet, and client reviews."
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

      {/* Marketplace Projects & Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <section className="pg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Your Projects ({myProjects.length})</h2>
            <Link href="/post-project" className="text-xs font-semibold text-primary hover:underline">+ Post Project</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : myProjects.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">No projects posted yet. Post a project to receive bids.</p>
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

        <section className="pg-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Active Workspaces ({workspaces.length})</h2>
            <Link href="/contests" className="text-xs font-semibold text-primary hover:underline">Contests</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-lg bg-muted/60" />
          ) : workspaces.length === 0 ? (
            <p className="py-5 text-center text-xs text-muted-foreground">No active workspaces yet. Award a bid to launch a project workspace.</p>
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

      {/* Active Contracts */}
      <section className="pg-card p-3.5 sm:p-4">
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
    </DashboardLayout>
  );
}
