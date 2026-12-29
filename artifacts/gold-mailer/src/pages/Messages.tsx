import React, { useEffect, useState } from "react";
import { Send, Briefcase, MessageSquare } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

export default function Messages() {
  const { user } = useAuth();
  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const initialUserId = Number(params.get("user") || 0) || null;

  const [threads, setThreads] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [activeOtherId, setActiveOtherId] = useState<number | null>(initialUserId);
  const [otherUser, setOtherUser] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"chat" | "contracts">("chat");

  const loadThreads = () => {
    pgFetch("/api/messages/threads")
      .then((d) => setThreads(d.threads || []))
      .catch(() => {});
  };

  const loadContracts = () => {
    pgFetch("/api/contracts")
      .then((d) => setContracts(d.contracts || []))
      .catch(() => {});
  };

  const loadConversation = (otherId: number) => {
    pgFetch(`/api/messages/threads/${otherId}`)
      .then((d) => {
        setOtherUser(d.otherUser);
        setMessages(d.messages || []);
      })
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    loadThreads();
    loadContracts();
  }, []);

  useEffect(() => {
    if (activeOtherId) {
      loadConversation(activeOtherId);
      const t = setInterval(() => loadConversation(activeOtherId), 7000);
      return () => clearInterval(t);
    }
  }, [activeOtherId]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOtherId || !body.trim()) return;
    setError("");
    setSending(true);
    try {
      await pgFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({ recipientId: activeOtherId, body: body.trim() }),
      });
      setBody("");
      loadConversation(activeOtherId);
      loadThreads();
    } catch (err: any) {
      setError(err.message || "Message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const handleContractAction = async (contractId: number, action: string) => {
    let note = "";
    if (action === "request_revision" || action === "dispute") {
      const entered = window.prompt(
        action === "dispute" ? "Reason for dispute:" : "What needs to be revised?"
      );
      if (!entered?.trim()) return;
      note = entered.trim();
    } else if (action === "deliver") {
      note = window.prompt("Delivery note or link (optional):") || "Work delivered.";
    }
    try {
      await pgFetch(`/api/contracts/${contractId}/action`, {
        method: "POST",
        body: JSON.stringify({ action, note }),
      });
      loadContracts();
    } catch (err: any) {
      setError(err.message || "Action failed.");
    }
  };

  return (
    <DashboardLayout
      title="Messages & Freelancer Contracts"
      subtitle="Freelancer hiring conversations only — social media tasks do not use chat"
    >
      <div className="flex items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => setTab("chat")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ${
            tab === "chat" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" /> Messages
        </button>
        <button
          type="button"
          onClick={() => setTab("contracts")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ${
            tab === "contracts" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" /> Contracts ({contracts.length})
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {tab === "contracts" ? (
        <div className="space-y-3">
          {contracts.length === 0 ? (
            <div className="pg-card p-8 text-center text-xs text-muted-foreground">
              No freelancer contracts yet.
            </div>
          ) : (
            contracts.map((c) => (
              <div key={c.id} className="pg-card p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-foreground">{c.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.role === "client" ? `Freelancer: ${c.freelancerName}` : `Client: ${c.clientName}`} · Status:{" "}
                      <strong className="text-primary uppercase">{c.status.replace(/_/g, " ")}</strong>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold tabular-nums text-foreground">
                    {formatCurrency(c.budget, c.currency)}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{c.description}</p>
                {c.deliveryNote && <p className="text-xs text-foreground"><strong>Delivery:</strong> {c.deliveryNote}</p>}
                {c.revisionNote && <p className="text-xs text-amber-600 dark:text-amber-400"><strong>Revision requested:</strong> {c.revisionNote}</p>}
                {c.disputeReason && <p className="text-xs text-destructive"><strong>Dispute:</strong> {c.disputeReason}</p>}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                  {c.role === "freelancer" && c.status === "pending" && (
                    <>
                      <button type="button" onClick={() => handleContractAction(c.id, "accept")} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">Accept</button>
                      <button type="button" onClick={() => handleContractAction(c.id, "decline")} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">Decline</button>
                    </>
                  )}
                  {c.role === "freelancer" && ["in_progress", "revision_requested"].includes(c.status) && (
                    <button type="button" onClick={() => handleContractAction(c.id, "deliver")} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">Mark Delivered</button>
                  )}
                  {c.role === "client" && c.status === "delivered" && (
                    <>
                      <button type="button" onClick={() => handleContractAction(c.id, "complete")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">Approve & Complete</button>
                      <button type="button" onClick={() => handleContractAction(c.id, "request_revision")} className="rounded-lg border border-amber-500/50 px-3 py-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">Request Revision</button>
                    </>
                  )}
                  {c.role === "client" && ["pending", "in_progress"].includes(c.status) && (
                    <button type="button" onClick={() => handleContractAction(c.id, "cancel")} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">Cancel</button>
                  )}
                  {["in_progress", "delivered", "revision_requested"].includes(c.status) && (
                    <button type="button" onClick={() => handleContractAction(c.id, "dispute")} className="rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive">Open Dispute</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[460px]">
          {/* Threads list */}
          <div className="pg-card p-3 space-y-1.5 overflow-y-auto max-h-[540px]">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">Conversations</h2>
            {threads.length === 0 ? (
              <p className="px-2 py-6 text-xs text-muted-foreground text-center">No freelancer conversations yet.</p>
            ) : (
              threads.map((t) => (
                <button
                  key={t.otherUserId}
                  type="button"
                  onClick={() => setActiveOtherId(t.otherUserId)}
                  className={`w-full rounded-lg p-2.5 text-left transition-colors ${
                    activeOtherId === t.otherUserId ? "bg-secondary text-foreground" : "hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold truncate">{t.name}</span>
                    {t.unreadCount > 0 && (
                      <span className="text-[10px] font-bold text-primary">{t.unreadCount} new</span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">{t.lastMessage}</p>
                </button>
              ))
            )}
          </div>

          {/* Active Chat */}
          <div className="md:col-span-2 pg-card flex flex-col max-h-[540px]">
            {!activeOtherId ? (
              <div className="flex-1 flex items-center justify-center p-8 text-center text-xs text-muted-foreground">
                Select a conversation or open a freelancer profile to start a hiring discussion.
              </div>
            ) : (
              <>
                <div className="border-b border-border px-4 py-3">
                  <div className="text-sm font-bold text-foreground">{otherUser?.name || "Conversation"}</div>
                  {otherUser?.freelancerTitle && (
                    <div className="text-[11px] text-primary">{otherUser.freelancerTitle}</div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {messages.length === 0 ? (
                    <p className="text-center text-xs text-muted-foreground py-8">Start your discussion about the project.</p>
                  ) : (
                    messages.map((m) => {
                      const mine = Number(m.senderId) === Number(user?.id);
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[78%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                              mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                            }`}
                          >
                            {m.body}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={sendMessage} className="border-t border-border p-3 flex gap-2">
                  <input
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write a message about the job..."
                    className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={sending || !body.trim()}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
