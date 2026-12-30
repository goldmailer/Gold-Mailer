import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth, getDashboardPath, type AccountType } from "@/contexts/AuthContext";
import { PublicShell } from "@/components/PublicShell";
import { COMMON_CURRENCIES, FREELANCE_CATEGORIES, pgFetch } from "@/lib/paygigs-api";
import { CountrySelect } from "@/components/CountrySelect";

function parseAccountType(raw?: string | null): AccountType | null {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "earner" || val === "worker") return "earner";
  if (val === "advertiser") return "advertiser";
  if (val === "freelancer") return "freelancer";
  if (val === "hirer" || val === "hiring" || val === "client") return "hirer";
  return null;
}

function getTypeTitle(type: AccountType): string {
  if (type === "advertiser") return "Advertiser Setup";
  if (type === "hirer") return "Hiring (Client) Setup";
  if (type === "freelancer") return "Freelancer Setup";
  return "Earner Profile Setup";
}

export default function SetupProfile() {
  const { user, updateUser } = useAuth();
  const [, setLocation] = useLocation();

  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const storedPending =
    typeof window !== "undefined"
      ? parseAccountType(sessionStorage.getItem("pendingAccountType") || localStorage.getItem("pendingAccountType"))
      : null;
  const userType = parseAccountType(user?.accountType);
  const resolvedType: AccountType = storedPending || userType || "earner";

  // NEVER ask for account type again if user already picked it on signup or has one stored
  const mustChooseAccountType =
    params.get("choose_account_type") === "1" && !storedPending && !userType;

  const [accountType, setAccountType] = useState<AccountType>(resolvedType);
  const [choosingType, setChoosingType] = useState(mustChooseAccountType);

  // Sync Freelancer accounts straight to dedicated Freelancer onboarding
  useEffect(() => {
    if (!choosingType && accountType === "freelancer") {
      setLocation("/freelancer/setup", { replace: true });
    }
  }, [choosingType, accountType, setLocation]);

  // If user came back from OAuth with a pendingAccountType, persist it automatically once
  useEffect(() => {
    if (storedPending && user?.id && user.accountType !== storedPending && !user.profileComplete) {
      pgFetch("/api/auth/choose-account-type", {
        method: "POST",
        body: JSON.stringify({ accountType: storedPending }),
      })
        .then((res) => {
          if (res?.user) updateUser(res.user);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedPending, user?.id]);

  const isAdvertiser = accountType === "advertiser";
  const isHirer = accountType === "hirer";
  const totalSteps = isHirer || isAdvertiser ? 3 : 2;
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [firstName, setFirstName] = useState(user?.firstName || "");
  const [lastName, setLastName] = useState(user?.lastName || "");
  const [country, setCountry] = useState(user?.country || "NG");
  const [preferredCurrency, setPreferredCurrency] = useState(user?.preferredCurrency || "USD");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [skillsText, setSkillsText] = useState("");
  const [hireGoals, setHireGoals] = useState(user?.hireGoals || "");
  const [companyName, setCompanyName] = useState(user?.companyName || "");
  const [budgetRange, setBudgetRange] = useState(user?.budgetRange || "");
  const [hireCategories, setHireCategories] = useState<string[]>([]);

  const handleChooseOnce = async (chosen: AccountType) => {
    setError("");
    setSaving(true);
    try {
      const res = await pgFetch("/api/auth/choose-account-type", {
        method: "POST",
        body: JSON.stringify({ accountType: chosen }),
      });
      if (res?.user) updateUser(res.user);
      setAccountType(chosen);
      try {
        sessionStorage.setItem("pendingAccountType", chosen);
        localStorage.setItem("pendingAccountType", chosen);
      } catch {}
      setChoosingType(false);
      if (chosen === "freelancer") {
        setLocation("/freelancer/setup", { replace: true });
      }
    } catch (e: any) {
      setError(e.message || "Could not save account type.");
    } finally {
      setSaving(false);
    }
  };

  const saveStep = async (nextStep: number, finish = false) => {
    setError("");
    setSaving(true);
    try {
      const updated = await pgFetch("/api/user/profile", {
        method: "PUT",
        body: JSON.stringify({
          accountType,
          firstName: firstName.trim() || undefined,
          lastName: lastName.trim() || undefined,
          country,
          preferredCurrency,
          avatarUrl: avatarUrl.trim() || null,
          bio: bio.trim(),
          skills: accountType === "earner"
            ? skillsText.split(",").map((s) => s.trim()).filter(Boolean)
            : [],
          hireGoals: isHirer || isAdvertiser ? hireGoals.trim() : "",
          companyName: isHirer || isAdvertiser ? companyName.trim() : "",
          budgetRange: isHirer || isAdvertiser ? budgetRange : "",
          hireCategories: isHirer || isAdvertiser ? hireCategories : [],
          onboardingStep: nextStep,
          profileComplete: finish || Boolean(firstName.trim()),
        }),
      });
      if (updated?.id) updateUser(updated);
      if (finish) {
        try {
          sessionStorage.removeItem("pendingAccountType");
          localStorage.removeItem("pendingAccountType");
        } catch {}
        setLocation(getDashboardPath(accountType), { replace: true });
      } else {
        setStep(nextStep);
      }
    } catch (e: any) {
      setError(e.message || "Could not save step.");
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (cat: string) => {
    setHireCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  // Fallback chooser ONLY shown if OAuth returned with NO pre-selected account type
  if (choosingType) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-lg px-4 py-10">
          <div className="pg-card p-6 sm:p-8 space-y-4">
            <div className="text-center">
              <h1 className="text-lg font-extrabold text-foreground">Choose your account type</h1>
              <p className="text-xs text-muted-foreground mt-1">Select one to continue to your dedicated setup.</p>
            </div>
            {error && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { type: "earner" as AccountType, label: "Earner (Worker)", desc: "Tasks, microjobs & surveys" },
                { type: "advertiser" as AccountType, label: "Advertiser", desc: "Post tasks & jobs for earners" },
                { type: "freelancer" as AccountType, label: "Freelancer", desc: "Bid on projects & deliver work" },
                { type: "hirer" as AccountType, label: "Hiring (Client)", desc: "Post projects & hire freelancers" },
              ].map((item) => (
                <button
                  key={item.type}
                  type="button"
                  disabled={saving}
                  onClick={() => handleChooseOnce(item.type)}
                  className="rounded-xl border border-border bg-background/60 p-3.5 text-left hover:border-primary/60 hover:bg-secondary/40 disabled:opacity-50"
                >
                  <div className="text-sm font-bold text-foreground">{item.label}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="pg-card p-6 sm:p-8">
          <div className="flex items-center justify-between mb-5 gap-3">
            <div>
              <h1 className="text-lg font-extrabold text-foreground">{getTypeTitle(accountType)}</h1>
              <p className="text-xs text-muted-foreground">Step {step} of {totalSteps}</p>
            </div>
            <div className="flex gap-1">
              {Array.from({ length: totalSteps }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 w-6 rounded-full ${idx + 1 <= step ? "bg-primary" : "bg-muted"}`}
                />
              ))}
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">First name</label>
                  <input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Last name</label>
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Country</label>
                  <CountrySelect
                    value={country}
                    onChange={(code, info) => {
                      setCountry(code);
                      if (info?.currencyCode) setPreferredCurrency(info.currencyCode);
                    }}
                    placeholder="Select your country"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Preferred currency</label>
                  <select
                    value={preferredCurrency}
                    onChange={(e) => setPreferredCurrency(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                  >
                    {!COMMON_CURRENCIES.some((c) => c.code === preferredCurrency) && (
                      <option value={preferredCurrency}>{preferredCurrency}</option>
                    )}
                    {COMMON_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Profile photo URL (optional)</label>
                <input
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {isHirer
                    ? "About your company or projects (optional)"
                    : isAdvertiser
                      ? "About your brand or campaigns (optional)"
                      : "Short bio (optional)"}
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell people a little about yourself..."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              {accountType === "earner" && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Interests (comma separated, optional)</label>
                  <input
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="Social tasks, Surveys, App testing"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
              )}
            </div>
          )}

          {step === 3 && (isHirer || isAdvertiser) && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {isHirer ? "Company / Brand name (optional)" : "Brand / Business name (optional)"}
                </label>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Your brand or company"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {isHirer ? "What do you want to hire freelancers for? (optional)" : "Campaign goals (optional)"}
                </label>
                <input
                  value={hireGoals}
                  onChange={(e) => setHireGoals(e.target.value)}
                  placeholder={isHirer ? "e.g. Web app, mobile UI, branding" : "e.g. Followers, signups, app reviews"}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Typical budget range (optional)</label>
                <select
                  value={budgetRange}
                  onChange={(e) => setBudgetRange(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  <option value="">Select budget range</option>
                  <option value="under-50">Under 50</option>
                  <option value="50-250">50 – 250</option>
                  <option value="250-1000">250 – 1,000</option>
                  <option value="1000+">1,000+</option>
                </select>
              </div>
              {isHirer && (
                <div>
                  <label className="block text-xs font-semibold mb-2">Project categories (optional)</label>
                  <div className="flex flex-wrap gap-1.5">
                    {FREELANCE_CATEGORIES.slice(0, 8).map((cat) => {
                      const active = hireCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            active ? "border-primary bg-secondary text-primary" : "border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-2 pt-4 border-t border-border">
            <button
              type="button"
              disabled={step === 1 || saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Back
            </button>
            <div className="flex items-center gap-2">
              {step > 1 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveStep(step + 1, step === totalSteps)}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  Skip
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => saveStep(step + 1, step === totalSteps)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {step === totalSteps ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Finish"}
                  </>
                ) : (
                  <>
                    {saving ? "Saving..." : "Save & Continue"} <ChevronRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
