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
    <span className="inline-flex items-center gap-0.5 rounded-md border border-[#00ff88]/30 bg-[#00ff88]/15 px-1.5 py-0.5 text-[10px] font-extrabold text-[#00ff88]">
      <Sparkles size={10} /> [Auto]
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#00ff88]/15 px-2 py-0.5 text-[10px] font-bold text-[#00ff88]">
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
        <CheckCircle2 size={11} className="text-[#00ff88]" /> Submitted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
      <Clock3 size={11} /> Pending
    </span>
  );
}

function TaskDetailsModal({
  task,
  isMicrojob,
  onClose,
  onStartTask,
}: {
  task: MarketplaceTask;
  isMicrojob: boolean;
  onClose: () => void;
  onStartTask: (task: MarketplaceTask) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141414] border border-[#27272a] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Header: Creator & Badges */}
        <div className="flex items-center gap-2.5">
          {(task as any).creator_avatar || (task as any).creatorAvatar ? (
            <img
              src={(task as any).creator_avatar || (task as any).creatorAvatar}
              alt=""
              className="w-8 h-8 rounded-full object-cover border border-white/10"
            />
          ) : (
            <span className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center text-xs text-zinc-300">
              <UserIcon size={14} />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold text-white">
              {(task as any).creator_username ? `@${(task as any).creator_username}` : ((task as any).creator_name || "Advertiser")}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00ff88]/10 text-[#00ff88]">
                {task.taskType}
              </span>
              <ApprovalBadge approvalType={task.approvalType ?? task.approval_type} />
            </div>
          </div>
        </div>

        {/* Title & Reward */}
        <div className="border-y border-[#242424] py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-white leading-snug">{task.title}</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {Math.max(0, task.workersNeeded - task.workersCompleted)} spots available
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="text-lg font-black text-[#00ff88]">
              ${Number(task.payPerTask || 0).toFixed(2)}
            </span>
            <span className="text-[10px] text-zinc-500 block">per completion</span>
          </div>
        </div>

        {/* Full Description & Instructions */}
        <div className="space-y-1.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Task Instructions</h4>
          <div className="rounded-xl bg-[#0c0c0c] border border-[#222222] p-3 text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
            {task.description || "Follow the instructions and submit your proof screenshot."}
          </div>
        </div>

        {/* Verification & Timer Notice */}
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-zinc-400">
          <Clock3 size={14} className="text-[#00ff88] shrink-0" />
          <span>Timer: 30s review & unedited screenshot proof required upon completion.</span>
        </div>

        {/* Comments Section */}
        <div className="pt-2 border-t border-[#222222]">
          <TaskComments taskId={task.id} initialCount={Number((task as any).comments_count || 0)} />
        </div>

        {/* Primary Earn Action */}
        <div className="pt-3 border-t border-[#242424] flex gap-2">
          <Button
            onClick={() => {
              onClose();
              onStartTask(task);
            }}
            className="w-full bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-9 text-xs rounded-xl shadow-md cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span>{isMicrojob ? "Start Microjob" : "Start Task"} · Earn ${Number(task.payPerTask || 0).toFixed(2)}</span>
            <ExternalLink size={13} />
          </Button>
        </div>
      </div>
    </div>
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
  const requiredProofsCount = Math.min(5, Math.max(1, Number((task as any).proofsRequired ?? (task as any).proofs_required ?? 1)));
  const proofReqLabels: string[] = Array.isArray((task as any).proofRequirements) && (task as any).proofRequirements.length > 0
    ? (task as any).proofRequirements
    : (Array.isArray((task as any).proof_requirements) && (task as any).proof_requirements.length > 0
        ? (task as any).proof_requirements
        : []);

  interface ProofItem {
    image_url: string;
    preview: string | null;
    text: string;
  }

  const [proofItems, setProofItems] = useState<ProofItem[]>(() =>
    Array.from({ length: requiredProofsCount }, () => ({ image_url: "", preview: null, text: "" }))
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const handleProofUpload = (index: number, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setProofItems((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], image_url: dataUrl, preview: dataUrl };
        return next;
      });
    };
    reader.readAsDataURL(file);
  };

  const allProofsUploaded = proofItems.slice(0, requiredProofsCount).every((p) => Boolean(p.image_url));

  const isPreviouslyRejected = existingSubmission?.status === "rejected";
  const prevRetryCount = Number(existingSubmission?.retryCount ?? 0);
  const initialRetriesLeft = Math.max(0, 2 - prevRetryCount);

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
      if (!allProofsUploaded) throw new Error(`Please upload all ${requiredProofsCount} required proofs before submitting`);
      if (!submittedUsername.trim()) throw new Error("Please enter your username used for this task");

      const proofsPayload = proofItems.slice(0, requiredProofsCount).map((p) => ({
        type: "screenshot",
        image_url: p.image_url,
        text: p.text.trim(),
      }));

      const summaryText = proofsPayload.map((p, i) => `Proof ${i + 1}: ${p.text || "Screenshot uploaded"}`).join(" | ");

      const response = await fetch(`/api/marketplace/tasks/${task.id}/submit`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          proofs: proofsPayload,
          screenshotUrl: proofsPayload[0]?.image_url || "",
          submittedUsername: submittedUsername.trim(),
          proofText: summaryText,
          isRetry: isPreviouslyRejected,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Submission failed");
      return data;
    },
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: getGetMeQueryKey() });
      if (data.status === "approved") {
        toast({
          title: "🎉 Reward Approved!",
          description: `+$${task.payPerTask.toFixed(2)} has been credited to your balance.`,
        });
        onSubmittedSuccess();
        onClose();
      } else if (data.status === "rejected") {
        const retriesLeft = Number(data.retriesRemaining ?? 0);
        setAiRejection({
          reason: data.aiReason || "Screenshot proof was rejected.",
          canRetry: data.canRetry && retriesLeft > 0,
          retriesRemaining: retriesLeft,
        });
        toast({
          title: "Proof Rejected",
          description: data.aiReason || "Verification failed.",
          variant: "destructive",
        });
        if (retriesLeft <= 0) {
          onSubmittedSuccess();
          onClose();
        }
      } else {
        toast({
          title: "Proof Submitted!",
          description: "Your submission has been received for review.",
        });
        onSubmittedSuccess();
        onClose();
      }
    },
    onError: (err: any) => {
      toast({
        title: "Submission Error",
        description: err.message || "Could not submit proof.",
        variant: "destructive",
      });
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl bg-[#141414] border border-[#27272a] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X size={18} />
        </button>

        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#00ff88]">
            Submit Proof
          </span>
          <h2 className="text-base font-bold text-white mt-1 leading-snug">{task.title}</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Earn <strong className="text-[#00ff88]">${task.payPerTask.toFixed(2)}</strong> upon approval
          </p>
        </div>

        {aiRejection && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 space-y-1.5 text-xs text-red-200">
            <p className="font-bold text-red-300">Previous Submission Rejected</p>
            <p className="text-[11px] text-zinc-300 leading-snug">{aiRejection.reason}</p>
            {aiRejection.canRetry && (
              <p className="text-[11px] text-amber-300 font-semibold">
                You have {aiRejection.retriesRemaining} retry remaining. Upload a clean, unedited screenshot.
              </p>
            )}
          </div>
        )}

        {/* Username used */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Your Username / Handle Used
          </label>
          <input
            type="text"
            value={submittedUsername}
            onChange={(e) => setSubmittedUsername(e.target.value)}
            placeholder="@yourhandle or account name"
            className="w-full rounded-xl bg-[#0a0a0a] border border-[#27272a] p-2.5 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-[#00ff88]"
          />
        </div>

        {/* FIX 5: Dynamic Upload Boxes based on required proofs */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Upload Proofs ({requiredProofsCount} Required)
            </label>
            <span className="text-[10px] font-bold text-[#00ff88] bg-[#00ff88]/10 px-2 py-0.5 rounded-full border border-[#00ff88]/30">
              {proofItems.filter(p => Boolean(p.image_url)).length} of {requiredProofsCount} uploaded
            </span>
          </div>

          {proofItems.slice(0, requiredProofsCount).map((item, idx) => {
            const reqLabel = proofReqLabels[idx] || `Screenshot proof ${idx + 1}`;
            return (
              <div key={idx} className="rounded-2xl border border-[#27272a] bg-[#0a0a0a] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-[#00ff88]/20 text-[#00ff88] flex items-center justify-center text-[10px] font-black">
                      {idx + 1}
                    </span>
                    Upload Proof {idx + 1}: <span className="text-zinc-300 font-normal">{reqLabel}</span>
                  </span>
                  {item.image_url && (
                    <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 size={12} /> Ready
                    </span>
                  )}
                </div>

                <input
                  id={`proof-upload-input-${idx}`}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleProofUpload(idx, e.target.files?.[0])}
                />

                <div
                  onClick={() => document.getElementById(`proof-upload-input-${idx}`)?.click()}
                  className="rounded-xl border-2 border-dashed border-[#27272a] hover:border-[#00ff88]/50 p-3 text-center cursor-pointer bg-[#121212] transition-colors"
                >
                  {item.preview ? (
                    <div className="space-y-1">
                      <img
                        src={item.preview}
                        alt={`Proof ${idx + 1}`}
                        className="max-h-28 mx-auto rounded-lg object-contain border border-[#27272a]"
                      />
                      <p className="text-[10px] text-zinc-400">Click to change screenshot</p>
                    </div>
                  ) : (
                    <div className="space-y-1 py-1">
                      <Upload size={18} className="mx-auto text-zinc-500" />
                      <p className="text-xs font-semibold text-zinc-300">Click to select Proof {idx + 1} screenshot</p>
                      <p className="text-[10px] text-zinc-500">{reqLabel}</p>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => {
                    const updated = [...proofItems];
                    updated[idx] = { ...updated[idx], text: e.target.value };
                    setProofItems(updated);
                  }}
                  placeholder={`Optional notes or link for Proof ${idx + 1}...`}
                  className="w-full rounded-xl bg-[#141414] border border-[#27272a] p-2 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-[#00ff88]"
                />
              </div>
            );
          })}
        </div>

        <div className="pt-2 flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1 border-[#27272a] bg-transparent text-white hover:bg-white/5 text-xs h-9 rounded-xl"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={mutation.isPending || !allProofsUploaded || !submittedUsername.trim()}
            onClick={() => mutation.mutate()}
            className="flex-1 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] text-xs h-9 rounded-xl shadow-md cursor-pointer disabled:opacity-50"
          >
            {mutation.isPending
              ? "Submitting..."
              : !allProofsUploaded
              ? `Upload All ${requiredProofsCount} Proofs`
              : "Submit Proofs"}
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
  const [selected, setSelected] = useState<MarketplaceTask | null>(null);
  const [selectedSubmission, setSelectedSubmission] = useState<UserSubmission | null>(null);
  const [detailsTask, setDetailsTask] = useState<MarketplaceTask | null>(null);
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

    const targetUrl = task.taskUrl || (task as any).url || "https://tasknest.name.ng";
    window.open(targetUrl, "_blank", "noopener,noreferrer");

    const prev = userSubmissions.find((s) => s.taskId === task.id) || null;
    setSelected(task);
    setSelectedSubmission(prev);
  };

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
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Task Details Modal (accessed via 3-dots Option Bar -> View Details or ...more) */}
      {detailsTask && (
        <TaskDetailsModal
          task={detailsTask}
          isMicrojob={isMicrojob}
          onClose={() => setDetailsTask(null)}
          onStartTask={(t) => handleStartTask(t)}
        />
      )}

      {/* Submission Modal for proof upload */}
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

      <main className="px-3 pb-16 pt-18 sm:ml-16 sm:px-6">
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
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#00ff88]">
                  {isMicrojob ? "⚡ Quick-Fire" : "📋 Earn Online"}
                </span>
                <span className="text-[9px] uppercase font-bold px-1.5 py-0.2 rounded-full bg-white/10 text-zinc-300">
                  {isMicrojob ? "Microjobs" : "Tasks"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-0.5">
                {isMicrojob ? "Microjobs Feed" : "Tasks Feed"}
              </h1>
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-2">
              {/* Only Advertising accounts or admins can create campaigns - earnings accounts cannot post tasks or jobs! */}
              {(isAdvertiser || user?.isAdmin) ? (
                <>
                  <Link href="/my-tasks">
                    <Button variant="outline" size="sm" className="border-[#262626] bg-[#141414] text-white hover:border-[#00ff88]/50 text-xs h-8 rounded-lg gap-1.5">
                      <BriefcaseBusiness size={13} className="text-[#00ff88]" /> Campaigns
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] text-xs h-8 rounded-lg gap-1 cursor-pointer shadow-sm shadow-[#00ff88]/20"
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
            <div className="flex gap-1 bg-[#141414] p-1 rounded-xl border border-[#242424]">
              <Link href="/tasks">
                <button
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    !isMicrojob
                      ? "bg-[#00ff88] text-black shadow-sm"
                      : "text-[#888888] hover:text-white"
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
                      : "text-[#888888] hover:text-white"
                  }`}
                >
                  <Zap size={13} /> Microjobs
                </button>
              </Link>
            </div>

            {/* Sub-view: Available vs History */}
            <div className="flex gap-1 bg-[#141414] p-1 rounded-xl border border-[#242424]">
              <button
                onClick={() => setActiveTab("options")}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "options"
                    ? "bg-white/15 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                Available ({availableTasks.length})
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "history"
                    ? "bg-white/15 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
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
              <div className="flex flex-col gap-2 rounded-xl border border-[#242424] bg-[#141414] p-2 sm:flex-row">
                <div className="flex flex-1 items-center gap-2 rounded-lg bg-[#0a0a0a] px-2.5">
                  <Search size={14} className="text-[#888888]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search tasks..."
                    className="w-full bg-transparent py-2 text-xs text-white placeholder:text-zinc-600 outline-none"
                  />
                </div>
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                  className="rounded-lg border border-[#262626] bg-[#0a0a0a] px-2.5 py-2 text-xs text-white outline-none sm:w-56"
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
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((item) => (
                    <div key={item} className="h-32 animate-pulse rounded-2xl border border-[#242424] bg-[#141414]" />
                  ))}
                </div>
              ) : tasksError ? (
                <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-center">
                  <AlertCircle className="mx-auto text-red-400 mb-1.5" size={24} />
                  <p className="font-bold text-sm text-white">Could not load tasks</p>
                  <Button
                    onClick={() => {
                      refetchTasks();
                      refetchSubmissions();
                    }}
                    className="mt-3 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-8 text-xs rounded-lg"
                    size="sm"
                  >
                    Retry
                  </Button>
                </div>
              ) : availableTasks.length === 0 ? (
                <div className="rounded-2xl border border-[#242424] bg-[#141414] p-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-[#00ff88]/10 text-[#00ff88] flex items-center justify-center mx-auto">
                    <CheckCircle2 size={20} />
                  </div>
                  <h2 className="text-base font-bold text-white">
                    {userSubmissions.length > 0
                      ? "All Active Tasks Performed!"
                      : "No Tasks Available Right Now"}
                  </h2>
                  <p className="text-xs text-[#888888] max-w-sm mx-auto">
                    {userSubmissions.length > 0
                      ? "You have completed all open tasks. View your history below."
                      : "Check back shortly for new advertiser tasks."}
                  </p>
                  {userSubmissions.length > 0 && (
                    <Button
                      onClick={() => setActiveTab("history")}
                      className="mt-2 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-8 text-xs rounded-lg"
                    >
                      View Tasks History ({userSubmissions.length})
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid gap-2.5 sm:gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {availableTasks.map((task) => (
                    <article
                      key={task.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#242424] bg-[#141414] p-3 sm:p-3.5 transition hover:border-[#00ff88]/40 shadow-sm"
                    >
                      <div>
                        {/* Card Top: Creator Header & 3-dots Option Menu */}
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Link
                              href={`/profile/${task.creatorId || (task as any).creator_id || ""}`}
                              className="flex items-center gap-1.5 hover:text-[#00ff88] transition-colors group min-w-0"
                            >
                              {(task as any).creator_avatar || (task as any).creatorAvatar ? (
                                <img
                                  src={(task as any).creator_avatar || (task as any).creatorAvatar}
                                  alt=""
                                  className="w-5 h-5 rounded-full object-cover border border-white/10 shrink-0"
                                />
                              ) : (
                                <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-[9px] text-zinc-300 shrink-0">
                                  <UserIcon size={10} />
                                </span>
                              )}
                              <span className="font-semibold text-xs text-zinc-300 group-hover:text-white transition-colors truncate">
                                {(task as any).creator_username ? `@${(task as any).creator_username}` : ((task as any).creator_name || "Advertiser")}
                              </span>
                            </Link>
                            <span className="text-[10px] font-bold text-zinc-400 bg-white/5 px-1.5 py-0.5 rounded-full shrink-0 truncate max-w-[90px]">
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
                            onViewDetails={() => setDetailsTask(task)}
                            isMicrojob={isMicrojob}
                            onBlockedSuccess={() => refetchTasks()}
                            onReportedSuccess={() => refetchTasks()}
                          />
                        </div>

                        {/* Title */}
                        <h3
                          onClick={() => setDetailsTask(task)}
                          className="text-xs sm:text-sm font-bold text-white line-clamp-1 hover:text-[#00ff88] cursor-pointer transition-colors"
                          title={task.title}
                        >
                          {task.title}
                        </h3>

                        {/* Description: show only 2 lines with "...more" */}
                        <p className="mt-1 text-[11px] text-[#888888] leading-snug line-clamp-2">
                          {task.description}
                          {task.description && task.description.length > 50 && (
                            <button
                              type="button"
                              onClick={() => setDetailsTask(task)}
                              className="text-zinc-400 hover:text-[#00ff88] font-bold ml-1 inline cursor-pointer"
                            >
                              ...more
                            </button>
                          )}
                        </p>
                      </div>

                      {/* Card Bottom: ONLY PRIMARY BUTTON (Earn) outside + Spots */}
                      <div className="mt-2.5 pt-2 border-t border-[#222222] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartTask(task)}
                          className="h-7 px-3 rounded-full bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-xs transition-transform active:scale-95 cursor-pointer flex items-center gap-1 shadow-sm shadow-[#00ff88]/20"
                        >
                          <span>Earn ${Number(task.payPerTask || 0).toFixed(2)}</span>
                        </button>

                        <span className="text-[10px] text-zinc-500 font-medium shrink-0">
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
                  <div key={i} className="h-20 rounded-2xl border border-[#242424] bg-[#141414] animate-pulse" />
                ))
              ) : userSubmissions.length === 0 ? (
                <div className="rounded-2xl border border-[#242424] bg-[#141414] p-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
                    <History size={20} />
                  </div>
                  <h2 className="text-base font-bold text-white">No Tasks History Yet</h2>
                  <p className="text-xs text-[#888888] max-w-sm mx-auto">
                    When you complete a task, your proof status and rewards will be tracked here.
                  </p>
                  <Button
                    onClick={() => setActiveTab("options")}
                    className="mt-2 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] h-8 text-xs rounded-lg"
                  >
                    Browse Tasks
                  </Button>
                </div>
              ) : (
                userSubmissions.map((sub) => (
                  <article
                    key={sub.id}
                    className="rounded-2xl border border-[#242424] bg-[#141414] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#00ff88]/10 px-2 py-0.5 text-[10px] font-bold text-[#00ff88]">
                          {sub.taskType || "Task"}
                        </span>
                        <StatusBadge status={sub.status} />
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-white truncate">{sub.title}</h3>
                      <p className="text-[11px] text-zinc-400 line-clamp-1">{sub.proofText}</p>
                      {sub.status === "rejected" && (
                        <div className="mt-1.5 rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-xs text-red-200 space-y-1">
                          {sub.aiReason && (
                            <p className="font-medium text-red-300 text-[11px]">
                              Rejection note: {sub.aiReason}
                            </p>
                          )}
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-red-500/20">
                            <span className="text-[10px] text-zinc-300 font-semibold">
                              {Number(sub.retryCount ?? 0) >= 2
                                ? "No retries remaining"
                                : `${2 - Number(sub.retryCount ?? 0)} retries remaining`}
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
                                className="h-6 px-2.5 text-[11px] bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] gap-1 rounded-md"
                              >
                                <RotateCcw size={10} /> Retry Task
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                      <p className="text-[10px] text-zinc-500">
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 sm:flex-col sm:items-end">
                      <p className={`text-sm font-black ${sub.status === "approved" ? "text-[#00ff88]" : "text-white"}`}>
                        {sub.status === "approved" ? "+" : ""}${Number(sub.amount || 0).toFixed(2)}
                      </p>
                      {sub.proofUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage(sub.proofUrl)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00ff88] hover:underline cursor-pointer"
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
