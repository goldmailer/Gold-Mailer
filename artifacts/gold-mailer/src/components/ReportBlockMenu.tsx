import { useState, useRef, useEffect } from "react";
import {
  MoreVertical,
  ShieldAlert,
  UserX,
  Flag,
  Check,
  AlertTriangle,
  EyeOff,
  Share2,
  Bookmark,
  BookmarkCheck,
  Copy,
  Info,
  UserPlus,
  UserCheck,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";

interface ReportBlockMenuProps {
  targetUserId?: number | null;
  targetUsername?: string | null;
  targetPostId?: number | null;
  targetPostTitle?: string | null;
  onBlockedSuccess?: () => void;
  onReportedSuccess?: () => void;
  className?: string;
  buttonClassName?: string;
  // Options for full 3-dots Option Bar
  taskUrl?: string | null;
  onViewDetails?: () => void;
  isMicrojob?: boolean;
}

const REPORT_REASONS = [
  "Spam / Fake tasks",
  "Scam / Fraud",
  "Abusive / Harassment",
  "Inappropriate content",
  "Fake proof / Cheating",
  "Other",
];

export function ReportBlockMenu({
  targetUserId,
  targetUsername,
  targetPostId,
  targetPostTitle,
  onBlockedSuccess,
  onReportedSuccess,
  className = "",
  buttonClassName = "",
  taskUrl,
  onViewDetails,
  isMicrojob = false,
}: ReportBlockMenuProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportType, setReportType] = useState<"user" | "post">("user");
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [detailsText, setDetailsText] = useState("");
  const [hidePosts, setHidePosts] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  // Saved / Bookmark state in localStorage
  const [isSaved, setIsSaved] = useState(() => {
    if (typeof window === "undefined" || !targetPostId) return false;
    try {
      const saved = JSON.parse(localStorage.getItem("tasknest_saved_tasks") || "[]");
      return Array.isArray(saved) && saved.includes(targetPostId);
    } catch {
      return false;
    }
  });

  const menuRef = useRef<HTMLDivElement | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const getHeaders = () => {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("adminToken") ||
      localStorage.getItem("authToken") ||
      "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  // Check initial follow status when menu opens
  useEffect(() => {
    if (!isOpen || !targetUserId || !user || user.id === targetUserId) return;
    fetch(`/api/user/profile/${targetUserId}`, {
      credentials: "include",
      headers: getHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.isFollowing === "boolean") {
          setIsFollowing(data.isFollowing);
        }
      })
      .catch(() => {});
  }, [isOpen, targetUserId, user]);

  const handleToggleSave = () => {
    if (!targetPostId) return;
    try {
      const saved = JSON.parse(localStorage.getItem("tasknest_saved_tasks") || "[]");
      let updated: number[];
      if (isSaved) {
        updated = saved.filter((id: number) => id !== targetPostId);
        setIsSaved(false);
        toast({ title: "Removed from Saved", description: "Task removed from your bookmarks." });
      } else {
        updated = [...saved, targetPostId];
        setIsSaved(true);
        toast({ title: "Task Saved", description: "Task saved to your bookmarks." });
      }
      localStorage.setItem("tasknest_saved_tasks", JSON.stringify(updated));
    } catch {
      setIsSaved(!isSaved);
    }
    setIsOpen(false);
  };

  const handleToggleFollow = async () => {
    if (!targetUserId || !user || followLoading) return;
    setFollowLoading(true);
    try {
      const nextFollowing = !isFollowing;
      const endpoint = nextFollowing ? "/api/user/follow" : "/api/user/unfollow";
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: getHeaders(),
        body: JSON.stringify({ targetUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update follow status");
      setIsFollowing(nextFollowing);
      toast({
        title: nextFollowing ? `Following @${targetUsername || "User"}` : `Unfollowed @${targetUsername || "User"}`,
        description: nextFollowing
          ? `You are now following @${targetUsername || "User"}.`
          : `You unfollowed @${targetUsername || "User"}.`,
      });
    } catch (err: any) {
      toast({
        title: "Follow Error",
        description: err.message || "Could not update follow status.",
        variant: "destructive",
      });
    } finally {
      setFollowLoading(false);
      setIsOpen(false);
    }
  };

  const handleShare = async () => {
    const postUrl = `${window.location.origin}${isMicrojob ? "/microjobs" : "/tasks"}?task=${targetPostId}`;
    const shareData = {
      title: targetPostTitle || "PayGigs Task",
      text: `Earn on PayGigs: "${targetPostTitle || "Complete task"}"`,
      url: postUrl,
    };
    setIsOpen(false);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        toast({ title: "Shared successfully!" });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(`${shareData.text} - ${postUrl}`);
      toast({ title: "Link Copied", description: "Task share link copied to clipboard!" });
    } catch {
      toast({ title: "Share link ready", description: postUrl });
    }
  };

  const handleCopyLink = async () => {
    setIsOpen(false);
    const postUrl = `${window.location.origin}${isMicrojob ? "/microjobs" : "/tasks"}?task=${targetPostId}`;
    try {
      await navigator.clipboard.writeText(postUrl);
      toast({ title: "Link Copied", description: "Direct task link copied to clipboard!" });
    } catch {
      toast({ title: "Link ready", description: postUrl });
    }
  };

  const handleBlockUser = async () => {
    if (!targetUserId) return;
    setLoading(true);
    try {
      const res = await fetch("/api/user/block", {
        method: "POST",
        credentials: "include",
        headers: getHeaders(),
        body: JSON.stringify({ targetUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to block user");

      toast({
        title: "User Blocked",
        description: `@${targetUsername || "User"} has been blocked. You will no longer see each other's posts or profile.`,
      });
      setShowBlockConfirm(false);
      setIsOpen(false);
      onBlockedSuccess?.();
    } catch (err: any) {
      toast({
        title: "Block Error",
        description: err.message || "Could not block user.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleReport = async () => {
    if (!targetUserId && !targetPostId) return;
    setLoading(true);
    try {
      const reasonToSubmit = selectedReason === "Other" && detailsText.trim()
        ? `Other: ${detailsText.trim()}`
        : selectedReason;

      const res = await fetch("/api/user/report", {
        method: "POST",
        credentials: "include",
        headers: getHeaders(),
        body: JSON.stringify({
          reportedUserId: targetUserId,
          reportedPostId: reportType === "post" ? targetPostId : undefined,
          reason: reasonToSubmit,
          details: detailsText.trim() || undefined,
          hidePosts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit report");

      toast({
        title: "Report Submitted",
        description: "Thank you for keeping PayGigs safe. Our moderation team has received your report.",
      });
      setShowReportModal(false);
      setIsOpen(false);
      setDetailsText("");
      setHidePosts(false);
      onReportedSuccess?.();
    } catch (err: any) {
      toast({
        title: "Report Notice",
        description: err.message || "Failed to submit report.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const isOwnPost = Boolean(user && targetUserId && user.id === targetUserId);

  return (
    <div className={`relative inline-block text-left ${className}`} ref={menuRef}>
      {/* 3 dots trigger button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className={`p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors focus:outline-none cursor-pointer ${buttonClassName}`}
        aria-label="More options"
        title="More options"
      >
        <MoreVertical size={16} />
      </button>

      {/* Dropdown Menu (Option Bar) */}
      {isOpen && (
        <div
          className="absolute right-0 mt-1.5 w-44 rounded-xl bg-[#18181b] border border-[#27272a] shadow-2xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 1. View Details */}
          {onViewDetails && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onViewDetails();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-foreground hover:text-foreground hover:bg-white/5 transition-colors font-medium text-left cursor-pointer"
            >
              <Info size={13} className="text-primary" />
              View Details
            </button>
          )}

          {/* 2. Follow / Unfollow (if not own post) */}
          {targetUserId && !isOwnPost && user && (
            <button
              type="button"
              disabled={followLoading}
              onClick={handleToggleFollow}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-foreground hover:text-foreground hover:bg-white/5 transition-colors font-medium text-left cursor-pointer"
            >
              {isFollowing ? (
                <>
                  <UserCheck size={13} className="text-primary" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus size={13} className="text-muted-foreground" />
                  <span>Follow @{targetUsername || "User"}</span>
                </>
              )}
            </button>
          )}

          {/* 3. Save / Bookmark */}
          {targetPostId && (
            <button
              type="button"
              onClick={handleToggleSave}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-foreground hover:text-foreground hover:bg-white/5 transition-colors font-medium text-left cursor-pointer"
            >
              {isSaved ? (
                <>
                  <BookmarkCheck size={13} className="text-primary" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Bookmark size={13} className="text-muted-foreground" />
                  <span>Save</span>
                </>
              )}
            </button>
          )}

          {/* 4. Share */}
          {targetPostId && (
            <button
              type="button"
              onClick={handleShare}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-foreground hover:text-foreground hover:bg-white/5 transition-colors font-medium text-left cursor-pointer"
            >
              <Share2 size={13} className="text-cyan-400" />
              Share
            </button>
          )}

          {/* 5. Copy Link */}
          {targetPostId && (
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-foreground hover:text-foreground hover:bg-white/5 transition-colors font-medium text-left cursor-pointer"
            >
              <Copy size={13} className="text-purple-400" />
              Copy Link
            </button>
          )}

          {/* 6. Report (if not own post) */}
          {!isOwnPost && (
            <>
              {targetPostId && (
                <button
                  type="button"
                  onClick={() => {
                    setReportType("post");
                    setShowReportModal(true);
                    setIsOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-amber-400 hover:bg-amber-400/10 transition-colors font-medium text-left cursor-pointer border-t border-[#27272a]/60"
                >
                  <Flag size={13} className="text-amber-400" />
                  Report
                </button>
              )}

              {/* 7. Block User (if not own post) */}
              {targetUserId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowBlockConfirm(true);
                    setIsOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 hover:bg-red-400/10 transition-colors font-semibold text-left cursor-pointer border-t border-[#27272a]/60"
                >
                  <UserX size={13} className="text-red-400" />
                  Block
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Confirmation Modal: Block User */}
      {showBlockConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
          onClick={(e) => {
            e.stopPropagation();
            if (!loading) setShowBlockConfirm(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-card border border-border p-5 shadow-2xl text-center space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto border border-red-500/20">
              <UserX size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Block @{targetUsername || "User"}?
              </h3>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                They will not be able to see your tasks, microjobs, or profile.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBlockConfirm(false)}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[#222222] text-foreground hover:bg-[#2a2a2a] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBlockUser}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white transition-colors flex items-center justify-center gap-1 shadow-lg shadow-red-600/20 cursor-pointer"
              >
                {loading ? "Blocking..." : "Block User"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
          onClick={(e) => {
            e.stopPropagation();
            if (!loading) setShowReportModal(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-card border border-border p-5 shadow-2xl space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-border pb-3">
              <div className="w-9 h-9 rounded-xl bg-amber-400/10 text-amber-400 flex items-center justify-center shrink-0 border border-amber-400/20">
                <Flag size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {reportType === "post" ? "Report Post" : `Report @${targetUsername || "User"}`}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                  {reportType === "post" && targetPostTitle ? `"${targetPostTitle}"` : "Help keep our community safe."}
                </p>
              </div>
            </div>

            {/* Reason Radio Group */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Reason
              </label>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedReason(r)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-between border cursor-pointer ${
                      selectedReason === r
                        ? "bg-primary/10 border-primary/40 text-primary"
                        : "bg-muted border-border text-foreground hover:border-[#383838]"
                    }`}
                  >
                    <span>{r}</span>
                    {selectedReason === r && <Check size={13} className="text-primary" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Additional details */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Details (Optional)
              </label>
              <textarea
                value={detailsText}
                onChange={(e) => setDetailsText(e.target.value)}
                placeholder="Additional details..."
                rows={2}
                maxLength={500}
                className="w-full rounded-xl bg-muted border border-border p-2.5 text-xs text-foreground placeholder-zinc-500 focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            {/* Hide posts option */}
            {targetUserId && (
              <label className="flex items-start gap-2 p-2.5 rounded-xl bg-muted border border-border cursor-pointer hover:border-zinc-700 transition-colors">
                <input
                  type="checkbox"
                  checked={hidePosts}
                  onChange={(e) => setHidePosts(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-700 text-primary focus:ring-0 bg-black cursor-pointer"
                />
                <div className="text-xs">
                  <span className="font-semibold text-foreground flex items-center gap-1">
                    <EyeOff size={11} className="text-muted-foreground" />
                    Hide posts from this user
                  </span>
                </div>
              </label>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[#222222] text-foreground hover:bg-[#2a2a2a] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReport}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black transition-colors flex items-center justify-center gap-1 shadow-lg shadow-amber-500/20 cursor-pointer"
              >
                {loading ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReportBlockMenu;
