import { useState, useMemo } from "react";
import {
  Sparkles,
  X,
  Layers,
  HelpCircle,
  Pencil,
  Zap,
  CheckCircle2,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { taskTypes } from "@/lib/marketplace";

interface AiAutoPostTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  getAuthHeaders: () => Record<string, string>;
}

interface ParsedTaskItem {
  id: string;
  url: string;
  title: string;
  taskType: string;
  workersNeeded: number;
}

const SAMPLE_TASK_LINKS = `https://www.youtube.com/watch?v=sample123 | Watch & Like YouTube Video | Watch YouTube Video 60s
https://t.me/cryptoofficialgroup | Join Telegram Group | Join Telegram Group
https://x.com/tech_insider | Follow on Twitter / X | Follow on Twitter / X
https://tiktok.com/@growthdaily | Follow on TikTok & Like Video | Follow on TikTok
https://freecash.com/r/signup2026 | Sign Up on Website & Complete Survey | Sign Up on Website`;

export function AiAutoPostTaskModal({
  isOpen,
  onClose,
  onSuccess,
  getAuthHeaders,
}: AiAutoPostTaskModalProps) {
  const [rawText, setRawText] = useState("");
  const [workersNeeded, setWorkersNeeded] = useState(10);
  const [approvalType, setApprovalType] = useState<"auto" | "manual">("auto");
  const [mode, setMode] = useState<"input" | "preview">("input");
  const [previewTasks, setPreviewTasks] = useState<ParsedTaskItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [showGuide, setShowGuide] = useState(true);

  const detectedUrls = useMemo(() => {
    if (!rawText.trim()) return [];
    return rawText
      .split("\n")
      .map((l) => l.trim().split("|")[0].trim())
      .filter((u) => u.length > 0);
  }, [rawText]);

  const generatePreview = () => {
    if (detectedUrls.length === 0) return;

    const items: ParsedTaskItem[] = [];
    const lines = rawText.split("\n").map((l) => l.trim()).filter(Boolean);

    lines.forEach((line, idx) => {
      const parts = line.split("|").map((p) => p.trim());
      let u = parts[0];
      if (!u.startsWith("http://") && !u.startsWith("https://")) {
        u = `https://${u}`;
      }

      let host = "Website";
      try {
        const parsed = new URL(u);
        host = parsed.hostname.replace(/^www\./, "");
      } catch {}

      let tType = parts[2] || "";
      if (!tType) {
        if (/youtube|youtu\.be/i.test(u)) {
          tType = /channel|user|c\//i.test(u) ? "Follow on YouTube Channel" : "Watch YouTube Video 60s";
        } else if (/t\.me|telegram/i.test(u)) {
          tType = "Join Telegram Channel";
        } else if (/twitter\.com|x\.com/i.test(u)) {
          tType = "Follow on Twitter / X";
        } else if (/tiktok\.com/i.test(u)) {
          tType = "Follow on TikTok";
        } else if (/facebook\.com|fb\.com/i.test(u)) {
          tType = "Follow on Facebook Page";
        } else if (/instagram\.com/i.test(u)) {
          tType = "Follow on Instagram";
        } else if (/play\.google\.com/i.test(u)) {
          tType = "Download App from Play Store";
        } else {
          tType = "Visit Website 1 Minute";
        }
      }

      let title = parts[1] || "";
      if (!title) {
        if (tType.includes("YouTube")) {
          title = `Watch & Like: ${host} YouTube Video`;
        } else if (tType.includes("Telegram")) {
          title = `Join Official Telegram Channel for ${host}`;
        } else if (tType.includes("Twitter") || tType.includes("X")) {
          title = `Follow ${host} on Twitter / X & Like Post`;
        } else if (tType.includes("TikTok")) {
          title = `Follow ${host} on TikTok & Like Video`;
        } else if (tType.includes("App")) {
          title = `Install & Open ${host} Mobile App`;
        } else {
          title = `Visit & Explore ${host} for 1 Minute`;
        }
      }

      items.push({
        id: `t-${Date.now()}-${idx}`,
        url: u,
        title,
        taskType: tType,
        workersNeeded,
      });
    });

    setPreviewTasks(items);
    setMode("preview");
  };

  const handlePublishAll = async (tasksToPost?: ParsedTaskItem[]) => {
    setSubmitting(true);
    setStatusMessage("Creating micro-tasks in marketplace with AI...");

    try {
      const payload: any = {
        workersNeeded,
        approvalType,
      };

      if (tasksToPost && tasksToPost.length > 0) {
        payload.tasks = tasksToPost;
      } else {
        payload.rawText = rawText;
      }

      const res = await fetch("/api/marketplace/ai-auto-post-multi", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        setStatusMessage(`Successfully created ${data.count || detectedUrls.length} tasks!`);
        setTimeout(() => {
          onSuccess();
          onClose();
          setRawText("");
          setPreviewTasks([]);
          setMode("input");
          setStatusMessage("");
        }, 1200);
      } else {
        alert(data.error || data.message || "Failed to auto-post tasks");
      }
    } catch (e: any) {
      alert(`Auto-post error: ${e.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-[#2a2a2a] rounded-3xl w-full max-w-4xl p-6 sm:p-7 space-y-5 relative shadow-2xl my-8">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-[#202020] text-zinc-400 hover:text-white transition cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 border-b border-[#262626] pb-4">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-violet-600 via-fuchsia-600 to-emerald-500 flex items-center justify-center text-white shadow-lg shadow-violet-500/20 shrink-0">
            <Sparkles size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                IA Auto-Post Multi-Task (Task Marketplace)
              </h2>
              <span className="text-[10px] font-black uppercase bg-violet-500/20 text-violet-300 border border-violet-500/40 px-2 py-0.5 rounded-full">
                Main Admin Exclusive
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-0.5">
              Enter multiple task links at once. The AI automatically classifies task types (YouTube, Telegram, TikTok, Twitter/X, Apps, Web) and publishes them for workers to complete!
            </p>
          </div>
        </div>

        {/* INSTRUCTIONS / GUIDELINES ("Tell how you want it") */}
        <div className="bg-[#0e0e0e] border border-violet-500/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-violet-400 font-bold text-xs">
              <HelpCircle size={15} />
              <span>HOW TO ENTER TASK LINKS (Format Guide & Instructions)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(!showGuide)}
              className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer"
            >
              {showGuide ? "Hide" : "Show"}
            </button>
          </div>

          {showGuide && (
            <div className="space-y-2 text-xs text-zinc-300 pt-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-[#181818] p-3 rounded-xl border border-[#262626] space-y-1">
                  <span className="font-extrabold text-[#00ff88] block text-[11px] uppercase">
                    Format 1: Just Paste Task URLs (One per line)
                  </span>
                  <p className="text-[11px] text-zinc-400">
                    Paste 1 to 100 links (YouTube, Telegram, TikTok, Twitter/X, Play Store, Websites). AI auto-detects the platform and creates the micro-job.
                  </p>
                  <pre className="text-[10px] bg-black/60 p-2 rounded-lg font-mono text-zinc-400 overflow-x-auto">
                    https://www.youtube.com/watch?v=xyz{"\n"}
                    https://t.me/mychannel{"\n"}
                    https://x.com/profile
                  </pre>
                </div>

                <div className="bg-[#181818] p-3 rounded-xl border border-[#262626] space-y-1">
                  <span className="font-extrabold text-amber-400 block text-[11px] uppercase">
                    Format 2: Custom Title & Task Type (Optional)
                  </span>
                  <p className="text-[11px] text-zinc-400">
                    Use pipe (|) to customize the worker title or task category:
                  </p>
                  <pre className="text-[10px] bg-black/60 p-2 rounded-lg font-mono text-zinc-400 overflow-x-auto">
                    https://youtube.com/watch?v=123 | Watch 60s & Like | Watch YouTube Video 60s{"\n"}
                    https://t.me/vipgroup | Join Telegram Group
                  </pre>
                </div>
              </div>

              <div className="flex items-center justify-between bg-emerald-950/20 border border-emerald-500/20 p-2.5 rounded-xl text-[11px]">
                <span className="text-emerald-400 font-semibold">
                  ⚡ All created tasks are set to Screenshot proof, active in Tasks Marketplace, and pay workers automatically!
                </span>
                <button
                  type="button"
                  onClick={() => setRawText(SAMPLE_TASK_LINKS)}
                  className="bg-[#00ff88]/20 hover:bg-[#00ff88]/30 text-[#00ff88] border border-[#00ff88]/40 px-2.5 py-1 rounded-lg font-bold text-[10px] cursor-pointer"
                >
                  Load Sample Links
                </button>
              </div>
            </div>
          )}
        </div>

        {mode === "input" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-zinc-300 flex items-center gap-1.5">
                  <Layers size={14} className="text-violet-400" />
                  <span>Enter Multi Task Links (One link per line)</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] bg-zinc-800 text-zinc-300 font-mono px-2 py-0.5 rounded-md font-bold">
                    Detected: {detectedUrls.length} task links
                  </span>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => setRawText("")}
                      className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Paste your task links here...\nhttps://youtube.com/watch?v=123\nhttps://t.me/mychannel\nhttps://tiktok.com/@myprofile`}
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] focus:border-violet-500 rounded-2xl p-3.5 text-xs text-white font-mono placeholder-zinc-600 outline-none leading-relaxed transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">Workers Needed per Task</label>
                <select
                  value={workersNeeded}
                  onChange={(e) => setWorkersNeeded(Number(e.target.value))}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                >
                  <option value={10}>10 Workers</option>
                  <option value={25}>25 Workers</option>
                  <option value={50}>50 Workers</option>
                  <option value={100}>100 Workers</option>
                  <option value={250}>250 Workers</option>
                  <option value={500}>500 Workers</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">Task Approval Type</label>
                <select
                  value={approvalType}
                  onChange={(e) => setApprovalType(e.target.value as "auto" | "manual")}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                >
                  <option value="auto">⚡ Auto Approve (AI Screenshot Verification)</option>
                  <option value="manual">👤 Manual Approve (Review Submissions)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                onClick={generatePreview}
                disabled={detectedUrls.length === 0 || submitting}
                variant="outline"
                className="w-full sm:w-auto border-[#333333] hover:bg-[#202020] text-zinc-300 text-xs font-bold h-11 px-5 rounded-xl cursor-pointer"
              >
                <Pencil size={14} className="mr-1.5" />
                Preview & Bulk Edit ({detectedUrls.length})
              </Button>

              <Button
                type="button"
                onClick={() => handlePublishAll()}
                disabled={detectedUrls.length === 0 || submitting}
                className="w-full sm:w-auto bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-black text-xs h-11 px-6 rounded-xl shadow-lg shadow-violet-500/25 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Publishing {detectedUrls.length} Tasks with IA...</span>
                  </>
                ) : (
                  <>
                    <Zap size={16} className="text-amber-300" />
                    <span>🚀 1-Click IA Auto-Post All Tasks ({detectedUrls.length})</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {mode === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#262626] pb-2 text-xs">
              <span className="font-extrabold text-white flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#00ff88]" />
                Preview & Edit Tasks ({previewTasks.length})
              </span>
              <button
                type="button"
                onClick={() => setMode("input")}
                className="text-zinc-400 hover:text-white underline cursor-pointer"
              >
                ← Back to links input
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1 scrollbar-thin">
              {previewTasks.map((t, idx) => (
                <div key={t.id} className="bg-[#0e0e0e] border border-[#262626] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-zinc-500 font-bold">Task #{idx + 1}</span>
                    <span className="bg-[#00ff88]/15 text-[#00ff88] px-2 py-0.5 rounded-md font-bold text-[10px]">
                      {t.taskType}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-400 font-bold uppercase">Task Title</label>
                    <input
                      type="text"
                      value={t.title}
                      onChange={(e) => {
                        const updated = [...previewTasks];
                        updated[idx].title = e.target.value;
                        setPreviewTasks(updated);
                      }}
                      className="w-full bg-[#181818] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-violet-500 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Target Link</label>
                      <input
                        type="url"
                        value={t.url}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].url = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-[#181818] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-violet-500 outline-none truncate"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Task Type</label>
                      <select
                        value={t.taskType}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].taskType = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-[#181818] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-violet-500 outline-none"
                      >
                        {taskTypes.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                onClick={() => setMode("input")}
                variant="outline"
                className="border-[#333333] text-zinc-300 text-xs h-10 px-4 rounded-xl cursor-pointer"
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={() => handlePublishAll(previewTasks)}
                disabled={submitting}
                className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-black text-xs h-10 px-6 rounded-xl shadow-lg shadow-[#00ff88]/20 cursor-pointer"
              >
                {submitting ? "Publishing All..." : `Publish All ${previewTasks.length} Tasks Now`}
              </Button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="bg-violet-950/40 border border-violet-500/30 p-3 rounded-xl text-center text-xs text-violet-200 font-bold flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
