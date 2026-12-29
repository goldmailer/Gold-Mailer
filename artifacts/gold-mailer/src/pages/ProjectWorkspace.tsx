import React, { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquare,
  Mic,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Star,
  Timer,
} from "lucide-react";
import { FreelanceShell } from "@/components/FreelanceShell";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

type WorkspaceTab = "milestones" | "chat" | "time" | "activity" | "reviews";

export default function ProjectWorkspace() {
  const params = useParams<{ id: string }>();
  const wsId = Number(params?.id || 0);
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<WorkspaceTab>("milestones");

  // Milestone form
  const [mTitle, setMTitle] = useState("");
  const [mDesc, setMDesc] = useState("");
  const [mAmount, setMAmount] = useState("");
  const [mDue, setMDue] = useState("");

  // Deliver / Revision inline state
  const [deliverId, setDeliverId] = useState<number | null>(null);
  const [deliverNote, setDeliverNote] = useState("");
  const [deliverFileUrl, setDeliverFileUrl] = useState("");
  const [reviseId, setReviseId] = useState<number | null>(null);
  const [reviseNote, setReviseNote] = useState("");

  // Chat state
  const [msgBody, setMsgBody] = useState("");
  const [msgFileUrl, setMsgFileUrl] = useState("");
  const [msgVoiceUrl, setMsgVoiceUrl] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // Time tracker
  const [timeDesc, setTimeDesc] = useState("");
  const [timeMinutes, setTimeMinutes] = useState("60");
  const [timeRate, setTimeRate] = useState("");

  // Dispute modal
  const [showDispute, setShowDispute] = useState(false);
  const [disputeMilestoneId, setDisputeMilestoneId] = useState<number>(0);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeEvidence, setDisputeEvidence] = useState("");

  // Review form
  const [rating, setRating] = useState(5);
  const [commRating, setCommRating] = useState(5);
  const [qualRating, setQualRating] = useState(5);
  const [timeRating, setTimeRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  const load = async (silent = false) => {
    if (!wsId) return;
    if (!silent) setLoading(true);
    try {
      const res = await pgFetch(`/api/mp/workspaces/${wsId}`);
      setData(res);
      if (!timeRate && res?.workspace?.agreedAmount) {
        setTimeRate(String(res.workspace.agreedAmount));
      }
    } catch (err: any) {
      if (!silent) toast({ title: "Workspace error", description: err.message, variant: "destructive" });
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = window.setInterval(() => load(true), 12_000);
    return () => window.clearInterval(t);
  }, [wsId]);

  if (loading) {
    return (
      <FreelanceShell>
        <div className="pg-card p-8 text-center text-sm text-muted-foreground">Loading project workspace...</div>
      </FreelanceShell>
    );
  }
  if (!data?.workspace) {
    return (
      <FreelanceShell>
        <div className="pg-card p-8 text-center">
          <p className="font-bold">Workspace not accessible</p>
          <Link href="/projects" className="text-xs text-primary font-bold mt-2 inline-block hover:underline">
            Back to Projects
          </Link>
        </div>
      </FreelanceShell>
    );
  }

  const w = data.workspace;
  const milestones: any[] = data.milestones || [];
  const messages: any[] = data.messages || [];
  const timeEntries: any[] = data.timeEntries || [];
  const activity: any[] = data.activity || [];
  const disputes: any[] = data.disputes || [];
  const reviews: any[] = data.reviews || [];
  const isClient = w.role === "client";
  const isFreelancer = w.role === "freelancer";

  const daysLeft = w.deadline
    ? Math.ceil((new Date(w.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  const createMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/milestones`, {
        method: "POST",
        body: JSON.stringify({
          title: mTitle,
          description: mDesc,
          amount: Number(mAmount),
          dueDate: mDue || undefined,
        }),
      });
      toast({ title: "Milestone created" });
      setMTitle("");
      setMDesc("");
      setMAmount("");
      setMDue("");
      load(true);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const milestoneAction = async (id: number, endpoint: string, body?: any, successMsg?: string) => {
    try {
      await pgFetch(`/api/mp/milestones/${id}/${endpoint}`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      toast({ title: successMsg || "Updated" });
      setDeliverId(null);
      setDeliverNote("");
      setDeliverFileUrl("");
      setReviseId(null);
      setReviseNote("");
      load(true);
    } catch (err: any) {
      toast({ title: "Action failed", description: err.message, variant: "destructive" });
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim() && !msgFileUrl.trim() && !msgVoiceUrl.trim()) return;
    setSendingMsg(true);
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/messages`, {
        method: "POST",
        body: JSON.stringify({
          body: msgBody,
          attachmentUrl: msgFileUrl || undefined,
          voiceNoteUrl: msgVoiceUrl || undefined,
        }),
      });
      setMsgBody("");
      setMsgFileUrl("");
      setMsgVoiceUrl("");
      load(true);
    } catch (err: any) {
      toast({ title: "Message blocked", description: err.message, variant: "destructive" });
    } finally {
      setSendingMsg(false);
    }
  };

  const logTime = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/time-entries`, {
        method: "POST",
        body: JSON.stringify({
          description: timeDesc,
          minutes: Number(timeMinutes),
          hourlyRate: Number(timeRate || w.agreedAmount),
        }),
      });
      toast({ title: "Time logged" });
      setTimeDesc("");
      load(true);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const completeProject = async () => {
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/complete`, { method: "POST" });
      toast({ title: "Project marked completed!" });
      load(true);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const cancelProject = async () => {
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/cancel`, { method: "POST" });
      toast({ title: "Project cancelled" });
      load(true);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const openDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/dispute`, {
        method: "POST",
        body: JSON.stringify({
          milestoneId: disputeMilestoneId || undefined,
          reason: disputeReason,
          evidence: disputeEvidence,
        }),
      });
      toast({ title: "Dispute opened", description: "Our admin team will review this workspace." });
      setShowDispute(false);
      setDisputeReason("");
      setDisputeEvidence("");
      load(true);
    } catch (err: any) {
      toast({ title: "Could not open dispute", description: err.message, variant: "destructive" });
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch(`/api/mp/workspaces/${wsId}/review`, {
        method: "POST",
        body: JSON.stringify({
          rating,
          communicationRating: commRating,
          qualityRating: qualRating,
          timelinessRating: timeRating,
          comment: reviewComment,
        }),
      });
      toast({ title: "Review posted!" });
      setReviewComment("");
      load(true);
    } catch (err: any) {
      toast({ title: "Could not post review", description: err.message, variant: "destructive" });
    }
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "milestones", label: `Milestones (${milestones.length})`, icon: ShieldCheck },
    { id: "chat", label: `Chat (${messages.length})`, icon: MessageSquare },
    { id: "time", label: "Time Tracker", icon: Timer },
    { id: "activity", label: "Activity Log", icon: Activity },
    { id: "reviews", label: `Reviews (${reviews.length})`, icon: Star },
  ];

  return (
    <FreelanceShell
      title={w.title}
      subtitle={`Client: ${w.clientName} · Freelancer: ${w.freelancerName} · Agreed: ${formatCurrency(w.agreedAmount, w.currency)}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={isClient ? "/hirer-dashboard" : "/freelancer/dashboard"}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          {isClient && w.status === "active" && (
            <button
              type="button"
              onClick={completeProject}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:opacity-90"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Complete Project
            </button>
          )}
          {w.status === "active" && (
            <>
              <button
                type="button"
                onClick={() => setShowDispute(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-500/50 text-amber-500 text-xs font-bold hover:bg-amber-500/10"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Dispute
              </button>
              <button
                type="button"
                onClick={cancelProject}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive text-xs font-bold hover:bg-destructive/10"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      }
    >
      {/* Status strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="pg-card p-3">
          <div className="text-[11px] text-muted-foreground">Status</div>
          <div className="text-sm font-extrabold uppercase text-primary mt-0.5">{w.status}</div>
        </div>
        <div className="pg-card p-3">
          <div className="text-[11px] text-muted-foreground">Deadline</div>
          <div className="text-sm font-extrabold mt-0.5 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-primary" />
            {daysLeft !== null ? (daysLeft >= 0 ? `${daysLeft}d left` : `${Math.abs(daysLeft)}d overdue`) : "Flexible"}
          </div>
        </div>
        <div className="pg-card p-3">
          <div className="text-[11px] text-muted-foreground">Client Escrow Fee</div>
          <div className="text-sm font-extrabold mt-0.5">{w.clientFeePct}%</div>
        </div>
        <div className="pg-card p-3">
          <div className="text-[11px] text-muted-foreground">Freelancer Fee</div>
          <div className="text-sm font-extrabold mt-0.5">{w.freelancerFeePct}%</div>
        </div>
      </div>

      {disputes.filter((d) => d.status === "open").length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>An open dispute is currently under admin review for this workspace.</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === t.id
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "milestones" && (
        <div className="space-y-4">
          <form onSubmit={createMilestone} className="pg-card p-4 space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-primary" /> Create Milestone
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="Milestone title"
                className="h-9 px-3 rounded-lg border border-border bg-background text-xs"
              />
              <input
                type="number"
                required
                step="0.01"
                min="1"
                value={mAmount}
                onChange={(e) => setMAmount(e.target.value)}
                placeholder={`Amount (${w.currency})`}
                className="h-9 px-3 rounded-lg border border-border bg-background text-xs"
              />
              <input
                type="date"
                value={mDue}
                onChange={(e) => setMDue(e.target.value)}
                className="h-9 px-3 rounded-lg border border-border bg-background text-xs"
              />
            </div>
            <input
              type="text"
              value={mDesc}
              onChange={(e) => setMDesc(e.target.value)}
              placeholder="Deliverable details (optional)"
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
            />
            <button type="submit" className="px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold">
              Add Milestone
            </button>
          </form>

          <div className="space-y-3">
            {milestones.length === 0 ? (
              <div className="pg-card p-6 text-center text-xs text-muted-foreground">No milestones yet.</div>
            ) : (
              milestones.map((m) => {
                const fundFee = Math.round(m.amount * Number(w.clientFeePct || 0)) / 100;
                const totalFund = m.amount + fundFee;
                return (
                  <div key={m.id} className="pg-card p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm">{m.title}</span>
                          <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-bold uppercase">
                            {m.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        {m.description && <p className="text-xs text-muted-foreground mt-0.5">{m.description}</p>}
                      </div>
                      <div className="text-right">
                        <div className="text-base font-extrabold text-primary tabular-nums">
                          {formatCurrency(m.amount, m.currency)}
                        </div>
                        {m.status === "pending" && isClient && (
                          <div className="text-[11px] text-muted-foreground">
                            +{formatCurrency(fundFee, m.currency)} fee = {formatCurrency(totalFund, m.currency)}
                          </div>
                        )}
                      </div>
                    </div>

                    {m.deliverableNote && (
                      <div className="rounded-lg bg-muted/50 border border-border p-2.5 text-xs">
                        <div className="font-bold text-foreground mb-1">Delivered Work:</div>
                        <p className="text-muted-foreground">{m.deliverableNote}</p>
                        {m.deliverableFiles?.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-1.5">
                            {m.deliverableFiles.map((url: string, idx: number) => (
                              <a key={idx} href={url} target="_blank" rel="noopener noreferrer" className="text-primary font-bold inline-flex items-center gap-1 hover:underline">
                                <ExternalLink className="h-3 w-3" /> File {idx + 1}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {m.revisionNote && (
                      <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5 text-xs text-amber-300">
                        <strong>Revision requested:</strong> {m.revisionNote}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {isClient && m.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => milestoneAction(m.id, "fund", undefined, "Milestone funded into escrow!")}
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold"
                        >
                          Fund Escrow ({formatCurrency(totalFund, m.currency)})
                        </button>
                      )}
                      {isFreelancer && ["funded", "revision_requested"].includes(m.status) && (
                        <button
                          type="button"
                          onClick={() => setDeliverId(deliverId === m.id ? null : m.id)}
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold"
                        >
                          Deliver Work
                        </button>
                      )}
                      {isClient && ["funded", "delivered", "revision_requested"].includes(m.status) && (
                        <>
                          <button
                            type="button"
                            onClick={() => milestoneAction(m.id, "release", undefined, "Payment released to freelancer!")}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                          >
                            Release Payment
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviseId(reviseId === m.id ? null : m.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted"
                          >
                            <RotateCcw className="h-3 w-3" /> Request Revision
                          </button>
                          <button
                            type="button"
                            onClick={() => milestoneAction(m.id, "refund", undefined, "Milestone refunded to wallet.")}
                            className="px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive text-xs font-bold hover:bg-destructive/10"
                          >
                            Request Refund
                          </button>
                        </>
                      )}
                    </div>

                    {deliverId === m.id && (
                      <div className="pt-2 border-t border-border space-y-2">
                        <textarea
                          rows={2}
                          value={deliverNote}
                          onChange={(e) => setDeliverNote(e.target.value)}
                          placeholder="Delivery note..."
                          className="w-full p-2.5 rounded-lg border border-border bg-background text-xs"
                        />
                        <input
                          type="url"
                          value={deliverFileUrl}
                          onChange={(e) => setDeliverFileUrl(e.target.value)}
                          placeholder="Deliverable file link (https://...)"
                          className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            milestoneAction(
                              m.id,
                              "deliver",
                              { note: deliverNote, files: deliverFileUrl ? [deliverFileUrl] : [] },
                              "Work delivered!"
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold"
                        >
                          Submit Delivery
                        </button>
                      </div>
                    )}

                    {reviseId === m.id && (
                      <div className="pt-2 border-t border-border space-y-2">
                        <textarea
                          rows={2}
                          value={reviseNote}
                          onChange={(e) => setReviseNote(e.target.value)}
                          placeholder="Explain the requested revision..."
                          className="w-full p-2.5 rounded-lg border border-border bg-background text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            milestoneAction(m.id, "request-revision", { note: reviseNote }, "Revision requested.")
                          }
                          className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold"
                        >
                          Send Revision Request
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === "chat" && (
        <div className="pg-card p-4 flex flex-col gap-3">
          <div className="text-[11px] text-muted-foreground rounded-lg bg-muted/50 px-3 py-2">
            Messages are protected by PayGigs moderation. Avoid sharing emails, phone numbers, or off-platform contact links.
          </div>
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No messages yet. Start the conversation!</p>
            ) : (
              messages.map((m) => {
                const mine = user && Number(m.senderId) === Number(user.id);
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    <div className={`max-w-[82%] rounded-xl px-3.5 py-2 text-xs ${mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                      <div className="font-bold text-[10px] opacity-80 mb-0.5">{m.senderName}</div>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                      {m.attachmentUrl && (
                        <a href={m.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline mt-1">
                          <Paperclip className="h-3 w-3" /> File Attachment
                        </a>
                      )}
                      {m.voiceNoteUrl && (
                        <a href={m.voiceNoteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline mt-1 ml-2">
                          <Mic className="h-3 w-3" /> Voice Note
                        </a>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground mt-0.5">
                      {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={sendMessage} className="space-y-2 pt-2 border-t border-border">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="url"
                value={msgFileUrl}
                onChange={(e) => setMsgFileUrl(e.target.value)}
                placeholder="Attachment URL (optional)"
                className="h-8 px-2.5 rounded-lg border border-border bg-background text-xs"
              />
              <input
                type="url"
                value={msgVoiceUrl}
                onChange={(e) => setMsgVoiceUrl(e.target.value)}
                placeholder="Voice note URL (optional)"
                className="h-8 px-2.5 rounded-lg border border-border bg-background text-xs"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 h-10 px-3 rounded-xl border border-border bg-background text-sm"
              />
              <button
                type="submit"
                disabled={sendingMsg}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-primary text-primary-foreground text-xs font-bold"
              >
                <Send className="h-3.5 w-3.5" /> Send
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === "time" && (
        <div className="space-y-4">
          {isFreelancer && (
            <form onSubmit={logTime} className="pg-card p-4 space-y-3">
              <h3 className="text-sm font-extrabold">Log Work Hours</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={timeDesc}
                  onChange={(e) => setTimeDesc(e.target.value)}
                  placeholder="What did you work on?"
                  className="h-9 px-3 rounded-lg border border-border bg-background text-xs sm:col-span-2"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    required
                    value={timeMinutes}
                    onChange={(e) => setTimeMinutes(e.target.value)}
                    placeholder="Mins"
                    className="w-24 h-9 px-2.5 rounded-lg border border-border bg-background text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={timeRate}
                    onChange={(e) => setTimeRate(e.target.value)}
                    placeholder="Rate/hr"
                    className="flex-1 h-9 px-2.5 rounded-lg border border-border bg-background text-xs"
                  />
                </div>
              </div>
              <button type="submit" className="px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold">
                Log Time
              </button>
            </form>
          )}
          <div className="pg-card p-4">
            <h3 className="text-sm font-extrabold mb-2">Logged Time ({timeEntries.length})</h3>
            {timeEntries.length === 0 ? (
              <p className="text-xs text-muted-foreground">No time entries logged yet.</p>
            ) : (
              <div className="space-y-2">
                {timeEntries.map((t) => (
                  <div key={t.id} className="flex items-center justify-between text-xs border-b border-border pb-2 last:border-b-0">
                    <div>
                      <div className="font-bold">{t.description}</div>
                      <div className="text-muted-foreground">{t.minutes} min @ {formatCurrency(t.hourlyRate, w.currency)}/hr</div>
                    </div>
                    <div className="font-extrabold text-primary tabular-nums">{formatCurrency(t.amount, w.currency)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "activity" && (
        <div className="pg-card p-4 space-y-2">
          {activity.length === 0 ? (
            <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
          ) : (
            activity.map((a: any) => (
              <div key={a.id} className="flex items-start justify-between gap-2 text-xs border-b border-border pb-2 last:border-b-0">
                <span>{a.summary}</span>
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {new Date(a.created_at).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "reviews" && (
        <div className="space-y-4">
          <form onSubmit={submitReview} className="pg-card p-4 space-y-3">
            <h3 className="text-sm font-extrabold">Leave a Review</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                { label: "Overall", val: rating, set: setRating },
                { label: "Communication", val: commRating, set: setCommRating },
                { label: "Quality", val: qualRating, set: setQualRating },
                { label: "Timeliness", val: timeRating, set: setTimeRating },
              ].map((item) => (
                <div key={item.label}>
                  <label className="font-bold block mb-1">{item.label}</label>
                  <select
                    value={item.val}
                    onChange={(e) => item.set(Number(e.target.value))}
                    className="w-full h-9 px-2 rounded-lg border border-border bg-background text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} / 5 Stars</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share honest feedback about working together..."
              className="w-full p-2.5 rounded-lg border border-border bg-background text-xs"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold">
              Post Review
            </button>
          </form>

          <div className="space-y-2.5">
            {reviews.map((rv) => (
              <div key={rv.id} className="pg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs">{rv.reviewerName}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400">
                    <Star className="h-3.5 w-3.5 fill-amber-400" /> {rv.rating}/5
                  </span>
                </div>
                <p className="text-xs text-foreground/90 mt-1">{rv.comment}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {showDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={openDispute} className="pg-card p-5 w-full max-w-md space-y-3">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Open Dispute
            </h3>
            <select
              value={disputeMilestoneId}
              onChange={(e) => setDisputeMilestoneId(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
            >
              <option value={0}>General workspace dispute</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  Milestone: {m.title} ({formatCurrency(m.amount, m.currency)})
                </option>
              ))}
            </select>
            <textarea
              required
              minLength={10}
              rows={3}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Explain the issue clearly..."
              className="w-full p-2.5 rounded-lg border border-border bg-background text-xs"
            />
            <input
              type="text"
              value={disputeEvidence}
              onChange={(e) => setDisputeEvidence(e.target.value)}
              placeholder="Evidence link or notes (optional)"
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowDispute(false)} className="px-3 py-2 rounded-lg border border-border text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-500 text-white text-xs font-bold">
                Submit Dispute
              </button>
            </div>
          </form>
        </div>
      )}
    </FreelanceShell>
  );
}
