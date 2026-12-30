import React, { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, Briefcase, Coins, Megaphone, Users } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PayGigsMark } from "@/components/PayGigsLogo";
import { CountrySelect } from "@/components/CountrySelect";
import { useAuth, getDashboardPath, type AccountType } from "@/contexts/AuthContext";

function parseAccountTypeParam(raw?: string | null): AccountType | null {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "earner" || val === "worker") return "earner";
  if (val === "advertiser") return "advertiser";
  if (val === "freelancer") return "freelancer";
  if (val === "hirer" || val === "hiring" || val === "client") return "hirer";
  return null;
}

function getAccountTypeLabel(accountType: AccountType | null): string {
  if (accountType === "advertiser") return "Advertiser Account";
  if (accountType === "freelancer") return "Freelancer Account";
  if (accountType === "hirer") return "Hiring (Client) Account";
  return "Earner (Worker) Account";
}

function persistPendingAccountType(type: AccountType | null) {
  try {
    if (type) {
      sessionStorage.setItem("pendingAccountType", type);
      localStorage.setItem("pendingAccountType", type);
    } else {
      sessionStorage.removeItem("pendingAccountType");
      localStorage.removeItem("pendingAccountType");
    }
  } catch {}
}

export default function Register() {
  const [, setLocation] = useLocation();
  const { user, loading: authLoading } = useAuth();

  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const initialFromQuery = parseAccountTypeParam(params.get("type") || params.get("account_type"));
  const initialRef = params.get("ref") || "";

  const [accountType, setAccountType] = useState<AccountType | null>(initialFromQuery);
  const [step, setStep] = useState<"choice" | "form">(initialFromQuery ? "form" : "choice");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("NG");
  const [refCode, setRefCode] = useState(initialRef);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && user) {
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [authLoading, user, setLocation]);

  useEffect(() => {
    if (initialFromQuery) {
      persistPendingAccountType(initialFromQuery);
    }
  }, [initialFromQuery]);

  const handleSelectType = (type: AccountType) => {
    setAccountType(type);
    persistPendingAccountType(type);
    setError("");
    setStep("form");
  };

  const handleChangeType = () => {
    setStep("choice");
    setError("");
  };

  const handleGoldmailerStart = () => {
    const search = new URLSearchParams({ mode: "register" });
    if (accountType) {
      search.set("account_type", accountType);
      persistPendingAccountType(accountType);
    }
    window.location.href = `/api/auth/goldmailer/start?${search.toString()}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountType) {
      setStep("choice");
      return;
    }
    setError("");
    setLoading(true);
    try {
      persistPendingAccountType(accountType);
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          country,
          accountType,
          ref: refCode.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Registration failed. Please check your details.");
        return;
      }
      sessionStorage.setItem("verify_email", email.trim().toLowerCase());
      persistPendingAccountType(accountType);
      setLocation(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const accountOptions: Array<{
    type: AccountType;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      type: "earner",
      title: "Earner (Worker)",
      desc: "Complete social tasks, microjobs, and surveys to earn and withdraw.",
      icon: Coins,
    },
    {
      type: "advertiser",
      title: "Advertiser",
      desc: "Post social tasks and jobs for earners, fund wallet, and review proof.",
      icon: Megaphone,
    },
    {
      type: "freelancer",
      title: "Freelancer",
      desc: "Showcase skills, bid on projects, deliver client work, and get paid.",
      icon: Briefcase,
    },
    {
      type: "hirer",
      title: "Hiring (Client)",
      desc: "Post freelance projects & contests, hire freelancers, and release milestones.",
      icon: Users,
    },
  ];

  return (
    <PublicShell>
      <div className="mx-auto flex max-w-lg flex-col justify-center px-4 py-10 sm:py-14">
        <div className="pg-card p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <PayGigsMark className="h-10 w-10 mb-3" />
            <h1 className="text-xl font-extrabold text-foreground">Create your PayGigs account</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {step === "choice"
                ? "Step 1 — Choose your account type"
                : `Step 2 — Sign up for your ${getAccountTypeLabel(accountType)}`}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {step === "choice" ? (
            <div className="space-y-3">
              {accountOptions.map((opt) => {
                const Icon = opt.icon;
                const active = accountType === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => handleSelectType(opt.type)}
                    className={`w-full rounded-xl border p-4 text-left transition-all hover:border-primary/70 hover:bg-secondary/40 ${
                      active ? "border-primary bg-primary/10" : "border-border bg-background/60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground">{opt.title}</div>
                        <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{opt.desc}</p>
                      </div>
                    </div>
                  </button>
                );
              })}

              <p className="pt-3 text-center text-xs text-muted-foreground">
                Already have an account?{" "}
                <Link href="/login" className="font-bold text-primary hover:underline">
                  Sign in
                </Link>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
                <span className="font-bold text-primary truncate">{getAccountTypeLabel(accountType)}</span>
                <button
                  type="button"
                  onClick={handleChangeType}
                  className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Change account type
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Email address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Country</label>
                <CountrySelect
                  value={country}
                  onChange={(code) => setCountry(code)}
                  placeholder="Select your country"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Referral code (optional)</label>
                <input
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder="Optional code"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Creating account..." : `Create ${getAccountTypeLabel(accountType)}`}
              </button>

              <div className="relative py-1">
                <div className="border-t border-border" />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-[11px] text-muted-foreground">
                  or continue with
                </span>
              </div>

              <button
                type="button"
                onClick={handleGoldmailerStart}
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-bold text-foreground hover:bg-muted"
              >
                Continue with Gold-Mailer
              </button>

              <p className="text-center text-xs text-muted-foreground">
                Already have an account?{" "}
                <Link href="/login" className="font-bold text-primary hover:underline">
                  Sign in
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
