import React, { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { Check, UserCheck, UserMinus, X } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { pgFetch } from "@/lib/paygigs-api";

export default function FollowersList({ mode }: { mode: "followers" | "following" }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, p1] = useRoute("/profile/:id/followers");
  const [, p2] = useRoute("/profile/:id/following");
  const targetUserId = Number(p1?.id || p2?.id || user?.id || 0);
  const isOwn = !p1?.id && !p2?.id || Number(targetUserId) === Number(user?.id);

  const [tab, setTab] = useState<"connections" | "requests">(mode === "following" ? "requests" : "connections");
  const [connections, setConnections] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [outgoing, setOutgoing] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const connRes = await pgFetch(`/api/connections?userId=${targetUserId}`).catch(() => ({ connections: [] }));
      setConnections(connRes.connections || []);
      if (isOwn) {
        const reqRes = await pgFetch("/api/connections/requests").catch(() => ({ incoming: [], outgoing: [] }));
        setIncoming(reqRes.incoming || []);
        setOutgoing(reqRes.outgoing || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [targetUserId, isOwn]);

  const handleAccept = async (requestId: number) => {
    try {
      await pgFetch(`/api/connections/${requestId}/accept`, { method: "POST" });
      toast({ title: "Connection accepted" });
      loadAll();
    } catch (e: any) {
      toast({ title: "Could not accept", description: e.message, variant: "destructive" });
    }
  };

  const handleDecline = async (requestId: number) => {
    try {
      await pgFetch(`/api/connections/${requestId}/decline`, { method: "POST" });
      setIncoming((prev) => prev.filter((r) => r.requestId !== requestId));
      toast({ title: "Request declined" });
    } catch (e: any) {
      toast({ title: "Could not decline", description: e.message, variant: "destructive" });
    }
  };

  const handleRemove = async (otherId: number) => {
    try {
      await pgFetch(`/api/connections/${otherId}`, { method: "DELETE" });
      setConnections((prev) => prev.filter((c) => c.id !== otherId));
      setOutgoing((prev) => prev.filter((c) => c.id !== otherId));
      toast({ title: "Connection removed" });
    } catch (e: any) {
      toast({ title: "Could not remove", description: e.message, variant: "destructive" });
    }
  };

  return (
    <DashboardLayout
      title="Connections"
      subtitle="Manage your PayGigs connections and pending requests"
    >
      <div className="flex gap-2 mb-4">
        <button
          type="button"
          onClick={() => setTab("connections")}
          className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
            tab === "connections" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"
          }`}
        >
          Connections ({connections.length})
        </button>
        {isOwn && (
          <button
            type="button"
            onClick={() => setTab("requests")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              tab === "requests" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"
            }`}
          >
            Requests ({incoming.length})
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => <div key={i} className="pg-card h-28 animate-pulse bg-muted/60" />)}
        </div>
      ) : tab === "connections" ? (
        connections.length === 0 ? (
          <div className="pg-card p-8 text-center text-xs text-muted-foreground">
            No connections yet. Visit a member&apos;s profile to send a connection request.
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
            {connections.map((person) => (
              <div key={person.id} className="pg-card p-2.5 flex flex-col items-center text-center gap-1.5 min-w-0">
                <Link
                  href={person.freelancerSlug ? `/freelancers/${person.freelancerSlug}` : `/profile/${person.id}`}
                  className="flex flex-col items-center gap-1.5 min-w-0 w-full"
                >
                  {person.avatarUrl ? (
                    <img src={person.avatarUrl} alt={person.name} className="h-11 w-11 rounded-full object-cover border border-border shrink-0" />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                      {(person.name || "U").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="w-full min-w-0">
                    <div className="text-[11px] sm:text-xs font-bold truncate">{person.name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">@{person.username}</div>
                  </div>
                </Link>
                {isOwn && (
                  <button
                    type="button"
                    onClick={() => handleRemove(person.id)}
                    className="inline-flex items-center justify-center gap-1 w-full rounded-lg border border-border px-2 py-1 text-[10px] font-bold text-muted-foreground hover:text-destructive hover:border-destructive/40 cursor-pointer"
                  >
                    <UserMinus className="h-3 w-3" /> Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Incoming Requests ({incoming.length})</h3>
            {incoming.length === 0 ? (
              <div className="pg-card p-6 text-center text-xs text-muted-foreground">No pending requests.</div>
            ) : (
              <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                {incoming.map((person) => (
                  <div key={person.requestId} className="pg-card p-2.5 flex flex-col items-center text-center gap-1.5 min-w-0">
                    <Link href={`/profile/${person.id}`} className="flex flex-col items-center gap-1 w-full min-w-0">
                      {person.avatarUrl ? (
                        <img src={person.avatarUrl} alt={person.name} className="h-11 w-11 rounded-full object-cover border border-border" />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                          {(person.name || "U").charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="text-[11px] font-bold truncate w-full">{person.name}</div>
                    </Link>
                    <div className="flex gap-1 w-full">
                      <button
                        type="button"
                        onClick={() => handleAccept(person.requestId)}
                        className="flex-1 inline-flex items-center justify-center rounded-lg bg-primary text-primary-foreground py-1 text-[10px] font-bold cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecline(person.requestId)}
                        className="flex-1 inline-flex items-center justify-center rounded-lg border border-border py-1 text-[10px] font-bold text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {outgoing.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Sent Requests ({outgoing.length})</h3>
              <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                {outgoing.map((person) => (
                  <div key={person.requestId} className="pg-card p-2.5 flex flex-col items-center text-center gap-1.5 min-w-0">
                    <Link href={`/profile/${person.id}`} className="flex flex-col items-center gap-1 w-full min-w-0">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                        {(person.name || "U").charAt(0).toUpperCase()}
                      </div>
                      <div className="text-[11px] font-bold truncate w-full">{person.name}</div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(person.id)}
                      className="inline-flex items-center justify-center gap-1 w-full rounded-lg border border-border px-2 py-1 text-[10px] font-bold text-muted-foreground cursor-pointer"
                    >
                      <UserCheck className="h-3 w-3" /> Cancel
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
