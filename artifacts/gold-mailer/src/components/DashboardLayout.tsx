import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Briefcase,
  CheckSquare,
  CreditCard,
  Headphones,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  Settings,
  Shield,
  Star,
  User as UserIcon,
  UserPlus,
  Users,
  Wallet,
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  Receipt,
  Bell,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PayGigsLogo, DiamondIcon } from "@/components/PayGigsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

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
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdvertiser = user?.accountType === "advertiser";

  // STRICTLY SEPARATED MENUS — Advertiser / Hire vs Earner
  const navItems: NavItem[] = isAdvertiser
    ? [
        { label: "Advertiser Dashboard", href: "/advertiser-dashboard", icon: LayoutDashboard },
        { label: "Post a Job", href: "/post-job", icon: Briefcase },
        { label: "Post a Task", href: "/post-task", icon: PlusCircle },
        { label: "My Posted Tasks", href: "/my-tasks", icon: ListChecks },
        { label: "Browse Freelancers", href: "/freelancers", icon: Users },
        { label: "Messages", href: "/messages", icon: MessageSquare },
        { label: "Wallet / Diamonds", href: "/wallet", icon: Wallet },
        { label: "Deposit", href: "/deposit", icon: ArrowDownToLine },
        { label: "Transactions", href: "/transactions", icon: Receipt },
        { label: "Reviews", href: "/reviews", icon: Star },
        { label: "Notifications", href: "/inbox", icon: Bell },
        { label: "Profile", href: "/profile", icon: UserIcon },
        { label: "Settings", href: "/settings", icon: Settings },
        { label: "Support Center", href: "/support", icon: Headphones },
      ]
    : [
        { label: "Earner Dashboard", href: "/earner-dashboard", icon: LayoutDashboard },
        { label: "Social Tasks", href: "/tasks", icon: CheckSquare },
        { label: "Freelance Jobs", href: "/jobs", icon: Briefcase },
        { label: "Browse Freelancers", href: "/freelancers", icon: Users },
        { label: "Wallet / Diamonds", href: "/wallet", icon: Wallet },
        { label: "Withdraw", href: "/withdraw", icon: ArrowUpFromLine },
        { label: "Transactions", href: "/transactions", icon: Receipt },
        { label: "Reviews", href: "/reviews", icon: Star },
        { label: "Followers", href: "/followers", icon: UserPlus },
        { label: "Notifications", href: "/inbox", icon: Bell },
        { label: "Profile", href: "/profile", icon: UserIcon },
        { label: "Settings", href: "/settings", icon: Settings },
        { label: "Support Center", href: "/support", icon: Headphones },
      ];

  // Mobile bottom nav strictly separated by account type, Home/Dashboard in middle
  const mobileBottom: NavItem[] = isAdvertiser
    ? [
        { label: "Profile", href: "/profile", icon: UserIcon },
        { label: "My Tasks", href: "/my-tasks", icon: ListChecks },
        { label: "Home", href: "/advertiser-dashboard", icon: LayoutDashboard },
        { label: "Deposit", href: "/deposit", icon: CreditCard },
        { label: "History", href: "/transactions", icon: Receipt },
      ]
    : [
        { label: "Withdraw", href: "/withdraw", icon: ArrowUpFromLine },
        { label: "Profile", href: "/profile", icon: UserIcon },
        { label: "Home", href: "/earner-dashboard", icon: LayoutDashboard },
        { label: "Tasks", href: "/tasks", icon: CheckSquare },
        { label: "Jobs", href: "/jobs", icon: Briefcase },
      ];

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    logout();
    setLocation("/login");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-4 border-b border-border">
        <Link href={isAdvertiser ? "/advertiser-dashboard" : "/earner-dashboard"}>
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
          {isAdvertiser ? "Advertiser / Hire Account" : "Earner Account"}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-sm font-bold tabular-nums text-foreground">
          <DiamondIcon className="h-4 w-4 shrink-0" />
          <span>
            {isAdvertiser
              ? Math.round((Number(user?.advertisingWallet || 0)) * 1000).toLocaleString()
              : Math.round((Number(user?.balance || 0)) * 1000).toLocaleString()}{" "}
            Diamonds
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location === item.href || (item.href !== "/" && location.startsWith(item.href + "/"));
          return (
            <Link
              key={item.href}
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

        <div className="pt-2 mt-2 border-t border-border">
          <Link
            href="/register-freelancer"
            onClick={() => setDrawerOpen(false)}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
              location === "/register-freelancer"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:opacity-90"
            }`}
          >
            <Briefcase className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {user?.hasFreelancerProfile ? "Freelancer Profile" : "Register Freelancer"}
            </span>
          </Link>

          {user?.hasFreelancerProfile && (
            <Link
              href="/messages"
              onClick={() => setDrawerOpen(false)}
              className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span className="truncate">Freelancer Messages</span>
            </Link>
          )}

          {user?.isAdmin && (
            <Link
              href="/admin"
              onClick={() => setDrawerOpen(false)}
              className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span className="truncate">Admin Panel</span>
            </Link>
          )}
        </div>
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
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-border pg-glass sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-68 max-w-[82vw] h-full bg-card border-r border-border">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-border pg-glass px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-lg border border-border p-1.5 text-foreground"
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
              title="Open full PayGigs Support Center"
            >
              <Headphones className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Support</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-border pg-glass lg:hidden safe-bottom"
          aria-label="Mobile navigation"
        >
          <div className="grid grid-cols-5 h-15">
            {mobileBottom.map((item) => {
              const Icon = item.icon;
              const active = location === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className={`h-4.5 w-4.5 ${active ? "text-primary" : ""}`} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
