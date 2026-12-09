import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useLogout, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  ArrowDownCircle,
  ArrowUpCircle,
  List,
  Settings,
  LogOut,
  Menu,
  X,
  User,
  Users,
  ArrowLeftRight,
  ClipboardList,
  Bell,
  BarChart2,
  BriefcaseBusiness,
  PlusCircle,
  Compass,
  Layers,
  MessageCircle,
  ShieldCheck,
  ChevronRight,
  BarChart3,
  Briefcase,
  Megaphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SupportChat } from "@/components/SupportChat";
import { NotificationBell } from "@/components/NotificationBell";
import { useLanguage } from "@/i18n/LanguageContext";
import { useLiveCurrency } from "@/lib/currency";
import { AdUnit } from "@/components/AdUnit";
import { BottomNav } from "@/components/BottomNav";

export function Sidebar() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const { convert: convertCurrency } = useLiveCurrency(user?.country);
  const userBalanceConv = convertCurrency(Number(user?.balance ?? 0));

  const [accountMode, setAccountMode] = useState<"earning" | "advertising">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("tasknest_dashboard_mode");
      if (saved === "advertising" || saved === "earning") return saved;
    }
    return "earning";
  });

  useEffect(() => {
    const onModeChange = (e: any) => {
      const next = e?.detail;
      if (next === "advertising" || next === "earning") setAccountMode(next);
    };
    window.addEventListener("tasknest-dashboard-mode-change", onModeChange);
    return () => window.removeEventListener("tasknest-dashboard-mode-change", onModeChange);
  }, []);

  const switchAccountMode = (next: "earning" | "advertising") => {
    setAccountMode(next);
    try {
      localStorage.setItem("tasknest_dashboard_mode", next);
    } catch {}
    window.dispatchEvent(new CustomEvent("tasknest-dashboard-mode-change", { detail: next }));
  };

  const navItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/discover", label: "Discover", icon: Compass },
    { href: "/tasks", label: "Tasks Feed", icon: ClipboardList },
    { href: "/microjobs", label: "Microjobs Feed", icon: BriefcaseBusiness },
    { href: "/surveys", label: "Surveys & Offers", icon: Layers },
    { href: "/deposit", label: "Deposit", icon: ArrowDownCircle },
    { href: "/withdraw", label: "Withdraw", icon: ArrowUpCircle },
    { href: "/analysis", label: "Campaign Analysis", icon: BarChart3 },
    { href: "/support", label: "Support Center", icon: MessageCircle },
    { href: "/inbox", label: "Inbox", icon: Bell, badge: unreadCount },
    { href: "/transactions", label: t("nav.transactions") || "Transactions", icon: List },
    { href: "/exchange", label: "Exchange", icon: ArrowLeftRight },
    { href: "/crypto", label: "Crypto Prices", icon: BarChart2 },
    { href: "/post-task", label: "Post a Task", icon: PlusCircle },
    { href: "/post-microjob", label: "Post a Microjob", icon: PlusCircle },
    { href: "/my-tasks", label: "My Campaigns", icon: BriefcaseBusiness },
    { href: "/submissions", label: "My Submissions", icon: BriefcaseBusiness },
    { href: "/referrals", label: (t("nav.referrals") || "Referrals") + " (+$0.0015)", icon: Users },
    { href: "/profile", label: "Social Profile", icon: User },
    { href: "/settings", label: t("nav.settings") || "Settings", icon: Settings },
  ];

  useEffect(() => {
    if (!user) return;
    const fetchUnread = () => {
      fetch("/api/inbox/unread-count", { credentials: "include" })
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d?.count !== undefined) setUnreadCount(d.count); })
        .catch(() => {});
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 60000);
    return () => clearInterval(interval);
  }, [user]);

  const logoutMutation = useLogout({
    mutation: {
      onSuccess: () => {
        logout();
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        window.location.href = "/";
      },
    },
  });

  const handleLogout = () => {
    logoutMutation.mutate();
    logout();
    window.location.href = "/";
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || user.email[0].toUpperCase()
    : "?";

  return (
    <>
      {/* DESKTOP TOP OPTIONS BAR: Every option accessible on desktop */}
      <header className="hidden md:flex fixed top-0 left-0 right-0 z-40 h-16 bg-[#0c0c0c]/95 backdrop-blur-md border-b border-[#222222] px-4 lg:px-6 items-center justify-between text-white">
        {/* Brand */}
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="flex items-center gap-2 cursor-pointer">
            <img src="/favicon.svg" alt="Task Nest" className="w-7 h-7 rounded-lg" />
            <span className="text-white font-black text-lg tracking-tight">
              Task <span className="text-[#00ff88]">Nest</span>
            </span>
          </Link>

          {/* Quick links */}
          <nav className="flex items-center gap-1 xl:gap-2 ml-4 overflow-x-auto py-1 max-w-2xl lg:max-w-3xl no-scrollbar">
            <Link
              href="/dashboard"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/dashboard" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Dashboard
            </Link>
            <Link
              href="/discover"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/discover" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Discover
            </Link>
            <Link
              href="/tasks"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/tasks" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Tasks
            </Link>
            <Link
              href="/microjobs"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/microjobs" ? "bg-cyan-400/15 text-cyan-400" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Microjobs
            </Link>
            <Link
              href="/surveys"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/surveys" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Surveys
            </Link>
            <Link
              href="/deposit"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/deposit" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Deposit
            </Link>
            <Link
              href="/withdraw"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/withdraw" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Withdraw
            </Link>
            <Link
              href="/exchange"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/exchange" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Exchange
            </Link>
            <Link
              href="/referrals"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/referrals" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Referrals (+$0.0015)
            </Link>
            <Link
              href="/profile"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/profile" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Socials
            </Link>
            <Link
              href="/settings"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/settings" ? "bg-[#00ff88]/15 text-[#00ff88]" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Settings
            </Link>
            <Link
              href="/analysis"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                location === "/analysis" ? "bg-amber-400/15 text-amber-300" : "text-zinc-300 hover:text-white hover:bg-white/5"
              }`}
            >
              Analysis
            </Link>
          </nav>
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-3">
          {/* Live Support Center link in Top Options Bar */}
          <Link
            href="/support"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-sm ${
              location.startsWith("/support")
                ? "border-[#00ff88] bg-[#00ff88] text-black shadow-[#00ff88]/20"
                : "border-[#00ff88]/40 bg-[#00ff88]/10 text-[#00ff88] hover:bg-[#00ff88]/20 shadow-[#00ff88]/10"
            }`}
            title="Open Support Center"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-current"></span>
            </span>
            <MessageCircle size={14} />
            <span>Support</span>
          </Link>

          <Link href="/inbox" className="relative p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition">
            <Bell size={16} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-primary text-black text-[10px] font-black rounded-full flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Link>

          {/* User balance badge */}
          <Link href="/dashboard" className="px-3 py-1 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] text-right cursor-pointer hover:border-[#00ff88]/40 transition">
            <p className="text-[10px] text-zinc-400 font-medium">Balance ({userBalanceConv.currencyCode})</p>
            <p className="text-xs font-black text-[#00ff88] tabular-nums leading-none">
              {userBalanceConv.symbol}{userBalanceConv.formatted}
            </p>
          </Link>

          {/* All Options Hamburger Drawer for Full Desktop Sidebar view */}
          <button
            onClick={() => setOpen(true)}
            className="p-2 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] text-white hover:border-[#00ff88]/50 transition cursor-pointer"
            title="View All Menu Options"
          >
            <Menu size={18} />
          </button>

          {/* Direct Desktop Logout Button */}
          <Button
            size="sm"
            variant="ghost"
            onClick={handleLogout}
            className="text-red-400 hover:text-red-300 hover:bg-red-500/10 font-bold text-xs gap-1.5 px-3 h-8"
          >
            <LogOut size={14} />
            <span>Log Out</span>
          </Button>
        </div>
      </header>

      {/* MOBILE HAMBURGER MENU BUTTON */}
      <button
        data-testid="button-menu-open"
        onClick={() => setOpen(true)}
        className="fixed top-4 left-4 z-40 p-2 rounded-xl bg-[#1a1a1a] border border-[#262626] text-white hover:border-[#00ff88]/50 transition-colors shadow-lg md:hidden"
      >
        <Menu size={20} />
      </button>

      {/* MOBILE TOP RIGHT OPTIONS: Discover + In-App Support */}
      <div className="fixed top-4 right-4 z-40 flex items-center gap-2 md:hidden">
        <Link
          href="/discover"
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold shadow-lg transition-all ${
            location.startsWith("/discover")
              ? "bg-[#00ff88] text-black border-[#00ff88]"
              : "bg-[#141620] hover:bg-[#1a1d2c] border-[#262626] text-zinc-200 hover:border-[#00ff88]/40"
          }`}
          aria-label="Open Discover"
        >
          <Compass size={14} className={location.startsWith("/discover") ? "text-black" : "text-[#00ff88]"} />
          <span>Discover</span>
        </Link>

        <Link
          href="/support"
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold shadow-lg transition-all ${
            location.startsWith("/support")
              ? "bg-[#00ff88] text-black border-[#00ff88]"
              : "bg-[#141620] hover:bg-[#1a1d2c] border-[#00ff88]/40 text-[#00ff88]"
          }`}
          aria-label="Open Support Center"
        >
          <MessageCircle size={15} />
          <span>Support</span>
        </Link>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      {/* FULL SLIDE-OUT ASIDE (Mobile & Desktop Full Menu) */}
      <aside
        className={`fixed top-0 left-0 h-full z-[80] w-80 max-w-[85vw] bg-[#0f0f0f] border-r border-[#242424] flex flex-col transition-transform duration-300 ease-in-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#242424] shrink-0">
          <div className="flex items-center gap-2.5">
            <img src="/favicon.svg" alt="Task Nest" className="w-6 h-6 rounded-md" />
            <span className="text-white font-black text-lg tracking-wide">
              Task <span className="text-[#00ff88]">Nest</span>
            </span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <button
              data-testid="button-menu-close"
              onClick={() => setOpen(false)}
              className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* User Card */}
        <Link href="/settings" onClick={() => setOpen(false)}>
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#242424] hover:bg-white/5 transition-colors cursor-pointer shrink-0">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="avatar" className="w-10 h-10 rounded-full object-cover ring-2 ring-[#00ff88]/30" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#00ff88]/20 flex items-center justify-center text-[#00ff88] font-bold text-sm">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {user?.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : "My Profile"}
              </p>
              <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
              <p className="text-xs font-bold text-[#00ff88] mt-0.5 tabular-nums">
                {userBalanceConv.symbol}{userBalanceConv.formatted} {userBalanceConv.currencyCode}
              </p>
            </div>
            <User size={14} className="text-zinc-500 shrink-0" />
          </div>
        </Link>

        {/* Account Mode Switcher in Options Bar */}
        <div className="px-3 pt-3 pb-1 shrink-0">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#161616] border border-[#262626] gap-1">
            <button
              type="button"
              onClick={() => switchAccountMode("earning")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                accountMode === "earning"
                  ? "bg-[#00ff88] text-black shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Briefcase size={12} /> Earning
            </button>
            <button
              type="button"
              onClick={() => switchAccountMode("advertising")}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                accountMode === "advertising"
                  ? "bg-amber-400 text-black shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Megaphone size={12} /> Advertising
            </button>
          </div>
        </div>

        {/* Support Center Button at top of options */}
        <div className="p-3 border-b border-[#242424] shrink-0">
          <button
            onClick={() => {
              setOpen(false);
              setLocation("/support");
            }}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500/20 to-[#00ff88]/15 border border-[#00ff88]/40 text-white font-extrabold text-xs hover:border-[#00ff88] hover:bg-[#00ff88]/25 transition cursor-pointer shadow-md shadow-[#00ff88]/10"
          >
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00ff88]"></span>
              </span>
              <MessageCircle size={16} className="text-[#00ff88]" />
              <span>Support Center</span>
            </div>
            <span className="text-[9px] font-black uppercase tracking-wider text-black bg-[#00ff88] px-2 py-0.5 rounded-full">
              24/7 Live
            </span>
          </button>
        </div>

        {/* Scrollable Navigation - All Options Visible */}
        <nav className="flex-1 overflow-y-auto py-2 space-y-0.5">
          <p className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            Platform Menu (All Options)
          </p>
          {navItems.map(({ href, label, icon: Icon, badge }: any) => (
            <Link key={href} href={href} onClick={() => setOpen(false)}>
              <div
                data-testid={`nav-${href.replace("/", "")}`}
                className={`flex items-center gap-3 px-4 py-2.5 mx-2 rounded-xl cursor-pointer transition-all ${
                  location === href
                    ? "bg-[#00ff88]/15 text-[#00ff88] font-bold"
                    : "text-zinc-300 hover:text-white hover:bg-white/5"
                }`}
              >
                <div className="relative">
                  <Icon size={17} className={location === href ? "text-[#00ff88]" : "text-zinc-400"} />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] rounded-full bg-primary text-black text-[9px] font-bold flex items-center justify-center px-0.5 leading-none">
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold">{label}</span>
                {badge > 0 && (
                  <span className="ml-auto text-xs font-bold text-black bg-[#00ff88] rounded-full px-2 py-0.2 leading-none">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </div>
            </Link>
          ))}
          <div className="px-3 py-3">
            <AdUnit placement="sidebar" zoneId={import.meta.env.VITE_MONETAG_ZONE_SIDEBAR || import.meta.env.VITE_MONETAG_ZONE_FOOTER || "284209"} size="sidebar" label="Sponsored" />
          </div>
        </nav>

        {/* Bottom Section - Logout button clearly accessible, padded from bottom nav */}
        <div className="p-4 pb-28 md:pb-6 border-t border-[#242424] bg-[#0c0c0c] shrink-0">
          <Button
            data-testid="button-logout"
            variant="ghost"
            className="w-full justify-start gap-3 text-red-400 hover:text-red-300 hover:bg-red-500/10 font-bold border border-red-500/20 rounded-xl h-11"
            onClick={handleLogout}
            disabled={logoutMutation.isPending}
          >
            <LogOut size={18} />
            <span>{t("nav.logOut") || "Log Out"}</span>
          </Button>
        </div>
      </aside>

      <SupportChat />
      <BottomNav />
    </>
  );
}
