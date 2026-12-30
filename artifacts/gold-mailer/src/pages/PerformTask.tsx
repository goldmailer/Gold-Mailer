import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  User,
  Users,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { DiamondIcon } from "@/components/PayGigsLogo";
import {
  formatCurrency,
  formatDiamonds,
  getAuthHeaders,
  pgFetch,
  safeExternalUrl,
} from "@/lib/paygigs-api";

type PerformKind = "marketplace" | "partner" | "freelance";

interface UnifiedItem {
  kind: PerformKind;
  itemType: "task" | "microjob" | "job";
  id: number;
  rawId: string;
  title: string;
  category: string;
  platform: string | null;
  actionType: string | null;
  description: string;
  requirementText: string | null;
  proofType: string;
  proofRequirements: string[];
  proofsRequired: number;
  taskUrl: string | null;
  rewardUsd: number;
  rewardCurrency: string;
  diamonds: number | null;
  workersNeeded: number | null;
  workersCompleted: number | null;
  timeLimitSeconds: number | null;
  deadline: string | null;
  approvalType: string;
  creatorId: number | null;
  creatorName: string;
  creatorUsername: string | null;
  creatorRating: number;
  creatorReviews: number;
  skills: string[];
  attachments: string[];
  status: string;
}

interface ExistingSubmission {
  id: number;
  status: string;
  proofText?: string;
  proofUrl?: string;
  submittedUsername?: string;
  aiReason?: string | null;
  retryCount?: number;
  createdAt?: string;
  earnedAmount?: number;
}

interface DraftState {
  agreed: boolean;
  agreedAt: number | null;
  startedAt: number | null;
  taskOpened: boolean;
  username: string;
  proofText: string;
  proofUrl: string;
  note: string;
  screenshots: string[];
}

const DEFAULT_TASK_TIMER_SECONDS = 30;
const MAX_SCREENSHOTS = 5;
const MAX_RAW_FILE_BYTES = 6 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 2.4 * 1024 * 1024;

function readDraft(key: string): DraftState {
  const empty: DraftState = {
    agreed: false,
    agreedAt: null,
    startedAt: null,
    taskOpened: false,
    username: "",
    proofText: "",
    proofUrl: "",
    note: "",
    screenshots: [],
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      agreed: Boolean(parsed.agreed),
      agreedAt: typeof parsed.agreedAt === "number" ? parsed.agreedAt : null,
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : null,
      taskOpened: Boolean(parsed.taskOpened),
      username: typeof parsed.username === "string" ? parsed.username : "",
      proofText: typeof parsed.proofText === "string" ? parsed.proofText : "",
      proofUrl: typeof parsed.proofUrl === "string" ? parsed.proofUrl : "",
      note: typeof parsed.note === "string" ? parsed.note : "",
      screenshots: Array.isArray(parsed.screenshots)
        ? parsed.screenshots.filter((s: unknown) => typeof s === "string").slice(0, MAX_SCREENSHOTS)
        : [],
    };
  } catch {
    return empty;
  }
}

function writeDraft(key: string, draft: DraftState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Storage quota exceeded — store text fields without large base64 images
    try {
      const safeShots = draft.screenshots.filter((s) => !s.startsWith("data:"));
      localStorage.setItem(key, JSON.stringify({ ...draft, screenshots: safeShots }));
    } catch {
      // Ignore
    }
  }
}

