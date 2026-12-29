import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Briefcase,
  Crown,
  LayoutDashboard,
  Menu,
  PlusCircle,
  Shield,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { PayGigsLogo } from "@/components/PayGigsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/contexts/AuthContext";

interface FreelanceShellProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function FreelanceShell({ title, subtitle, actions, children }: FreelanceShellProps) {
  const { user } = useAuth();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: "/projects", label: "Projects", icon: Briefcase },
    { href: "/contests", label: "Contests", icon: Trophy },
    { href: "/freelancers", label: "Freelancers", icon: Users },
    { href: "/freelancer/plans", label: "Plans", icon: Crown },
  ];

  const isActive = (href: string) =>
    location === href || location.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-border hover:bg-muted"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link href="/projects" className="flex items-center gap-2 shrink-0">
              <PayGigsLogo />
              <span className="hidden sm:inline text-[11px] font-bold uppercase tracking-wider text-primary border-l border-border pl-2">
                Marketplace
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      isActive(item.href)
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </Link>
                );
              })}
              {user?.isAdmin && (
                <Link
                  href="/admin/marketplace"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    isActive("/admin/marketplace")
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.accountType === "hirer" && (
              <Link
                href="/post-project"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Post Project
              </Link>
            )}
            {user ? (
              <>
                <Link
                  href={user.accountType === "hirer" ? "/hirer-dashboard" : "/freelancer/dashboard"}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted transition-colors"
                >
                  <LayoutDashboard className="h-3.5 w-3.5 text-primary" />
                  {user.accountType === "hirer" ? "Client Hub" : "Freelancer Hub"}
                </Link>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold"
              >
                Sign In
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] bg-card border-r border-border flex flex-col p-4">
            <div className="flex items-center justify-between mb-5">
              <PayGigsLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg border border-border"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold ${
                      isActive(item.href)
                        ? "bg-primary/15 text-primary"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              {user?.accountType === "hirer" && (
                <Link
                  href="/post-project"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold bg-primary text-primary-foreground mt-2"
                >
                  <PlusCircle className="h-4 w-4" />
                  Post Project
                </Link>
              )}
              {user && (
                <>
                  <Link
                    href="/freelancer/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold border border-border mt-2"
                  >
                    <LayoutDashboard className="h-4 w-4 text-primary" />
                    Freelancer Dashboard
                  </Link>
                  {user.accountType === "hirer" && (
                    <Link
                      href="/hirer-dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold border border-border mt-1"
                    >
                      <Briefcase className="h-4 w-4 text-primary" />
                      Client Dashboard
                    </Link>
                  )}
                  {user.isAdmin && (
                    <Link
                      href="/admin/marketplace"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold border border-border mt-1"
                    >
                      <Shield className="h-4 w-4 text-primary" />
                      Admin Marketplace
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 pb-12">
        {(title || actions) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="min-w-0">
              {title && (
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground truncate">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
