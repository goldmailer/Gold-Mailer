import React, { useState } from "react";
import { useLocation } from "wouter";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth, getDashboardPath, type AccountType } from "@/contexts/AuthContext";
import { PublicShell } from "@/components/PublicShell";
import { COMMON_CURRENCIES, FREELANCE_CATEGORIES, pgFetch } from "@/lib/paygigs-api";
import { CountrySelect } from "@/components/CountrySelect";

function resolveInitialAccountType(raw?: string | null): AccountType {
  if (raw === "advertiser") return "advertiser";
  if (raw === "hirer") return "hirer";
  return "earner";
}

export default function SetupProfile() {
  const { user, updateUser } = useAuth();
  const [, setLocation] = useLocation();
  const initialType = resolveInitialAccountType(
    user?.accountType || (typeof window !== "undefined" ? sessionStorage.getItem("pendingAccountType") : null)
  );
  const [accountType, setAccountType] = useState<AccountType>(initialType);
  const isHireSide = accountType === "advertiser" || accountType === "hirer";
  const totalSteps = isHireSide ? 4 : 3;

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [firstName, setFirstName] = useState(user?.firstName || "");
  const [lastName, setLastName] = useState(user?.lastName || "");
  const [country, setCountry] = useState(user?.country || "US");
  const [preferredCurrency, setPreferredCurrency] = useState(user?.preferredCurrency || "USD");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [skillsText, setSkillsText] = useState("");
  const [hireGoals, setHireGoals] = useState(user?.hireGoals || "");
  const [companyName, setCompanyName] = useState(user?.companyName || "");
  const [budgetRange, setBudgetRange] = useState(user?.budgetRange || "");
  const [hireCategories, setHireCategories] = useState<string[]>([]);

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
          skills: skillsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          hireGoals: hireGoals.trim(),
          companyName: companyName.trim(),
          budgetRange,
          hireCategories,
          onboardingStep: nextStep,
          profileComplete: finish || Boolean(firstName.trim()),
        }),
      });
      if (updated?.id) updateUser(updated);
      if (finish) {
        sessionStorage.removeItem("pendingAccountType");
        setLocation(getDashboardPath(accountType));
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

  return (
    <PublicShell>
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="pg-card p-6 sm:p-8">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h1 className="text-lg font-extrabold text-foreground">Set up your PayGigs profile</h1>
              <p className="text-xs text-muted-foreground">Step {step} of {totalSteps} — optional steps can be skipped</p>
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setAccountType("earner")}
                  className={`rounded-xl border p-3 text-left text-xs font-semibold ${
                    accountType === "earner" ? "border-primary bg-secondary text-primary" : "border-border text-foreground"
                  }`}
                >
                  Earner Account
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType("advertiser")}
                  className={`rounded-xl border p-3 text-left text-xs font-semibold ${
                    accountType === "advertiser" ? "border-primary bg-secondary text-primary" : "border-border text-foreground"
                  }`}
                >
                  Advertiser Account
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType("hirer")}
                  className={`rounded-xl border p-3 text-left text-xs font-semibold ${
                    accountType === "hirer" ? "border-primary bg-secondary text-primary" : "border-border text-foreground"
                  }`}
                >
                  Freelancer Hiring
                </button>
              </div>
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
                <label className="block text-xs font-semibold mb-1">Short bio (optional)</label>
                <textarea
                  rows={4}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell people about yourself, what you do, or what you're looking for..."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Skills or interests (comma separated, optional)</label>
                <input
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="Social media, Web design, Content writing, Video editing"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
            </div>
          )}

          {step === 4 && isHireSide && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">What do you want to hire for? (optional)</label>
                <input
                  value={hireGoals}
                  onChange={(e) => setHireGoals(e.target.value)}
                  placeholder="e.g. Website design, TikTok growth, virtual assistant"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Company / Brand (optional)</label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Your brand name"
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
              </div>
              <div>
                <label className="block text-xs font-semibold mb-2">Categories you post in (optional)</label>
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
