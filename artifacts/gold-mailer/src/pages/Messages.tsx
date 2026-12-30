import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Briefcase, MessageSquare, Send } from "lucide-react";
import { useAuth, getDashboardPath } from "@/contexts/AuthContext";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

export default function Messages() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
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

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const dashboardHref = getDashboardPath(user?.accountType);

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
      const t = setInterval(() => loadConversation(activeOtherId), 6000);
      return () => clearInterval(t);
    }
  }, [activeOtherId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeOtherId]);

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

  const renderAvatar = (name?: string, url?: string | null) =>
    url ? (
      <img src={url} alt={name || "User"} className="h-9 w-9 rounded-full object-cover border border-border shrink-0" />
    ) : (
      <div className="h-9 w-9 rounded-full bg-primary/15 text-primary text-xs font-extrabold flex items-center justify-center shrink-0">
        {(name || "M").charAt(0).toUpperCase()}
      </div>
    );

  // Full-viewport chat layout (100dvh) — NO half-screen box, NO bottom nav cut-off on mobile!
  return (
    <div className="fixed inset-0 z-40 flex flex-col h-[100dvh] bg-background text-foreground overflow-hidden">
      {/* Top Bar — adapts between conversation list and open chat on mobile */}
      <header className="shrink-0 h-14 border-b border-border bg-card/95 backdrop-blur px-3 sm:px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {tab === "chat" && activeOtherId ? (
            <button
              type="button"
              onClick={() => setActiveOtherId(null)}
              className="md:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted"
              aria-label="Back to conversations"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLocation(dashboardHref)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted"
              aria-label="Back to dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          {tab === "chat" && activeOtherId && (
            <div className="flex items-center gap-2.5 min-w-0 md:hidden">
              {renderAvatar(otherUser?.name, otherUser?.avatarUrl)}
              <div className="min-w-0">
                <div className="text-sm font-bold text-foreground truncate leading-tight">
                  {otherUser?.name || "Conversation"}
                </div>
                {otherUser?.freelancerTitle && (
                  <div className="text-[10px] font-semibold text-primary truncate">
                    {otherUser.freelancerTitle}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className={tab === "chat" && activeOtherId ? "hidden md:block min-w-0" : "min-w-0"}>
            <h1 className="text-sm sm:text-base font-extrabold text-foreground truncate leading-tight">
              Messages &amp; Contracts
            </h1>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate hidden sm:block">
              Direct chat between Freelancers and Hiring (Client) accounts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab("chat")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold ${
              tab === "chat" ? "bg-primary text-primary-foreground" : "border border-border bg-background text-muted-foreground"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Messages</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("contracts")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold ${
              tab === "contracts" ? "bg-primary text-primary-foreground" : "border border-border bg-background text-muted-foreground"
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>{contracts.length}</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="shrink-0 mx-3 mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {tab === "contracts" ? (
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6">
          <div className="mx-auto max-w-4xl space-y-3">
            {contracts.length === 0 ? (
              <div className="pg-card p-10 text-center text-xs sm:text-sm text-muted-foreground">
                No contracts yet. Hire a freelancer or accept a project offer to start a contract.
              </div>
            ) : (
              contracts.map((c) => (
                <div key={c.id} className="pg-card p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-foreground">{c.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {c.role === "client" ? `Freelancer: ${c.freelancerName}` : `Client: ${c.clientName}`} ·{" "}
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
                        <button type="button" onClick={() => handleContractAction(c.id, "complete")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">Approve &amp; Complete</button>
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
        </main>
      ) : (
        <div className="flex-1 min-h-0 flex">
          {/* Conversation List — full screen on mobile when no chat selected, left sidebar on desktop */}
          <aside
            className={`${
              activeOtherId ? "hidden md:flex" : "flex"
            } flex-col w-full md:w-80 lg:w-96 shrink-0 border-r border-border bg-card/50 min-h-0`}
          >
            <div className="shrink-0 px-4 py-2.5 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Conversations ({threads.length})
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
              {threads.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <MessageSquare className="h-8 w-8 mx-auto text-muted-foreground/60" />
                  <p className="text-sm font-bold text-foreground">No conversations yet</p>
                  <p className="text-xs text-muted-foreground">
                    Message a freelancer or client to start discussing a project.
                  </p>
                </div>
              ) : (
                threads.map((t) => (
                  <button
                    key={t.otherUserId}
                    type="button"
                    onClick={() => setActiveOtherId(t.otherUserId)}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                      activeOtherId === t.otherUserId ? "bg-primary/10" : "hover:bg-muted/60"
                    }`}
                  >
                    {renderAvatar(t.name, t.avatarUrl)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-foreground truncate">{t.name}</span>
                        {t.unreadCount > 0 && (
                          <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                            {t.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{t.lastMessage}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Active Chat — full screen on mobile when open, right pane on desktop */}
          <section
            className={`${
              activeOtherId ? "flex" : "hidden md:flex"
            } flex-1 min-w-0 min-h-0 flex-col bg-background`}
          >
            {!activeOtherId ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground space-y-2">
                <MessageSquare className="h-10 w-10 text-muted-foreground/50" />
                <p className="text-sm font-bold text-foreground">Select a conversation</p>
                <p className="text-xs max-w-xs">
                  Choose a thread from the left or open a profile to send a message.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop chat header */}
                <div className="hidden md:flex shrink-0 items-center gap-3 border-b border-border bg-card/60 px-5 py-3">
                  {renderAvatar(otherUser?.name, otherUser?.avatarUrl)}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">
                      {otherUser?.name || "Conversation"}
                    </div>
                    {otherUser?.freelancerTitle && (
                      <div className="text-xs font-semibold text-primary truncate">
                        {otherUser.freelancerTitle}
                      </div>
                    )}
                  </div>
                </div>

                {/* Scrollable messages */}
                <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5">
                  {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center text-xs text-muted-foreground py-10">
                      Start your conversation below.
                    </div>
                  ) : (
                    messages.map((m) => {
                      const mine = Number(m.senderId) === Number(user?.id);
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                              mine
                                ? "bg-primary text-primary-foreground rounded-br-md"
                                : "bg-card border border-border text-foreground rounded-bl-md"
                            }`}
                          >
                            {m.body}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {/* Input pinned at bottom above mobile keyboard */}
                <form
                  onSubmit={sendMessage}
                  className="shrink-0 border-t border-border bg-card/95 backdrop-blur px-3 sm:px-4 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-2"
                >
                  <input
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 min-w-0 h-11 rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={sending || !body.trim()}
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-40 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
