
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
import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  PlusCircle,
  Sparkles,
  UserCheck,
  XCircle,
  ExternalLink,
  Check,
  X,
  Pause,
  Play,
  Trash2,
  AlertTriangle,
  RotateCcw,
  Ban,
  Wallet,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface TaskSubmissionItem {
  id: number;
  taskId: number;
  workerId: number;
  workerEmail: string;
  workerName: string;
  submittedUsername: string | null;
  screenshotUrl: string | null;
  proofText: string;
  status: "pending" | "approved" | "rejected" | string;
  amount: number;
  aiVerified: boolean | null;
  aiReason: string | null;
  proofs?: Array<{ type: string; image_url: string; text?: string }>;
  retryCount: number;
  createdAt: string;
}

interface PostedTaskItem {
  id: number;
  title: string;
  taskType: string;
  description: string;
  workersNeeded: number;
  workersCompleted: number;
  payPerTask: number;
  totalCost: number;
  lockedBudget: number;
  approvalType: "auto" | "manual";
  status: "approved" | "paused" | "cancelled" | "completed" | string;
  createdAt: string;
  submissions: TaskSubmissionItem[];
}

export default function MyTasks() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [cancellingTask, setCancellingTask] = useState<PostedTaskItem | null>(null);

  const { data: myTasks = [], isLoading } = useQuery<PostedTaskItem[]>({
    queryKey: ["marketplace-my-tasks"],
    queryFn: async () => {
      const res = await fetch("/api/marketplace/my-tasks", { credentials: "include", headers: getAuthHeaders() });
      if (!res.ok) throw new Error("Unable to load your tasks");
      return res.json();
    },
  });

  // Review submission mutation
  const decisionMutation = useMutation({
    mutationFn: async ({
      submissionId,
      decision,
      reason,
    }: {
      submissionId: number;
      decision: "approve" | "reject";
      reason?: string;
    }) => {
      const res = await fetch(`/api/marketplace/my-tasks/submissions/${submissionId}/${decision}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: decision === "reject" ? JSON.stringify({ reason: reason || "", rejectionReason: reason || "" }) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update submission");
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["marketplace-my-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["marketplace-tasks"] });
      toast({
        title: variables.decision === "approve" ? "Worker Approved & Paid! 🎉" : "Submission Rejected",
        description:
          variables.decision === "approve"
            ? "Reward has been paid to the worker from your locked budget."
            : "The worker submission was marked as rejected.",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Review error", description: err.message, variant: "destructive" });
    },
  });

  // Pause task mutation
  const pauseMutation = useMutation({
    mutationFn: async (taskId: number) => {
      const res = await fetch(`/api/marketplace/my-tasks/${taskId}/pause`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to pause task");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["marketplace-my-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["marketplace-tasks"] });
      toast({
        title: "Task Paused",
        description: data.message || "Task is now paused. Workers cannot view or submit it until resumed.",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Pause Failed", description: err.message, variant: "destructive" });
    },
  });

  // Resume task mutation
  const resumeMutation = useMutation({
    mutationFn: async (taskId: number) => {
      const res = await fetch(`/api/marketplace/my-tasks/${taskId}/resume`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resume task");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["marketplace-my-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["marketplace-tasks"] });
      toast({
        title: "Task Resumed! 🚀",
        description: data.message || "Task is active again and available for workers to perform.",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Resume Failed", description: err.message, variant: "destructive" });
    },
  });

  // Cancel task mutation
  const cancelMutation = useMutation({
    mutationFn: async (taskId: number) => {
      const res = await fetch(`/api/marketplace/my-tasks/${taskId}/cancel`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to cancel task");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["marketplace-my-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["marketplace-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["get-me"] });
      setCancellingTask(null);
      toast({
        title: "Task Cancelled",
        description:
          data.message ||
          `Task cancelled. Unused locked budget has been refunded to your Advertising Wallet.`,
      });
    },
    onError: (err: Error) => {
      toast({ title: "Cancel Failed", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />

      {/* Screenshot Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt="Full proof screenshot"
            className="max-h-[85vh] max-w-[90vw] rounded-2xl border border-border object-contain"
          />
        </div>
      )}

      {/* Cancel Task Confirmation Modal */}
      {cancellingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          onClick={() => setCancellingTask(null)}
        >
          <div
            className="bg-card border border-border rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
              <Ban size={24} />
            </div>

            <div>
              <h3 className="text-xl font-black text-foreground">Cancel This Task?</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Are you sure you want to cancel{" "}
                <span className="text-foreground font-bold">&quot;{cancellingTask.title}&quot;</span>?
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-background p-4 space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Workers Completed:</span>
                <span className="font-bold text-foreground">
                  {cancellingTask.workersCompleted} / {cancellingTask.workersNeeded}
                </span>
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Unused Locked Budget:</span>
                <span className="font-black text-primary">
                  ${Number(cancellingTask.lockedBudget ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="border-t border-border pt-2 mt-2 flex items-center gap-2 text-xs text-emerald-400">
                <Wallet size={14} className="shrink-0" />
                <span>
                  <strong>${Number(cancellingTask.lockedBudget ?? 0).toFixed(2)}</strong> will be
                  refunded directly to your Advertising Wallet.
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1 border-border bg-transparent text-foreground hover:bg-white/5"
                onClick={() => setCancellingTask(null)}
                disabled={cancelMutation.isPending}
              >
                Keep Task
              </Button>
              <Button
                className="flex-1 bg-red-500 text-white font-bold hover:bg-red-600"
                onClick={() => cancelMutation.mutate(cancellingTask.id)}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? "Cancelling..." : "Confirm Cancel"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <main className="px-4 pb-28 pt-20 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              href="/tasks"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={15} /> Back to tasks
            </Link>
            <Link href="/post-task">
              <Button className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 gap-2">
                <PlusCircle size={15} /> Post New Task
              </Button>
            </Link>
          </div>

          <div className="mt-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Advertiser Dashboard
            </p>
            <h1 className="mt-1 text-3xl sm:text-4xl font-black">My Posted Tasks</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Manage your tasks, pause or resume anytime, cancel to refund unused budget, and review
              worker submissions.
            </p>
          </div>

          <div className="mt-8 space-y-6">
            {isLoading ? (
              [1, 2].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-3xl border border-border bg-card"
                />
              ))
            ) : myTasks.length === 0 ? (
              <div className="rounded-3xl border border-border bg-card p-12 text-center">
                <p className="text-lg font-bold text-foreground">You haven&apos;t posted any tasks yet</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Post a custom task with Auto Approve (AI Check) or Manual Approve (You Check).
                </p>
                <Link href="/post-task">
                  <Button className="mt-5 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600">
                    Post a Task →
                  </Button>
                </Link>
              </div>
            ) : (
              myTasks.map((task) => {
                const isPaused = task.status === "paused";
                const isCancelled = task.status === "cancelled";
                const isCompleted =
                  task.status === "completed" ||
                  task.workersCompleted >= task.workersNeeded;
                const isActive = task.status === "approved" && !isCompleted;

                return (
                  <section
                    key={task.id}
                    className={`rounded-3xl border bg-card p-6 space-y-5 transition-colors ${
                      isPaused
                        ? "border-amber-500/40"
                        : isCancelled
                        ? "border-red-500/30 opacity-75"
                        : "border-border"
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-start">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
                            {task.taskType}
                          </span>

                          {/* Approval Type */}
                          {task.approvalType === "manual" ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/15 px-2 py-0.5 text-xs font-extrabold text-amber-300">
                              <UserCheck size={12} /> [Manual Review]
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/15 px-2 py-0.5 text-xs font-extrabold text-primary">
                              <Sparkles size={12} /> [AI Auto]
                            </span>
                          )}

                          {/* Task Status Badge */}
                          {isActive && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              Active / Running
                            </span>
                          )}
                          {isPaused && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                              <Pause size={11} /> Paused
                            </span>
                          )}
                          {isCancelled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-xs font-bold text-red-400">
                              <XCircle size={11} /> Cancelled (Refunded)
                            </span>
                          )}
                          {isCompleted && !isCancelled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold text-sky-400">
                              <CheckCircle2 size={11} /> Completed
                            </span>
                          )}
                        </div>

                        <h2 className="text-xl font-black text-foreground">{task.title}</h2>
                        <p className="text-sm text-muted-foreground">{task.description}</p>
                      </div>

                      {/* Stats and Action Controls */}
                      <div className="flex flex-col sm:items-end gap-3 shrink-0">
                        <div className="flex flex-wrap gap-3">
                          <div className="rounded-2xl border border-border bg-background px-3.5 py-2">
                            <p className="text-[10px] uppercase font-bold text-muted-foreground">Progress</p>
                            <p className="text-sm font-black text-foreground">
                              {task.workersCompleted} / {task.workersNeeded}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-border bg-background px-3.5 py-2">
                            <p className="text-[10px] uppercase font-bold text-muted-foreground">Locked Budget</p>
                            <p className="text-sm font-black text-primary">
                              ${Number(task.lockedBudget ?? 0).toFixed(2)}
                            </p>
                          </div>
                        </div>

                        {/* Task Control Actions: Pause / Resume / Cancel */}
                        {!isCancelled && !isCompleted && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {isActive ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pauseMutation.isPending}
                                onClick={() => pauseMutation.mutate(task.id)}
                                className="h-8 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-bold gap-1"
                              >
                                <Pause size={12} /> Pause Task
                              </Button>
                            ) : isPaused ? (
                              <Button
                                size="sm"
                                disabled={resumeMutation.isPending}
                                onClick={() => resumeMutation.mutate(task.id)}
                                className="h-8 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 text-xs gap-1"
                              >
                                <Play size={12} /> Resume Task
                              </Button>
                            ) : null}

                            <Button
                              size="sm"
                              variant="outline"
                              disabled={cancelMutation.isPending}
                              onClick={() => setCancellingTask(task)}
                              className="h-8 border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-bold gap-1"
                            >
                              <Trash2 size={12} /> Cancel Task
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Worker Submissions List */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Worker Submissions ({task.submissions.length})
                      </h3>
                      {task.submissions.length === 0 ? (
                        <p className="rounded-2xl border border-border bg-background p-4 text-xs text-muted-foreground">
                          No worker submissions yet.
                        </p>
                      ) : (
                        task.submissions.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-center"
                          >
                            <div className="flex items-start gap-4">
                              {sub.screenshotUrl && (
                                <img
                                  src={sub.screenshotUrl}
                                  alt="Worker screenshot"
                                  onClick={() => setPreviewImage(sub.screenshotUrl)}
                                  className="h-16 w-16 shrink-0 cursor-pointer rounded-xl border border-border object-cover hover:border-primary"
                                />
                              )}
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-foreground">
                                    {sub.submittedUsername || sub.workerName}
                                  </span>
                                  <span className="text-xs text-muted-foreground">({sub.workerEmail})</span>
                                </div>
                                <p className="text-xs text-muted-foreground">{sub.proofText}</p>
                                {sub.aiReason && (
                                  <p className="text-xs text-primary">
                                    <strong>AI Check:</strong> {sub.aiReason}
                                  </p>
                                )}
                                {Array.isArray(sub.proofs) && sub.proofs.length > 1 ? (
                                  <div className="mt-3 pt-2.5 border-t border-border space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                        All Submitted Proofs ({sub.proofs.length} Proofs)
                                      </span>
                                      <span className="text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/30">
                                        Multi-Proof Gallery
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                      {sub.proofs.map((p, pIdx) => (
                                        <div key={pIdx} className="rounded-xl border border-border bg-card p-2 space-y-1 hover:border-primary/40 transition">
                                          <div className="flex items-center justify-between text-[10px] font-bold text-primary">
                                            <span>Proof {pIdx + 1}</span>
                                            <button
                                              type="button"
                                              onClick={() => setPreviewImage(p.image_url)}
                                              className="text-muted-foreground hover:text-foreground"
                                            >
                                              <ExternalLink size={10} />
                                            </button>
                                          </div>
                                          {p.image_url && (
                                            <img
                                              src={p.image_url}
                                              alt={`Proof ${pIdx + 1}`}
                                              onClick={() => setPreviewImage(p.image_url)}
                                              className="h-20 w-full rounded-lg object-cover cursor-pointer hover:opacity-90 border border-border"
                                            />
                                          )}
                                          {p.text && (
                                            <p className="text-[10px] text-foreground line-clamp-2 leading-tight">
                                              {p.text}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : (
                                  sub.screenshotUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewImage(sub.screenshotUrl)}
                                      className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                                    >
                                      View Full Screenshot <ExternalLink size={11} />
                                    </button>
                                  )
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {sub.status === "pending" ? (
                                <>
                                  <Button
                                    size="sm"
                                    disabled={decisionMutation.isPending}
                                    onClick={() =>
                                      decisionMutation.mutate({
                                        submissionId: sub.id,
                                        decision: "approve",
                                      })
                                    }
                                    className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 gap-1"
                                  >
                                    <Check size={14} /> Approve (${sub.amount.toFixed(2)})
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={decisionMutation.isPending}
                                    onClick={() => {
                                      const entered = window.prompt(
                                        "Please enter the rejection reason (required so the worker knows what to fix):"
                                      );
                                      if (!entered || !entered.trim()) {
                                        toast({
                                          title: "Rejection reason required",
                                          description: "Please provide a clear reason before rejecting proof.",
                                          variant: "destructive",
                                        });
                                        return;
                                      }
                                      decisionMutation.mutate({
                                        submissionId: sub.id,
                                        decision: "reject",
                                        reason: entered.trim(),
                                      });
                                    }}
                                    className="border-red-500/40 text-red-400 hover:bg-red-500/10 gap-1"
                                  >
                                    <X size={14} /> Reject
                                  </Button>
                                </>
                              ) : sub.status === "approved" ? (
                                <div className="flex flex-col items-end gap-1">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
                                    <CheckCircle2 size={13} /> Approved (+${sub.amount.toFixed(2)})
                                  </span>
                                  {(sub.aiVerified || (sub.aiReason && (sub.aiReason.toLowerCase().includes("ai") || sub.aiReason.toLowerCase().includes("verified")))) && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-bold text-cyan-400">
                                      <Sparkles size={11} /> AI Verified
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-3 py-1 text-xs font-bold text-red-400">
                                  <XCircle size={13} /> Rejected
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </section>
                );
              })
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
