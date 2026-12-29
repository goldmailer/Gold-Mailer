import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Briefcase, Users, CheckCircle2, Coins, ArrowLeft, ArrowRight, Eye, EyeOff, Mail, Megaphone } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PayGigsMark } from "@/components/PayGigsLogo";
import { useAuth, getDashboardPath, type AccountType } from "@/contexts/AuthContext";
import { CountrySelect } from "@/components/CountrySelect";

const QUERY_ERRORS: Record<string, string> = {
  goldmailer_not_configured: "Gold-Mailer OAuth is not configured yet. Please set GOLDMAILER_CLIENT_ID and GOLDMAILER_CLIENT_SECRET on the server.",
  goldmailer_auth_failed: "Gold-Mailer sign up failed. Please try again.",
};

function getAccountTypeLabel(accountType: AccountType | null): string {
  if (accountType === "advertiser") return "Advertiser Account";
  if (accountType === "hirer") return "Freelancer Hiring Account";
  return "Earner Account";
}

export default function Register() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();

  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const rawType = params.get("type");
  const initialType: AccountType | null =
    rawType === "advertiser" || rawType === "hirer" || rawType === "earner" ? rawType : null;
  const refCode = params.get("ref") || "";

  const [step, setStep] = useState<"choice" | "hire_choice" | "form">(initialType ? "form" : "choice");
  const [accountType, setAccountType] = useState<AccountType | null>(initialType);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("US");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => {
    const errParam = params.get("error") || "";
    return QUERY_ERRORS[errParam] || "";
  });

  useEffect(() => {
    if (user) {
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, setLocation]);

  const handleSelectEarn = () => {
    setAccountType("earner");
    setError("");
    setStep("form");
  };

  const handleSelectHire = () => {
    setError("");
    setStep("hire_choice");
  };

  const handleSelectHireType = (type: "advertiser" | "hirer") => {
    setAccountType(type);
    setError("");
    setStep("form");
  };

  const handleGoldmailerSignup = () => {
    const search = new URLSearchParams({ state: "register" });
    if (accountType) {
      search.set("account_type", accountType);
      sessionStorage.setItem("pendingAccountType", accountType);
    } else {
      sessionStorage.removeItem("pendingAccountType");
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
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          country,
          accountType,
          ref: refCode || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Registration failed. Please check your details.");
        return;
      }
      sessionStorage.setItem("verify_email", email.trim().toLowerCase());
      sessionStorage.setItem("pendingAccountType", accountType);
      setLocation(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicShell>
      <div className="mx-auto flex max-w-lg flex-col justify-center px-4 py-10 sm:py-14">
        <div className="pg-card p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <PayGigsMark className="h-10 w-10 mb-3" />
            <h1 className="text-xl font-extrabold text-foreground">Create your PayGigs account</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {step === "choice"
                ? "Step 1 — Do you want to Earn or Hire?"
                : step === "hire_choice"
                  ? "Choose which hiring account you need"
                  : `Register as ${getAccountTypeLabel(accountType)}`}
            </p>
          </div>

          {error && step !== "form" && (
            <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {step === "choice" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSelectEarn}
                className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Coins className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Earn</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Create an Earner account to complete social media tasks, surveys, and jobs to earn Diamonds and withdraw.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                </div>
              </button>

              <button
                type="button"
                onClick={handleSelectHire}
                className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Briefcase className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Hire</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Choose between an Advertiser account (social tasks &amp; jobs for earners) or a Freelancer Hiring account.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                </div>
              </button>

              <div className="relative pt-2 flex items-center">
                <div className="flex-1 border-t border-border" />
                <span className="px-3 text-[11px] font-medium text-muted-foreground">or</span>
                <div className="flex-1 border-t border-border" />
              </div>

              <button
                type="button"
                onClick={handleGoldmailerSignup}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-bold text-amber-500 transition-colors hover:bg-amber-500/20"
                data-testid="button-goldmailer-register-step1"
              >
                <Mail className="h-4 w-4" />
                Continue with Gold-Mailer
              </button>
            </div>
          )}

          {step === "hire_choice" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setStep("choice")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mb-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Earn or Hire
              </button>

              <button
                type="button"
                onClick={() => handleSelectHireType("advertiser")}
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  accountType === "advertiser"
                    ? "border-primary bg-secondary/70 ring-1 ring-primary"
                    : "border-border bg-background/60 hover:border-primary/50"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Megaphone className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Create Advertiser Account</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        For posting social media tasks and jobs for earners. Keeps your advertiser dashboard separate.
                      </p>
                    </div>
                  </div>
                  {accountType === "advertiser" ? (
                    <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                  ) : (
                    <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectHireType("hirer")}
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  accountType === "hirer"
                    ? "border-primary bg-secondary/70 ring-1 ring-primary"
                    : "border-border bg-background/60 hover:border-primary/50"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Users className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Create Freelancer Hiring Account</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        For browsing, hiring, managing contracts, and messaging registered freelancers directly.
                      </p>
                    </div>
                  </div>
                  {accountType === "hirer" ? (
                    <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                  ) : (
                    <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-1" />
                  )}
                </div>
              </button>

              <p className="text-[11px] text-muted-foreground text-center pt-1">
                Your account type is saved permanently so dashboards never mix together.
              </p>
            </div>
          )}

          {step === "form" && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <button
                type="button"
                onClick={() => setStep(accountType === "earner" ? "choice" : "hire_choice")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change account type
              </button>

              <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-foreground flex items-center justify-between">
                <span>Selected account:</span>
                <span className="font-bold text-primary">{getAccountTypeLabel(accountType)}</span>
              </div>

              <button
                type="button"
                onClick={handleGoldmailerSignup}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-bold text-amber-500 transition-colors hover:bg-amber-500/20"
                data-testid="button-goldmailer-register-step2"
              >
                <Mail className="h-4 w-4" />
                Continue with Gold-Mailer
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-border" />
                <span className="px-3 text-[11px] font-medium text-muted-foreground">or sign up with email</span>
                <div className="flex-1 border-t border-border" />
              </div>

              {error && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </div>
              )}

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
                <label className="block text-xs font-semibold text-foreground mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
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

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Country</label>
                <CountrySelect
                  value={country}
                  onChange={(code) => setCountry(code)}
                  placeholder="Search and select your country"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Creating account..." : `Create ${getAccountTypeLabel(accountType)}`}
              </button>

              <p className="text-[11px] text-center text-muted-foreground">
                By creating an account, you agree to our{" "}
                <Link href="/terms" className="text-primary hover:underline">Terms</Link> and{" "}
                <Link href="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
              </p>
            </form>
          )}

          <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-bold text-primary hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
