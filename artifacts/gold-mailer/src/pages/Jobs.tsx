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
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams({ status: "open" });
    if (search.trim()) params.set("search", search.trim());
    if (category && category !== "all") params.set("category", category);
    try {
      const res = await fetch(`/api/jobs?${params.toString()}`);
      const data = await res.json();
      setJobs(data?.jobs || []);
    } catch {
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
              Project-based freelance jobs paid in normal currency (separate from social media microtasks).
            </p>
          </div>
          {(!user || user.accountType === "advertiser" || user.accountType === "hirer" || user.isAdmin) && (
            <Link
              href={
                user?.accountType === "advertiser" || user?.accountType === "hirer" || user?.isAdmin
                  ? "/post-job"
                  : "/register?type=hirer"
              }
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="pg-card h-36 animate-pulse bg-muted/60" />)}
          </div>
        ) : jobs.length === 0 ? (
          <div className="pg-card p-10 text-center">
            <h2 className="text-base font-bold text-foreground">No freelance jobs posted yet</h2>
            <p className="mt-1 text-xs text-muted-foreground">When clients post open jobs, they will appear right here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map((j) => (
              <Link key={j.id} href={`/jobs/${j.id}`} className="pg-card p-3 transition-all hover:border-primary/50 flex flex-col">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-primary">{j.category}</span>
                  {j.deadline && (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Calendar className="h-3 w-3" /> {j.deadline}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 text-sm font-bold text-foreground line-clamp-2">{j.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2 flex-1">{j.description}</p>
                {Array.isArray(j.skills) && j.skills.length > 0 && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground truncate">{j.skills.slice(0, 4).join(" · ")}</p>
                )}
                <div className="mt-2 pt-2 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground truncate">{j.clientName}</span>
                  <span className="font-extrabold text-foreground tabular-nums">{formatCurrency(j.budget, j.currency)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
