function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token") ||
    "";
  return token ? { Authorization: `Bearer ${token}` } : {};
}

import { useMemo, useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Search,
  X,
  ExternalLink,
  Upload,
  AlertCircle,
  Share2,
  Sparkles,
  UserCheck,
  BriefcaseBusiness,
  RotateCcw,
  History,
  Check,
  XCircle,
  Eye,
  ListTodo,
  Zap,
  Plus,
  User as UserIcon,
  Megaphone,
  Info,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { AdUnit } from "@/components/AdUnit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { taskTypes, type MarketplaceTask } from "@/lib/marketplace";
import { ReportBlockMenu } from "@/components/ReportBlockMenu";
import { TaskComments } from "@/components/TaskComments";
import { CreatePostModal } from "@/components/CreatePostModal";

interface UserSubmission {
  id: number;
  taskId: number;
  title: string;
  taskType: string;
  proofText: string;
  proofUrl: string | null;
  status: "pending" | "approved" | "rejected" | string;
  amount: number;
  createdAt: string;
  retryCount?: number;
  aiReason?: string | null;
  approvalType?: "auto" | "manual";
}

function ApprovalBadge({ approvalType }: { approvalType?: "auto" | "manual" }) {
  const isManual = approvalType === "manual";
  if (isManual) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-400/30 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
        <UserCheck size={10} /> [Manual]
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 rounded-md border border-primary/30 bg-primary/15 px-1.5 py-0.5 text-[10px] font-extrabold text-primary">
      <Sparkles size={10} /> [Auto]
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
        <CheckCircle2 size={11} /> Approved
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-400">
        <XCircle size={11} /> Rejected
      </span>
    );
  }
  if (status === "submitted" || status === "under_review") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-black text-emerald-300 animate-pulse">
        <CheckCircle2 size={11} className="text-primary" /> Submitted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
      <Clock3 size={11} /> Pending
    </span>
  );
}

