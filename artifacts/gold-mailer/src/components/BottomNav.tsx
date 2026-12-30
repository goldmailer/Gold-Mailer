import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Briefcase,
  CheckSquare,
  ClipboardList,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Unified PayGigs mobile bottom navigation — strictly separated by accountType
 * (Advertiser / Hire vs Earner), short labels to prevent truncation at 360px,
 * and Home/Dashboard centered in both.
 */
export function BottomNav() {
  const [location] = useLocation();
  const { user } = useAuth();
  const loc = location || "/";
  const accountType = user?.accountType === "advertiser" ? "advertiser" : user?.accountType === "hirer" ? "hirer" : "earner";
  const isAdvertiser = accountType === "advertiser";
  const isHirer = accountType === "hirer";

  useEffect(() => {
    try {
      localStorage.setItem(
        "paygigs_account_mode",
        isHirer ? "hiring" : isAdvertiser ? "advertising" : "earning"
      );
    } catch {}
  }, [isAdvertiser, isHirer]);

  const items = isHirer
    ? [
        { label: "Freelancers", href: "/freelancers", icon: Briefcase },
        { label: "Projects", href: "/projects", icon: ClipboardList },
        { label: "Home", href: "/hirer-dashboard", icon: LayoutDashboard, center: true },
        { label: "Messages", href: "/messages", icon: MessageSquare },
        { label: "Profile", href: "/profile", icon: UserIcon },
      ]
    : isAdvertiser
      ? [
          { label: "Deposit", href: "/deposit", icon: ArrowDownToLine },
          { label: "My Tasks", href: "/my-tasks", icon: ListChecks },
          { label: "Home", href: "/advertiser-dashboard", icon: LayoutDashboard, center: true },
          { label: "Jobs", href: "/my-jobs", icon: Briefcase },
          { label: "Profile", href: "/profile", icon: UserIcon },
        ]
      : [
          { label: "Withdraw", href: "/withdraw", icon: ArrowUpFromLine },
          { label: "Tasks", href: "/tasks", icon: CheckSquare },
          { label: "Home", href: "/earner-dashboard", icon: LayoutDashboard, center: true },
          { label: "Surveys", href: "/surveys", icon: ClipboardList },
          { label: "Profile", href: "/profile", icon: UserIcon },
        ];

  const isActive = (href: string) =>
    loc === href || (href !== "/" && loc.startsWith(href + "/"));

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-border pg-glass md:hidden safe-bottom"
      aria-label="Mobile navigation"
    >
      <div className="grid grid-cols-5 h-[62px] max-w-lg mx-auto items-center px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          if (item.center) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center -mt-4 min-w-0"
                aria-label="Dashboard Home"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full shadow-md border-4 border-background transition-transform active:scale-95 ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-primary/90 text-primary-foreground hover:bg-primary"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span
                  className={`mt-0.5 text-[10px] font-bold leading-none ${
                    active ? "text-primary" : "text-foreground"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 transition-colors min-w-0 ${
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
