import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X } from "lucide-react";
import { PayGigsLogo } from "@/components/PayGigsLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth, getDashboardPath } from "@/contexts/AuthContext";

const NAV_LINKS = [
  { label: "Freelancers", href: "/freelancers" },
  { label: "Jobs", href: "/jobs" },
  { label: "Tasks", href: "/tasks" },
  { label: "Support", href: "/support" },
];

export function PublicHeader() {
  const { user } = useAuth();
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const dashboardHref = getDashboardPath(user?.accountType);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="shrink-0" aria-label="PayGigs Home">
          <PayGigsLogo size="md" />
        </Link>

        <nav className="hidden md:flex items-center gap-6" aria-label="Primary">
          {NAV_LINKS.map((item) => {
            const active = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm font-semibold whitespace-nowrap transition-colors ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <ThemeToggle compact />
          </div>
          {user ? (
            <Link
              href={dashboardHref}
              className="rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 whitespace-nowrap"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline-flex rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                Get Started
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground md:hidden"
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-border bg-card px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted"
              >
                {item.label}
              </Link>
            ))}
            {!user && (
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:bg-muted"
              >
                Sign In
              </Link>
            )}
            <div className="mt-2 pt-2 border-t border-border flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Theme</span>
              <ThemeToggle compact />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  const { user } = useAuth();
  const acct = String(user?.accountType || "").toLowerCase();
  const showPostLink = !user || acct === "advertiser" || Boolean(user.isAdmin);
  return (
    <footer className="mt-16 border-t border-border bg-card/60">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <PayGigsLogo size="md" showSubtitle />
            <p className="text-xs leading-relaxed text-muted-foreground max-w-xs">
              Freelancing marketplace where clients hire freelancers online, post jobs and social media tasks, and earners earn from completing real gigs.
            </p>
            <p className="text-xs font-medium text-foreground">
              Support:{" "}
              <a href="mailto:partner@paygigs.online" className="text-primary hover:underline">
                partner@paygigs.online
              </a>
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-3">Marketplace</h3>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li><Link href="/freelancers" className="hover:text-primary">Hire Freelancers</Link></li>
              <li><Link href="/jobs" className="hover:text-primary">Freelance Jobs</Link></li>
              <li><Link href="/tasks" className="hover:text-primary">Social Media Tasks</Link></li>
              {showPostLink && (
                <li>
                  <Link href={user ? "/post-task" : "/register?type=advertiser"} className="hover:text-primary">
                    Post a Job or Task
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-3">Account</h3>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li><Link href="/register" className="hover:text-primary">Create Account</Link></li>
              <li><Link href="/login" className="hover:text-primary">Sign In</Link></li>
              <li><a href="/freelancer/setup" target="_blank" rel="noopener noreferrer" className="hover:text-primary">Become a Freelancer</a></li>
              <li><Link href="/support" className="hover:text-primary">Support Center</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-3">Legal &amp; Theme</h3>
            <ul className="space-y-2 text-xs text-muted-foreground mb-4">
              <li><Link href="/about" className="hover:text-primary">About PayGigs</Link></li>
              <li><Link href="/terms" className="hover:text-primary">Terms of Service</Link></li>
              <li><Link href="/privacy" className="hover:text-primary">Privacy Policy</Link></li>
            </ul>
            <ThemeToggle compact />
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
          <span>&copy; {new Date().getFullYear()} PayGigs (paygigs.online). All rights reserved.</span>
          <span>partner@paygigs.online</span>
        </div>
      </div>
    </footer>
  );
}

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicHeader />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
