import {
  RotateCcw, useState, useRef } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  ExternalLink,
  CheckCircle2,
  Clock,
  XCircle,
  ClipboardList,
  ChevronRight,
  AlertCircle,
  Upload,
  Image as ImageIcon,
  User,
  Share2,
} from "lucide-react";

type Task = { id?: number; name: string; url: string; earn: number; forNG: boolean; taskType?: string };
type Submission = {
  id: number;
  taskId?: number;
  websiteName: string;
  websiteUrl: string;
  screenshotUrl?: string;
  submittedUsername?: string;
  proofText: string;
  status: string;
  earnedAmount: number;
  telegramVerified?: string;
  createdAt: string;
  retryCount?: number;
  aiReason?: string | null;
};

function StatusBadge({ status }: { status: string }) {
  if (status === "approved")
    return (
      <span className="flex items-center gap-1 text-xs font-bold text-primary bg-primary/10 border border-primary/30 px-2.5 py-0.5 rounded-full">
        <CheckCircle2 size={10} /> Approved
      </span>
    );
  if (status === "rejected" || status === "declined")
    return (
      <span className="flex items-center gap-1 text-xs font-bold text-red-400 bg-red-500/10 border border-red-500/30 px-2.5 py-0.5 rounded-full">
        <XCircle size={10} /> Rejected
      </span>
    );
  return (
    <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground bg-zinc-800 border border-zinc-700 px-2.5 py-0.5 rounded-full">
      <Clock size={10} /> Pending
    </span>
  );
}

