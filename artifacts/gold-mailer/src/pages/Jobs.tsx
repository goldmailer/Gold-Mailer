import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Search, Calendar } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { useAuth } from "@/contexts/AuthContext";
import { FREELANCE_CATEGORIES, formatCurrency } from "@/lib/paygigs-api";

export default function Jobs() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  const accountType = String(user?.accountType || "").toLowerCase();
  const canPostJob = !user || accountType === "advertiser" || Boolean(user.isAdmin);
  const postJobHref = accountType === "advertiser" || user?.isAdmin ? "/post-job" : "/register?type=advertiser";

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    const params = new URLSearchParams({ status: "open" });
    if (search.trim()) params.set("search", search.trim());
    if (category && category !== "all") params.set("category", category);
    try {
      const res = await fetch(`/api/jobs?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(data?.error || "Could not load freelance jobs right now. Please try again.");
        setJobs([]);
      } else {
        setJobs(Array.isArray(data?.jobs) ? data.jobs : []);
      }
    } catch {
      setLoadError("Could not load freelance jobs right now. Please try again.");
      setJobs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-foreground">Freelance Jobs</h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Browse open jobs and get paid in your currency.
            </p>
          </div>
          {canPostJob && (
            <Link
              href={postJobHref}
              className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 whitespace-nowrap"
            >
              Post a Job
            </Link>
          )}
        </div>

        <div className="pg-card p-3.5 mb-6 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="Search freelance jobs..."
              className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary"
          >
            <option value="all">All Categories</option>
            {FREELANCE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button
            type="button"
            onClick={load}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
          >
            Search
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="pg-card h-32 animate-pulse bg-muted/60" />)}
          </div>
        ) : loadError ? (
          <div className="pg-card p-10 text-center space-y-3">
            <h2 className="text-base font-bold text-foreground">Unable to load jobs</h2>
            <p className="text-xs text-muted-foreground">{loadError}</p>
            <button
              type="button"
              onClick={load}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
            >
              Retry
            </button>
          </div>
        ) : jobs.length === 0 ? (
          <div className="pg-card p-10 text-center">
            <h2 className="text-base font-bold text-foreground">No freelance jobs posted yet</h2>
            <p className="mt-1 text-xs text-muted-foreground">When clients post open jobs, they will appear right here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
            {jobs.map((j) => (
              <Link key={j.id} href={`/jobs/${j.id}`} className="pg-card p-2 sm:p-2.5 transition-all hover:border-primary/50 flex flex-col min-h-[124px]">
                <span className="text-[10px] font-semibold text-primary truncate">{j.category}</span>
                <h2 className="mt-0.5 text-[11px] sm:text-xs font-bold text-foreground line-clamp-2 leading-tight flex-1">{j.title}</h2>
                {j.deadline && (
                  <span className="mt-1 inline-flex items-center gap-0.5 text-[9px] text-muted-foreground truncate">
                    <Calendar className="h-2.5 w-2.5 shrink-0" /> {j.deadline}
                  </span>
                )}
                <div className="mt-1.5 pt-1.5 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-[10px]">
                  <span className="font-extrabold text-foreground tabular-nums truncate">{formatCurrency(j.budget, j.currency)}</span>
                  <span className="font-bold text-primary shrink-0">View</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
