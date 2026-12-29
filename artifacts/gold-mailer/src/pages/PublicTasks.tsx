import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { SOCIAL_PLATFORMS, formatDiamonds } from "@/lib/paygigs-api";

export default function PublicTasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("all");

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (platform && platform !== "all") params.set("platform", platform);
    try {
      const res = await fetch(`/api/tasks/public?${params.toString()}`);
      const data = await res.json();
      setTasks(data?.tasks || []);
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-foreground">Social Media Tasks</h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Follow, like, comment, share, subscribe, repost, and join groups to earn Diamonds.
            </p>
          </div>
          <Link
            href={user?.accountType === "advertiser" ? "/post-task" : "/register?type=advertiser"}
            className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 whitespace-nowrap"
          >
            Post a Task
          </Link>
        </div>

        <div className="pg-card p-3.5 mb-6 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="Search social media tasks..."
              className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary"
          >
            <option value="all">All Platforms</option>
            {SOCIAL_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="pg-card h-32 animate-pulse bg-muted/60" />)}
          </div>
        ) : tasks.length === 0 ? (
          <div className="pg-card p-10 text-center">
            <h2 className="text-base font-bold text-foreground">No tasks available yet</h2>
            <p className="mt-1 text-xs text-muted-foreground">When advertisers post social media tasks, they will show up here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tasks.map((t) => (
              <Link key={t.id} href={`/tasks/${t.id}`} className="pg-card p-3.5 transition-all hover:border-primary/50 flex flex-col">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-primary truncate">{t.platform || t.taskType}</span>
                  <span className="text-muted-foreground tabular-nums">{t.workersCompleted}/{t.workersNeeded}</span>
                </div>
                <h2 className="mt-1.5 text-sm font-bold text-foreground line-clamp-2 flex-1">{t.title}</h2>
                <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground truncate">{t.actionType || t.proofType}</span>
                  <span className="inline-flex items-center gap-1 font-extrabold text-primary tabular-nums">
                    <DiamondIcon className="h-3.5 w-3.5" />
                    {formatDiamonds(t.diamonds)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