function clearDraft(key: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function extractFirstUrlFromText(...texts: Array<string | null | undefined>): string | null {
  for (const t of texts) {
    if (!t) continue;
    const match = String(t).match(/(?:https?:\/\/[^\s<>"'\)]+|www\.[^\s<>"'\)]+)/i);
    if (match) {
      const cleaned = match[0].replace(/[.,;:!?)]+$/, "");
      const safe = safeExternalUrl(cleaned);
      if (safe) return safe;
    }
  }
  return null;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function requiredSocialPlatform(item: UnifiedItem): "telegram" | "instagram" | "tiktok" | "twitter" | null {
  if (item.kind === "freelance") return null;
  const text = `${item.title} ${item.category} ${item.platform || ""}`.toLowerCase();
  if (text.includes("telegram")) return "telegram";
  if (text.includes("instagram")) return "instagram";
  if (text.includes("tiktok")) return "tiktok";
  if (text.includes("twitter") || text.includes(" x ") || item.platform?.toLowerCase() === "x") return "twitter";
  return null;
}

function getLinkedHandle(user: any, platform: "telegram" | "instagram" | "tiktok" | "twitter" | null): string {
  if (!user || !platform) return "";
  if (platform === "telegram") return String(user.telegramHandle || "");
  if (platform === "instagram") return String(user.instagramHandle || "");
  if (platform === "tiktok") return String(user.tiktokHandle || "");
  if (platform === "twitter") return String(user.twitterHandle || "");
  return "";
}

async function fileToOptimizedDataUrl(file: File): Promise<string> {
  const readAsDataUrl = (f: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.readAsDataURL(f);
    });

  const dataUrl = await readAsDataUrl(file);
  if (file.size <= 1.2 * 1024 * 1024) return dataUrl;

  return new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const maxDim = 1440;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function buildInstructionSteps(item: UnifiedItem): string[] {
  const raw = String(item.description || "").trim();
  if (!raw) {
    return [
      "Read the required proof details carefully below.",
      "Accept the agreement to unlock the task link and proof form.",
      "Tap \"Perform Task\" at the top to open the task in a new tab.",
      "Complete every action genuinely and upload clear proof before submitting.",
    ];
  }
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^(\d+[\.\)]\s*|[-*•]\s*)/, "").trim())
    .filter(Boolean);
  if (lines.length >= 2) return lines;
  return [raw];
}

function buildRequiredProofList(item: UnifiedItem): string[] {
  const reqs: string[] = [];
  if (item.requirementText) reqs.push(item.requirementText);
  if (item.proofRequirements.length > 0) {
    for (const r of item.proofRequirements) {
      if (r && !reqs.includes(r)) reqs.push(r);
    }
  }
  if (item.kind === "partner") {
    if (reqs.length === 0) {
      reqs.push("Upload at least 1 clear screenshot proving you completed the action.");
      reqs.push("Enter the exact username/handle used to perform the task.");
    }
    return reqs;
  }
  if (item.kind === "marketplace") {
    const count = Math.max(1, item.proofsRequired || 1);
    if (reqs.length === 0) {
      if (item.proofType && item.proofType !== "screenshot") {
        reqs.push(`Proof required: ${item.proofType}.`);
      }
      reqs.push(
        count > 1
          ? `Upload ${count} clear screenshots showing completed action(s).`
          : "Upload at least 1 clear screenshot or provide a verifiable proof link/description."
      );
      reqs.push("Include your username/handle if this is a social media follow, like, or comment task.");
    }
    return reqs;
  }
  return reqs;
}

export default function PerformTask({ mode = "task" }: { mode?: "task" | "job" }) {
  const [, matchEarnerTask] = useRoute("/earner/tasks/:id/perform");
  const [, matchTaskPerform] = useRoute("/tasks/:id/perform");
  const [, matchTaskLegacy] = useRoute("/tasks/:id");
  const [, matchEarnerJob] = useRoute("/earner/jobs/:id/perform");
  const [, matchJobPerform] = useRoute("/jobs/:id/perform");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const rawId =
    (mode === "job"
      ? matchEarnerJob?.id || matchJobPerform?.id
      : matchEarnerTask?.id || matchTaskPerform?.id || matchTaskLegacy?.id) ||
    matchEarnerTask?.id ||
    matchEarnerJob?.id ||
    matchTaskPerform?.id ||
    matchJobPerform?.id ||
    matchTaskLegacy?.id ||
    "";

  const draftKey = `paygigs_perform_draft_${mode}_${rawId}`;

  const [item, setItem] = useState<UnifiedItem | null>(null);
  const [existingSub, setExistingSub] = useState<ExistingSubmission | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [draft, setDraft] = useState<DraftState>(() => readDraft(draftKey));
  const [agreeChecked, setAgreeChecked] = useState<boolean>(() => readDraft(draftKey).agreed);
  const [highlightAgreement, setHighlightAgreement] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    status: "pending" | "approved" | "submitted";
    message: string;
    rewardUsd: number;
  } | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const agreementRef = useRef<HTMLDivElement | null>(null);
  const proofSectionRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isAdvertiser =
    String((user as any)?.accountType || "").toLowerCase() === "advertiser" &&
    !(user as any)?.isAdmin;

  // Reload draft if route id changes
  useEffect(() => {
    const nextDraft = readDraft(draftKey);
    setDraft(nextDraft);
    setAgreeChecked(nextDraft.agreed);
    setSubmittedResult(null);
    setSubmitError(null);
  }, [draftKey]);

  // Persist draft on every change (unless already submitted)
  useEffect(() => {
    if (submittedResult || !rawId) return;
    writeDraft(draftKey, draft);
  }, [draft, draftKey, rawId, submittedResult]);

  // Tick live timer every second while active
  useEffect(() => {
    if (!draft.agreed || submittedResult) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [draft.agreed, submittedResult]);

  // Load task or job from backend
  useEffect(() => {
    if (!rawId) {
      setLoadError("Missing task or job ID.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    const load = async () => {
      try {
        // 1. Partner task (/earner/tasks/partner-:id/perform)
        if (rawId.startsWith("partner-")) {
          const partnerId = Number(rawId.replace("partner-", ""));
          if (!partnerId) throw new Error("Invalid task ID.");

          const [listRes, myRes] = await Promise.all([
            fetch("/api/tasks", { headers: getAuthHeaders(), credentials: "include" }).catch(() => null),
            fetch("/api/tasks/my", { headers: getAuthHeaders(), credentials: "include" }).catch(() => null),
          ]);

          const list: any[] = listRes && listRes.ok ? await listRes.json().catch(() => []) : [];
          const mySubs: any[] = myRes && myRes.ok ? await myRes.json().catch(() => []) : [];
          const foundTask = Array.isArray(list) ? list.find((t) => Number(t.id) === partnerId) : null;
          const foundSub = Array.isArray(mySubs)
            ? mySubs.find((s) => Number(s.taskId) === partnerId)
            : null;

          if (!foundTask && !foundSub) {
            throw new Error("Task not found or no longer available.");
          }

          const unified: UnifiedItem = {
            kind: "partner",
            itemType: "task",
            id: partnerId,
            rawId,
            title: foundTask?.name || foundSub?.websiteName || `Task #${partnerId}`,
            category: foundTask?.taskType || "Partner Task",
            platform: foundTask?.taskType || null,
            actionType: null,
            description:
              "Open the task link using the button at the top, complete the requested action genuinely, and take a clear screenshot showing proof of completion.",
            requirementText: "Clear screenshot of completion + exact username used to perform the task.",
            proofType: "screenshot",
            proofRequirements: [],
            proofsRequired: 1,
            taskUrl: safeExternalUrl(foundTask?.url) || safeExternalUrl(foundTask?.taskUrl) || safeExternalUrl(foundSub?.websiteUrl) || extractFirstUrlFromText(foundTask?.name),
            rewardUsd: Number(foundTask?.earn ?? foundSub?.earnedAmount ?? 0),
            rewardCurrency: "USD",
            diamonds: null,
            workersNeeded: null,
            workersCompleted: null,
            timeLimitSeconds: DEFAULT_TASK_TIMER_SECONDS,
            deadline: null,
            approvalType: "manual",
            creatorId: null,
            creatorName: "PayGigs Partner",
            creatorUsername: null,
            creatorRating: 0,
            creatorReviews: 0,
            skills: [],
            attachments: [],
            status: "open",
          };

          if (!cancelled) {
            setItem(unified);
            setExistingSub(
              foundSub
                ? {
                    id: Number(foundSub.id),
                    status: String(foundSub.status || "pending"),
                    proofText: foundSub.proofText || "",
                    proofUrl: foundSub.screenshotUrl || "",
                    submittedUsername: foundSub.submittedUsername || "",
                    aiReason: foundSub.aiReason || null,
                    retryCount: Number(foundSub.retryCount ?? 0),
                    createdAt: foundSub.createdAt,
                    earnedAmount: Number(foundSub.earnedAmount ?? 0),
                  }
                : null
            );
          }
          return;
        }

        const numericId = Number(rawId);
        if (!numericId || Number.isNaN(numericId)) {
          throw new Error("Invalid task or job ID.");
        }

        // helper to load user's previous marketplace submission if logged in
        const loadUserMpSubmission = async (): Promise<ExistingSubmission | null> => {
          if (!user || isAdvertiser) return null;
          try {
            const res = await fetch("/api/marketplace/submissions/my", {
              headers: getAuthHeaders(),
              credentials: "include",
            });
            if (!res.ok) return null;
            const list = await res.json().catch(() => []);
            if (!Array.isArray(list)) return null;
            const match = list.find((s: any) => Number(s.taskId) === numericId);
            if (!match) return null;
            return {
              id: Number(match.id),
              status: String(match.status || "pending"),
              proofText: match.proofText || "",
              proofUrl: match.proofUrl || "",
              aiReason: match.aiReason || null,
              retryCount: Number(match.retryCount ?? 0),
              createdAt: match.createdAt,
              earnedAmount: Number(match.amount ?? 0),
            };
          } catch {
            return null;
          }
        };

        // 2. Job route: check microjobs first, then freelance jobs
        if (mode === "job") {
          const mjRes = await fetch(`/api/marketplace/microjobs/${numericId}`, {
            headers: getAuthHeaders(),
            credentials: "include",
          }).catch(() => null);

          if (mjRes && mjRes.ok) {
            const t = await mjRes.json();
            const sub = await loadUserMpSubmission();
            const unified = mapMarketplaceTask(t, rawId, "microjob");
            if (!cancelled) {
              setItem(unified);
              setExistingSub(sub);
            }
            return;
          }

          const jobData = await pgFetch(`/api/jobs/${numericId}`);
          const job = jobData?.job;
          if (!job) throw new Error("Job not found.");
          const unified: UnifiedItem = {
            kind: "freelance",
            itemType: "job",
            id: Number(job.id),
            rawId,
            title: job.title,
            category: job.category || "Freelance Job",
            platform: null,
            actionType: null,
            description: job.description || "",
            requirementText: null,
            proofType: "proposal",
            proofRequirements: [],
            proofsRequired: 0,
            taskUrl: null,
            rewardUsd: Number(job.budget || 0),
            rewardCurrency: job.currency || "USD",
            diamonds: null,
            workersNeeded: null,
            workersCompleted: null,
            timeLimitSeconds: null,
            deadline: job.deadline || null,
            approvalType: "client",
            creatorId: Number(job.clientId || 0) || null,
            creatorName: job.clientName || "Client",
            creatorUsername: null,
            creatorRating: Number(job.clientRating || 0),
            creatorReviews: Number(job.clientReviews || 0),
            skills: Array.isArray(job.skills) ? job.skills : [],
            attachments: Array.isArray(job.attachments) ? job.attachments : [],
            status: job.status || "open",
          };
          if (!cancelled) {
            setItem(unified);
            setExistingSub(null);
          }
          return;
        }

        // 3. Social / Marketplace task route: try /api/marketplace/tasks/:id first (richer fields), fallback /api/tasks/public/:id
        let rawTask: any = null;
        const mpRes = await fetch(`/api/marketplace/tasks/${numericId}`, {
          headers: getAuthHeaders(),
          credentials: "include",
        }).catch(() => null);
        if (mpRes && mpRes.ok) {
          rawTask = await mpRes.json().catch(() => null);
        }
        if (!rawTask) {
          const pubRes = await fetch(`/api/tasks/public/${numericId}`).catch(() => null);
          if (pubRes && pubRes.ok) {
            const pubData = await pubRes.json().catch(() => ({}));
            rawTask = pubData?.task || null;
          }
        }
        if (!rawTask) {
          throw new Error("Task not found or has been removed.");
        }

        const sub = await loadUserMpSubmission();
        const unified = mapMarketplaceTask(
          rawTask,
          rawId,
          rawTask.itemType === "microjob" || rawTask.item_type === "microjob" ? "microjob" : "task"
        );
        if (!cancelled) {
          setItem(unified);
          setExistingSub(sub);
        }
      } catch (err: any) {
        if (!cancelled) {
          setLoadError(err?.message || "Could not load this item. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [rawId, mode, user?.id, isAdvertiser]);

  // Auto-fill linked social handle into username draft if blank
  useEffect(() => {
    if (!item || !user || draft.username.trim()) return;
    const plat = requiredSocialPlatform(item);
    const linked = getLinkedHandle(user, plat);
    if (linked) {
      setDraft((prev) => (prev.username.trim() ? prev : { ...prev, username: linked }));
    }
  }, [item, user, draft.username]);

  const mapMarketplaceTask = (
    t: any,
    idStr: string,
    defaultType: "task" | "microjob"
  ): UnifiedItem => {
    const rawProofReqs = Array.isArray(t.proofRequirements)
      ? t.proofRequirements
      : Array.isArray(t.proof_requirements)
        ? t.proof_requirements
        : [];
    const normalizedProofReqs = rawProofReqs
      .map((r: any) =>
        typeof r === "string" ? r.trim() : String(r?.description || r?.label || r?.text || "").trim()
      )
      .filter(Boolean);

    const payUsd = Number(t.payPerTask ?? 0);
    const diamonds =
      typeof t.diamonds === "number" && t.diamonds > 0 ? t.diamonds : null;

    return {
      kind: "marketplace",
      itemType: defaultType,
      id: Number(t.id),
      rawId: idStr,
      title: String(t.title || "Untitled Task"),
      category: String(t.taskType || (defaultType === "microjob" ? "Microjob" : "Social Task")),
      platform: t.platform || t.socialPlatform || null,
      actionType: t.actionType || null,
      description: String(t.description || ""),
      requirementText: t.requirementText || null,
      proofType: String(t.proofType || "screenshot"),
      proofRequirements: normalizedProofReqs,
      proofsRequired: Math.max(1, Number(t.proofsRequired || 1)),
      taskUrl:
        safeExternalUrl(t.taskUrl) ||
        safeExternalUrl(t.task_url) ||
        safeExternalUrl(t.targetLink) ||
        safeExternalUrl(t.target_link) ||
        safeExternalUrl(t.url) ||
        safeExternalUrl(t.websiteUrl) ||
        safeExternalUrl(t.website_url) ||
        safeExternalUrl(t.link) ||
        extractFirstUrlFromText(t.description, t.requirementText, t.requirement_text),
      rewardUsd: payUsd > 0 ? payUsd : diamonds ? diamonds / 1000 : 0,
      rewardCurrency: "USD",
      diamonds,
      workersNeeded: Number(t.workersNeeded ?? 0),
      workersCompleted: Number(t.workersCompleted ?? 0),
      timeLimitSeconds: DEFAULT_TASK_TIMER_SECONDS,
      deadline: null,
      approvalType: String(t.approvalType || "manual"),
      creatorId: Number(t.creatorId || 0) || null,
      creatorName: String(t.creatorName || "Verified Advertiser"),
      creatorUsername: t.creatorUsername || null,
      creatorRating: Number(t.creatorRating || 0),
      creatorReviews: Number(t.creatorReviews || 0),
      skills: [],
      attachments: [],
      status: String(t.status || "approved"),
    };
  };

  const socialPlat = item ? requiredSocialPlatform(item) : null;
  const linkedHandle = getLinkedHandle(user, socialPlat);
  const needsSocialLink = Boolean(socialPlat && user && !linkedHandle);
  const slotsRemaining =
    item && item.workersNeeded !== null && item.workersCompleted !== null
      ? Math.max(0, item.workersNeeded - item.workersCompleted)
      : null;

  const isLockedByExisting =
    existingSub &&
    (existingSub.status === "approved" ||
      existingSub.status === "pending" ||
      existingSub.status === "submitted" ||
      (existingSub.status === "rejected" && Number(existingSub.retryCount ?? 0) >= 2));

  const isRetryMode =
    existingSub && existingSub.status === "rejected" && Number(existingSub.retryCount ?? 0) < 2;

  const isOutOfSlots = slotsRemaining !== null && slotsRemaining <= 0 && !isRetryMode;

  const instructions = useMemo(() => (item ? buildInstructionSteps(item) : []), [item]);
  const proofRequirements = useMemo(() => (item ? buildRequiredProofList(item) : []), [item]);

  const elapsedSeconds =
    draft.startedAt && draft.agreed ? Math.floor((nowMs - draft.startedAt) / 1000) : 0;
  const timerTotal = item?.timeLimitSeconds ?? 0;
  const remainingSeconds = timerTotal > 0 ? Math.max(0, timerTotal - elapsedSeconds) : 0;
  const isReviewTimerActive =
    draft.agreed && item?.kind !== "freelance" && timerTotal > 0 && draft.taskOpened;

  const backHref = useMemo(() => {
    if (!item) return mode === "job" ? "/jobs" : "/tasks";
    if (item.kind === "partner") return "/tasks";
    if (item.kind === "freelance") return "/jobs";
    if (item.itemType === "microjob") return "/microjobs";
    return user ? "/marketplace" : "/tasks";
  }, [item, mode, user]);

  const backLabel = useMemo(() => {
    if (!item) return mode === "job" ? "Back to Jobs" : "Back to Tasks";
    if (item.kind === "freelance") return "Back to Jobs";
    if (item.itemType === "microjob") return "Back to Microjobs";
    return "Back to Tasks";
  }, [item, mode]);

  const handleAgreeAndContinue = () => {
    if (!agreeChecked) {
      toast({
        title: "Agreement required",
        description: "Please check the box confirming you will submit genuine proof.",
        variant: "destructive",
      });
      return;
    }
    const now = Date.now();
    setDraft((prev) => ({
      ...prev,
      agreed: true,
      agreedAt: prev.agreedAt || now,
      startedAt: prev.startedAt || now,
    }));
    setTimeout(() => {
      proofSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  const handleCopyLink = async () => {
    if (!item?.taskUrl) return;
    try {
      await navigator.clipboard.writeText(item.taskUrl);
      setCopiedLink(true);
      toast({ title: "Task link copied" });
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast({ title: "Copy failed", description: "Select and copy the link manually." });
    }
  };

  const handleOpenPerformLink = () => {
    if (!item) return;
    if (!draft.agreed) {
      setHighlightAgreement(true);
      agreementRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast({
        title: "Agree to instructions first",
        description: "Check the agreement box and tap \"Agree & Continue\" to unlock this task.",
      });
      setTimeout(() => setHighlightAgreement(false), 2200);
      return;
    }
    if (!item.taskUrl) {
      toast({
        title: "No external link attached",
        description: "Follow the instructions on this page and submit your proof below.",
      });
      return;
    }
    window.open(item.taskUrl, "_blank", "noopener,noreferrer");
    setDraft((prev) => ({
      ...prev,
      taskOpened: true,
      startedAt: prev.startedAt || Date.now(),
    }));
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const remainingSlots = MAX_SCREENSHOTS - draft.screenshots.length;
    if (remainingSlots <= 0) {
      toast({
        title: `Maximum ${MAX_SCREENSHOTS} screenshots`,
        description: "Remove an image before adding another.",
        variant: "destructive",
      });
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setUploadingImage(true);
    setSubmitError(null);

    try {
      const uploaded: string[] = [];
      for (const file of toProcess) {
        if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
          toast({
            title: "Unsupported file type",
            description: `${file.name} is not a PNG, JPG, WebP, or GIF image.`,
            variant: "destructive",
          });
          continue;
        }
        if (file.size > MAX_RAW_FILE_BYTES) {
          toast({
            title: "File too large",
            description: `${file.name} exceeds 6MB. Please choose a smaller screenshot.`,
            variant: "destructive",
          });
          continue;
        }

        const dataUrl = await fileToOptimizedDataUrl(file);
        const approxBytes = Math.floor((dataUrl.length * 3) / 4);

        if (user && approxBytes <= MAX_UPLOAD_BYTES) {
          try {
            const res = await fetch("/api/uploads/image", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...getAuthHeaders(),
              },
              credentials: "include",
              body: JSON.stringify({ dataUrl }),
            });
            if (res.ok) {
              const data = await res.json().catch(() => ({}));
              if (data?.url) {
                uploaded.push(String(data.url));
                continue;
              }
            }
          } catch {
            // Fall back to dataUrl below
          }
        }
        uploaded.push(dataUrl);
      }

      if (uploaded.length > 0) {
        setDraft((prev) => ({
          ...prev,
          screenshots: [...prev.screenshots, ...uploaded].slice(0, MAX_SCREENSHOTS),
        }));
      }
    } catch (err: any) {
      toast({
        title: "Upload failed",
        description: err?.message || "Could not attach screenshot.",
        variant: "destructive",
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemoveScreenshot = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      screenshots: prev.screenshots.filter((_, i) => i !== index),
    }));
  };

  const handleSubmitProof = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!item || item.kind === "freelance") return;
    setSubmitError(null);

    if (!user) {
      const nextUrl = encodeURIComponent(window.location.pathname);
      setLocation(`/login?next=${nextUrl}`);
      return;
    }

    if (isAdvertiser) {
      setSubmitError("Advertiser accounts cannot submit task proofs. Switch to an Earner account to earn.");
      return;
    }

    if (!draft.agreed) {
      setHighlightAgreement(true);
      agreementRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setSubmitError("Please check the agreement box and tap \"Agree & Continue\" first.");
      setTimeout(() => setHighlightAgreement(false), 2200);
      return;
    }

    if (needsSocialLink) {
      setSubmitError(`Please link your ${socialPlat} handle in your Profile before submitting.`);
      return;
    }

    const cleanUsername = draft.username.trim();
    const cleanProofUrl = draft.proofUrl.trim();
    const cleanProofText = [draft.proofText.trim(), draft.note.trim() ? `Note: ${draft.note.trim()}` : ""]
      .filter(Boolean)
      .join("\n\n");

    const primaryScreenshot = draft.screenshots[0] || cleanProofUrl;

    if (item.kind === "partner") {
      if (!primaryScreenshot) {
        setSubmitError("Please upload a screenshot (or paste a screenshot link) showing completion.");
        return;
      }
      if (!cleanUsername) {
        setSubmitError("Please enter the username/handle you used to perform this task.");
        return;
      }
    } else {
      if (draft.screenshots.length === 0 && !cleanProofUrl && cleanProofText.length < 5) {
        setSubmitError("Please upload at least one screenshot, paste a proof link, or describe your proof.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (item.kind === "partner") {
        const res = await fetch("/api/tasks/submit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          credentials: "include",
          body: JSON.stringify({
            taskId: item.id,
            websiteName: item.title,
            websiteUrl: item.taskUrl || "",
            screenshotUrl: primaryScreenshot,
            submittedUsername: cleanUsername,
            proofText: cleanProofText || `Completed as ${cleanUsername}`,
            taskType: item.category,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || data?.message || "Failed to submit proof.");
        }
        clearDraft(draftKey);
        queryClient.invalidateQueries({ queryKey: ["tasks-my"] });
        queryClient.invalidateQueries({ queryKey: ["tasks-list"] });
        const approved = data?.status === "approved";
        setSubmittedResult({
          status: approved ? "approved" : "pending",
          message:
            data?.message ||
            (approved
              ? "Your proof was verified and your reward has been credited."
              : "Your proof has been submitted and is now Pending Review."),
          rewardUsd: item.rewardUsd,
        });
      } else {
        const proofs = draft.screenshots.map((url, idx) => ({
          type: "screenshot",
          image_url: url,
          text: idx === 0 ? cleanProofText : "",
        }));
        const res = await fetch(`/api/marketplace/tasks/${item.id}/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          credentials: "include",
          body: JSON.stringify({
            proofs,
            screenshotUrl: primaryScreenshot || undefined,
            proofUrl: cleanProofUrl || undefined,
            submittedUsername: cleanUsername || undefined,
            proofText: cleanProofText || (cleanUsername ? `Completed as ${cleanUsername}` : ""),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || data?.message || "Failed to submit proof.");
        }
        clearDraft(draftKey);
        queryClient.invalidateQueries({ queryKey: ["marketplace-tasks"] });
        queryClient.invalidateQueries({ queryKey: ["marketplace-my-submissions"] });
        queryClient.invalidateQueries({ queryKey: ["me"] });
        const isApproved = Boolean(data?.autoApproved || data?.status === "approved");
        setSubmittedResult({
          status: isApproved ? "approved" : "pending",
          message:
            data?.message ||
            (isApproved
              ? "Your proof was approved and your reward has been added to your wallet."
              : "Your proof has been received and is now Pending Review."),
          rewardUsd: item.rewardUsd,
        });
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setSubmitError(err?.message || "Could not submit proof. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // Loading State
  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <div className="sticky top-0 z-40 h-14 border-b border-border bg-background/95 backdrop-blur px-4 flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-muted animate-pulse" />
          <div className="h-4 flex-1 max-w-xs rounded bg-muted animate-pulse" />
          <div className="h-8 w-28 rounded-lg bg-muted animate-pulse" />
        </div>
        <main className="mx-auto max-w-3xl px-4 py-6 space-y-4">
          <div className="h-28 rounded-2xl bg-card border border-border animate-pulse" />
          <div className="h-40 rounded-2xl bg-card border border-border animate-pulse" />
          <div className="h-32 rounded-2xl bg-card border border-border animate-pulse" />
        </main>
      </div>
    );
  }

  // Error / Not Found State
  if (loadError || !item) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-40 h-14 border-b border-border bg-background/95 backdrop-blur px-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLocation(backHref)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted"
            aria-label={backLabel}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-bold truncate">Task Unavailable</span>
        </header>
        <main className="mx-auto max-w-xl px-4 py-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <XCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-extrabold">{loadError || "Item not found"}</h1>
          <p className="text-sm text-muted-foreground">
            This task or job may have filled all available spots or been removed by the advertiser.
          </p>
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90"
          >
            <ArrowLeft className="h-4 w-4" /> {backLabel}
          </Link>
        </main>
      </div>
    );
  }

  // Success State on Full Page
  if (submittedResult) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-40 h-14 border-b border-border bg-background/95 backdrop-blur px-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLocation(backHref)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted"
            aria-label={backLabel}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-bold truncate flex-1">{item.title}</span>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-10">
          <div className="pg-card p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/25 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-primary">
                {submittedResult.status === "approved" ? "Approved & Credited" : "Pending Review"}
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
                Proof Submitted Successfully
              </h1>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                {submittedResult.message}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 flex flex-wrap items-center justify-center gap-6 text-sm">
              <div>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">Status</div>
                <div className="font-extrabold text-foreground">
                  {submittedResult.status === "approved" ? "Approved" : "Pending Review"}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase text-muted-foreground">Reward</div>
                <div className="font-extrabold text-primary tabular-nums">
                  {formatCurrency(submittedResult.rewardUsd, item.rewardCurrency)}
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <Link
                href={backHref}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground hover:opacity-90"
              >
                <ArrowLeft className="h-4 w-4" /> {backLabel}
              </Link>
              <Link
                href="/submissions"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 py-3 text-sm font-bold text-foreground hover:bg-muted"
              >
                View My Submissions
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const showStickySubmitBar =
    item.kind !== "freelance" && !isLockedByExisting && !isOutOfSlots && draft.agreed;

  const rewardLabel =
    item.diamonds && item.diamonds > 0
      ? `${formatDiamonds(item.diamonds)} (${formatCurrency(item.rewardUsd, "USD")})`
      : formatCurrency(item.rewardUsd, item.rewardCurrency);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* 1. STICKY TOP BAR: Back button, Title, Pinned Perform Task button */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="mx-auto max-w-3xl px-3 sm:px-5 h-14 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLocation(backHref)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted transition-colors"
            aria-label={backLabel}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-base font-extrabold text-foreground truncate leading-tight">
              {item.title}
            </h1>
            <p className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground truncate">
              {item.category}
              {item.platform ? ` · ${item.platform}` : ""}
            </p>
          </div>
          {item.taskUrl && !isLockedByExisting && !isOutOfSlots && (
            <button
              type="button"
              onClick={handleOpenPerformLink}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-4 h-9 text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap ${
                draft.agreed
                  ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25 hover:opacity-90"
                  : "border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
              }`}
            >
              {!draft.agreed && <Lock className="h-3.5 w-3.5" />}
              <span>{mode === "job" ? "Open Job" : "Perform Task"}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      <main
        className={`mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 pt-5 space-y-4 ${
          showStickySubmitBar ? "pb-28" : "pb-12"
        }`}
      >
        {/* Existing submission / Retry / Out of slots notice */}
        {existingSub && (
          <div
            className={`rounded-2xl border p-4 text-xs sm:text-sm space-y-1.5 ${
              existingSub.status === "approved"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : existingSub.status === "rejected"
                  ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                  : "border-primary/30 bg-primary/10 text-foreground"
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="inline-flex items-center gap-1.5">
                {existingSub.status === "approved" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : existingSub.status === "rejected" ? (
                  <RotateCcw className="h-4 w-4" />
                ) : (
                  <Clock className="h-4 w-4" />
                )}
                {existingSub.status === "approved"
                  ? "Already Completed & Paid"
                  : existingSub.status === "rejected"
                    ? Number(existingSub.retryCount ?? 0) >= 2
                      ? "Rejected — No Retries Remaining"
                      : `Rejected — ${2 - Number(existingSub.retryCount ?? 0)} Retries Left`
                    : "Submission Pending Review"}
              </span>
              {existingSub.createdAt && (
                <span className="text-[11px] font-medium opacity-80">
                  {new Date(existingSub.createdAt).toLocaleDateString()}
                </span>
              )}
            </div>
            {existingSub.aiReason && (
              <p className="text-xs opacity-90">Reason: {existingSub.aiReason}</p>
            )}
            {isRetryMode && (
              <p className="text-xs opacity-90">
                Review the instructions carefully and submit fresh genuine proof below.
              </p>
            )}
          </div>
        )}

        {isOutOfSlots && !existingSub && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>All available slots for this task have been filled.</span>
          </div>
        )}

        {/* 2. KEY STATS: Reward, Category, Time Limit, Slots Remaining, Advertiser */}
        <section className="pg-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="text-primary">{item.category}</span>
                {item.platform && (
                  <span className="text-muted-foreground">· {item.platform}</span>
                )}
                {item.actionType && (
                  <span className="text-muted-foreground">· {item.actionType}</span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-foreground leading-snug">
                {item.title}
              </h2>
            </div>
            <div className="shrink-0 sm:text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {item.kind === "freelance" ? "Budget" : "Reward"}
              </div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 text-xl font-extrabold text-primary tabular-nums">
                {item.diamonds && item.diamonds > 0 && <DiamondIcon className="h-4 w-4 shrink-0" />}
                <span>{item.diamonds && item.diamonds > 0 ? formatDiamonds(item.diamonds) : formatCurrency(item.rewardUsd, item.rewardCurrency)}</span>
              </div>
              {item.diamonds && item.diamonds > 0 && (
                <div className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {formatCurrency(item.rewardUsd, "USD")}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-border text-xs">
            <div className="rounded-xl bg-muted/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-muted-foreground">Advertiser</div>
              <div className="mt-0.5 font-bold text-foreground truncate">{item.creatorName}</div>
              {item.creatorReviews > 0 && (
                <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                  {item.creatorRating.toFixed(1)} ({item.creatorReviews})
                </div>
              )}
            </div>

            <div className="rounded-xl bg-muted/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-muted-foreground">
                {item.kind === "freelance" ? "Deadline" : "Time Limit"}
              </div>
              <div className="mt-0.5 font-bold text-foreground inline-flex items-center gap-1">
                {item.kind === "freelance" ? (
                  <>
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{item.deadline || "Flexible"}</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{item.timeLimitSeconds ? `${item.timeLimitSeconds}s min` : "No limit"}</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-muted-foreground">
                {slotsRemaining !== null ? "Slots Left" : "Status"}
              </div>
              <div className="mt-0.5 font-bold text-foreground inline-flex items-center gap-1 tabular-nums">
                {slotsRemaining !== null ? (
                  <>
                    <Users className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>
                      {slotsRemaining} / {item.workersNeeded}
                    </span>
                  </>
                ) : (
                  <span className="capitalize">{item.status}</span>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-muted-foreground">Review</div>
              <div className="mt-0.5 font-bold text-foreground capitalize">
                {item.approvalType === "auto"
                  ? "Fast AI Check"
                  : item.approvalType === "client"
                    ? "Client Review"
                    : "Manual Review"}
              </div>
            </div>
          </div>

          {draft.agreed && (draft.taskOpened || draft.agreedAt) && item.kind !== "freelance" && (
            <div className="rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span>
                  {isReviewTimerActive && remainingSeconds > 0
                    ? `Recommended stay timer: ${formatTimer(remainingSeconds)} remaining`
                    : `Session active · Elapsed ${formatTimer(elapsedSeconds)}`}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-primary">
                Draft auto-saved
              </span>
            </div>
          )}
        </section>

        {/* 2b. TASK LINK BOX (Always clearly visible) */}
        {item.kind !== "freelance" && (
          <section className="pg-card p-4 sm:p-5 space-y-3 border-primary/35 bg-primary/5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-foreground inline-flex items-center gap-1.5">
                <Link2 className="h-4 w-4 text-primary" />
                Task Link
              </h3>
              {item.taskUrl && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-bold text-foreground hover:bg-muted"
                >
                  {copiedLink ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copiedLink ? "Copied" : "Copy Link"}
                </button>
              )}
            </div>
            {item.taskUrl ? (
              <div className="space-y-2.5">
                <div className="rounded-xl border border-border bg-background/90 px-3 py-2 text-xs text-primary font-mono break-all select-all">
                  {item.taskUrl}
                </div>
                <button
                  type="button"
                  onClick={handleOpenPerformLink}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-extrabold text-primary-foreground shadow-sm shadow-primary/25 hover:opacity-90"
                >
                  {!draft.agreed && <Lock className="h-3.5 w-3.5" />}
                  <span>{draft.agreed ? (draft.taskOpened ? "Re-open Task Link" : "Open Task Link & Perform") : "Perform Task (Agree Below to Unlock)"}</span>
                  <ExternalLink className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No external website link was attached to this task. Follow the instructions below carefully and submit your proof on this page.
              </p>
            )}
          </section>
        )}

        {/* 3. FULL TASK INSTRUCTIONS */}
        <section className="pg-card p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-foreground">Full Instructions</h3>
          <ol className="space-y-2.5">
            {instructions.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/90 leading-relaxed">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-extrabold text-primary">
                  {i + 1}
                </span>
                <span className="whitespace-pre-line">{step}</span>
              </li>
            ))}
          </ol>

          {item.skills.length > 0 && (
            <div className="pt-3 border-t border-border">
              <div className="text-xs font-bold text-foreground mb-1">Skills Required</div>
              <p className="text-xs text-muted-foreground">{item.skills.join(" · ")}</p>
            </div>
          )}

          {item.attachments.length > 0 && (
            <div className="pt-3 border-t border-border space-y-1.5">
              <div className="text-xs font-bold text-foreground">Attachments</div>
              <div className="flex flex-wrap gap-3">
                {item.attachments.map((url, idx) => {
                  const safe = safeExternalUrl(url);
                  if (!safe) return null;
                  return (
                    <a
                      key={idx}
                      href={safe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      Attachment {idx + 1} <ExternalLink className="h-3 w-3" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 4. REQUIRED PROOF DESCRIPTION */}
        {item.kind !== "freelance" && (
          <section className="pg-card p-4 sm:p-5 space-y-3 border-primary/25">
            <h3 className="text-sm font-extrabold text-foreground">Required Proof</h3>
            <ul className="space-y-2">
              {proofRequirements.map((reqText, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-foreground/90">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                  <span>{reqText}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 5. AGREEMENT CHECKBOX & "AGREE & CONTINUE" */}
        {!isLockedByExisting && !isOutOfSlots && (
          <section
            ref={agreementRef}
            className={`pg-card p-4 sm:p-5 space-y-3.5 transition-all ${
              highlightAgreement
                ? "ring-2 ring-primary border-primary shadow-md shadow-primary/15"
                : draft.agreed
                  ? "border-emerald-500/35 bg-emerald-500/5"
                  : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-foreground">
                {draft.agreed ? "Agreement Accepted" : "Before You Start"}
              </h3>
              {draft.agreed && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> Unlocked
                </span>
              )}
            </div>

            {!draft.agreed ? (
              <>
                <label className="flex items-start gap-3 cursor-pointer select-none rounded-xl border border-border bg-muted/30 p-3.5 hover:bg-muted/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={agreeChecked}
                    onChange={(e) => setAgreeChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-foreground leading-snug">
                    I agree to follow the instructions and submit genuine proof
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleAgreeAndContinue}
                  disabled={!agreeChecked}
                  className="w-full h-11 rounded-xl bg-primary px-5 text-sm font-extrabold text-primary-foreground hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
                >
                  Agree &amp; Continue
                </button>
              </>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-muted-foreground">
                  You agreed to follow all instructions and submit genuine proof.
                </p>
                {item.taskUrl && (
                  <button
                    type="button"
                    onClick={handleOpenPerformLink}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs sm:text-sm font-extrabold text-primary-foreground hover:opacity-90 shrink-0"
                  >
                    <span>{draft.taskOpened ? "Re-open Task Link" : "Perform Task"}</span>
                    <ExternalLink className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* 6. SUBMIT PROOF SECTION (Locked until Agree & Continue) */}
        {item.kind === "freelance" ? (
          <section ref={proofSectionRef} className="pg-card p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-foreground">Apply for This Job</h3>
            {!draft.agreed ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center space-y-2">
                <Lock className="h-5 w-5 mx-auto text-muted-foreground" />
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Accept the agreement above to unlock the job application option.
                </p>
              </div>
            ) : user?.id === item.creatorId ? (
              <p className="text-sm text-muted-foreground">You posted this freelance job.</p>
            ) : !user ? (
              <Link
                href={`/login?next=${encodeURIComponent(window.location.pathname)}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-extrabold text-primary-foreground hover:opacity-90"
              >
                Sign In to Apply
              </Link>
            ) : (user as any).hasFreelancerProfile ? (
              <button
                type="button"
                onClick={() => setLocation(`/messages?user=${item.creatorId}`)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-extrabold text-primary-foreground hover:opacity-90"
              >
                <MessageSquare className="h-4 w-4" /> Message Client to Apply
              </button>
            ) : (
              <Link
                href="/freelancer/setup"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-extrabold text-primary-foreground hover:opacity-90"
              >
                Complete Freelancer Profile to Apply
              </Link>
            )}
          </section>
        ) : !isLockedByExisting && !isOutOfSlots ? (
          <section ref={proofSectionRef} className="pg-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-foreground">Submit Proof</h3>
              {!draft.agreed && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground">
                  <Lock className="h-3.5 w-3.5" /> Locked
                </span>
              )}
            </div>

            {!draft.agreed ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center space-y-2">
                <Lock className="h-6 w-6 mx-auto text-muted-foreground" />
                <p className="text-sm font-bold text-foreground">Proof submission is locked</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Check the agreement box and tap <strong>Agree &amp; Continue</strong> above to unlock the task link and submit your proof on this page.
                </p>
              </div>
            ) : (
              <form id="perform-proof-form" onSubmit={handleSubmitProof} className="space-y-4">
                {item.taskUrl && (
                  <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-foreground">Task link ready</div>
                      <div className="text-[11px] text-primary truncate">{item.taskUrl}</div>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenPerformLink}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
                    >
                      Open ↗
                    </button>
                  </div>
                )}

                {/* Fake Proof Warning */}
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Do not submit fake or edited proof.</strong> Submissions are reviewed and fake proofs are rejected automatically — repeated violations lead to account suspension.
                  </span>
                </div>

                {needsSocialLink && (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-destructive">
                    <span>
                      Please link your <strong>{socialPlat}</strong> username in your Profile before submitting.
                    </span>
                    <Link href="/profile" className="font-bold underline shrink-0">
                      Open Profile
                    </Link>
                  </div>
                )}

                {isAdvertiser && (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    Advertising accounts cannot earn from tasks. Switch to an Earner account to submit proof.
                  </div>
                )}

                {submitError && (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive font-medium">
                    {submitError}
                  </div>
                )}

                {/* Screenshots Upload */}
                <div className="space-y-2">
                  <label className="flex items-center justify-between text-xs font-bold text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <ImageIcon className="h-3.5 w-3.5 text-primary" />
                      Upload Screenshot(s)
                      {item.kind === "partner" && <span className="text-destructive">*</span>}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {draft.screenshots.length}/{MAX_SCREENSHOTS}
                    </span>
                  </label>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingImage || draft.screenshots.length >= MAX_SCREENSHOTS}
                    className="w-full rounded-xl border-2 border-dashed border-border bg-muted/25 hover:bg-muted/45 hover:border-primary/50 transition-colors p-5 flex flex-col items-center justify-center gap-1.5 text-center disabled:opacity-50"
                  >
                    <Upload className="h-5 w-5 text-primary" />
                    <span className="text-xs sm:text-sm font-bold text-foreground">
                      {uploadingImage
                        ? "Uploading screenshot..."
                        : draft.screenshots.length >= MAX_SCREENSHOTS
                          ? "Maximum screenshots reached"
                          : "Tap to upload screenshot(s)"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      PNG, JPG, WebP, or GIF (max 6MB each)
                    </span>
                  </button>

                  {draft.screenshots.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                      {draft.screenshots.map((src, idx) => (
                        <div
                          key={`${idx}-${src.slice(0, 24)}`}
                          className="relative group rounded-xl overflow-hidden border border-border bg-muted aspect-video"
                        >
                          <img
                            src={src}
                            alt={`Proof screenshot ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveScreenshot(idx)}
                            aria-label={`Remove screenshot ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 h-7 w-7 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-destructive transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Proof Link */}
                <div className="space-y-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Link2 className="h-3.5 w-3.5 text-primary" />
                    Proof Link (optional)
                  </label>
                  <input
                    type="url"
                    value={draft.proofUrl}
                    onChange={(e) => setDraft((prev) => ({ ...prev, proofUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full h-11 rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary"
                  />
                </div>

                {/* Username / Handle */}
                <div className="space-y-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <User className="h-3.5 w-3.5 text-primary" />
                    Username / Handle {item.kind === "partner" ? <span className="text-destructive">*</span> : "(if required)"}
                  </label>
                  <input
                    type="text"
                    value={draft.username}
                    onChange={(e) => setDraft((prev) => ({ ...prev, username: e.target.value }))}
                    placeholder="@yourusername"
                    className="w-full h-11 rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary"
                  />
                </div>

                {/* Text Proof */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">
                    Text Proof / Confirmation Details
                  </label>
                  <textarea
                    rows={3}
                    value={draft.proofText}
                    onChange={(e) => setDraft((prev) => ({ ...prev, proofText: e.target.value }))}
                    placeholder="Paste any confirmation message, comment text, email, or summary of what you completed..."
                    className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none focus:border-primary resize-y"
                  />
                </div>

                {/* Additional Note */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">
                    Note to Reviewer (optional)
                  </label>
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
                    placeholder="Any helpful context for the advertiser..."
                    className="w-full h-11 rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary"
                  />
                </div>

                {/* Desktop / Inline Submit Button */}
                <button
                  type="submit"
                  disabled={submitting || uploadingImage || isAdvertiser || needsSocialLink}
                  className="hidden sm:inline-flex w-full h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-extrabold text-primary-foreground shadow-sm shadow-primary/25 hover:opacity-90 disabled:opacity-50"
                >
                  {submitting
                    ? "Submitting Proof..."
                    : user
                      ? `Submit Proof · Earn ${rewardLabel}`
                      : "Sign In to Submit Proof"}
                </button>
              </form>
            )}
          </section>
        ) : null}
      </main>

      {/* 7. STICKY BOTTOM SUBMIT BAR ON MOBILE (when proof section is unlocked) */}
      {showStickySubmitBar && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="submit"
            form="perform-proof-form"
            disabled={submitting || uploadingImage || isAdvertiser || needsSocialLink}
            className="w-full h-11 rounded-xl bg-primary px-4 text-sm font-extrabold text-primary-foreground shadow-sm shadow-primary/25 hover:opacity-90 disabled:opacity-50"
          >
            {submitting
              ? "Submitting Proof..."
              : user
                ? "Submit Proof"
                : "Sign In to Submit Proof"}
          </button>
        </div>
      )}
    </div>
  );
}
