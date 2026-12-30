import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { SOCIAL_PLATFORMS, formatDiamonds } from "@/lib/paygigs-api";
import { taskTypes } from "@/lib/marketplace";

export default function PublicTasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("all");
  const [taskType, setTaskType] = useState("all");

  const accountType = String(user?.accountType || "").toLowerCase();
  const canPostTask = !user || accountType === "advertiser" || Boolean(user.isAdmin);
  const postTaskHref = accountType === "advertiser" || user?.isAdmin ? "/post-task" : "/register?type=advertiser";

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (platform && platform !== "all") params.set("platform", platform);
    if (taskType && taskType !== "all") params.set("taskType", taskType);
    try {
      const res = await fetch(`/api/tasks/public?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(data?.error || "Could not load tasks right now. Please try again.");
        setTasks([]);
      } else {
        setTasks(Array.isArray(data?.tasks) ? data.tasks : []);
      }
    } catch {
      setLoadError("Could not load tasks right now. Please try again.");
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform, taskType]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-foreground">Social Media Tasks</h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Follow, like, comment, share, subscribe, repost, download apps, and complete microjobs to earn Diamonds.
            </p>
          </div>
          {canPostTask && (
            <Link
              href={postTaskHref}
              className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 whitespace-nowrap"
            >
              Post a Task
            </Link>
          )}
        </div>

        <div className="pg-card p-3.5 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="Search tasks..."
              className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary"
          >
            <option value="all">All Platforms</option>
            {SOCIAL_PLATFORMS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary"
          >
            <option value="all">All Task Categories ({taskTypes.length})</option>
            {taskTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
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
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="pg-card h-28 animate-pulse bg-muted/60" />)}
          </div>
        ) : loadError ? (
          <div className="pg-card p-10 text-center space-y-3">
            <h2 className="text-base font-bold text-foreground">Unable to load tasks</h2>
            <p className="text-xs text-muted-foreground">{loadError}</p>
            <button
              type="button"
              onClick={load}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
            >
              Retry
            </button>
          </div>
        ) : tasks.length === 0 ? (
          <div className="pg-card p-10 text-center">
            <h2 className="text-base font-bold text-foreground">No tasks available yet</h2>
            <p className="mt-1 text-xs text-muted-foreground">When advertisers post social media tasks, they will show up here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
            {tasks.map((t) => (
              <Link key={t.id} href={`/earner/tasks/${t.id}/perform`} className="pg-card p-2 sm:p-2.5 transition-all hover:border-primary/50 flex flex-col min-h-[112px]">
                <div className="flex items-center justify-between text-[9px] sm:text-[10px] gap-1">
                  <span className="font-semibold text-primary truncate">{t.platform || t.taskType}</span>
                  <span className="text-muted-foreground tabular-nums shrink-0">{t.workersCompleted}/{t.workersNeeded}</span>
                </div>
                <h2 className="mt-1 text-[11px] sm:text-xs font-bold text-foreground line-clamp-2 leading-tight flex-1">{t.title}</h2>
                <div className="mt-1.5 pt-1.5 border-t border-border flex items-center justify-between text-[10px] gap-1">
                  <span className="inline-flex items-center gap-0.5 font-extrabold text-primary tabular-nums truncate">
                    <DiamondIcon className="h-3 w-3 shrink-0" />
                    {formatDiamonds(t.diamonds)}
                  </span>
                  <span className="font-bold text-foreground shrink-0">View</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