export default function Marketplace({ feedType: propFeedType }: { feedType?: "task" | "microjob" } = {}) {
  const [location] = useLocation();
  const currentFeedType = propFeedType || (location.includes("microjob") ? "microjob" : "task");
  const isMicrojob = currentFeedType === "microjob";
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // Active account / dashboard mode check
  const [dashboardMode, setDashboardMode] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("tasknest_dashboard_mode") || "earning";
    }
    return "earning";
  });

  const isAdvertiser = dashboardMode === "advertising";

  const [activeTab, setActiveTab] = useState<"options" | "history">("options");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Fetch available tasks or microjobs
  const { data: tasks = [], isLoading: tasksLoading, isError: tasksError, refetch: refetchTasks } = useQuery<MarketplaceTask[]>({
    queryKey: ["marketplace-feed", currentFeedType, search, type],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (type) params.set("type", type);
      params.set("item_type", currentFeedType);
      const headers = getAuthHeaders();
      const endpoint = isMicrojob ? `/api/marketplace/microjobs?${params}` : `/api/marketplace/tasks?${params}`;
      const response = await fetch(endpoint, { credentials: "include", headers });
      if (!response.ok) {
        try {
          const res2 = await fetch("/api/tasks", { credentials: "include", headers });
          if (res2.ok) {
            const data2 = await res2.json();
            return data2.map((t: any) => ({
              id: t.id,
              title: t.name,
              taskType: t.taskType || "App & Web tasks",
              description: `Visit ${t.name}, complete the instructions, and upload proof.`,
              payPerTask: t.earn || (isMicrojob ? 0.50 : 0.70),
              workersNeeded: 500,
              workersCompleted: 0,
              approvalType: "auto",
              taskUrl: t.url,
              status: "approved",
            }));
          }
        } catch {}
        throw new Error(`Unable to load ${isMicrojob ? "microjobs" : "tasks"}`);
      }
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    },
  });

  // Fetch user's task history / submissions
  const { data: userSubmissions = [], isLoading: submissionsLoading, refetch: refetchSubmissions } = useQuery<UserSubmission[]>({
    queryKey: ["marketplace-submissions"],
    queryFn: async () => {
      const headers = getAuthHeaders();
      const response = await fetch("/api/marketplace/submissions", { credentials: "include", headers });
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    },
  });

  // Build set of task IDs already performed
  const performedTaskIds = useMemo(() => {
    return new Set(
      userSubmissions
        .filter(
          (s) =>
            s.status === "approved" ||
            s.status === "pending" ||
            s.status === "submitted" ||
            (s.status === "rejected" && Number(s.retryCount ?? 0) >= 2)
        )
        .map((s) => s.taskId)
    );
  }, [userSubmissions]);

  // Tasks Options: Filter out already performed tasks
  const availableTasks = useMemo(() => {
    return tasks.filter((t) => !performedTaskIds.has(t.id));
  }, [tasks, performedTaskIds]);

  const handleStartTask = (task: MarketplaceTask) => {
    // Strict requirement: Advertising dashboard/account cannot earn!
    if (isAdvertiser) {
      toast({
        title: "Advertiser Account",
        description: "Advertising accounts cannot earn from tasks. Switch to Earning Mode in your Dashboard to perform tasks and earn rewards.",
        variant: "destructive",
      });
      return;
    }

    const t = (task.title + " " + task.taskType).toLowerCase();
    if (t.includes("telegram") && !(user as any)?.telegramHandle) {
      toast({
        title: "Telegram account required",
        description: "Please link your Telegram username in your Profile before performing this task.",
        variant: "destructive",
      });
      return;
    }
    if (t.includes("instagram") && !(user as any)?.instagramHandle) {
      toast({
        title: "Instagram account required",
        description: "Please link your Instagram username in your Profile before performing this task.",
        variant: "destructive",
      });
      return;
    }
    if (t.includes("tiktok") && !(user as any)?.tiktokHandle) {
      toast({
        title: "TikTok account required",
        description: "Please link your TikTok username in your Profile before performing this task.",
        variant: "destructive",
      });
      return;
    }
    if ((t.includes("twitter") || t.includes(" x ")) && !(user as any)?.twitterHandle) {
      toast({
        title: "X / Twitter account required",
        description: "Please link your X / Twitter username in your Profile before performing this task.",
        variant: "destructive",
      });
      return;
    }
    const performPath = isMicrojob ? `/earner/jobs/${task.id}/perform` : `/earner/tasks/${task.id}/perform`;
    setLocation(performPath);
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <Sidebar />

      {/* Screenshot Preview Modal for History */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewImage}
              alt="Proof screenshot"
              className="max-h-[85vh] max-w-full mx-auto rounded-2xl border border-border object-contain shadow-2xl"
            />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <main className="px-3 pb-28 pt-20 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <CreatePostModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} />

          {/* Advertiser Mode Notice Banner */}
          {isAdvertiser && (
            <div className="mb-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-300 font-semibold">
                <Megaphone size={14} className="shrink-0 text-amber-400" />
                <span>Advertising Mode Active: Advertiser accounts cannot earn from tasks. Switch to Earning Mode to perform tasks.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem("tasknest_dashboard_mode", "earning");
                  setDashboardMode("earning");
                  toast({ title: "Switched to Earning Mode", description: "You can now perform tasks and earn rewards." });
                }}
                className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-[11px] shrink-0 cursor-pointer self-start sm:self-auto"
              >
                Switch to Earning Mode
              </button>
            </div>
          )}

          {/* Compact Top Header */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center mb-4">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  {isMicrojob ? "⚡ Quick-Fire" : "📋 Earn Online"}
                </span>
                <span className="text-[9px] uppercase font-bold px-1.5 py-0.2 rounded-full bg-white/10 text-foreground">
                  {isMicrojob ? "Microjobs" : "Tasks"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground mt-0.5">
                {isMicrojob ? "Microjobs Feed" : "Tasks Feed"}
              </h1>
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-2">
              {/* Only Advertising accounts or admins can create campaigns - earnings accounts cannot post tasks or jobs! */}
              {(isAdvertiser || user?.isAdmin) ? (
                <>
                  <Link href="/my-tasks">
                    <Button variant="outline" size="sm" className="border-border bg-card text-foreground hover:border-primary/50 text-xs h-8 rounded-lg gap-1.5">
                      <BriefcaseBusiness size={13} className="text-primary" /> Campaigns
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 text-xs h-8 rounded-lg gap-1 cursor-pointer shadow-sm shadow-primary/20"
                  >
                    <Plus size={14} /> Create Post
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          {/* Feed Switcher (Tasks vs Microjobs) & Available vs History */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            {/* Primary Mode: Tasks vs Microjobs Switcher */}
            <div className="flex gap-1 bg-card p-1 rounded-xl border border-border">
              <Link href="/tasks">
                <button
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    !isMicrojob
                      ? "bg-primary hover:bg-sky-600 text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <ListTodo size={13} /> Tasks
                </button>
              </Link>
              <Link href="/microjobs">
                <button
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    isMicrojob
                      ? "bg-amber-400 text-black shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Zap size={13} /> Microjobs
                </button>
              </Link>
            </div>

            {/* Sub-view: Available vs History */}
            <div className="flex gap-1 bg-card p-1 rounded-xl border border-border">
              <button
                onClick={() => setActiveTab("options")}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "options"
                    ? "bg-white/15 text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Available ({availableTasks.length})
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "history"
                    ? "bg-white/15 text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <History size={12} /> History ({userSubmissions.length})
              </button>
            </div>
          </div>

          {/* TAB 1: TASKS OPTIONS (Compact Instagram-style cards) */}
          {activeTab === "options" && (
            <div className="space-y-3">
              {/* Compact Search & Filter Bar */}
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-2 sm:flex-row">
                <div className="flex flex-1 items-center gap-2 rounded-lg bg-background px-2.5">
                  <Search size={14} className="text-muted-foreground" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search tasks..."
                    className="w-full bg-transparent py-2 text-xs text-foreground placeholder:text-zinc-600 outline-none"
                  />
                </div>
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground outline-none sm:w-56"
                >
                  <option value="">All task types</option>
                  {taskTypes.map((taskType) => (
                    <option key={taskType} value={taskType}>
                      {taskType}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tasks Options List - Compact Grid (2-3 fit on one screen) */}
              {tasksLoading ? (
                <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
                    <div key={item} className="h-32 animate-pulse rounded-xl border border-border bg-card" />
                  ))}
                </div>
              ) : tasksError ? (
                <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-center">
                  <AlertCircle className="mx-auto text-red-400 mb-1.5" size={24} />
                  <p className="font-bold text-sm text-foreground">Could not load tasks</p>
                  <Button
                    onClick={() => {
                      refetchTasks();
                      refetchSubmissions();
                    }}
                    className="mt-3 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 h-8 text-xs rounded-lg"
                    size="sm"
                  >
                    Retry
                  </Button>
                </div>
              ) : availableTasks.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                    <CheckCircle2 size={20} />
                  </div>
                  <h2 className="text-base font-bold text-foreground">
                    {userSubmissions.length > 0
                      ? "All Active Tasks Performed!"
                      : "No Tasks Available Right Now"}
                  </h2>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    {userSubmissions.length > 0
                      ? "You have completed all open tasks. View your history below."
                      : "Check back shortly for new advertiser tasks."}
                  </p>
                  {userSubmissions.length > 0 && (
                    <Button
                      onClick={() => setActiveTab("history")}
                      className="mt-2 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 h-8 text-xs rounded-lg"
                    >
                      View Tasks History ({userSubmissions.length})
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                  {availableTasks.map((task) => (
                    <article
                      key={task.id}
                      className="flex flex-col justify-between rounded-xl border border-border bg-card p-2 sm:p-2.5 transition hover:border-primary/40 shadow-sm min-w-0"
                    >
                      <div>
                        {/* Card Top: Creator Header & 3-dots Option Menu */}
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Link
                              href={`/profile/${task.creatorId || (task as any).creator_id || ""}`}
                              className="flex items-center gap-1.5 hover:text-primary transition-colors group min-w-0"
                            >
                              {(task as any).creator_avatar || (task as any).creatorAvatar ? (
                                <img
                                  src={(task as any).creator_avatar || (task as any).creatorAvatar}
                                  alt=""
                                  className="w-5 h-5 rounded-full object-cover border border-border shrink-0"
                                />
                              ) : (
                                <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-[9px] text-foreground shrink-0">
                                  <UserIcon size={10} />
                                </span>
                              )}
                              <span className="font-semibold text-xs text-foreground group-hover:text-foreground transition-colors truncate">
                                {(task as any).creator_username ? `@${(task as any).creator_username}` : ((task as any).creator_name || "Advertiser")}
                              </span>
                            </Link>
                            <span className="text-[10px] font-bold text-muted-foreground bg-white/5 px-1.5 py-0.5 rounded-full shrink-0 truncate max-w-[90px]">
                              {task.taskType}
                            </span>
                          </div>

                          {/* 3 dots menu with ALL options: Share, Save, Report, Block, Copy Link, View Details, Follow */}
                          <ReportBlockMenu
                            targetUserId={task.creatorId || (task as any).creator_id}
                            targetUsername={(task as any).creator_username || (task as any).creator_name}
                            targetPostId={task.id}
                            targetPostTitle={task.title}
                            taskUrl={task.taskUrl || (task as any).url}
                            onViewDetails={() => setLocation(isMicrojob ? `/earner/jobs/${task.id}/perform` : `/earner/tasks/${task.id}/perform`)}
                            isMicrojob={isMicrojob}
                            onBlockedSuccess={() => refetchTasks()}
                            onReportedSuccess={() => refetchTasks()}
                          />
                        </div>

                        {/* Title */}
                        <Link
                          href={isMicrojob ? `/earner/jobs/${task.id}/perform` : `/earner/tasks/${task.id}/perform`}
                          className="block text-xs sm:text-sm font-bold text-foreground line-clamp-1 hover:text-primary cursor-pointer transition-colors"
                          title={task.title}
                        >
                          {task.title}
                        </Link>

                        {/* Description: show only 2 lines with "...more" linking to full details */}
                        <p className="mt-1 text-[11px] text-muted-foreground leading-snug line-clamp-2">
                          {task.description}
                          {task.description && task.description.length > 50 && (
                            <Link
                              href={isMicrojob ? `/earner/jobs/${task.id}/perform` : `/earner/tasks/${task.id}/perform`}
                              className="text-muted-foreground hover:text-primary font-bold ml-1 inline cursor-pointer"
                            >
                              ...more
                            </Link>
                          )}
                        </p>
                      </div>

                      {/* Card Bottom: ONLY PRIMARY BUTTON (Earn) outside + Spots */}
                      <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartTask(task)}
                          className="h-7 px-3 rounded-full bg-primary hover:bg-sky-600 text-primary-foreground font-black text-xs transition-transform active:scale-95 cursor-pointer flex items-center gap-1 shadow-sm shadow-primary/20"
                        >
                          <span>Earn ${Number(task.payPerTask || 0).toFixed(2)}</span>
                        </button>

                        <span className="text-[10px] text-muted-foreground font-medium shrink-0">
                          {Math.max(0, task.workersNeeded - task.workersCompleted)} spots
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TASKS HISTORY (Tasks the user has performed) */}
          {activeTab === "history" && (
            <div className="space-y-2.5">
              {submissionsLoading ? (
                [1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-2xl border border-border bg-card animate-pulse" />
                ))
              ) : userSubmissions.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-zinc-800 text-muted-foreground flex items-center justify-center mx-auto">
                    <History size={20} />
                  </div>
                  <h2 className="text-base font-bold text-foreground">No Tasks History Yet</h2>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    When you complete a task, your proof status and rewards will be tracked here.
                  </p>
                  <Button
                    onClick={() => setActiveTab("options")}
                    className="mt-2 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 h-8 text-xs rounded-lg"
                  >
                    Browse Tasks
                  </Button>
                </div>
              ) : (
                userSubmissions.map((sub) => (
                  <article
                    key={sub.id}
                    className="rounded-2xl border border-border bg-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                          {sub.taskType || "Task"}
                        </span>
                        <StatusBadge status={sub.status} />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-foreground truncate">{sub.title}</h3>
                      <p className="text-[11px] text-muted-foreground line-clamp-1">{sub.proofText}</p>
                      {sub.status === "rejected" && (
                        <div className="mt-1.5 rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-xs text-red-200 space-y-1">
                          {sub.aiReason && (
                            <p className="font-medium text-red-300 text-[11px]">
                              Rejection note: {sub.aiReason}
                            </p>
                          )}
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-red-500/20">
                            <span className="text-[10px] text-foreground font-semibold">
                              {Number(sub.retryCount ?? 0) >= 2
                                ? "No retries remaining"
                                : `${2 - Number(sub.retryCount ?? 0)} retries remaining`}
                            </span>
                            {Number(sub.retryCount ?? 0) < 2 && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setLocation(isMicrojob ? `/earner/jobs/${sub.taskId}/perform` : `/earner/tasks/${sub.taskId}/perform`);
                                }}
                                className="h-6 px-2.5 text-[11px] bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 gap-1 rounded-md"
                              >
                                <RotateCcw size={10} /> Retry Task
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                      <p className="text-[10px] text-muted-foreground">
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 sm:flex-col sm:items-end">
                      <p className={`text-sm font-black ${sub.status === "approved" ? "text-primary" : "text-foreground"}`}>
                        {sub.status === "approved" ? "+" : ""}${Number(sub.amount || 0).toFixed(2)}
                      </p>
                      {sub.proofUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage(sub.proofUrl)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                        >
                          <Eye size={11} /> Proof
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
