import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Check,
  Clock,
  MessageSquare,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { pgFetch } from "@/lib/paygigs-api";

interface ConnectionUser {
  id: number;
  requestId?: number;
  connectionId?: number;
  name: string;
  username: string;
  avatarUrl?: string | null;
  accountType?: string;
  country?: string;
  freelancerSlug?: string | null;
  freelancerTitle?: string | null;
}

interface ConnectionsPanelProps {
  onStatsChange?: (stats: { connectionsCount: number; pendingRequestsCount: number }) => void;
}

export function ConnectionsPanel({ onStatsChange }: ConnectionsPanelProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const [activeTab, setActiveTab] = useState<"connections" | "requests" | "discover">("connections");
  const [connections, setConnections] = useState<ConnectionUser[]>([]);
  const [incoming, setIncoming] = useState<ConnectionUser[]>([]);
  const [outgoing, setOutgoing] = useState<ConnectionUser[]>([]);
  const [discoverList, setDiscoverList] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadAll = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [connRes, reqRes, frRes] = await Promise.all([
        pgFetch("/api/connections").catch(() => ({ connections: [] })),
        pgFetch("/api/connections/requests").catch(() => ({ incoming: [], outgoing: [] })),
        pgFetch("/api/freelancers?sort=newest").catch(() => ({ freelancers: [] })),
      ]);
      const nextConns = Array.isArray(connRes?.connections) ? connRes.connections : [];
      const nextIncoming = Array.isArray(reqRes?.incoming) ? reqRes.incoming : [];
      const nextOutgoing = Array.isArray(reqRes?.outgoing) ? reqRes.outgoing : [];
      setConnections(nextConns);
      setIncoming(nextIncoming);
      setOutgoing(nextOutgoing);
      setDiscoverList(Array.isArray(frRes?.freelancers) ? frRes.freelancers : []);
      onStatsChange?.({
        connectionsCount: nextConns.length,
        pendingRequestsCount: nextIncoming.length,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const connectedIds = useMemo(() => new Set(connections.map((c) => Number(c.id))), [connections]);
  const incomingByUserId = useMemo(() => {
    const map = new Map<number, ConnectionUser>();
    incoming.forEach((r) => map.set(Number(r.id), r));
    return map;
  }, [incoming]);
  const outgoingIds = useMemo(() => new Set(outgoing.map((r) => Number(r.id))), [outgoing]);

  const filteredDiscover = useMemo(() => {
    const q = search.trim().toLowerCase();
    return discoverList.filter((f) => {
      const uid = Number(f.userId);
      if (!uid || uid === Number(user?.id)) return false;
      if (!q) return true;
      const skills = Array.isArray(f.skills) ? f.skills.join(" ") : "";
      return `${f.name || ""} ${f.username || ""} ${f.title || ""} ${f.category || ""} ${skills}`
        .toLowerCase()
        .includes(q);
    });
  }, [discoverList, search, user?.id]);

  const handleSendRequest = async (targetUserId: number, displayName?: string) => {
    setBusyId(targetUserId);
    try {
      const res = await pgFetch("/api/connections/request", {
        method: "POST",
        body: JSON.stringify({ targetUserId }),
      });
      if (res?.status === "connected") {
        toast({ title: "Connected!", description: `You are now connected with ${displayName || "this member"}.` });
      } else {
        toast({ title: "Connection request sent", description: `Request sent to ${displayName || "this member"}.` });
      }
      await loadAll();
    } catch (err: any) {
      toast({ title: "Could not send request", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (requestId: number, targetUserId: number) => {
    setBusyId(targetUserId);
    try {
      await pgFetch(`/api/connections/${requestId}/accept`, { method: "POST" });
      toast({ title: "Connection accepted" });
      await loadAll();
    } catch (err: any) {
      toast({ title: "Could not accept request", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (requestId: number, targetUserId: number) => {
    setBusyId(targetUserId);
    try {
      await pgFetch(`/api/connections/${requestId}/decline`, { method: "POST" });
      toast({ title: "Request declined" });
      await loadAll();
    } catch (err: any) {
      toast({ title: "Could not decline request", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveOrCancel = async (targetUserId: number, wasConnected: boolean) => {
    setBusyId(targetUserId);
    try {
      await pgFetch(`/api/connections/${targetUserId}`, { method: "DELETE" });
      toast({ title: wasConnected ? "Connection removed" : "Request canceled" });
      await loadAll();
    } catch (err: any) {
      toast({ title: "Action failed", description: err.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const profileHref = (p: { id: number; freelancerSlug?: string | null }) =>
    p.freelancerSlug ? `/freelancers/${p.freelancerSlug}` : `/profile/${p.id}`;

  const renderAvatar = (name: string, avatarUrl?: string | null) =>
    avatarUrl ? (
      <img
        src={avatarUrl}
        alt={name}
        className="h-10 w-10 rounded-full object-cover border border-border shrink-0"
      />
    ) : (
      <div className="h-10 w-10 rounded-full bg-secondary text-primary font-extrabold text-sm flex items-center justify-center shrink-0">
        {(name || "M").charAt(0).toUpperCase()}
      </div>
    );

  return (
    <section className="pg-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-foreground flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Connections &amp; Requests
          </h3>
          <p className="text-xs text-muted-foreground">
            Connect with freelancers, clients, and PayGigs members.
          </p>
        </div>
        <Link
          href="/freelancers"
          className="text-xs font-bold text-primary hover:underline"
        >
          Browse All
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("connections")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
            activeTab === "connections"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          Connections ({connections.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("requests")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
            activeTab === "requests"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Requests ({incoming.length + outgoing.length})
          {incoming.length > 0 && (
            <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-black text-black">
              {incoming.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("discover")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
            activeTab === "discover"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" />
          Add Connection
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : activeTab === "connections" ? (
        connections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center space-y-2">
            <p className="text-sm font-bold text-foreground">No connections yet</p>
            <p className="text-xs text-muted-foreground">
              Send a connection request to start building your PayGigs network.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("discover")}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
            >
              <UserPlus className="h-3.5 w-3.5" /> Find People
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {connections.map((person) => (
              <div
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
              >
                <Link
                  href={profileHref(person)}
                  className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-90"
                >
                  {renderAvatar(person.name, person.avatarUrl)}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">{person.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {person.freelancerTitle || `@${person.username}`}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLocation(`/messages?user=${person.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-muted"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-primary" /> Message
                  </button>
                  <button
                    type="button"
                    disabled={busyId === person.id}
                    onClick={() => handleRemoveOrCancel(person.id, true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-destructive hover:border-destructive/40 disabled:opacity-50"
                    title="Remove connection"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === "requests" ? (
        incoming.length === 0 && outgoing.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No pending connection requests right now.
          </div>
        ) : (
          <div className="space-y-4">
            {incoming.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Incoming Requests ({incoming.length})
                </div>
                {incoming.map((req) => (
                  <div
                    key={req.requestId || req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3"
                  >
                    <Link
                      href={profileHref(req)}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      {renderAvatar(req.name, req.avatarUrl)}
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground truncate">{req.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {req.freelancerTitle || `@${req.username}`}
                        </div>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id || !req.requestId}
                        onClick={() => req.requestId && handleAccept(req.requestId, req.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id || !req.requestId}
                        onClick={() => req.requestId && handleDecline(req.requestId, req.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" /> Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {outgoing.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Sent Requests ({outgoing.length})
                </div>
                {outgoing.map((req) => (
                  <div
                    key={req.requestId || req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    <Link
                      href={profileHref(req)}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      {renderAvatar(req.name, req.avatarUrl)}
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground truncate">{req.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {req.freelancerTitle || `@${req.username}`}
                        </div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleRemoveOrCancel(req.id, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-destructive hover:border-destructive/40 disabled:opacity-50"
                    >
                      Cancel Request
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search freelancers by name, title, or skill..."
              className="w-full h-10 rounded-xl border border-input bg-background pl-9 pr-3 text-xs sm:text-sm outline-none focus:border-primary"
            />
          </div>

          {filteredDiscover.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No matching profiles found.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredDiscover.slice(0, 20).map((f) => {
                const uid = Number(f.userId);
                const isConnected = connectedIds.has(uid);
                const isSent = outgoingIds.has(uid);
                const incReq = incomingByUserId.get(uid);
                const href = f.slug ? `/freelancers/${f.slug}` : `/profile/${uid}`;

                return (
                  <div
                    key={uid}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    <Link href={href} className="flex items-center gap-3 min-w-0 flex-1">
                      {renderAvatar(f.name, f.photoUrl)}
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground truncate">{f.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {f.title || f.category || `@${f.username || `user_${uid}`}`}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isConnected ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <UserCheck className="h-3.5 w-3.5" /> Connected
                        </span>
                      ) : incReq && incReq.requestId ? (
                        <button
                          type="button"
                          disabled={busyId === uid}
                          onClick={() => handleAccept(incReq.requestId!, uid)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> Accept
                        </button>
                      ) : isSent ? (
                        <button
                          type="button"
                          disabled={busyId === uid}
                          onClick={() => handleRemoveOrCancel(uid, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
                        >
                          <Clock className="h-3.5 w-3.5" /> Pending
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === uid}
                          onClick={() => handleSendRequest(uid, f.name)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" /> Connect
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
