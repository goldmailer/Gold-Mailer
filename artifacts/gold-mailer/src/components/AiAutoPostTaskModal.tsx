import { useState, useMemo } from "react";
import {
  Sparkles,
  X,
  PlusCircle,
  ExternalLink,
  CheckCircle2,
  ChevronDown,
  Loader2,
  HelpCircle,
  Pencil,
  Zap,
  Users,
  FileCheck,
  FileText,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { taskTypes } from "@/lib/marketplace";

interface AiAutoPostTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  getAuthHeaders: () => Record<string, string>;
}

export interface ParsedTaskItem {
  id: string;
  url: string;
  title: string;
  taskType: string;
  proofType: "screenshot" | "link" | "text";
  instructions: string;
  workersNeeded: number;
}

export function AiAutoPostTaskModal({
  isOpen,
  onClose,
  onSuccess,
  getAuthHeaders,
}: AiAutoPostTaskModalProps) {
  const [rawText, setRawText] = useState("");
  const [workersNeeded, setWorkersNeeded] = useState(10);
  const [proofType, setProofType] = useState<"screenshot" | "link" | "text">("screenshot");
  const [taskType, setTaskType] = useState<string>("auto");
  const [instructions, setInstructions] = useState<string>(
    "1. Click the task link to open the destination.\n2. Complete the required action.\n3. Submit required proof for verification.\n4. Reward will be paid upon approval."
  );
  const [approvalType, setApprovalType] = useState<"auto" | "manual">("auto");
  const [mode, setMode] = useState<"input" | "preview">("input");
  const [previewTasks, setPreviewTasks] = useState<ParsedTaskItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [showGuide, setShowGuide] = useState(false);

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

      // Resolve Task Type
      let tType = parts[2] || (taskType !== "auto" ? taskType : "");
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

      // Resolve Title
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
          title = `Visit & Complete Task on ${host}`;
        }
      }

      items.push({
        id: `task-${idx}-${Date.now()}`,
        url: u,
        title,
        taskType: tType,
        proofType,
        instructions: instructions.trim() || `1. Open ${u}\n2. Complete action\n3. Submit ${proofType} proof.`,
        workersNeeded: Math.max(1, workersNeeded),
      });
    });

    setPreviewTasks(items);
    setMode("preview");
  };

  const handlePublishAll = async (tasksToPublish?: ParsedTaskItem[]) => {
    const list = tasksToPublish || previewTasks;
    if (list.length === 0 && detectedUrls.length === 0) return;

    setSubmitting(true);
    setStatusMessage("Classifying links, allocating budget & publishing tasks with AI...");

    try {
      const payload: any = {
        workersNeeded,
        proofType,
        instructions,
        taskType,
        approvalType,
      };

      if (list.length > 0) {
        payload.tasks = list;
      } else {
        payload.rawText = rawText;
      }

      const res = await fetch("/api/marketplace/ai-auto-post-multi", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to auto-post tasks");
      }

      setStatusMessage("Done! Tasks are live on Marketplace.");
      setTimeout(() => {
        setSubmitting(false);
        onSuccess();
        onClose();
      }, 700);
    } catch (err: any) {
      setSubmitting(false);
      setStatusMessage("");
      alert(err.message || "Failed to publish tasks. Please check your advertising wallet balance.");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-card border border-border rounded-3xl w-full max-w-2xl p-6 sm:p-7 space-y-5 relative shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-gradient-to-tr from-violet-600 via-fuchsia-600 to-emerald-500 flex items-center justify-center text-white shadow-lg shadow-violet-500/30">
              <Sparkles size={20} className="animate-spin text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-foreground flex items-center gap-2">
                <span>🤖 AI Multi-Task Post (Marketplace)</span>
              </h2>
              <p className="text-xs text-muted-foreground">
                Post multiple micro-tasks at once with intelligent link detection & instant worker assignment.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {mode === "input" && (
          <div className="space-y-4">
            {/* Guide Accordion */}
            <div className="bg-muted border border-border rounded-2xl p-3.5 text-xs space-y-2">
              <div
                className="flex items-center justify-between cursor-pointer font-bold text-foreground hover:text-foreground"
                onClick={() => setShowGuide(!showGuide)}
              >
                <span className="flex items-center gap-1.5">
                  <HelpCircle size={15} className="text-violet-400" />
                  Format Guide: Paste URLs directly (one per line)
                </span>
                <ChevronDown size={14} className={`transform transition ${showGuide ? "rotate-180" : ""}`} />
              </div>
              {showGuide && (
                <div className="text-muted-foreground space-y-1.5 pt-1 text-[11px] leading-relaxed border-t border-border">
                  <p>Paste multiple links, 1 per line:</p>
                  <code className="block bg-card p-2 rounded-lg text-emerald-400 font-mono text-[10px]">
                    https://youtube.com/watch?v=xyz | Optional Custom Title | Task Type<br />
                    https://t.me/mychannel | Join Telegram Channel<br />
                    https://twitter.com/myaccount<br />
                    https://example.com/signup
                  </code>
                  <p className="text-muted-foreground">
                    The AI automatically detects task types (YouTube, Telegram, TikTok, Twitter/X, Website) and generates titles.
                  </p>
                </div>
              )}
            </div>

            {/* Multi-Link Textarea Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-extrabold text-foreground flex items-center gap-1.5">
                  <PlusCircle size={14} className="text-emerald-400" />
                  <span>Enter Multi Task Links (One link per line)</span>
                </label>
                <span className="text-[11px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                  {detectedUrls.length} link{detectedUrls.length === 1 ? "" : "s"} detected
                </span>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="https://youtube.com/watch?v=sample&#10;https://t.me/crypto_official&#10;https://twitter.com/cryptogems&#10;https://mysite.com/register"
                rows={5}
                className="w-full bg-background border border-border focus:border-violet-500 rounded-2xl p-3.5 text-xs text-foreground placeholder-zinc-600 outline-none font-mono leading-relaxed transition"
              />
            </div>

            {/* Adapt to: Workers Needed, Proof Required, Task Type */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Workers Needed */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground flex items-center gap-1">
                  <Users size={13} className="text-primary" />
                  Workers Needed
                </label>
                <input
                  type="number"
                  min="1"
                  value={workersNeeded}
                  onChange={(e) => setWorkersNeeded(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-violet-500"
                />
              </div>

              {/* Proof Required */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground flex items-center gap-1">
                  <FileCheck size={13} className="text-primary" />
                  Proof Required
                </label>
                <select
                  value={proofType}
                  onChange={(e) => setProofType(e.target.value as any)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-violet-500"
                >
                  <option value="screenshot">Screenshot (AI Vision)</option>
                  <option value="link">Link (Proof URL)</option>
                  <option value="text">Text (Username/Details)</option>
                </select>
              </div>

              {/* Task Type */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-foreground">Task Type</label>
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-violet-500 truncate"
                >
                  <option value="auto">🤖 Auto-Detect by AI</option>
                  {taskTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Instructions */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground flex items-center gap-1">
                <FileText size={13} className="text-amber-400" />
                Instructions for Workers
              </label>
              <textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                rows={3}
                placeholder="Give workers clear directions on what to do..."
                className="w-full bg-background border border-border rounded-xl p-2.5 text-xs text-foreground outline-none focus:border-violet-500 resize-none"
              />
            </div>

            {/* Task Approval Type */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">Approval Type</label>
              <select
                value={approvalType}
                onChange={(e) => setApprovalType(e.target.value as "auto" | "manual")}
                className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-violet-500"
              >
                <option value="auto">⚡ Auto Approve (AI Screenshot Verification)</option>
                <option value="manual">👤 Manual Approve (Review Submissions)</option>
              </select>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                onClick={generatePreview}
                disabled={detectedUrls.length === 0 || submitting}
                variant="outline"
                className="w-full sm:w-auto border-border hover:bg-[#202020] text-foreground text-xs font-bold h-11 px-5 rounded-xl cursor-pointer"
              >
                <Pencil size={14} className="mr-1.5" />
                Preview & Adapt Tasks ({detectedUrls.length})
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
                    <span>Publishing {detectedUrls.length} Tasks with AI...</span>
                  </>
                ) : (
                  <>
                    <Zap size={16} className="text-amber-300" />
                    <span>🚀 1-Click AI Auto-Post All Tasks ({detectedUrls.length})</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {mode === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-2 text-xs">
              <span className="font-extrabold text-foreground flex items-center gap-2">
                <CheckCircle2 size={16} className="text-primary" />
                Adapted Tasks Preview ({previewTasks.length})
              </span>
              <button
                type="button"
                onClick={() => setMode("input")}
                className="text-muted-foreground hover:text-foreground underline cursor-pointer"
              >
                ← Back to links input
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1 scrollbar-thin">
              {previewTasks.map((t, idx) => (
                <div key={t.id} className="bg-card border border-border rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-muted-foreground font-bold">Task #{idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <span className="bg-primary/15 text-primary px-2 py-0.5 rounded-md font-bold text-[10px]">
                        {t.taskType}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = previewTasks.filter((_, i) => i !== idx);
                          setPreviewTasks(updated);
                        }}
                        className="text-muted-foreground hover:text-rose-400 transition p-1"
                        title="Remove task"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground font-bold uppercase">Task Title</label>
                    <input
                      type="text"
                      value={t.title}
                      onChange={(e) => {
                        const updated = [...previewTasks];
                        updated[idx].title = e.target.value;
                        setPreviewTasks(updated);
                      }}
                      className="w-full bg-muted border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:border-violet-500 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">Target Link</label>
                      <input
                        type="url"
                        value={t.url}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].url = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-muted border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-mono focus:border-violet-500 outline-none truncate"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">Task Type</label>
                      <select
                        value={t.taskType}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].taskType = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-muted border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:border-violet-500 outline-none"
                      >
                        {taskTypes.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">Proof Required</label>
                      <select
                        value={t.proofType}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].proofType = e.target.value as any;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-muted border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:border-violet-500 outline-none"
                      >
                        <option value="screenshot">Screenshot</option>
                        <option value="link">Link</option>
                        <option value="text">Text</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                    <div className="sm:col-span-1">
                      <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">Workers Needed</label>
                      <input
                        type="number"
                        min="1"
                        value={t.workersNeeded}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].workersNeeded = Math.max(1, parseInt(e.target.value, 10) || 1);
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-muted border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:border-violet-500 outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] text-muted-foreground font-bold uppercase block mb-1">Instructions</label>
                      <input
                        type="text"
                        value={t.instructions}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].instructions = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-muted border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:border-violet-500 outline-none"
                      />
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
                className="border-border text-foreground text-xs h-10 px-4 rounded-xl cursor-pointer"
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={() => handlePublishAll(previewTasks)}
                disabled={submitting}
                className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black text-xs h-10 px-6 rounded-xl shadow-lg shadow-primary/20 cursor-pointer"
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
