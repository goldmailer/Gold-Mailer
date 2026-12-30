import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  Briefcase,
  Coins,
  Eye,
  EyeOff,
  Mail,
  Megaphone,
  Users,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PayGigsMark } from "@/components/PayGigsLogo";
import { useAuth, getDashboardPath, type AccountType } from "@/contexts/AuthContext";

const QUERY_ERRORS: Record<string, string> = {
  no_code: "No authorization code was received from Gold-Mailer. Please try again.",
  goldmailer_auth_failed: "Gold-Mailer sign in failed. Please try again.",
  goldmailer_signup_failed: "Could not create your account via Gold-Mailer. Please try again.",
  goldmailer_not_configured:
    "Gold-Mailer OAuth is not configured yet. Please contact the administrator or set GOLDMAILER_CLIENT_ID and GOLDMAILER_CLIENT_SECRET.",
  goldmailer_state_mismatch: "Security check failed during Gold-Mailer sign in. Please try again.",
};

interface DetectedAccount {
  id: number;
  accountType: AccountType;
  label: string;
  username?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  isVerified?: boolean;
}

const ACCOUNT_OPTIONS: Array<{
  value: AccountType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "earner", label: "Earner", desc: "Tasks & surveys", icon: Coins },
  { value: "advertiser", label: "Advertiser", desc: "Post tasks & jobs", icon: Megaphone },
  { value: "freelancer", label: "Freelancer", desc: "Bid & deliver work", icon: Briefcase },
  { value: "hirer", label: "Hiring", desc: "Post projects & hire", icon: Users },
];

function getIconForType(type: AccountType) {
  return ACCOUNT_OPTIONS.find((o) => o.value === type)?.icon || Coins;
}

export default function Login() {
  const { user, login } = useAuth();
  const [, setLocation] = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedType, setSelectedType] = useState<AccountType | "auto">("auto");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [detectedAccounts, setDetectedAccounts] = useState<DetectedAccount[] | null>(null);
  const [error, setError] = useState(() => {
    if (typeof window === "undefined") return "";
    const errParam = new URLSearchParams(window.location.search).get("error") || "";
    return QUERY_ERRORS[errParam] || "";
  });

  useEffect(() => {
    if (user) {
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, setLocation]);

  const handleGoldmailerLogin = () => {
    const search = new URLSearchParams({ state: "login", mode: "login" });
    if (selectedType !== "auto") {
      search.set("account_type", selectedType);
      try {
        sessionStorage.setItem("pendingAccountType", selectedType);
        localStorage.setItem("pendingAccountType", selectedType);
      } catch {}
    }
    window.location.href = `/api/auth/goldmailer/start?${search.toString()}`;
  };

  const performLogin = async (explicitType?: AccountType) => {
    setError("");
    setLoading(true);
    try {
      const accountTypeToSend = explicitType || (selectedType !== "auto" ? selectedType : undefined);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          accountType: accountTypeToSend,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Invalid email or password.");
        return;
      }
      if (data?.requiresAccountSelection && Array.isArray(data.accounts) && data.accounts.length > 0) {
        setDetectedAccounts(data.accounts);
        return;
      }
      if (data.user) {
        try {
          sessionStorage.removeItem("pendingAccountType");
          localStorage.removeItem("pendingAccountType");
        } catch {}
        login(data.user, data.token);
        setLocation(getDashboardPath(data.user.accountType), { replace: true });
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin();
  };

  return (
    <PublicShell>
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-16">
        <div className="pg-card p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <PayGigsMark className="h-10 w-10 mb-3" />
            <h1 className="text-xl font-extrabold text-foreground">
              {detectedAccounts ? "Choose your account" : "Sign in to PayGigs"}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {detectedAccounts
                ? `Multiple accounts are linked to ${email.trim().toLowerCase()}. Select which one to open.`
                : "Access your Earner, Advertiser, Freelancer, or Hiring dashboard"}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {detectedAccounts ? (
            <div className="space-y-3">
              {detectedAccounts.map((acc) => {
                const Icon = getIconForType(acc.accountType);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={loading}
                    onClick={() => performLogin(acc.accountType)}
                    className="w-full rounded-xl border border-border bg-background/70 p-4 text-left transition-all hover:border-primary/70 hover:bg-primary/5 flex items-center gap-3 disabled:opacity-50"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-foreground truncate">{acc.label}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {acc.name || acc.username || email}
                        {acc.username ? ` · @${acc.username}` : ""}
                      </div>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setDetectedAccounts(null);
                  setError("");
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-xs font-bold text-foreground hover:bg-muted"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleGoldmailerLogin}
                className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-bold text-amber-500 transition-colors hover:bg-amber-500/20"
                data-testid="button-goldmailer-login"
              >
                <Mail className="h-4 w-4" />
                Continue with Gold-Mailer
              </button>

              <div className="relative mb-4 flex items-center">
                <div className="flex-1 border-t border-border" />
                <span className="px-3 text-[11px] font-medium text-muted-foreground">or sign in with email</span>
                <div className="flex-1 border-t border-border" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-foreground">Account type</label>
                    <button
                      type="button"
                      onClick={() => setSelectedType("auto")}
                      className={`text-[11px] font-semibold ${
                        selectedType === "auto" ? "text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {selectedType === "auto" ? "Auto-detect on" : "Auto-detect"}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {ACCOUNT_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = selectedType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSelectedType(active ? "auto" : opt.value)}
                          className={`rounded-xl border px-3 py-2 text-left transition-all flex items-center gap-2 ${
                            active
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-background/60 text-foreground hover:border-primary/40"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold leading-tight truncate">{opt.label}</div>
                            <div className="text-[10px] text-muted-foreground truncate">{opt.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px] text-muted-foreground">
                    Leave unselected to automatically detect all accounts linked to your email.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Email address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-foreground">Password</label>
                    <Link href="/forgot-password" className="text-xs font-semibold text-primary hover:underline">
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 pr-9 text-sm text-foreground outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Toggle password visibility"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? "Signing in..." : "Sign In"}
                </button>
              </form>
            </>
          )}

          <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground">
            New to PayGigs?{" "}
            <Link href="/register" className="font-bold text-primary hover:underline">
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
