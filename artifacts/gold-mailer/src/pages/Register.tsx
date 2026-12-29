import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Briefcase, CheckCircle2, Coins, ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { PayGigsMark } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";

const COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "CA", name: "Canada" },
  { code: "NG", name: "Nigeria" },
  { code: "GH", name: "Ghana" },
  { code: "KE", name: "Kenya" },
  { code: "ZA", name: "South Africa" },
  { code: "IN", name: "India" },
  { code: "AU", name: "Australia" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "EG", name: "Egypt" },
  { code: "CI", name: "Côte d'Ivoire" },
];

export default function Register() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();

  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const initialType = params.get("type") === "advertiser" ? "advertiser" : params.get("type") === "earner" ? "earner" : null;
  const refCode = params.get("ref") || "";

  const [step, setStep] = useState<1 | 2>(initialType ? 2 : 1);
  const [accountType, setAccountType] = useState<"advertiser" | "earner" | null>(initialType);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("US");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      setLocation(user.accountType === "advertiser" ? "/advertiser-dashboard" : "/earner-dashboard");
    }
  }, [user, setLocation]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountType) {
      setStep(1);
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
      sessionStorage.setItem("verifyEmail", email.trim().toLowerCase());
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
              {step === 1
                ? "Step 1 of 2 — Choose your account type (kept separate)"
                : `Step 2 of 2 — Register as ${accountType === "advertiser" ? "Advertiser / Hire" : "Earner"}`}
            </p>
          </div>

          {step === 1 ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setAccountType("advertiser")}
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  accountType === "advertiser"
                    ? "border-primary bg-secondary/70 ring-1 ring-primary"
                    : "border-border bg-background/60 hover:border-primary/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Briefcase className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Advertiser / Hire Account</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        For hiring freelancers, posting freelance jobs, advertising, and posting social media tasks.
                      </p>
                    </div>
                  </div>
                  {accountType === "advertiser" && <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAccountType("earner")}
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  accountType === "earner"
                    ? "border-primary bg-secondary/70 ring-1 ring-primary"
                    : "border-border bg-background/60 hover:border-primary/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Coins className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Earner Account</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        For completing social media tasks and jobs to earn Diamonds and withdraw in your currency.
                      </p>
                    </div>
                  </div>
                  {accountType === "earner" && <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />}
                </div>
              </button>

              <p className="text-[11px] text-muted-foreground text-center pt-1">
                You can also add a linked Freelancer Profile anytime after signing up without mixing your dashboard.
              </p>

              <button
                type="button"
                disabled={!accountType}
                onClick={() => setStep(2)}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change account type
              </button>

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
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Creating account..." : "Create Account"}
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
