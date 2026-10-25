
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
}

function ApprovalBadge({ approvalType }: { approvalType?: "auto" | "manual" }) {
  const isManual = approvalType === "manual";
  if (isManual) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/15 px-2 py-0.5 text-[11px] font-extrabold text-amber-300">
        <UserCheck size={11} /> [Manual Review]
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#00ff88]/30 bg-[#00ff88]/15 px-2 py-0.5 text-[11px] font-extrabold text-[#00ff88]">
      <Sparkles size={11} /> [AI Auto]
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#00ff88]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#00ff88]">
        <CheckCircle2 size={12} /> Approved
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-bold text-red-400">
        <XCircle size={12} /> Rejected
      </span>
    );
  }
  if (status === "submitted" || status === "under_review") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-black text-emerald-300 animate-pulse">
        <CheckCircle2 size={12} className="text-[#00ff88]" /> Submitted · AI Scanning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
      <Clock3 size={12} /> Pending Review
    </span>
  );
}

function SubmissionModal({
  task,
  existingSubmission,
  onClose,
  onSubmittedSuccess,
}: {
  task: MarketplaceTask;
  existingSubmission?: UserSubmission | null;
  onClose: () => void;
  onSubmittedSuccess: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const client = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const getDefaultUsername = () => {
    const t = (task.title + " " + task.taskType).toLowerCase();
    if (t.includes("telegram")) return (user as any)?.telegramHandle || "";
    if (t.includes("instagram")) return (user as any)?.instagramHandle || "";
    if (t.includes("tiktok")) return (user as any)?.tiktokHandle || "";
    if (t.includes("twitter") || t.includes(" x ")) return (user as any)?.twitterHandle || "";
    if (t.includes("youtube")) return (user as any)?.youtubeLink || "";
    if (t.includes("facebook")) return (user as any)?.facebookLink || "";
    return "";
  };

  const [submittedUsername, setSubmittedUsername] = useState(getDefaultUsername());
  const [screenshotUrl, setScreenshotUrl] = useState("");
  const [proofText, setProofText] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  // Define secondsLeft variable before using it in tasks page submit proof flow
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const isPreviouslyRejected = existingSubmission?.status === "rejected";
  const prevRetryCount = Number(existingSubmission?.retryCount ?? 0);
  const initialRetriesLeft = Math.max(0, 2 - prevRetryCount);

  // AI rejection state & retry tracking
  const [aiRejection, setAiRejection] = useState<{
    reason: string;
    canRetry: boolean;
    retriesRemaining: number;
  } | null>(
    isPreviouslyRejected
      ? {
          reason: existingSubmission?.aiReason || "Previous screenshot proof was rejected.",
          canRetry: initialRetriesLeft > 0,
          retriesRemaining: initialRetriesLeft,
        }
      : null
  );

  const approvalType = (task.approvalType ?? task.approval_type ?? "auto") === "manual" ? "manual" : "auto";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setImagePreview(dataUrl);
      setScreenshotUrl(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const mutation = useMutation({
    mutationFn: async () => {
      if (secondsLeft > 0) throw new Error(`Please wait ${secondsLeft}s before submitting`);
      if (!screenshotUrl) throw new Error("Upload Screenshot is required to verify task completion");
      if (!submittedUsername.trim()) throw new Error("Please enter your username used for this task");

      const response = await fetch(`/api/marketplace/tasks/${task.id}/submit`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          taskId: task.id,
          websiteName: task.title,
          websiteUrl: task.taskUrl || task.url || `https://tasknest.name.ng/tasks/${task.id}`,
          screenshotUrl,
          proofUrl: screenshotUrl,
          submittedUsername: submittedUsername.trim(),
          proofText: proofText.trim() || `Submitted by ${submittedUsername.trim()}`,
          taskType: task.taskType,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not submit proof");
      return data;
    },
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: ["tasks-my"] });
      client.invalidateQueries({ queryKey: ["marketplace-submissions"] });
      client.invalidateQueries({ queryKey: ["marketplace-tasks"] });
      client.invalidateQueries({ queryKey: getGetMeQueryKey() });

      if (data.autoRejected || (data.verified === false && data.status === "rejected")) {
        setAiRejection({
          reason: data.reason || "Screenshot did not verify task completion.",
          canRetry: Boolean(data.canRetry),
          retriesRemaining: Number(data.retriesRemaining ?? 0),
        });
        toast({
          title: "AI Check Rejected Screenshot",
          description: data.canRetry
            ? `${data.reason} (You have ${data.retriesRemaining ?? 1} retry attempt${Number(data.retriesRemaining) === 1 ? "" : "s"} remaining)`
            : `${data.reason} (No retries remaining)`,
          variant: "destructive",
        });
        return;
      }

      if (data.autoApproved || data.verified === true) {
        toast({
          title: "AI Verified & Paid Instantly! 🎉",
          description: data.message || `+$${task.payPerTask.toFixed(2)} credited to your balance. Task moved to Tasks History.`,
        });
      } else {
        toast({
          title: "Proof Submitted!",
          description: "Your proof was submitted and moved to Tasks History for review.",
        });
      }

      onSubmittedSuccess();
      onClose();
    },
    onError: (error: Error) => {
      toast({ title: "Submission failed", description: error.message, variant: "destructive" });
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 overflow-y-auto backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#262626] bg-[#141414] p-6 sm:p-8 shadow-2xl my-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#00ff88]">{task.taskType}</p>
              <ApprovalBadge approvalType={approvalType} />
            </div>
            <h2 className="mt-1.5 text-2xl font-black text-white">{task.title}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-[#00ff88]/10 border border-[#00ff88]/20 p-4 text-sm text-zinc-300">
          <span className="font-black text-[#00ff88]">Earn ${task.payPerTask.toFixed(2)}</span>{" "}
          {approvalType === "auto"
            ? "instantly when AI verifies your screenshot."
            : "when the task poster approves your proof."}{" "}
          {task.description}
        </div>

        {aiRejection && (
          <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200 space-y-1.5">
            <div className="flex items-center gap-2 font-black text-red-400 text-sm">
              <AlertCircle size={16} />
              <span>AI Verification Rejected</span>
            </div>
            <p>{aiRejection.reason}</p>
            {aiRejection.canRetry ? (
              <p className="text-[#00ff88] font-bold">
                You have {aiRejection.retriesRemaining} retry attempt{aiRejection.retriesRemaining === 1 ? "" : "s"} remaining. Please upload a clear, full screenshot.
              </p>
            ) : (
              <p className="text-zinc-400">
                You have used all 2 retries for this task.
              </p>
            )}
          </div>
        )}

        <div className="mt-5 space-y-4">
          {/* Social Media Task Banner */}
          {(task.isSocialTask || (task as any).is_social_task) && (
            <div className="rounded-2xl border border-[#00ff88]/30 bg-[#00ff88]/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#00ff88] flex items-center gap-1.5">
                  <Sparkles size={13} /> Social Media Task · {(task.platform || task.taskType).toUpperCase()}
                </span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-white/10 text-white font-bold">
                  {task.verificationMode === "manual" ? "Manual Review" : "Auto AI Instant Check"}
                </span>
              </div>
              {task.targetUsername && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#888888]">Target Profile:</span>
                  <a
                    href={task.targetLink || `https://${task.platform || "instagram"}.com/${task.targetUsername.replace(/^@/, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-white hover:text-[#00ff88] underline inline-flex items-center gap-1"
                  >
                    {task.targetUsername} <ExternalLink size={11} />
                  </a>
                </div>
              )}
              {task.requirementText && (
                <div className="text-xs">
                  <span className="text-[#888888]">Requirement: </span>
                  <span className="font-semibold text-zinc-200">{task.requirementText}</span>
                </div>
              )}
            </div>
          )}

          {/* Upload Screenshot (Required) */}
          <div>
            <label className="block text-sm font-bold text-white mb-1.5">
              Upload Screenshot <span className="text-red-400">*</span>
            </label>
            <p className="text-xs text-[#888888] mb-2.5">
              Upload screenshot proof that you performed the instructions.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            {imagePreview ? (
              <div className="relative rounded-2xl border border-[#00ff88]/40 bg-[#0a0a0a] p-3 text-center">
                <img
                  src={imagePreview}
                  alt="Proof preview"
                  className="max-h-44 mx-auto rounded-xl object-contain border border-[#262626]"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 text-xs font-bold text-[#00ff88] hover:underline"
                >
                  Change screenshot
                </button>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="rounded-2xl border-2 border-dashed border-[#333333] hover:border-[#00ff88] bg-[#0a0a0a] p-5 text-center cursor-pointer transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-[#1a1a1a] flex items-center justify-center mx-auto mb-2 text-[#00ff88]">
                  <Upload size={18} />
                </div>
                <p className="text-sm font-bold text-white">Click to upload screenshot</p>
                <p className="text-xs text-[#71717a] mt-0.5">Required proof of task completion</p>
              </div>
            )}
          </div>

          {/* Enter your username used for task */}
          <div>
            <label className="block text-sm font-bold text-white mb-1.5">
              Enter your username used for task <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={submittedUsername}
              onChange={(e) => setSubmittedUsername(e.target.value)}
              placeholder="e.g. @your_username"
              className="w-full rounded-xl border border-[#262626] bg-[#0a0a0a] px-4 py-3 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-[#00ff88]"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-bold text-white mb-1.5">Proof details (optional)</label>
            <textarea
              value={proofText}
              onChange={(event) => setProofText(event.target.value)}
              rows={3}
              className="w-full resize-none rounded-xl border border-[#262626] bg-[#0a0a0a] p-3 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-[#00ff88]"
              placeholder="Any comments, details, or profile link..."
            />
          </div>

          {/* Instant Submit Notification Banner */}
          {approvalType === "auto" && (
            <div className="rounded-xl border border-[#00ff88]/30 bg-[#00ff88]/10 px-4 py-3 flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-zinc-200 font-semibold">
                <Sparkles size={14} className="text-[#00ff88]" />
                Instant Submit Active — AI auto-scans proof after submission
              </span>
              <span className="font-mono text-[10px] uppercase font-black px-2 py-0.5 rounded bg-[#00ff88]/20 text-[#00ff88]">
                Instant
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <Button
            variant="outline"
            className="flex-1 border-[#262626] bg-transparent text-white hover:bg-white/5 h-12"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            className="flex-1 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-12 gap-1.5 cursor-pointer disabled:opacity-50"
            disabled={
              !screenshotUrl ||
              !submittedUsername.trim() ||
              mutation.isPending ||
              Boolean(aiRejection && !aiRejection.canRetry)
            }
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? (
              <span className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-black/30 border-t-black animate-spin" />
                {approvalType === "auto" ? "AI scanning... approx 1 min" : "Submitting..."}
              </span>
            ) : aiRejection?.canRetry ? (
              <>
                <RotateCcw size={14} /> Retry Submission ({aiRejection.retriesRemaining} Left)
              </>
            ) : (
              "Submit Proof"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function Marketplace({ feedType: propFeedType }: { feedType?: "task" | "microjob" } = {}) {
  const [location] = useLocation();
  const currentFeedType = propFeedType || (location.includes("microjob") ? "microjob" : "task");
  const isMicrojob = currentFeedType === "microjob";

  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"options" | "history">("options");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [selected, setSelected] = useState<MarketplaceTask | null>(null);
  const [selectedSubmission, setSelectedSubmission] = useState<UserSubmission | null>(null);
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

  // Build set of task IDs already performed by the user
  // Tasks that are rejected with retries remaining (< 2) can still be retried!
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

  // Tasks Options: Filter out tasks the user has already performed so they NEVER display in options!
  const availableTasks = useMemo(() => {
    return tasks.filter((t) => !performedTaskIds.has(t.id));
  }, [tasks, performedTaskIds]);

  const handleStartTask = (task: MarketplaceTask) => {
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

    const targetUrl = task.taskUrl || task.url || "https://tasknest.name.ng";
    window.open(targetUrl, "_blank", "noopener,noreferrer");
    const prev = userSubmissions.find((s) => s.taskId === task.id) || null;
    setSelected(task);
    setSelectedSubmission(prev);
  };

  const grouped = useMemo(
    () =>
      availableTasks.reduce<MarketplaceTask[][]>((groups, task, index) => {
        if (index % 4 === 0) groups.push([]);
        groups[groups.length - 1].push(task);
        return groups;
      }, []),
    [availableTasks]
  );

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white selection:bg-[#00ff88] selection:text-black">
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
              className="max-h-[85vh] max-w-full mx-auto rounded-2xl border border-[#262626] object-contain shadow-2xl"
            />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {selected && (
        <SubmissionModal
          task={selected}
          existingSubmission={selectedSubmission}
          onClose={() => {
            setSelected(null);
            setSelectedSubmission(null);
          }}
          onSubmittedSuccess={() => {
            setActiveTab("history");
            refetchSubmissions();
            refetchTasks();
          }}
        />
      )}

      <main className="px-4 pb-16 pt-20 sm:ml-16 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <CreatePostModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} />

          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#00ff88]">
                  {isMicrojob ? "⚡ Quick-Fire Earnings" : "📋 Earn Online"}
                </span>
                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-full bg-white/10 text-zinc-300">
                  {isMicrojob ? "Microjobs Feed" : "Tasks Feed"}
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {isMicrojob ? "Browse Microjobs" : "Browse Tasks"}
              </h1>
              <p className="mt-1.5 text-sm text-[#888888] max-w-xl">
                {isMicrojob
                  ? "Fast micro-tasks: social follows, likes, retweets, and quick actions with rapid approval."
                  : "Complete instructions, wait the 30s timer, and submit proof. Performed tasks automatically move to your Tasks History."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link href="/my-tasks">
                <Button variant="outline" className="border-[#262626] bg-[#141414] text-white hover:border-[#00ff88]/50 gap-2">
                  <BriefcaseBusiness size={15} className="text-[#00ff88]" /> My Campaigns
                </Button>
              </Link>
              <Button
                onClick={() => setIsCreateModalOpen(true)}
                className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] gap-1.5 cursor-pointer shadow-lg shadow-[#00ff88]/15"
              >
                <Plus size={16} /> Create Post
              </Button>
            </div>
          </div>

          {/* Feed Switcher (Tasks vs Microjobs) & Options vs History */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            {/* Primary Mode: Tasks vs Microjobs Switcher */}
            <div className="flex gap-1.5 bg-[#141414] p-1.5 rounded-2xl border border-[#262626]">
              <Link href="/tasks">
                <button
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                    !isMicrojob
                      ? "bg-[#00ff88] text-black shadow-md"
                      : "text-[#888888] hover:text-white"
                  }`}
                >
                  <ListTodo size={15} /> Tasks (/tasks)
                </button>
              </Link>
              <Link href="/microjobs">
                <button
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                    isMicrojob
                      ? "bg-amber-400 text-black shadow-md"
                      : "text-[#888888] hover:text-white"
                  }`}
                >
                  <Zap size={15} /> Microjobs (/microjobs)
                </button>
              </Link>
            </div>

            {/* Sub-view: Options vs History */}
            <div className="flex gap-1.5 bg-[#141414] p-1.5 rounded-2xl border border-[#262626]">
              <button
                onClick={() => setActiveTab("options")}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "options"
                    ? "bg-white/15 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                Available ({availableTasks.length})
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "history"
                    ? "bg-white/15 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <History size={13} /> History ({userSubmissions.length})
              </button>
            </div>
          </div>

          {/* TAB 1: TASKS OPTIONS (Available, unperformed tasks) */}
          {activeTab === "options" && (
            <div className="mt-6 space-y-6">
              {/* Search & Filter Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-[#262626] bg-[#141414] p-3 md:flex-row">
                <div className="flex flex-1 items-center gap-2 rounded-xl bg-[#0a0a0a] px-3">
                  <Search size={17} className="text-[#888888]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search tasks, comments, follows, reviews..."
                    className="w-full bg-transparent py-3 text-sm text-white placeholder:text-zinc-600 outline-none"
                  />
                </div>
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                  className="rounded-xl border border-[#262626] bg-[#0a0a0a] px-3 py-3 text-sm text-white outline-none md:w-72"
                >
                  <option value="">All task types & comments</option>
                  {taskTypes.map((taskType) => (
                    <option key={taskType} value={taskType}>
                      {taskType}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tasks Options List */}
              {tasksLoading ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="h-44 animate-pulse rounded-2xl border border-[#262626] bg-[#141414]" />
                  ))}
                </div>
              ) : tasksError ? (
                <div className="rounded-3xl border border-red-500/20 bg-red-500/5 p-10 text-center">
                  <AlertCircle className="mx-auto text-red-400 mb-2" size={28} />
                  <p className="font-bold text-white">Could not load tasks</p>
                  <p className="mt-1 text-xs text-[#888888]">Please refresh the page and try again.</p>
                  <Button
                    onClick={() => {
                      refetchTasks();
                      refetchSubmissions();
                    }}
                    className="mt-4 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77]"
                    size="sm"
                  >
                    Retry Loading Tasks
                  </Button>
                </div>
              ) : availableTasks.length === 0 ? (
                <div className="rounded-3xl border border-[#262626] bg-[#141414] p-12 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-[#00ff88]/10 text-[#00ff88] flex items-center justify-center mx-auto">
                    <CheckCircle2 size={32} />
                  </div>
                  <h2 className="text-xl font-black text-white">
                    {userSubmissions.length > 0
                      ? "All Active Tasks Performed!"
                      : "No Tasks Available Right Now"}
                  </h2>
                  <p className="text-sm text-[#888888] max-w-md mx-auto">
                    {userSubmissions.length > 0
                      ? "You have performed all available tasks! They have been moved to your Tasks History."
                      : "Check back shortly for new advertiser tasks or create your own task."}
                  </p>
                  <div className="pt-2 flex justify-center gap-3">
                    <Button
                      onClick={() => setActiveTab("history")}
                      className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77]"
                    >
                      View Tasks History ({userSubmissions.length})
                    </Button>
                    <Link href="/post-task">
                      <Button variant="outline" className="border-[#262626] bg-transparent text-white hover:bg-white/5">
                        Post a Task
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                grouped.map((group, groupIndex) => (
                  <div key={groupIndex} className="space-y-6">
                    <div className="grid gap-4 md:grid-cols-2">
                      {group.map((task) => (
                        <article
                          key={task.id}
                          className="flex flex-col justify-between rounded-2xl border border-[#262626] bg-[#141414] p-5 transition hover:border-[#00ff88]/50"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3 mb-2">
                              {/* Creator info */}
                              <div className="flex items-center gap-2 text-xs">
                                <Link
                                  href={`/profile/${task.creatorId || (task as any).creator_id || ""}`}
                                  className="flex items-center gap-1.5 hover:text-[#00ff88] transition-colors group"
                                >
                                  {(task as any).creator_avatar || (task as any).creatorAvatar ? (
                                    <img
                                      src={(task as any).creator_avatar || (task as any).creatorAvatar}
                                      alt=""
                                      className="w-5 h-5 rounded-full object-cover border border-white/10"
                                    />
                                  ) : (
                                    <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-[9px] text-zinc-300">
                                      <UserIcon size={10} />
                                    </span>
                                  )}
                                  <span className="font-semibold text-zinc-300 group-hover:text-white transition-colors">
                                    {(task as any).creator_username ? `@${(task as any).creator_username}` : ((task as any).creator_name || "Advertiser")}
                                  </span>
                                </Link>
                              </div>

                              {/* 3 dots Report / Block menu */}
                              <ReportBlockMenu
                                targetUserId={task.creatorId || (task as any).creator_id}
                                targetUsername={(task as any).creator_username || (task as any).creator_name}
                                targetPostId={task.id}
                                targetPostTitle={task.title}
                                onBlockedSuccess={() => refetchTasks()}
                                onReportedSuccess={() => refetchTasks()}
                              />
                            </div>

                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-block rounded-full bg-[#00ff88]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#00ff88]">
                                    {task.taskType}
                                  </span>
                                  <ApprovalBadge approvalType={task.approvalType ?? task.approval_type} />
                                  {(task.isSocialTask || (task as any).is_social_task) && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/15 px-2 py-0.5 text-[11px] font-extrabold text-purple-300">
                                      <Sparkles size={10} /> Social AI: {task.platform || task.taskType}
                                    </span>
                                  )}
                                  {user?.id && (task.creatorId === user.id || (task as any).creator_id === user.id) && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-400/15 px-2 py-0.5 text-[11px] font-extrabold text-cyan-300">
                                      Your Post
                                    </span>
                                  )}
                                </div>
                                <h2 className="mt-2 text-lg font-extrabold text-white">{task.title}</h2>
                                <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#888888]">
                                  {task.description}
                                </p>
                              </div>
                              <p className="shrink-0 text-xl font-black text-[#00ff88]">
                                ${task.payPerTask.toFixed(2)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5 space-y-2 border-t border-[#262626] pt-4">
                            <div className="flex items-center justify-between text-xs text-[#888888]">
                              <span>{task.workersNeeded - task.workersCompleted} spots left</span>
                              <span className="flex items-center gap-1">
                                <Clock3 size={13} /> 30s timer · Screenshot
                              </span>
                              <Button
                                size="sm"
                                onClick={() => handleStartTask(task)}
                                className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] gap-1 cursor-pointer"
                              >
                                {isMicrojob ? "Start Microjob" : "Start Task"} <ExternalLink size={12} />
                              </Button>
                            </div>

                            {/* Task comments discussion section */}
                            <TaskComments taskId={task.id} initialCount={Number((task as any).comments_count || 0)} />
                          </div>
                        </article>
                      ))}
                    </div>


                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: TASKS HISTORY (Tasks the user has performed) */}
          {activeTab === "history" && (
            <div className="mt-6 space-y-4">
              {submissionsLoading ? (
                [1, 2, 3].map((i) => (
                  <div key={i} className="h-28 rounded-2xl border border-[#262626] bg-[#141414] animate-pulse" />
                ))
              ) : userSubmissions.length === 0 ? (
                <div className="rounded-3xl border border-[#262626] bg-[#141414] p-12 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
                    <History size={28} />
                  </div>
                  <h2 className="text-xl font-black text-white">No Tasks History Yet</h2>
                  <p className="text-sm text-[#888888] max-w-sm mx-auto">
                    When you perform a task from Tasks Options, it will be saved and displayed here with its review status and reward.
                  </p>
                  <Button
                    onClick={() => setActiveTab("options")}
                    className="mt-2 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77]"
                  >
                    Browse Tasks Options
                  </Button>
                </div>
              ) : (
                userSubmissions.map((sub) => (
                  <article
                    key={sub.id}
                    className="rounded-2xl border border-[#262626] bg-[#141414] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#00ff88]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#00ff88]">
                          {sub.taskType || "Custom Task"}
                        </span>
                        <StatusBadge status={sub.status} />
                      </div>
                      <h3 className="text-base font-bold text-white truncate">{sub.title}</h3>
                      <p className="text-xs text-zinc-400 line-clamp-2">{sub.proofText}</p>
                      {sub.status === "rejected" && (
                        <div className="mt-2 rounded-xl border border-red-500/20 bg-red-500/10 p-2.5 text-xs text-red-200 space-y-2">
                          {sub.aiReason && (
                            <p className="font-medium text-red-300">
                              Rejection note: {sub.aiReason}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-red-500/20">
                            <span className="font-semibold text-zinc-300">
                              {Number(sub.retryCount ?? 0) >= 2
                                ? "No retries remaining (all 2 used)"
                                : `${2 - Number(sub.retryCount ?? 0)} of 2 retries remaining`}
                            </span>
                            {Number(sub.retryCount ?? 0) < 2 && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  const t = tasks.find((x) => x.id === sub.taskId) || ({
                                    id: sub.taskId,
                                    title: sub.title,
                                    taskType: sub.taskType || "Custom Task",
                                    payPerTask: sub.amount,
                                    description: sub.title,
                                    workersNeeded: 1,
                                    workersCompleted: 0,
                                    approvalType: sub.approvalType,
                                  } as any);
                                  setSelected(t);
                                  setSelectedSubmission(sub);
                                }}
                                className="h-7 px-3 text-xs bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] gap-1 cursor-pointer"
                              >
                                <RotateCcw size={12} /> Retry Task ({2 - Number(sub.retryCount ?? 0)} Left)
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                      <p className="text-[11px] text-[#71717a]">
                        Submitted on {new Date(sub.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 sm:flex-col sm:items-end">
                      <p className={`text-lg font-black ${sub.status === "approved" ? "text-[#00ff88]" : "text-white"}`}>
                        {sub.status === "approved" ? "+" : ""}${Number(sub.amount || 0).toFixed(2)}
                      </p>
                      {sub.proofUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage(sub.proofUrl)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#00ff88] hover:underline"
                        >
                          <Eye size={12} /> View Proof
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
