import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useLogout, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  Briefcase,
  CheckSquare,
  ClipboardList,
  FileCheck,
  Headphones,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  Receipt,
  Settings,
  Shield,
  Star,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { SupportChat } from "@/components/SupportChat";
import { NotificationBell } from "@/components/NotificationBell";
import { BottomNav } from "@/components/BottomNav";
import { PayGigsLogo, DiamondIcon } from "@/components/PayGigsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatCurrency } from "@/lib/paygigs-api";
import { getCountryInfo } from "@/lib/countries";

/**
 * Unified PayGigs navigation bar + drawer used by account pages
 * (Deposit, Withdraw, Transactions, PostTask, MyTasks, Profile, Settings, Surveys, etc.).
 * Strictly separates Advertiser / Hire vs Earner navigation and uses the
 * PayGigs light-blue/white & dark-glass theme everywhere.
 */
export function Sidebar() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user, wallet, logout } = useAuth();
  const [location] = useLocation();
  const queryClient = useQueryClient();

  const accountType = user?.accountType === "advertiser" ? "advertiser" : user?.accountType === "hirer" ? "hirer" : "earner";
  const isAdvertiser = accountType === "advertiser";
  const isHirer = accountType === "hirer";
  const dashboardHref = isHirer ? "/hirer-dashboard" : isAdvertiser ? "/advertiser-dashboard" : "/earner-dashboard";
  const freelancerHref = user?.hasFreelancerProfile ? "/freelancer/dashboard" : "/freelancer/setup";

  const quickLinks = isHirer
    ? [
        { href: "/hirer-dashboard", label: "Dashboard" },
        { href: "/post-project", label: "Post Project" },
        { href: "/contests", label: "Contests" },
        { href: "/projects", label: "Projects" },
        { href: "/freelancers", label: "Freelancers" },
        { href: "/messages", label: "Messages" },
        { href: "/wallet", label: "Wallet" },
        { href: "/deposit", label: "Deposit" },
      ]
    : isAdvertiser
      ? [
          { href: "/advertiser-dashboard", label: "Dashboard" },
          { href: "/post-task", label: "Post Task" },
          { href: "/my-tasks", label: "My Tasks" },
          { href: "/post-job", label: "Post Job" },
          { href: "/my-jobs", label: "My Jobs" },
          { href: "/wallet", label: "Wallet" },
          { href: "/deposit", label: "Deposit" },
        ]
      : [
          { href: "/earner-dashboard", label: "Dashboard" },
          { href: "/tasks", label: "Tasks" },
          { href: "/jobs", label: "Jobs" },
          { href: "/surveys", label: "Surveys" },
          { href: "/submissions", label: "Submissions" },
          { href: "/wallet", label: "Wallet" },
          { href: "/withdraw", label: "Withdraw" },
        ];

  const navItems = isHirer
    ? [
        { href: "/hirer-dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/post-project", label: "Post Project", icon: PlusCircle },
        { href: "/contests", label: "Contests", icon: Briefcase },
        { href: "/projects", label: "Projects", icon: ClipboardList },
        { href: "/freelancers", label: "Browse Freelancers", icon: Users },
        { href: "/messages", label: "Messages", icon: MessageSquare },
        { href: "/wallet", label: "Wallet / Diamonds", icon: Wallet },
        { href: "/deposit", label: "Deposit", icon: ArrowDownToLine },
        { href: "/transactions", label: "Transactions", icon: Receipt },
        { href: "/reviews", label: "Reviews", icon: Star },
        { href: "/followers", label: "Connections", icon: UserPlus },
        { href: "/inbox", label: "Notifications", icon: Bell, badge: unreadCount },
        { href: "/profile", label: "Profile", icon: UserIcon },
        { href: "/settings", label: "Settings", icon: Settings },
        { href: "/support", label: "Support", icon: Headphones },
      ]
    : isAdvertiser
      ? [
          { href: "/advertiser-dashboard", label: "Dashboard", icon: LayoutDashboard },
          { href: "/post-task", label: "Post Task", icon: PlusCircle },
          { href: "/my-tasks", label: "My Tasks", icon: ListChecks },
          { href: "/post-job", label: "Post Job", icon: Briefcase },
          { href: "/my-jobs", label: "My Jobs", icon: ClipboardList },
          { href: "/my-tasks", label: "Proof Submissions", icon: FileCheck },
          { href: "/wallet", label: "Wallet / Diamonds", icon: Wallet },
          { href: "/deposit", label: "Deposit", icon: ArrowDownToLine },
          { href: "/transactions", label: "Transactions", icon: Receipt },
          { href: "/reviews", label: "Reviews", icon: Star },
          { href: "/followers", label: "Connections", icon: UserPlus },
          { href: "/inbox", label: "Notifications", icon: Bell, badge: unreadCount },
          { href: "/profile", label: "Profile", icon: UserIcon },
          { href: "/settings", label: "Settings", icon: Settings },
          { href: "/support", label: "Support", icon: Headphones },
        ]
      : [
          { href: "/earner-dashboard", label: "Dashboard", icon: LayoutDashboard },
          { href: "/tasks", label: "Social Tasks", icon: CheckSquare },
          { href: "/jobs", label: "Jobs", icon: Briefcase },
          { href: "/surveys", label: "Surveys & Offers", icon: ClipboardList },
          { href: "/submissions", label: "My Submissions", icon: FileCheck },
          { href: "/wallet", label: "Wallet / Diamonds", icon: Wallet },
          { href: "/withdraw", label: "Withdraw", icon: ArrowUpFromLine },
          { href: "/transactions", label: "Transactions", icon: Receipt },
          { href: "/reviews", label: "Reviews", icon: Star },
          { href: "/followers", label: "Connections", icon: UserPlus },
          { href: "/inbox", label: "Notifications", icon: Bell, badge: unreadCount },
          { href: "/profile", label: "Profile", icon: UserIcon },
          { href: "/settings", label: "Settings", icon: Settings },
          { href: "/support", label: "Support", icon: Headphones },
        ];

  useEffect(() => {
    if (!user) return;
    const fetchUnread = () => {
      fetch("/api/inbox/unread-count", { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.count !== undefined) setUnreadCount(d.count);
        })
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

  const walletUsd = isAdvertiser || isHirer
    ? Number(user?.advertisingWallet || 0)
    : Number(user?.balance || 0);
  const diamondsCount = isAdvertiser || isHirer
    ? (wallet?.advertiserDiamonds ?? Math.max(0, Math.round(walletUsd * 1000)))
    : (wallet?.earnerDiamonds ?? Math.max(0, Math.round(walletUsd * 1000)));
  const countryInfo = getCountryInfo(user?.country || "US");
  const localCurrency = String(wallet?.currency || user?.preferredCurrency || countryInfo.currencyCode || "USD");
  const localRate = localCurrency === countryInfo.currencyCode ? countryInfo.exchangeRate : 1;
  const approxLocal = isAdvertiser || isHirer
    ? Number(wallet?.advertiserLocalValue ?? walletUsd * (localRate || 1))
    : Number(wallet?.earnerLocalValue ?? walletUsd * (localRate || 1));

  return (
    <>
      {/* Top Options Bar (Desktop + Mobile) */}
      <header className="fixed top-0 left-0 right-0 z-40 h-16 border-b border-border pg-glass px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-muted shrink-0"
            aria-label="Open PayGigs menu"
          >
            <Menu className="h-4 w-4" />
          </button>

          <Link href={dashboardHref} className="shrink-0">
            <PayGigsLogo size="sm" />
          </Link>

          <nav
            className="hidden lg:flex items-center gap-1 ml-2 overflow-x-auto no-scrollbar"
            aria-label="Quick navigation"
          >
            {quickLinks.map((item) => {
              const active =
                location === item.href ||
                (item.href !== "/" && location.startsWith(item.href + "/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user && (
            <Link
              href="/wallet"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-bold tabular-nums text-foreground hover:bg-muted"
              title="Open Wallet / Diamonds"
            >
              <DiamondIcon className="h-3.5 w-3.5" />
              <span>{diamondsCount.toLocaleString()}</span>
            </Link>
          )}
          <div className="hidden md:block">
            <ThemeToggle compact />
          </div>
          {user && <NotificationBell />}
          <Link
            href="/support"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
            title="PayGigs Support Center"
          >
            <Headphones className="h-3.5 w-3.5 text-primary" />
            <span className="hidden xl:inline">Support</span>
          </Link>
        </div>
      </header>

      {/* Slide-out Navigation Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[84vw] flex-col border-r border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <Link href={dashboardHref} onClick={() => setOpen(false)}>
                <PayGigsLogo size="sm" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {user && (
              <div className="border-b border-border px-4 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  {isHirer
                    ? "Freelancer Hiring Account"
                    : isAdvertiser
                      ? "Advertiser Account"
                      : "Earner Account"}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-bold tabular-nums text-foreground">
                  <DiamondIcon className="h-4 w-4 shrink-0" />
                  <span>{diamondsCount.toLocaleString()} Diamonds</span>
                </div>
                <div className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  ≈ {formatCurrency(approxLocal, localCurrency)}
                </div>
              </div>
            )}

            <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  location === item.href ||
                  (item.href !== "/" && location.startsWith(item.href + "/"));
                return (
                  <Link
                    key={`${item.label}-${item.href}`}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {Boolean((item as any).badge) && (
                      <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {(item as any).badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="mt-2 border-t border-border pt-2 space-y-1">
                <a
                  href={freelancerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg bg-secondary px-3 py-2 text-[13px] font-semibold text-secondary-foreground hover:opacity-90"
                >
                  <Briefcase className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {user?.hasFreelancerProfile
                      ? "Freelancer Dashboard"
                      : "Register Freelancer Profile"}
                  </span>
                </a>

                {user?.isAdmin && (
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Shield className="h-4 w-4 shrink-0" />
                    <span className="truncate">Admin Panel</span>
                  </Link>
                )}
              </div>
            </nav>

            <div className="border-t border-border p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  Theme
                </span>
                <ThemeToggle compact />
              </div>
              {user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Legacy open-support-chat event redirector (never renders a popup) */}
      <SupportChat />

      {/* Mobile Bottom Navigation */}
      <BottomNav />
    </>
  );
}
