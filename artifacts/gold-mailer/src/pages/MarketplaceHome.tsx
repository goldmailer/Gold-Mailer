import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  Briefcase,
  CheckSquare,
  ShieldCheck,
  Star,
  Users,
  MapPin,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth, getDashboardPath } from "@/contexts/AuthContext";
import { formatCurrency, formatDiamonds } from "@/lib/paygigs-api";

interface PublicStatsResponse {
  toggles: {
    totalUsers: boolean;
    totalPayouts: boolean;
    totalTasksCompleted: boolean;
    totalJobsPosted: boolean;
    dailyVisitors: boolean;
    totalFreelancers: boolean;
  };
  stats: Record<string, number>;
}

const STAT_META: Array<{ key: keyof PublicStatsResponse["toggles"]; label: string }> = [
  { key: "totalUsers", label: "Members" },
  { key: "totalFreelancers", label: "Freelancers" },
  { key: "totalJobsPosted", label: "Jobs Posted" },
  { key: "totalTasksCompleted", label: "Tasks Completed" },
  { key: "totalPayouts", label: "Payouts Processed" },
  { key: "dailyVisitors", label: "Daily Visitors" },
];

export default function MarketplaceHome() {
  const { user } = useAuth();
  const [statsData, setStatsData] = useState<PublicStatsResponse | null>(null);
  const [freelancers, setFreelancers] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/paygigs/public-stats").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/freelancers").then((r) => (r.ok ? r.json() : { freelancers: [] })).catch(() => ({ freelancers: [] })),
      fetch("/api/jobs?status=open").then((r) => (r.ok ? r.json() : { jobs: [] })).catch(() => ({ jobs: [] })),
      fetch("/api/tasks/public").then((r) => (r.ok ? r.json() : { tasks: [] })).catch(() => ({ tasks: [] })),
    ]).then(([st, fl, jb, tk]) => {
      if (!active) return;
      setStatsData(st);
      setFreelancers((fl?.freelancers || []).slice(0, 4));
      setJobs((jb?.jobs || []).slice(0, 4));
      setTasks((tk?.tasks || []).slice(0, 4));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const enabledStats = STAT_META.filter(
    (item) => statsData?.toggles?.[item.key] && typeof statsData?.stats?.[item.key] === "number"
  );

  const acct = String(user?.accountType || "").toLowerCase();
  const canPostJobOrTask = !user || acct === "advertiser" || Boolean(user.isAdmin);
  const canPostProject = acct === "hirer";
  const postJobHref =
    acct === "advertiser" || user?.isAdmin
      ? "/post-job"
      : "/register?type=advertiser&next=/post-job";
  const postTaskHref =
    acct === "advertiser" || user?.isAdmin
      ? "/post-task"
      : "/register?type=advertiser&next=/post-task";
  const startEarningHref = user ? getDashboardPath(user.accountType) : "/register?type=earner";

  return (
    <PublicShell>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-sky-50 via-background to-background dark:from-sky-950/30 dark:via-background dark:to-background">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl leading-[1.12]">
              Online Freelancing to{" "}
              <span className="text-sky-500">Hire Freelancers</span>,{" "}
              Post Jobs &amp; Earn from Tasks
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base max-w-2xl mx-auto">
              PayGigs connects businesses and clients with real freelancers for project jobs and social media tasks, while giving earners a reliable way to complete online gigs and earn rewards.
            </p>

            {/* Hero Action Buttons — strictly filtered by account type */}
            <div className="mt-7 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center">
              <Link
                href="/freelancers"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
              >
                <Users className="h-4 w-4" />
                Hire a Freelancer
              </Link>
              {canPostProject && (
                <Link
                  href="/post-project"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/35 bg-card px-4 py-2.5 text-xs sm:text-sm font-bold text-foreground transition-colors hover:bg-secondary"
                >
                  <Briefcase className="h-4 w-4 text-primary" />
                  Post a Project
                </Link>
              )}
              {canPostJobOrTask && (
                <>
                  <Link
                    href={postJobHref}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/35 bg-card px-4 py-2.5 text-xs sm:text-sm font-bold text-foreground transition-colors hover:bg-secondary"
                  >
                    <Briefcase className="h-4 w-4 text-primary" />
                    Post a Job
                  </Link>
                  <Link
                    href={postTaskHref}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-bold text-foreground transition-colors hover:bg-muted"
                  >
                    <CheckSquare className="h-4 w-4 text-primary" />
                    Post a Task
                  </Link>
                </>
              )}
              <Link
                href={startEarningHref}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors hover:bg-sky-700"
              >
                {user ? "Go to Dashboard" : "Start Earning"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Admin-controlled real statistics (completely hidden if all toggles are OFF) */}
          {enabledStats.length > 0 && (
            <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {enabledStats.map((item) => (
                <div key={item.key} className="pg-card p-3 text-center">
                  <div className="text-lg font-extrabold tabular-nums text-primary">
                    {Number(statsData!.stats[item.key]).toLocaleString()}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">{item.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12 py-10">
        {/* How PayGigs Works — 3 compact cards */}
        <section>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="pg-card p-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-primary">
                <Users className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-foreground">Hire Freelancers Online</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Browse real freelancer profiles by skill, rating, and rate. Send direct job offers and message freelancers about your contract in normal currency.
              </p>
            </div>
            <div className="pg-card p-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-primary">
                <Briefcase className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-foreground">Post Jobs &amp; Social Media Tasks</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Keep big freelance jobs and quick social media microtasks separate. Advertisers approve proof and manage campaigns from a dedicated dashboard.
              </p>
            </div>
            <div className="pg-card p-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-primary">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-foreground">Earn Money Online Completing Tasks</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Earners complete verified social media tasks for Diamonds and withdraw to their local currency, or register a freelancer profile to take client jobs.
              </p>
            </div>
          </div>
        </section>

        {/* Freelancers Section */}
        <section>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-foreground">Registered Freelancers</h2>
              <p className="text-xs text-muted-foreground">Real professionals available to hire on PayGigs</p>
            </div>
            <Link href="/freelancers" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline whitespace-nowrap">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="pg-card h-32 animate-pulse bg-muted/60" />
              ))}
            </div>
          ) : freelancers.length === 0 ? (
            <div className="pg-card p-6 text-center">
              <p className="text-sm font-semibold text-foreground">No freelancers yet</p>
              <p className="mt-1 text-xs text-muted-foreground">Be the first professional to create a public freelancer profile on PayGigs.</p>
              <Link
                href="/freelancer/setup"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
              >
                Register Freelancer Profile
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {freelancers.map((f) => (
                <Link key={f.id} href={`/freelancers/${f.slug}`} className="pg-card p-2 sm:p-3 transition-all hover:border-primary/50 flex flex-col justify-between min-h-[124px]">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 min-w-0">
                    {f.photoUrl ? (
                      <img src={f.photoUrl} alt={f.name} className="h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover border border-border shrink-0" />
                    ) : (
                      <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary">
                        {(f.name || "F").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-xs font-bold text-foreground truncate">{f.name}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{f.title}</div>
                    </div>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-[10px]">
                    <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                      <Star className="h-3 w-3 text-amber-400 fill-amber-400 shrink-0" />
                      <span className="font-semibold text-foreground tabular-nums">{f.rating > 0 ? f.rating.toFixed(1) : "New"}</span>
                    </span>
                    <span className="font-bold text-primary tabular-nums truncate">
                      {formatCurrency(f.hourlyRate || f.startingPrice, f.currency)}
                      {f.hourlyRate > 0 ? "/hr" : ""}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Freelance Jobs Section */}
        <section>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-foreground">Open Freelance Jobs</h2>
              <p className="text-xs text-muted-foreground">Project-based freelance gigs paid in normal currency</p>
            </div>
            <Link href="/jobs" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline whitespace-nowrap">
              Browse jobs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="pg-card h-28 animate-pulse bg-muted/60" />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <div className="pg-card p-6 text-center">
              <p className="text-sm font-semibold text-foreground">No freelance jobs posted yet</p>
              <p className="mt-1 text-xs text-muted-foreground">Open jobs will appear here as soon as they are posted.</p>
              {canPostJobOrTask && (
                <Link
                  href={postJobHref}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                >
                  Post a Job
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {jobs.map((j) => (
                <Link key={j.id} href={`/jobs/${j.id}`} className="pg-card p-2 sm:p-2.5 transition-all hover:border-primary/50 flex flex-col min-h-[112px]">
                  <div className="text-[9px] sm:text-[10px] font-semibold text-primary truncate">{j.category}</div>
                  <h3 className="mt-0.5 text-[11px] sm:text-xs font-bold text-foreground line-clamp-2 leading-tight flex-1">{j.title}</h3>
                  <div className="mt-1.5 pt-1.5 border-t border-border flex items-center justify-between text-[10px] gap-1">
                    <span className="font-bold text-foreground tabular-nums truncate">{formatCurrency(j.budget, j.currency)}</span>
                    <span className="font-bold text-primary shrink-0">View</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Social Media Tasks Section */}
        <section>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-foreground">Social Media Tasks</h2>
              <p className="text-xs text-muted-foreground">Quick follow, like, comment, share, and subscribe tasks rewarding Diamonds</p>
            </div>
            <Link href="/tasks" className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline whitespace-nowrap">
              Browse tasks <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="pg-card h-28 animate-pulse bg-muted/60" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="pg-card p-6 text-center">
              <p className="text-sm font-semibold text-foreground">No tasks available yet</p>
              <p className="mt-1 text-xs text-muted-foreground">Social tasks will appear here as soon as they are posted.</p>
              {canPostJobOrTask && (
                <Link
                  href={postTaskHref}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                >
                  Post a Task
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
              {tasks.map((t) => (
                <Link key={t.id} href={`/earner/tasks/${t.id}/perform`} className="pg-card p-2 sm:p-2.5 transition-all hover:border-primary/50 flex flex-col min-h-[112px]">
                  <div className="flex items-center justify-between text-[9px] sm:text-[10px] gap-1">
                    <span className="font-semibold text-primary truncate">{t.platform || t.taskType}</span>
                    <span className="text-muted-foreground tabular-nums shrink-0">
                      {t.workersCompleted}/{t.workersNeeded}
                    </span>
                  </div>
                  <h3 className="mt-0.5 text-[11px] sm:text-xs font-bold text-foreground line-clamp-2 leading-tight flex-1">{t.title}</h3>
                  <div className="mt-1.5 pt-1.5 border-t border-border flex items-center justify-between text-[10px] gap-1">
                    <span className="inline-flex items-center gap-0.5 font-bold text-primary tabular-nums truncate">
                      <DiamondIcon className="h-3 w-3 shrink-0" />
                      {formatDiamonds(t.diamonds)}
                    </span>
                    <span className="font-bold text-foreground shrink-0">View</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Bottom CTA */}
        <section className="pg-card p-6 sm:p-8 text-center bg-gradient-to-r from-sky-500/10 via-sky-400/5 to-sky-500/10">
          <h2 className="text-xl font-extrabold text-foreground">Ready to grow or earn on PayGigs?</h2>
          <p className="mt-2 text-xs sm:text-sm text-muted-foreground max-w-xl mx-auto">
            Choose an Earner account to complete gigs, an Advertiser account for social tasks, or a Freelancer Hiring account to hire talent.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/register?type=hirer"
              className="rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-bold text-primary-foreground hover:opacity-90"
            >
              Hire Freelancers
            </Link>
            <Link
              href="/register?type=advertiser"
              className="rounded-xl border border-primary/40 bg-card px-4 py-2.5 text-xs sm:text-sm font-bold text-primary hover:bg-secondary"
            >
              Advertise Tasks
            </Link>
            <Link
              href="/register?type=earner"
              className="rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-bold text-foreground hover:bg-muted"
            >
              Join as an Earner
            </Link>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
