import { useState, useRef, useEffect } from "react";
import { MoreVertical, ShieldAlert, UserX, Flag, Check, AlertTriangle, EyeOff } from "lucide-react";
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

  // Don't show menu if it's the current user themselves
  if (!user || (targetUserId && user.id === targetUserId)) {
    return null;
  }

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
        description: "Thank you for keeping TaskNest safe. Our moderation team has received your report.",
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

  return (
    <div className={`relative inline-block text-left ${className}`} ref={menuRef}>
      {/* 3 dots trigger button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className={`p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors focus:outline-none ${buttonClassName}`}
        aria-label="More options"
      >
        <MoreVertical size={18} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className="absolute right-0 mt-2 w-48 rounded-xl bg-[#18181b] border border-[#27272a] shadow-2xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          {targetPostId && (
            <button
              type="button"
              onClick={() => {
                setReportType("post");
                setShowReportModal(true);
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-amber-400 hover:bg-amber-400/10 transition-colors font-medium text-left"
            >
              <Flag size={14} className="text-amber-400" />
              Report Post
            </button>
          )}

          {targetUserId && (
            <button
              type="button"
              onClick={() => {
                setReportType("user");
                setShowReportModal(true);
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-amber-400 hover:bg-amber-400/10 transition-colors font-medium text-left"
            >
              <ShieldAlert size={14} className="text-amber-400" />
              Report User
            </button>
          )}

          {targetUserId && (
            <button
              type="button"
              onClick={() => {
                setShowBlockConfirm(true);
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-red-400 hover:bg-red-400/10 transition-colors font-semibold text-left border-t border-[#27272a]/60"
            >
              <UserX size={14} className="text-red-400" />
              Block User
            </button>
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
            className="w-full max-w-sm rounded-2xl bg-[#141414] border border-[#262626] p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto border border-red-500/20">
              <UserX size={24} />
            </div>

            <div>
              <h3 className="text-base font-bold text-white">
                Block @{targetUsername || "User"}?
              </h3>
              <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                They will not be able to see your tasks, microjobs, or profile. Neither of you will see each other's content. Existing follows will be removed.
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowBlockConfirm(false)}
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#222222] text-zinc-300 hover:bg-[#2a2a2a] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBlockUser}
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white transition-colors flex items-center justify-center gap-1.5 shadow-lg shadow-red-600/20"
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
            className="w-full max-w-md rounded-2xl bg-[#141414] border border-[#262626] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#262626] pb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 text-amber-400 flex items-center justify-center shrink-0 border border-amber-400/20">
                <Flag size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {reportType === "post" ? "Report Post" : `Report @${targetUsername || "User"}`}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {reportType === "post" && targetPostTitle ? `"${targetPostTitle}"` : "Help keep our community authentic and honest."}
                </p>
              </div>
            </div>

            {/* Reason Radio Group */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Why are you reporting this?
              </label>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedReason(r)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all flex items-center justify-between border ${
                      selectedReason === r
                        ? "bg-[#00ff88]/10 border-[#00ff88]/40 text-[#00ff88]"
                        : "bg-[#1c1c1c] border-[#2a2a2a] text-zinc-300 hover:border-[#383838]"
                    }`}
                  >
                    <span>{r}</span>
                    {selectedReason === r && <Check size={14} className="text-[#00ff88]" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Additional details */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Additional Details (Optional)
              </label>
              <textarea
                value={detailsText}
                onChange={(e) => setDetailsText(e.target.value)}
                placeholder="Provide any additional context or proof URLs..."
                rows={3}
                maxLength={500}
                className="w-full rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] p-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            {/* Option to also hide all posts from this user */}
            {targetUserId && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] cursor-pointer hover:border-zinc-700 transition-colors">
                <input
                  type="checkbox"
                  checked={hidePosts}
                  onChange={(e) => setHidePosts(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-700 text-[#00ff88] focus:ring-0 bg-black cursor-pointer"
                />
                <div className="text-xs">
                  <span className="font-semibold text-zinc-200 flex items-center gap-1">
                    <EyeOff size={12} className="text-zinc-400" />
                    Hide all posts from this user
                  </span>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Temporarily filter out tasks and microjobs from this user in your feeds.
                  </p>
                </div>
              </label>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#222222] text-zinc-300 hover:bg-[#2a2a2a] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReport}
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black transition-colors flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20"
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
