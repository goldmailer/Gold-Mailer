import React, { useState } from "react";
import { Link, useLocation } from "wouter";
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
  Trophy,
  User as UserIcon,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth, getDashboardPath } from "@/contexts/AuthContext";
import { PayGigsLogo, DiamondIcon } from "@/components/PayGigsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatCurrency } from "@/lib/paygigs-api";
import { getCountryInfo } from "@/lib/countries";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function DashboardLayout({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}) {
  const { user, wallet, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const rawType = String(user?.accountType || "earner").toLowerCase();
  const accountType: "earner" | "advertiser" | "freelancer" | "hirer" =
    rawType === "advertiser"
      ? "advertiser"
      : rawType === "hirer"
        ? "hirer"
        : rawType === "freelancer"
          ? "freelancer"
          : "earner";

  const isAdvertiser = accountType === "advertiser";
  const isHirer = accountType === "hirer";
  const isFreelancer = accountType === "freelancer";
  const dashboardHref = getDashboardPath(accountType);

  // STRICTLY SEPARATED MENUS FOR ALL 4 ACCOUNT TYPES — ZERO CROSS-MIXING
  const navItems: NavItem[] = isHirer
    ? [
        { label: "Dashboard", href: "/hirer-dashboard", icon: LayoutDashboard },
        { label: "Post Project", href: "/post-project", icon: PlusCircle },
        { label: "Projects", href: "/projects", icon: ClipboardList },
        { label: "Contests", href: "/contests", icon: Trophy },
        { label: "Browse Freelancers", href: "/freelancers", icon: Users },
        { label: "Messages", href: "/messages", icon: MessageSquare },
        { label: "Deposit Funds", href: "/deposit", icon: ArrowDownToLine },
        { label: "Transactions", href: "/transactions", icon: Receipt },
        { label: "Reviews", href: "/reviews", icon: Star },
        { label: "Connections", href: "/followers", icon: UserPlus },
        { label: "Notifications", href: "/inbox", icon: Bell },
        { label: "Profile", href: "/profile", icon: UserIcon },
        { label: "Settings", href: "/settings", icon: Settings },
        { label: "Support", href: "/support", icon: Headphones },
      ]
    : isAdvertiser
      ? [
          { label: "Dashboard", href: "/advertiser-dashboard", icon: LayoutDashboard },
          { label: "Post Task", href: "/post-task", icon: PlusCircle },
          { label: "My Tasks", href: "/my-tasks", icon: ListChecks },
          { label: "Post Job", href: "/post-job", icon: Briefcase },
          { label: "My Jobs", href: "/my-jobs", icon: ClipboardList },
          { label: "Review Proof", href: "/my-tasks", icon: FileCheck },
          { label: "Wallet / Diamonds", href: "/wallet", icon: Wallet },
          { label: "Deposit", href: "/deposit", icon: ArrowDownToLine },
          { label: "Transactions", href: "/transactions", icon: Receipt },
          { label: "Reviews", href: "/reviews", icon: Star },
          { label: "Connections", href: "/followers", icon: UserPlus },
          { label: "Notifications", href: "/inbox", icon: Bell },
          { label: "Profile", href: "/profile", icon: UserIcon },
          { label: "Settings", href: "/settings", icon: Settings },
          { label: "Support", href: "/support", icon: Headphones },
        ]
      : isFreelancer
        ? [
            { label: "Dashboard", href: "/freelancer/dashboard", icon: LayoutDashboard },
            { label: "Projects", href: "/projects", icon: Briefcase },
            { label: "Contests", href: "/contests", icon: Trophy },
            { label: "Messages", href: "/messages", icon: MessageSquare },
            { label: "Earnings Wallet", href: "/wallet", icon: Wallet },
            { label: "Transactions", href: "/transactions", icon: Receipt },
            { label: "Reviews", href: "/reviews", icon: Star },
            { label: "Connections", href: "/followers", icon: UserPlus },
            { label: "Notifications", href: "/inbox", icon: Bell },
            { label: "Edit Services", href: "/freelancer/setup", icon: Settings },
            { label: "Support", href: "/support", icon: Headphones },
          ]
        : [
            { label: "Dashboard", href: "/earner-dashboard", icon: LayoutDashboard },
            { label: "Social Tasks", href: "/marketplace", icon: CheckSquare },
            { label: "Microjobs", href: "/microjobs", icon: Briefcase },
            { label: "Surveys & Offers", href: "/surveys", icon: ClipboardList },
            { label: "My Submissions", href: "/submissions", icon: FileCheck },
            { label: "Wallet / Diamonds", href: "/wallet", icon: Wallet },
            { label: "Withdraw", href: "/withdraw", icon: ArrowUpFromLine },
            { label: "Transactions", href: "/transactions", icon: Receipt },
            { label: "Reviews", href: "/reviews", icon: Star },
            { label: "Connections", href: "/followers", icon: UserPlus },
            { label: "Notifications", href: "/inbox", icon: Bell },
            { label: "Profile", href: "/profile", icon: UserIcon },
            { label: "Settings", href: "/settings", icon: Settings },
            { label: "Support", href: "/support", icon: Headphones },
          ];

  const mobileBottom: NavItem[] = isHirer
    ? [
        { label: "Freelancers", href: "/freelancers", icon: Users },
        { label: "Projects", href: "/projects", icon: Briefcase },
        { label: "Home", href: "/hirer-dashboard", icon: LayoutDashboard },
        { label: "Messages", href: "/messages", icon: MessageSquare },
        { label: "Profile", href: "/profile", icon: UserIcon },
      ]
    : isAdvertiser
      ? [
          { label: "Deposit", href: "/deposit", icon: ArrowDownToLine },
          { label: "My Tasks", href: "/my-tasks", icon: ListChecks },
          { label: "Home", href: "/advertiser-dashboard", icon: LayoutDashboard },
          { label: "My Jobs", href: "/my-jobs", icon: Briefcase },
          { label: "Profile", href: "/profile", icon: UserIcon },
        ]
      : isFreelancer
        ? [
            { label: "Projects", href: "/projects", icon: Briefcase },
            { label: "Messages", href: "/messages", icon: MessageSquare },
            { label: "Home", href: "/freelancer/dashboard", icon: LayoutDashboard },
            { label: "Wallet", href: "/wallet", icon: Wallet },
            { label: "Profile", href: "/freelancer/setup", icon: UserIcon },
          ]
        : [
            { label: "Withdraw", href: "/withdraw", icon: ArrowUpFromLine },
            { label: "Tasks", href: "/marketplace", icon: CheckSquare },
            { label: "Home", href: "/earner-dashboard", icon: LayoutDashboard },
            { label: "Surveys", href: "/surveys", icon: ClipboardList },
            { label: "Profile", href: "/profile", icon: UserIcon },
          ];

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    logout();
    setLocation("/login");
  };

  const countryInfo = getCountryInfo(user?.country || "US");
  const localCurrency = String(wallet?.currency || user?.preferredCurrency || countryInfo.currencyCode || "USD");
  const localRate = localCurrency === countryInfo.currencyCode ? countryInfo.exchangeRate : 1;

  const walletUsd = isAdvertiser || isHirer
    ? Number(user?.advertisingWallet || 0)
    : isFreelancer
      ? Number(user?.freelancerBalance || 0)
      : Number(user?.balance || 0);

  const approxLocal = isAdvertiser || isHirer
    ? Number(wallet?.advertiserLocalValue ?? walletUsd * (localRate || 1))
    : isFreelancer
      ? Number(wallet?.freelancerLocalBalance ?? walletUsd * (localRate || 1))
      : Number(wallet?.earnerLocalValue ?? walletUsd * (localRate || 1));

  const diamondsCount = isAdvertiser
    ? (wallet?.advertiserDiamonds ?? Math.max(0, Math.round(walletUsd * 1000)))
    : (wallet?.earnerDiamonds ?? Math.max(0, Math.round(walletUsd * 1000)));

  const roleLabel = isHirer
    ? "Hiring (Client)"
    : isAdvertiser
      ? "Advertiser Account"
      : isFreelancer
        ? "Freelancer Account"
        : "Earner Account";

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-4 border-b border-border">
        <Link href={dashboardHref}>
          <PayGigsLogo size="sm" />
        </Link>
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
          {roleLabel}
        </div>
        {isHirer || isFreelancer ? (
          <>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-bold tabular-nums text-foreground">
              <Wallet className="h-4 w-4 text-primary shrink-0" />
              <span>{formatCurrency(approxLocal, localCurrency)}</span>
            </div>
            <div className="text-[11px] font-medium text-muted-foreground">
              {isHirer ? "Hiring Balance" : "Freelancer Earnings"}
            </div>
          </>
        ) : (
          <>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-bold tabular-nums text-foreground">
              <DiamondIcon className="h-4 w-4 shrink-0" />
              <span>{diamondsCount.toLocaleString()} Diamonds</span>
            </div>
            <div className="text-[11px] font-medium text-muted-foreground tabular-nums">
              ≈ {formatCurrency(approxLocal, localCurrency)}
            </div>
          </>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location === item.href || (item.href !== "/" && location.startsWith(item.href + "/"));
          return (
            <Link
              key={`${item.label}-${item.href}`}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        {user?.isAdmin && (
          <div className="pt-2 mt-2 border-t border-border">
            <Link
              href="/admin"
              onClick={() => setDrawerOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span className="truncate">Admin Panel</span>
            </Link>
          </div>
        )}
      </nav>

      <div className="p-3 border-t border-border space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-muted-foreground">Theme</span>
          <ThemeToggle compact />
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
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
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              {title ? (
                <h1 className="text-sm sm:text-base font-bold truncate leading-tight">{title}</h1>
              ) : (
                <span className="lg:hidden">
                  <PayGigsLogo size="sm" />
                </span>
              )}
              {subtitle && <p className="text-[11px] text-muted-foreground truncate hidden sm:block">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <ThemeToggle compact />
            </div>
            <Link
              href="/support"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              title="Open PayGigs Support Center"
            >
              <Headphones className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Support</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-6 py-5 pb-28 lg:pb-10 max-w-7xl w-full mx-auto min-w-0">
          {children}
        </main>

        <nav
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-border pg-glass lg:hidden safe-bottom"
          aria-label="Mobile navigation"
        >
          <div className="grid grid-cols-5 h-[62px]">
            {mobileBottom.map((item) => {
              const Icon = item.icon;
              const active = location === item.href || (item.href !== "/" && location.startsWith(item.href + "/"));
              return (
                <Link
                  key={`${item.label}-${item.href}`}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors min-w-0 ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-primary" : ""}`} />
                  <span className="truncate max-w-full leading-tight">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
