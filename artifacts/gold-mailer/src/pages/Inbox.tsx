import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { SupportChatInline } from "@/components/SupportChat";
import { useAuth } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Bell,
  CheckCheck,
  Megaphone,
  ShieldCheck,
  Gift,
  TrendingUp,
  Info,
  Mail,
  MessageCircle,
  LifeBuoy,
  RefreshCw,
  ArrowLeft,
  Sparkles,
} from "lucide-react";

type InboxMessage = {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
};

type ActiveTab = "support" | "inbox";
type SupportMode = "chattercom" | "assistant";

const CHATTERCOM_WORKSPACE_ID =
  import.meta.env.VITE_CHATTERCOM_WORKSPACE_ID || "ws_XdQreM4ln3WToSEWX60GmQNR";
const CHATTERCOM_EMBED_URL = `https://chattercomltd.vercel.app/?embed=1&workspaceId=${encodeURIComponent(
  CHATTERCOM_WORKSPACE_ID,
)}&open=1`;

const TYPE_ICONS: Record<string, { icon: any; color: string; bg: string }> = {
  announcement: { icon: Megaphone, color: "text-blue-400", bg: "bg-blue-500/10" },
  kyc: { icon: ShieldCheck, color: "text-amber-400", bg: "bg-amber-500/10" },
  reward: { icon: Gift, color: "text-primary", bg: "bg-primary/10" },
  staking: { icon: TrendingUp, color: "text-green-400", bg: "bg-green-500/10" },
  support: { icon: MessageCircle, color: "text-primary", bg: "bg-primary/10" },
  info: { icon: Info, color: "text-purple-400", bg: "bg-purple-500/10" },
};

