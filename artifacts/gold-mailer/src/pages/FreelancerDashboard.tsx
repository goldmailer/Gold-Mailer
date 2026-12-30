import React, { useEffect, useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Layers,
  Menu,
  MessageSquare,
  Send,
  Settings,
  Star,
  User as UserIcon,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PayGigsLogo } from "@/components/PayGigsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";
import { useToast } from "@/hooks/use-toast";
import { FreelancerMarketplaceHub } from "@/components/FreelancerMarketplaceHub";
import { ConnectionsPanel } from "@/components/ConnectionsPanel";
import { safeExternalUrl } from "@/lib/paygigs-api";

type FreelancerTab =
  | "dashboard"
  | "profile"
  | "services"
  | "orders"
  | "wallet"
  | "messages"
  | "reviews"
  | "settings";

const TABS: Array<{ id: FreelancerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "services", label: "Services", icon: Layers },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "wallet", label: "Earnings Wallet", icon: Wallet },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function FreelancerDashboard() {
  const { user, wallet, refreshUser, refreshWallet } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<FreelancerTab>("dashboard");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [profile, setProfile] = useState<any>(null);
  const [connStats, setConnStats] = useState<{ connectionsCount: number; pendingRequestsCount: number }>({ connectionsCount: 0, pendingRequestsCount: 0 });
  const [orders, setOrders] = useState<any[]>([]);
  const [reviewsData, setReviewsData] = useState<{ averageRating: number; totalReviews: number; reviews: any[] }>({
    averageRating: 0,
    totalReviews: 0,
    reviews: [],
  });
  const [threads, setThreads] = useState<any[]>([]);
  const [activeOtherId, setActiveOtherId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [loading, setLoading] = useState(true);

  const [actionNote, setActionNote] = useState("");
  const [activeOrderId, setActiveOrderId] = useState<number | null>(null);
  const [acting, setActing] = useState(false);

  const loadCore = async () => {
    setLoading(true);
    try {
      refreshWallet();
      const [fpRes, ctRes, thRes] = await Promise.all([
        pgFetch("/api/freelancers/me/profile").catch(() => ({ profile: null })),
        pgFetch("/api/contracts").catch(() => ({ contracts: [] })),
        pgFetch("/api/messages/threads").catch(() => ({ threads: [] })),
      ]);
      setProfile(fpRes?.profile || null);
      if (fpRes?.profile) {
        setConnStats({
          connectionsCount: Number(fpRes.profile.connectionsCount || 0),
          pendingRequestsCount: Number(fpRes.profile.pendingRequestsCount || 0),
        });
      }
      const allContracts = ctRes?.contracts || [];
      setOrders(allContracts.filter((c: any) => c.role === "freelancer"));
      setThreads(thRes?.threads || []);
      if (user?.id) {
        const rv = await pgFetch(`/api/reviews/user/${user.id}`).catch(() => null);
        if (rv) setReviewsData(rv);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    loadCore();
  }, [user?.id]);

  const loadConversation = async (otherId: number) => {
    setActiveOtherId(otherId);
    try {
      const res = await pgFetch(`/api/messages/threads/${otherId}`);
      setMessages(res?.messages || []);
    } catch (e: any) {
      toast({ title: "Could not load conversation", description: e.message, variant: "destructive" });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOtherId || !draft.trim()) return;
    setSendingMsg(true);
    try {
      await pgFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({ recipientId: activeOtherId, body: draft.trim() }),
      });
      setDraft("");
      await loadConversation(activeOtherId);
    } catch (err: any) {
      toast({ title: "Message blocked", description: err.message, variant: "destructive" });
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOrderAction = async (contractId: number, action: string) => {
    setActing(true);
    try {
      await pgFetch(`/api/contracts/${contractId}/action`, {
        method: "POST",
        body: JSON.stringify({ action, note: actionNote.trim() || undefined }),
      });
      setActionNote("");
      setActiveOrderId(null);
      toast({ title: "Order updated" });
      await loadCore();
      refreshUser();
    } catch (err: any) {
      toast({ title: "Action failed", description: err.message, variant: "destructive" });
    } finally {
      setActing(false);
    }
  };

  const currency = wallet?.currency || user?.preferredCurrency || "USD";
  const freelancerEarnings = Number(wallet?.freelancerLocalBalance ?? user?.freelancerBalance ?? 0);
  const activeOrders = orders.filter((o) => ["pending", "in_progress", "revision_requested", "delivered"].includes(o.status));
  const completedOrders = orders.filter((o) => o.status === "completed");
  const publicProfileHref = profile?.slug ? `/freelancers/${profile.slug}` : null;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-4 border-b border-border">
        <a href="/freelancer/dashboard" className="flex items-center gap-2 min-w-0">
          <PayGigsLogo size="sm" />
        </a>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-border">
        <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
          Freelancer Studio
        </div>
        <div className="mt-1 text-sm font-bold text-foreground truncate">
          {profile?.displayName || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "Freelancer"}
        </div>
        <div className="text-[11px] text-muted-foreground truncate">
          {profile?.title || "Set up your freelancer profile"}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setDrawerOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors text-left ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="mt-3 pt-3 border-t border-border space-y-1">
          <a
            href="/freelancer/setup"
            className="flex items-center gap-2.5 rounded-lg bg-secondary px-3 py-2 text-[13px] font-semibold text-secondary-foreground hover:opacity-90"
          >
            <Briefcase className="h-4 w-4 shrink-0" />
            <span className="truncate">{profile ? "Edit Freelancer Profile" : "Complete Setup"}</span>
          </a>
          {publicProfileHref && (
            <a
              href={publicProfileHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span className="truncate">View Public Profile</span>
            </a>
          )}
        </div>
      </nav>

      <div className="p-3 border-t border-border flex items-center justify-between">
        <span className="text-[11px] font-semibold text-muted-foreground">Theme</span>
        <ThemeToggle compact />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex overflow-x-clip">
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-border pg-glass sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-card border-r border-border shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-border pg-glass px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-lg border border-border p-1.5 text-foreground shrink-0"
              aria-label="Open freelancer menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate leading-tight">
                {TABS.find((t) => t.id === tab)?.label || "Freelancer Dashboard"}
              </h1>
              <p className="text-[11px] text-muted-foreground truncate hidden sm:block">
                Manage your services, bids, active orders, and client messages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-bold tabular-nums">
              {formatCurrency(freelancerEarnings, currency)}
            </span>
            <ThemeToggle compact />
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-6 py-5 pb-24 lg:pb-10 max-w-6xl w-full mx-auto min-w-0">
          {!profile && !loading && (
            <div className="pg-card p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-primary/40">
              <div>
                <h2 className="text-sm font-bold text-foreground">Complete Your Freelancer Profile</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Publish your skills, bio, portfolio, and rates so Freelancer Hiring accounts can find and hire you.
                </p>
              </div>
              <a
                href="/freelancer/setup"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
              >
                <Briefcase className="h-3.5 w-3.5" />
                Set Up Profile
              </a>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 pg-card animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {tab === "dashboard" && (
                <div className="space-y-6">
                  <FreelancerMarketplaceHub profile={profile} />
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="pg-card p-3.5">
                      <div className="text-xs text-muted-foreground">Earnings Wallet</div>
                      <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">
                        {formatCurrency(freelancerEarnings, currency)}
                      </div>
                      <button type="button" onClick={() => setTab("wallet")} className="text-[11px] font-semibold text-primary hover:underline">
                        View wallet
                      </button>
                    </div>
                    <div className="pg-card p-3.5">
                      <div className="text-xs text-muted-foreground">Active Orders</div>
                      <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">
                        {activeOrders.length}
                      </div>
                      <button type="button" onClick={() => setTab("orders")} className="text-[11px] font-semibold text-primary hover:underline">
                        Manage orders
                      </button>
                    </div>
                    <div className="pg-card p-3.5">
                      <div className="text-xs text-muted-foreground">Completed</div>
                      <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">
                        {completedOrders.length}
                      </div>
                      <span className="text-[11px] text-muted-foreground">Total delivered</span>
                    </div>
                    <div className="pg-card p-3.5">
                      <div className="text-xs text-muted-foreground">Rating</div>
                      <div className="mt-1.5 text-lg font-extrabold tabular-nums text-foreground">
                        {reviewsData.averageRating > 0 ? `${reviewsData.averageRating} ★` : "New"}
                      </div>
                      <span className="text-[11px] text-muted-foreground">{reviewsData.totalReviews} reviews</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <section className="pg-card p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-sm font-bold">Recent Orders</h2>
                        <button type="button" onClick={() => setTab("orders")} className="text-xs font-semibold text-primary hover:underline">
                          View all
                        </button>
                      </div>
                      {orders.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">No client orders yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {orders.slice(0, 5).map((o) => (
                            <div key={o.id} className="flex items-center justify-between rounded-lg border border-border p-2.5">
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{o.title}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  Client: {o.clientName} · {o.status.replace(/_/g, " ")}
                                </div>
                              </div>
                              <div className="text-xs font-bold tabular-nums shrink-0 ml-2">
                                {formatCurrency(o.budget, o.currency)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="pg-card p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-sm font-bold">Client Messages</h2>
                        <button type="button" onClick={() => setTab("messages")} className="text-xs font-semibold text-primary hover:underline">
                          Open chat
                        </button>
                      </div>
                      {threads.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">No messages from hiring accounts yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {threads.slice(0, 5).map((t) => (
                            <button
                              key={t.otherUserId}
                              type="button"
                              onClick={() => {
                                setTab("messages");
                                loadConversation(t.otherUserId);
                              }}
                              className="w-full flex items-center justify-between rounded-lg border border-border p-2.5 text-left hover:bg-muted/50"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{t.name}</div>
                                <div className="text-[11px] text-muted-foreground truncate">{t.lastMessage}</div>
                              </div>
                              {t.unreadCount > 0 && (
                                <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                                  {t.unreadCount}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {tab === "profile" && (
                <div className="space-y-4">
                  <div className="pg-card p-5 space-y-5">
                    {/* Profile Header */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        {(profile?.photoUrl || user?.avatarUrl) ? (
                          <img
                            src={profile?.photoUrl || user?.avatarUrl}
                            alt={profile?.name || user?.firstName || "Profile"}
                            className="h-16 w-16 rounded-full object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-secondary text-xl font-extrabold text-primary">
                            {(profile?.name || user?.firstName || user?.username || "F").charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="text-lg font-extrabold text-foreground truncate">
                            {profile?.name || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Freelancer Profile"}
                          </h2>
                          <p className="text-xs sm:text-sm font-semibold text-primary truncate">
                            {profile?.title || "Not configured yet"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            @{profile?.username || user?.username || "member"}
                            {profile?.country ? ` · ${profile.country}` : ""}
                            {profile?.availability ? ` · ${String(profile.availability).replace(/_/g, " ")}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {publicProfileHref && (
                          <a
                            href={publicProfileHref}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Public Page
                          </a>
                        )}
                        <a
                          href="/freelancer/setup"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90"
                        >
                          Edit Profile
                        </a>
                      </div>
                    </div>

                    {/* Live Stats Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-4 border-t border-border text-center">
                      <div className="rounded-xl bg-muted/40 p-2.5">
                        <div className="text-base font-extrabold text-foreground tabular-nums">{connStats.connectionsCount}</div>
                        <div className="text-[10px] font-semibold uppercase text-muted-foreground">Connections</div>
                      </div>
                      <div className="rounded-xl bg-muted/40 p-2.5">
                        <div className="text-base font-extrabold text-primary tabular-nums">{connStats.pendingRequestsCount}</div>
                        <div className="text-[10px] font-semibold uppercase text-muted-foreground">Requests</div>
                      </div>
                      <div className="rounded-xl bg-muted/40 p-2.5">
                        <div className="text-base font-extrabold text-foreground tabular-nums">{Number(profile?.followersCount || 0)}</div>
                        <div className="text-[10px] font-semibold uppercase text-muted-foreground">Followers</div>
                      </div>
                      <div className="rounded-xl bg-muted/40 p-2.5">
                        <div className="text-base font-extrabold text-foreground tabular-nums">{Number(profile?.followingCount || 0)}</div>
                        <div className="text-[10px] font-semibold uppercase text-muted-foreground">Following</div>
                      </div>
                      <div className="rounded-xl bg-muted/40 p-2.5 col-span-2 sm:col-span-1">
                        <div className="text-base font-extrabold text-foreground tabular-nums">{Number(profile?.completedJobs || completedOrders.length)}</div>
                        <div className="text-[10px] font-semibold uppercase text-muted-foreground">Completed</div>
                      </div>
                    </div>

                    {/* Bio & Core Info */}
                    <div className="space-y-3 pt-3 border-t border-border">
                      <div>
                        <div className="text-[11px] font-bold uppercase text-muted-foreground mb-1">About</div>
                        <p className="text-sm text-foreground whitespace-pre-line">{profile?.bio || "No bio added yet."}</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-border">
                        <div>
                          <span className="text-muted-foreground block">Category</span>
                          <span className="font-semibold">{profile?.category || "—"}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Availability</span>
                          <span className="font-semibold capitalize">{String(profile?.availability || "available").replace(/_/g, " ")}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Starting Price</span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(Number(profile?.startingPrice || 0), profile?.currency || currency)}
                          </span>
                        </div>
                      </div>

                      {Array.isArray(profile?.skills) && profile.skills.length > 0 && (
                        <div className="pt-2 border-t border-border">
                          <span className="text-muted-foreground text-xs block mb-1.5">Skills</span>
                          <div className="flex flex-wrap gap-1.5">
                            {profile.skills.map((sk: string, idx: number) => (
                              <span key={idx} className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
                                {sk}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {Array.isArray(profile?.languages) && profile.languages.length > 0 && (
                        <div className="pt-2 border-t border-border text-xs">
                          <span className="text-muted-foreground block">Languages</span>
                          <span className="font-semibold">{profile.languages.join(", ")}</span>
                        </div>
                      )}

                      {profile?.experience && (
                        <div className="pt-2 border-t border-border text-xs">
                          <span className="text-muted-foreground block mb-0.5">Experience &amp; Tools</span>
                          <p className="text-foreground whitespace-pre-line">{profile.experience}</p>
                        </div>
                      )}

                      {profile?.socialLinks && Object.values(profile.socialLinks).some(Boolean) && (
                        <div className="pt-2 border-t border-border">
                          <span className="text-muted-foreground text-xs block mb-1.5">Social Links</span>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(profile.socialLinks).map(([key, url]) => {
                              const safe = safeExternalUrl(url as string);
                              if (!safe) return null;
                              return (
                                <a
                                  key={key}
                                  href={safe}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold capitalize text-primary hover:bg-muted"
                                >
                                  {key} <ExternalLink className="h-3 w-3" />
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Interactive Connections & Requests Panel */}
                  <ConnectionsPanel onStatsChange={(stats) => setConnStats(stats)} />
                </div>
              )}

              {tab === "services" && (
                <div className="pg-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold">Your Services &amp; Skills</h2>
                      <p className="text-xs text-muted-foreground">Showcase what hiring clients can book you for.</p>
                    </div>
                    <a
                      href="/freelancer/setup"
                      className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90"
                    >
                      Manage Services
                    </a>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(Array.isArray(profile?.skills) ? profile.skills : []).length > 0 ? (
                      profile.skills.map((skill: string) => (
                        <span key={skill} className="rounded-lg border border-border bg-secondary/40 px-3 py-1.5 text-xs font-semibold">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground">No services or skills listed yet.</p>
                    )}
                  </div>
                  {Array.isArray(profile?.portfolio) && profile.portfolio.length > 0 && (
                    <div className="pt-3 border-t border-border">
                      <h3 className="text-sm font-bold mb-2">Portfolio Samples</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {profile.portfolio.map((item: any, idx: number) => (
                          <div key={idx} className="rounded-lg border border-border p-3">
                            <div className="text-xs font-bold">{item.title || `Project #${idx + 1}`}</div>
                            {item.description && <p className="text-[11px] text-muted-foreground mt-1">{item.description}</p>}
                            {item.url && (
                              <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-primary hover:underline mt-1 inline-block">
                                View work
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === "orders" && (
                <div className="space-y-3">
                  {orders.length === 0 ? (
                    <div className="pg-card p-8 text-center text-xs text-muted-foreground">
                      No freelance orders yet. Share your public profile to get hired.
                    </div>
                  ) : (
                    orders.map((o) => (
                      <div key={o.id} className="pg-card p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-bold">{o.title}</div>
                            <div className="text-xs text-muted-foreground">
                              Client: {o.clientName} · Status: <span className="font-semibold capitalize">{o.status.replace(/_/g, " ")}</span>
                            </div>
                          </div>
                          <div className="text-sm font-extrabold tabular-nums text-primary">
                            {formatCurrency(o.budget, o.currency)}
                          </div>
                        </div>
                        <p className="text-xs text-foreground whitespace-pre-line">{o.description}</p>
                        {o.revisionNote && (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-600 dark:text-amber-400">
                            Revision requested: {o.revisionNote}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                          {o.status === "pending" && (
                            <>
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => handleOrderAction(o.id, "accept")}
                                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                              >
                                Accept Order
                              </button>
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => handleOrderAction(o.id, "decline")}
                                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-destructive"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {["in_progress", "revision_requested"].includes(o.status) && (
                            <div className="w-full space-y-2">
                              {activeOrderId === o.id ? (
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    value={actionNote}
                                    onChange={(e) => setActionNote(e.target.value)}
                                    placeholder="Delivery note or link to completed work..."
                                    className="flex-1 rounded-lg border border-input bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
                                  />
                                  <button
                                    type="button"
                                    disabled={acting}
                                    onClick={() => handleOrderAction(o.id, "deliver")}
                                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                                  >
                                    Submit Delivery
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setActiveOrderId(o.id)}
                                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                                >
                                  Deliver Work
                                </button>
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setTab("messages");
                              loadConversation(o.clientId);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                          >
                            <MessageSquare className="h-3.5 w-3.5" /> Message Client
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === "wallet" && (
                <div className="pg-card p-6 space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground">Freelancer Earnings Balance</div>
                    <div className="mt-1 text-3xl font-extrabold tabular-nums text-foreground">
                      {formatCurrency(freelancerEarnings, currency)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Direct currency balance earned from completed freelance contracts.
                    </p>
                  </div>
                  <div className="border-t border-border pt-4">
                    <h3 className="text-sm font-bold mb-2">Completed Payout Orders</h3>
                    {completedOrders.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No completed freelance payouts yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {completedOrders.map((o) => (
                          <div key={o.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                            <div>
                              <div className="font-bold">{o.title}</div>
                              <div className="text-muted-foreground">Client: {o.clientName}</div>
                            </div>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              +{formatCurrency(o.budget, o.currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === "messages" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[460px]">
                  <div className="pg-card p-3 space-y-2 overflow-y-auto">
                    <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground px-1">
                      Hiring Clients
                    </div>
                    {threads.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">No client chats yet.</p>
                    ) : (
                      threads.map((t) => (
                        <button
                          key={t.otherUserId}
                          type="button"
                          onClick={() => loadConversation(t.otherUserId)}
                          className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                            activeOtherId === t.otherUserId ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"
                          }`}
                        >
                          <div className="text-xs font-bold truncate">{t.name}</div>
                          <div className="text-[11px] text-muted-foreground truncate">{t.lastMessage}</div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="md:col-span-2 pg-card flex flex-col overflow-hidden">
                    <div className="border-b border-border px-4 py-3 text-xs font-bold">
                      {activeOtherId
                        ? threads.find((t) => t.otherUserId === activeOtherId)?.name || "Conversation"
                        : "Select a hiring client to message"}
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[380px]">
                      {!activeOtherId ? (
                        <p className="text-center text-xs text-muted-foreground py-12">
                          Messages are strictly between you (Freelancer) and Freelancer Hiring accounts.
                        </p>
                      ) : messages.length === 0 ? (
                        <p className="text-center text-xs text-muted-foreground py-12">No messages yet. Say hello!</p>
                      ) : (
                        messages.map((m) => {
                          const mine = Number(m.senderId) === Number(user?.id);
                          return (
                            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                              <div
                                className={`max-w-[80%] rounded-xl px-3 py-2 text-xs ${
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
                    {activeOtherId && (
                      <form onSubmit={handleSendMessage} className="border-t border-border p-3 flex gap-2">
                        <input
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder="Write a message..."
                          className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-primary"
                        />
                        <button
                          type="submit"
                          disabled={sendingMsg || !draft.trim()}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" /> Send
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {tab === "reviews" && (
                <div className="pg-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold">Client Reviews</h2>
                      <p className="text-xs text-muted-foreground">
                        {reviewsData.totalReviews} reviews · Average {reviewsData.averageRating || 0} / 5
                      </p>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-primary" />
                  </div>
                  {reviewsData.reviews.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">No client reviews yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {reviewsData.reviews.map((r) => (
                        <div key={r.id} className="rounded-lg border border-border p-3 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold">{r.reviewer?.name || "Client"}</span>
                            <span className="font-bold text-amber-500">{"★".repeat(Math.max(1, Math.min(5, r.rating)))}</span>
                          </div>
                          {r.comment && <p className="text-xs text-muted-foreground">{r.comment}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === "settings" && (
                <div className="pg-card p-5 space-y-4">
                  <h2 className="text-base font-bold">Freelancer Settings</h2>
                  <p className="text-xs text-muted-foreground">
                    Update your hourly rate, starting price, availability, portfolio, and bio from the freelancer profile editor.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="/freelancer/setup"
                      className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                    >
                      Edit Freelancer Profile &amp; Availability
                    </a>
                    {publicProfileHref && (
                      <a
                        href={publicProfileHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-border px-4 py-2 text-xs font-semibold hover:bg-muted"
                      >
                        View Public Profile
                      </a>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>

        {/* Isolated Mobile Bottom Nav for Freelancer Studio */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-border pg-glass lg:hidden safe-bottom"
          aria-label="Freelancer navigation"
        >
          <div className="grid grid-cols-5 h-[62px]">
            {[
              TABS[0], // Dashboard
              TABS[3], // Orders
              TABS[5], // Messages
              TABS[4], // Wallet
              TABS[1], // Profile
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors min-w-0 ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate max-w-full leading-tight">{item.id === "wallet" ? "Wallet" : item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
