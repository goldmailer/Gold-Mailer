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
  status: string;
  createdAt: string;
  submissions: TaskSubmissionItem[];
}

export default function MyTasks() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const { data: myTasks = [], isLoading } = useQuery<PostedTaskItem[]>({
    queryKey: ["marketplace-my-tasks"],
    queryFn: async () => {
      const res = await fetch("/api/marketplace/my-tasks", { credentials: "include" });
      if (!res.ok) throw new Error("Unable to load your tasks");
      return res.json();
    },
  });

  const decisionMutation = useMutation({
    mutationFn: async ({
      submissionId,
      decision,
    }: {
      submissionId: number;
      decision: "approve" | "reject";
    }) => {
      const res = await fetch(`/api/marketplace/my-tasks/submissions/${submissionId}/${decision}`, {
        method: "POST",
        credentials: "include",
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

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Sidebar />
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt="Full proof screenshot"
            className="max-h-[85vh] max-w-[90vw] rounded-2xl border border-[#262626] object-contain"
          />
        </div>
      )}

      <main className="px-4 pb-16 pt-20 sm:ml-16 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              href="/tasks"
              className="flex items-center gap-2 text-sm text-[#888888] hover:text-white"
            >
              <ArrowLeft size={15} /> Back to marketplace
            </Link>
            <Link href="/post-task">
              <Button className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] gap-2">
                <PlusCircle size={15} /> Post New Task
              </Button>
            </Link>
          </div>

          <div className="mt-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#00ff88]">
              Advertiser Dashboard
            </p>
            <h1 className="mt-1 text-3xl sm:text-4xl font-black">My Posted Tasks</h1>
            <p className="mt-1.5 text-sm text-[#888888]">
              Manage your custom tasks, track locked budgets, and click Approve/Reject on Manual Approve worker submissions.
            </p>
          </div>

          <div className="mt-8 space-y-6">
            {isLoading ? (
              [1, 2].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-3xl border border-[#262626] bg-[#141414]"
                />
              ))
            ) : myTasks.length === 0 ? (
              <div className="rounded-3xl border border-[#262626] bg-[#141414] p-12 text-center">
                <p className="text-lg font-bold text-white">You haven&apos;t posted any tasks yet</p>
                <p className="mt-2 text-sm text-[#888888]">
                  Post a custom task with Auto Approve (AI Check) or Manual Approve (You Check).
                </p>
                <Link href="/post-task">
                  <Button className="mt-5 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77]">
                    Post a Task →
                  </Button>
                </Link>
              </div>
            ) : (
              myTasks.map((task) => (
                <section
                  key={task.id}
                  className="rounded-3xl border border-[#262626] bg-[#141414] p-6 space-y-5"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-[#262626] pb-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#00ff88]/10 px-2.5 py-0.5 text-xs font-bold text-[#00ff88]">
                          {task.taskType}
                        </span>
                        {task.approvalType === "manual" ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/15 px-2 py-0.5 text-xs font-extrabold text-amber-300">
                            <UserCheck size={12} /> [Manual Review]
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#00ff88]/30 bg-[#00ff88]/15 px-2 py-0.5 text-xs font-extrabold text-[#00ff88]">
                            <Sparkles size={12} /> [AI Auto]
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-xl font-black text-white">{task.title}</h2>
                      <p className="mt-1 text-sm text-[#888888]">{task.description}</p>
                    </div>

                    <div className="flex flex-wrap gap-4 sm:text-right shrink-0">
                      <div className="rounded-2xl border border-[#262626] bg-[#0a0a0a] px-4 py-2.5">
                        <p className="text-[11px] uppercase text-[#888888]">Progress</p>
                        <p className="text-base font-black text-white">
                          {task.workersCompleted} / {task.workersNeeded}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#262626] bg-[#0a0a0a] px-4 py-2.5">
                        <p className="text-[11px] uppercase text-[#888888]">Locked Budget</p>
                        <p className="text-base font-black text-[#00ff88]">
                          ${Number(task.lockedBudget ?? 0).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Worker Submissions List */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#888888]">
                      Worker Submissions ({task.submissions.length})
                    </h3>

                    {task.submissions.length === 0 ? (
                      <p className="rounded-2xl border border-[#262626] bg-[#0a0a0a] p-4 text-xs text-[#888888]">
                        No worker submissions yet.
                      </p>
                    ) : (
                      task.submissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex flex-col justify-between gap-4 rounded-2xl border border-[#262626] bg-[#0a0a0a] p-4 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-start gap-4">
                            {sub.screenshotUrl && (
                              <img
                                src={sub.screenshotUrl}
                                alt="Worker screenshot"
                                onClick={() => setPreviewImage(sub.screenshotUrl)}
                                className="h-16 w-16 shrink-0 cursor-pointer rounded-xl border border-[#262626] object-cover hover:border-[#00ff88]"
                              />
                            )}
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-white">
                                  {sub.submittedUsername || sub.workerName}
                                </span>
                                <span className="text-xs text-[#888888]">({sub.workerEmail})</span>
                              </div>
                              <p className="text-xs text-zinc-400">{sub.proofText}</p>
                              {sub.aiReason && (
                                <p className="text-xs text-[#00ff88]">
                                  <strong>AI Check:</strong> {sub.aiReason}
                                </p>
                              )}
                              {sub.screenshotUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImage(sub.screenshotUrl)}
                                  className="inline-flex items-center gap-1 text-xs font-bold text-[#00ff88] hover:underline"
                                >
                                  View Full Screenshot <ExternalLink size={11} />
                                </button>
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
                                  className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] gap-1"
                                >
                                  <Check size={14} /> Approve (${sub.amount.toFixed(2)})
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={decisionMutation.isPending}
                                  onClick={() =>
                                    decisionMutation.mutate({
                                      submissionId: sub.id,
                                      decision: "reject",
                                    })
                                  }
                                  className="border-red-500/40 text-red-400 hover:bg-red-500/10 gap-1"
                                >
                                  <X size={14} /> Reject
                                </Button>
                              </>
                            ) : sub.status === "approved" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#00ff88]/15 px-3 py-1 text-xs font-bold text-[#00ff88]">
                                <CheckCircle2 size={13} /> Approved (+${sub.amount.toFixed(2)})
                              </span>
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
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
