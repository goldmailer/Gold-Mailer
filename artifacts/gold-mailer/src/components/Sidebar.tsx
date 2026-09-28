import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useLogout, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard, ArrowDownCircle,
  ArrowUpCircle, List, Settings, LogOut, Menu, X, User, Users, ArrowLeftRight, ClipboardList, Bell, BarChart2, BriefcaseBusiness, PlusCircle,
  Compass
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SupportChat } from "@/components/SupportChat";
import { NotificationBell } from "@/components/NotificationBell";
import { useLanguage } from "@/i18n/LanguageContext";
import { useLiveCurrency } from "@/lib/currency";
import { AdUnit } from "@/components/AdUnit";

export function Sidebar() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const { convert: convertCurrency } = useLiveCurrency(user?.country);
  const userBalanceConv = convertCurrency(Number(user?.balance ?? 0));

  const navItems = [
    { href: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { href: "/discover", label: "Discover Links", icon: Compass, badge: "Earn" },
    { href: "/inbox", label: "Inbox", icon: Bell, badge: unreadCount },
    { href: "/deposit", label: t("nav.deposit"), icon: ArrowDownCircle },
    { href: "/withdraw", label: t("nav.withdraw"), icon: ArrowUpCircle },
    { href: "/transactions", label: t("nav.transactions"), icon: List },
    { href: "/exchange", label: "Exchange", icon: ArrowLeftRight },
    { href: "/crypto", label: "Crypto Prices", icon: BarChart2 },
    { href: "/dashboard/surveys", label: "Paid Surveys", icon: ClipboardList },
    { href: "/tasks", label: "Browse Tasks", icon: ClipboardList },
    { href: "/post-task", label: "Post a Task", icon: PlusCircle },
    { href: "/my-tasks", label: "My Tasks", icon: BriefcaseBusiness },
    { href: "/submissions", label: "My Submissions", icon: BriefcaseBusiness },
    { href: "/referrals", label: t("nav.referrals"), icon: Users },
    { href: "/profile", label: "Social Accounts", icon: User },
    { href: "/settings", label: t("nav.settings"), icon: Settings },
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
      },
    },
  });

  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || user.email[0].toUpperCase()
    : "?";

  return (
    <>
      <button
        data-testid="button-menu-open"
        onClick={() => setOpen(true)}
        className="fixed top-4 left-4 z-40 p-2 rounded-xl bg-[#1a1a1a] border border-[#262626] text-white hover:border-[#00ff88]/50 transition-colors shadow-lg"
      >
        <Menu size={20} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 left-0 h-full z-50 w-72 bg-sidebar border-r border-sidebar-border flex flex-col transition-transform duration-300 ease-in-out ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
          <div className="flex items-center gap-2.5"><img src="/favicon.svg" alt="Task Nest" className="w-6 h-6 rounded-md" /><span className="text-white font-black text-lg tracking-wide">Task <span className="text-primary">Nest</span></span></div>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <button
              data-testid="button-menu-close"
              onClick={() => setOpen(false)}
              className="p-1 rounded text-muted-foreground hover:text-foreground"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <Link href="/settings" onClick={() => setOpen(false)}>
          <div className="flex items-center gap-3 px-4 py-4 border-b border-sidebar-border hover:bg-sidebar-accent/50 transition-colors cursor-pointer">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="avatar" className="w-10 h-10 rounded-full object-cover ring-2 ring-primary/30" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-sidebar-foreground truncate">
                {user?.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : "Profile"}
              </p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
              <p className="text-xs font-bold text-[#00ff88] mt-0.5 tabular-nums">
                ${Number(user?.balance ?? 0).toFixed(2)}
                {userBalanceConv.currencyCode !== "USD" && (
                  <span className="text-[10px] text-muted-foreground ml-1 font-normal">
                    (≈ {userBalanceConv.symbol}{userBalanceConv.formatted})
                  </span>
                )}
              </p>
            </div>
            <User size={14} className="text-muted-foreground shrink-0" />
          </div>
        </Link>

        <nav className="flex-1 overflow-y-auto py-2">
          {navItems.map(({ href, label, icon: Icon, badge }: any) => (
            <Link key={href} href={href} onClick={() => setOpen(false)}>
              <div
                data-testid={`nav-${href.replace("/", "")}`}
                className={`flex items-center gap-3 px-4 py-3 mx-2 rounded-lg cursor-pointer transition-all ${
                  location === href
                    ? "bg-primary/15 text-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                }`}
              >
                <div className="relative">
                  <Icon size={18} className={location === href ? "text-primary" : ""} />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center px-0.5 leading-none">
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </div>
                <span className="text-sm font-medium">{label}</span>
                {badge > 0 && (
                  <span className="ml-auto text-xs font-bold text-primary bg-primary/15 rounded-full px-1.5 py-0.5 leading-none">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </div>
            </Link>
          ))}
          <div className="px-3 py-4">
            <AdUnit placement="sidebar" zoneId={import.meta.env.VITE_MONETAG_ZONE_SIDEBAR || import.meta.env.VITE_MONETAG_ZONE_FOOTER || "284209"} size="sidebar" label="Sponsored" />
          </div>
        </nav>

        <div className="p-4 border-t border-sidebar-border">
          <Button
            data-testid="button-logout"
            variant="ghost"
            className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
          >
            <LogOut size={18} />
            <span>{t("nav.logOut")}</span>
          </Button>
        </div>
      </aside>

      <SupportChat />
    </>
  );
}