function getTypeConfig(type: string) {
  return TYPE_ICONS[type] ?? TYPE_ICONS.info;
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

export default function Inbox({
  initialTab,
}: {
  initialTab?: ActiveTab;
} = {}) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const searchParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const queryTab = searchParams?.get("tab");

  const resolvedDefaultTab: ActiveTab =
    initialTab ||
    (queryTab === "support" || location.startsWith("/support") ? "support" : "inbox");

  const [activeTab, setActiveTab] = useState<ActiveTab>(resolvedDefaultTab);
  const [supportMode, setSupportMode] = useState<SupportMode>("chattercom");
  const [iframeKey, setIframeKey] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [markingAll, setMarkingAll] = useState(false);
  const [selected, setSelected] = useState<InboxMessage | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    } else if (location.startsWith("/support")) {
      setActiveTab("support");
    } else if (queryTab === "support") {
      setActiveTab("support");
    } else if (queryTab === "inbox") {
      setActiveTab("inbox");
    }
  }, [initialTab, location, queryTab]);

  const fetchMessages = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/inbox/messages", { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    fetchMessages();
  }, [user]);

  const markRead = async (id: number) => {
    await fetch(`/api/inbox/messages/${id}/read`, { method: "POST", credentials: "include" });
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, isRead: true } : m)));
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    await fetch("/api/inbox/read-all", { method: "POST", credentials: "include" });
    setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
    setMarkingAll(false);
  };

  const openMessage = (msg: InboxMessage) => {
    setSelected(msg);
    if (!msg.isRead) markRead(msg.id);
  };

  const handleChattercomLoad = () => {
    const postOpen = () => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          { type: "chattercom:open", tab: "chat" },
          "*",
        );
      } catch {}
    };
    postOpen();
    setTimeout(postOpen, 350);
  };

  const switchTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === "support") {
      if (location !== "/support") setLocation("/support");
    } else {
      if (user) {
        if (location !== "/inbox") setLocation("/inbox");
      }
    }
  };

  const unreadCount = messages.filter((m) => !m.isRead).length;

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10">
      {user ? (
        <Sidebar />
      ) : (
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-md border-b border-[#1a1a1a]">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
            <Link href="/" className="flex items-center gap-2.5 text-foreground">
              <ArrowLeft size={16} className="text-muted-foreground" />
              <img src="/favicon.svg?v=paygigs2" alt="PayGigs" className="h-8 w-8 rounded-xl" />
              <span className="text-base font-black tracking-tight">
                Pay<span className="text-primary">Gigs</span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation("/login")}
                className="text-foreground hover:text-foreground"
              >
                Sign in
              </Button>
              <Button
                size="sm"
                onClick={() => setLocation("/register")}
                className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black rounded-xl"
              >
                Start Earning
              </Button>
            </div>
          </div>
        </header>
      )}

      <main className={`${user ? "pt-20 md:pt-24" : "pt-6"} pb-28 max-w-4xl mx-auto px-4`}>
        {/* Page Header & In-App Tab Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
              {activeTab === "support" ? <LifeBuoy size={22} /> : <Bell size={22} />}
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight">
                {activeTab === "support" ? "Support Center" : "Inbox & Alerts"}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {activeTab === "support"
                  ? "Live agent support & help center powered by ChatterCom"
                  : unreadCount > 0
                  ? `${unreadCount} unread notification${unreadCount > 1 ? "s" : ""}`
                  : "All caught up with notifications and support replies"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#121216] border border-[#242429] p-1 rounded-2xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => switchTab("support")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === "support"
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <MessageCircle size={15} />
              <span>Support Center</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab("inbox")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === "inbox"
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Bell size={15} />
              <span>Inbox</span>
              {unreadCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                    activeTab === "inbox"
                      ? "bg-black text-primary"
                      : "bg-primary hover:bg-sky-600 text-primary-foreground"
                  }`}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* TAB 1: IN-APP SUPPORT CENTER (ChatterCom + AI Helper) */}
        {activeTab === "support" && (
          <div className="space-y-4">
            {/* Sub-switcher between Live ChatterCom Desk & PayGigs AI Helper */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111218] border border-[#242429] rounded-2xl px-4 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSupportMode("chattercom")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    supportMode === "chattercom"
                      ? "bg-primary/15 text-primary border border-primary/40"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <LifeBuoy size={14} />
                  <span>Live Support Chat (ChatterCom)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSupportMode("assistant")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    supportMode === "assistant"
                      ? "bg-primary/15 text-primary border border-primary/40"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Sparkles size={14} />
                  <span>Quick AI & Screenshot Helper</span>
                </button>
              </div>

              {supportMode === "chattercom" && (
                <button
                  type="button"
                  onClick={() => setIframeKey((k) => k + 1)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary transition cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Reload Chat</span>
                </button>
              )}
            </div>

            {supportMode === "chattercom" ? (
              <div className="rounded-2xl border border-[#242429] bg-[#0f1016] overflow-hidden shadow-2xl">
                <div className="bg-[#14151d] border-b border-[#242429] px-4 py-2.5 flex items-center justify-between text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                    </span>
                    <span className="font-bold text-foreground">PayGigs Support Center</span>
                    <span className="hidden sm:inline text-muted-foreground">• Replies sync to your Inbox</span>
                  </div>
                  <a
                    href="mailto:partner@paygigs.online?subject=PayGigs%20Support"
                    className="text-primary hover:underline font-medium"
                  >
                    partner@paygigs.online
                  </a>
                </div>
                <iframe
                  key={iframeKey}
                  ref={iframeRef}
                  src={CHATTERCOM_EMBED_URL}
                  title="PayGigs ChatterCom Support Center"
                  allow="clipboard-write"
                  onLoad={handleChattercomLoad}
                  className="w-full h-[640px] sm:h-[680px] border-0 bg-white"
                />
              </div>
            ) : (
              <SupportChatInline />
            )}
          </div>
        )}

        {/* TAB 2: IN-APP INBOX & NOTIFICATIONS */}
        {activeTab === "inbox" && (
          <div>
            {!user ? (
              <div className="text-center py-16 bg-card border border-border rounded-2xl px-6">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
                  <Mail size={30} />
                </div>
                <h2 className="text-xl font-bold mb-2">Sign in to view your Inbox</h2>
                <p className="text-sm text-muted-foreground mb-5 max-w-md mx-auto">
                  Account alerts, withdrawal notices, and synced support replies appear in your personal Inbox once signed in.
                </p>
                <div className="flex justify-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => switchTab("support")}
                  >
                    Open Support Center
                  </Button>
                  <Button
                    onClick={() => setLocation("/login")}
                    className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black"
                  >
                    Sign In
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {unreadCount > 0 && (
                  <div className="flex justify-end mb-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={markAllRead}
                      disabled={markingAll}
                      className="gap-2 text-xs"
                    >
                      <CheckCheck size={14} />
                      {markingAll ? "Marking..." : "Mark all read"}
                    </Button>
                  </div>
                )}

                {selected && (
                  <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setSelected(null)}
                  >
                    <div
                      className="w-full max-w-lg bg-card border border-border rounded-2xl overflow-hidden shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(() => {
                        const cfg = getTypeConfig(selected.type);
                        const Icon = cfg.icon;
                        return (
                          <>
                            <div className="p-6 border-b border-border">
                              <div className="flex items-start gap-4">
                                <div className={`w-10 h-10 rounded-xl ${cfg.bg} flex items-center justify-center shrink-0`}>
                                  <Icon size={20} className={cfg.color} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h2 className="font-bold text-lg leading-snug">{selected.title}</h2>
                                  <p className="text-xs text-muted-foreground mt-1">{timeAgo(selected.createdAt)}</p>
                                </div>
                              </div>
                            </div>
                            <div className="p-6">
                              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                                {selected.message}
                              </p>
                            </div>
                            <div className="px-6 pb-6 flex gap-2">
                              {selected.type === "support" && (
                                <Button
                                  variant="outline"
                                  className="flex-1"
                                  onClick={() => {
                                    setSelected(null);
                                    switchTab("support");
                                  }}
                                >
                                  Reply in Support Center
                                </Button>
                              )}
                              <Button className="flex-1" onClick={() => setSelected(null)}>
                                Close
                              </Button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {loading ? (
                  <div className="space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="bg-card border border-border rounded-xl p-4 flex items-start gap-3">
                        <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-3/4" />
                          <Skeleton className="h-3 w-full" />
                          <Skeleton className="h-3 w-1/2" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-16 bg-card border border-border rounded-2xl px-6">
                    <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                      <Mail size={36} className="text-muted-foreground" />
                    </div>
                    <h2 className="text-xl font-bold mb-2">No messages yet</h2>
                    <p className="text-sm text-muted-foreground mb-5">
                      Important updates, announcements, and ChatterCom support replies appear here.
                    </p>
                    <Button
                      onClick={() => switchTab("support")}
                      className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black gap-2"
                    >
                      <MessageCircle size={16} />
                      Open Support Center
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {messages.map((msg) => {
                      const cfg = getTypeConfig(msg.type);
                      const Icon = cfg.icon;
                      return (
                        <button
                          key={msg.id}
                          onClick={() => openMessage(msg)}
                          className={`w-full text-left bg-card border rounded-xl p-4 flex items-start gap-4 hover:border-primary/40 transition-all duration-200 group cursor-pointer ${
                            msg.isRead ? "border-border opacity-80" : "border-primary/30 bg-primary/5"
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-xl ${cfg.bg} flex items-center justify-center shrink-0 relative`}>
                            <Icon size={18} className={cfg.color} />
                            {!msg.isRead && (
                              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-primary border-2 border-background" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={`text-sm font-semibold leading-snug truncate ${
                                  !msg.isRead ? "text-foreground font-bold" : "text-foreground"
                                }`}
                              >
                                {msg.title}
                              </p>
                              <span className="text-xs text-muted-foreground shrink-0">{timeAgo(msg.createdAt)}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                              {msg.message}
                            </p>
                            {!msg.isRead && (
                              <span className="inline-block mt-2 text-xs font-bold text-primary">Tap to read</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