export default function Tasks() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<"available" | "history">("available");

  const { data: tasks = [], isLoading: tasksLoading } = useQuery<Task[]>({
    queryKey: ["tasks-list"],
    queryFn: async () => {
      const res = await fetch("/api/tasks", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const { data: submissions = [], isLoading: subsLoading } = useQuery<Submission[]>({
    queryKey: ["tasks-my"],
    queryFn: async () => {
      const res = await fetch("/api/tasks/my", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const handleStartTask = (task: Task) => {
    // 1. Check social account requirement
    const t = (task.name + " " + (task.taskType || "")).toLowerCase();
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
    // Navigate to dedicated full-page Perform Task screen (no modal/popup)
    const targetId = task.id ? `partner-${task.id}` : "0";
    setLocation(`/earner/tasks/${targetId}/perform`);
  };

  const pendingMap: Record<string, boolean> = {};
  const approvedMap: Record<string, boolean> = {};
  const maxRetriedMap: Record<string, boolean> = {};
  for (const s of submissions) {
    if (s.status === "pending") pendingMap[s.websiteName] = true;
    if (s.status === "approved") approvedMap[s.websiteName] = true;
    if (s.status === "rejected" && Number(s.retryCount ?? 0) >= 2) maxRetriedMap[s.websiteName] = true;
  }

  const generalTasks = tasks.filter((t) => !t.forNG);
  const ngTasks = tasks.filter((t) => t.forNG);
  const isNG = user?.country === "NG" || !user?.country;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <Sidebar />
<main className="px-4 pb-28 pt-20 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-primary">
                Tasks & Earnings
              </p>
              <h1 className="text-3xl font-black mt-1">Earn by Completing Tasks</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Tap Start Task, complete the instructions, and submit proof to get paid.
              </p>
            </div>

            <Link href="/profile">
              <Button variant="outline" className="border-border bg-card text-foreground hover:border-primary/50 gap-2">
                <Share2 size={15} className="text-primary" /> Link Social Accounts
              </Button>
            </Link>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mb-8 bg-card p-1.5 rounded-xl border border-border w-fit">
            <button
              onClick={() => setActiveTab("available")}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                activeTab === "available"
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tasks Options ({generalTasks.length + (isNG ? ngTasks.length : 0)})
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                activeTab === "history"
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tasks History ({submissions.length})
            </button>
          </div>

          {activeTab === "available" && (
            <div className="space-y-8">
              
              <div>
                <h2 className="font-bold text-foreground text-lg mb-1">Partner & Micro-Tasks</h2>
                <p className="text-sm text-muted-foreground mb-4">Complete actions and submit screenshot proof</p>

                {tasksLoading && generalTasks.length === 0 ? (
                  <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                      <div key={i} className="h-28 rounded-xl bg-card border border-border animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                    {generalTasks.map((task) => {
                      const isPending = pendingMap[task.name];
                      const isApproved = approvedMap[task.name];

                      return (
                        <div
                          key={task.name}
                          className="pg-card p-2 sm:p-2.5 flex flex-col justify-between gap-1.5 hover:border-primary/40 transition-colors min-h-[116px]"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-foreground text-[11px] sm:text-xs line-clamp-2 leading-tight">{task.name}</p>
                            <p className="text-[10px] sm:text-xs text-primary font-extrabold mt-1 tabular-nums">+${task.earn.toFixed(2)}</p>
                          </div>
                          <div className="pt-1.5 border-t border-border">
                            {isApproved ? (
                              <span className="text-[10px] text-primary font-bold flex items-center justify-center gap-0.5">
                                <CheckCircle2 size={10} /> Done
                              </span>
                            ) : isPending ? (
                              <span className="text-[10px] text-muted-foreground font-medium flex items-center justify-center gap-0.5">
                                <Clock size={10} /> Pending
                              </span>
                            ) : (
                              <Button
                                size="sm"
                                className="w-full h-7 px-2 text-[10px] bg-primary hover:bg-sky-600 text-primary-foreground font-bold rounded-md"
                                onClick={() => handleStartTask(task)}
                              >
                                Start
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {isNG && ngTasks.length > 0 && (
                <div>
                  <h2 className="font-bold text-foreground text-lg mb-1">Regional Micro-Tasks</h2>
                  <p className="text-sm text-muted-foreground mb-4">Exclusive tasks for your region</p>
                  <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                    {ngTasks.map((task) => {
                      const isPending = pendingMap[task.name];
                      const isApproved = approvedMap[task.name];

                      return (
                        <div
                          key={task.name}
                          className="pg-card p-2 sm:p-2.5 flex flex-col justify-between gap-1.5 hover:border-primary/40 transition-colors min-h-[116px]"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-foreground text-[11px] sm:text-xs line-clamp-2 leading-tight">{task.name}</p>
                            <p className="text-[10px] sm:text-xs text-primary font-extrabold mt-1 tabular-nums">+${task.earn.toFixed(2)}</p>
                          </div>
                          <div className="pt-1.5 border-t border-border">
                            {isApproved ? (
                              <span className="text-[10px] text-primary font-bold flex items-center justify-center gap-0.5">
                                <CheckCircle2 size={10} /> Done
                              </span>
                            ) : isPending ? (
                              <span className="text-[10px] text-muted-foreground font-medium flex items-center justify-center gap-0.5">
                                <Clock size={10} /> Pending
                              </span>
                            ) : (
                              <Button
                                size="sm"
                                className="w-full h-7 px-2 text-[10px] bg-primary hover:bg-sky-600 text-primary-foreground font-bold rounded-md"
                                onClick={() => handleStartTask(task)}
                              >
                                Start
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "history" && (
            <div>
              <h2 className="font-bold text-foreground text-lg mb-4">My Task Submissions</h2>
              {subsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 rounded-xl bg-card border border-border animate-pulse" />
                  ))}
                </div>
              ) : submissions.length === 0 ? (
                <div className="text-center py-16 bg-card border border-border rounded-2xl">
                  <ClipboardList size={40} className="text-muted-foreground mx-auto mb-3" />
                  <p className="text-muted-foreground">No submissions yet. Complete a task to start earning!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions.map((s) => (
                    <div key={s.id} className="bg-card border border-border rounded-2xl p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap mb-1.5">
                            <p className="font-bold text-foreground text-sm">{s.websiteName}</p>
                            <StatusBadge status={s.status} />
                            {s.telegramVerified === "verified" && (
                              <span className="text-[10px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.5 rounded font-bold">
                                Telegram Bot Verified
                              </span>
                            )}
                          </div>
                          {s.submittedUsername && (
                            <p className="text-xs text-foreground/90 mb-1">
                              <span className="text-muted-foreground">Username:</span> {s.submittedUsername}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground line-clamp-2">{s.proofText}</p>
                          <p className="text-xs text-[#71717a] mt-1.5">
                            {new Date(s.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className={`text-base font-black ${
                              s.status === "approved" ? "text-primary" : "text-muted-foreground"
                            }`}
                          >
                            {s.status === "approved"
                              ? `+$${s.earnedAmount.toFixed(2)}`
                              : `$${s.earnedAmount.toFixed(2)}`}
                          </p>
                          {s.screenshotUrl && (
                            <a
                              href={s.screenshotUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-primary hover:underline block mt-1"
                            >
                              View Screenshot
                            </a>
                          )}
                        </div>
                      </div>
                      {s.status === "rejected" && (
                        <div className="mt-3 pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground">
                            {Number(s.retryCount ?? 0) >= 2
                              ? "No retries remaining (all 2 used)"
                              : `${2 - Number(s.retryCount ?? 0)} of 2 retries remaining`}
                          </span>
                          {Number(s.retryCount ?? 0) < 2 && (
                            <Button
                              size="sm"
                              className="h-7 px-3 text-xs bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 gap-1 cursor-pointer"
                              onClick={() => {
                                const t = tasks.find((x) => x.name === s.websiteName) || {
                                  id: s.taskId || 0,
                                  name: s.websiteName,
                                  url: s.websiteUrl || "",
                                  earn: s.earnedAmount || 0,
                                  taskType: "Custom",
                                };
                                handleStartTask(t as any);
                              }}
                            >
                              <RotateCcw size={12} /> Retry Task ({2 - Number(s.retryCount ?? 0)} Left)
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
