import React, { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { Plus, Trash2, Check } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { COMMON_CURRENCIES, FREELANCE_CATEGORIES, pgFetch } from "@/lib/paygigs-api";

export default function RegisterFreelancer() {
  const { user, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedSlug, setSavedSlug] = useState("");

  const [displayName, setDisplayName] = useState([user?.firstName, user?.lastName].filter(Boolean).join(" "));
  const [title, setTitle] = useState("");
  const [bio, setBio] = useState("");
  const [category, setCategory] = useState(FREELANCE_CATEGORIES[0]);
  const [skillsText, setSkillsText] = useState("");
  const [languagesText, setLanguagesText] = useState("English");
  const [hourlyRate, setHourlyRate] = useState("");
  const [startingPrice, setStartingPrice] = useState("");
  const [currency, setCurrency] = useState(user?.preferredCurrency || "USD");
  const [country, setCountry] = useState(user?.country || "US");
  const [availability, setAvailability] = useState("available");
  const [photoUrl, setPhotoUrl] = useState(user?.avatarUrl || "");
  const [experience, setExperience] = useState("");
  const [education, setEducation] = useState("");
  const [portfolio, setPortfolio] = useState<Array<{ title: string; description: string; link: string; imageUrl: string }>>([]);
  const [website, setWebsite] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");

  useEffect(() => {
    pgFetch("/api/freelancers/me/profile")
      .then((res) => {
        const p = res?.profile;
        if (!p) return;
        setDisplayName(p.name || "");
        setTitle(p.title || "");
        setBio(p.bio || "");
        setCategory(p.category || FREELANCE_CATEGORIES[0]);
        setSkillsText(Array.isArray(p.skills) ? p.skills.join(", ") : "");
        setLanguagesText(Array.isArray(p.languages) ? p.languages.join(", ") : "English");
        setHourlyRate(p.hourlyRate ? String(p.hourlyRate) : "");
        setStartingPrice(p.startingPrice ? String(p.startingPrice) : "");
        setCurrency(p.currency || "USD");
        setCountry(p.country || "US");
        setAvailability(p.availability || "available");
        setPhotoUrl(p.photoUrl || "");
        setExperience(p.experience || "");
        setEducation(p.education || "");
        setPortfolio(Array.isArray(p.portfolio) ? p.portfolio : []);
        setWebsite(p.socialLinks?.website || "");
        setLinkedin(p.socialLinks?.linkedin || "");
        setGithub(p.socialLinks?.github || "");
        setSavedSlug(p.slug || "");
      })
      .catch(() => {});
  }, []);

  const addPortfolioItem = () => {
    setPortfolio((prev) => [...prev, { title: "", description: "", link: "", imageUrl: "" }]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await pgFetch("/api/freelancers/profile", {
        method: "POST",
        body: JSON.stringify({
          displayName: displayName.trim(),
          title: title.trim(),
          bio: bio.trim(),
          category,
          skills: skillsText.split(",").map((s) => s.trim()).filter(Boolean),
          languages: languagesText.split(",").map((s) => s.trim()).filter(Boolean),
          hourlyRate: Number(hourlyRate) || 0,
          startingPrice: Number(startingPrice) || Number(hourlyRate) || 0,
          currency,
          country: country.trim().toUpperCase().slice(0, 2) || "US",
          availability,
          photoUrl: photoUrl.trim() || null,
          experience: experience.trim(),
          education: education.trim(),
          portfolio: portfolio.filter((p) => p.title.trim()),
          socialLinks: { website, linkedin, github },
        }),
      });
      await refreshUser();
      setSavedSlug(res?.profile?.slug || "");
      setLocation(`/freelancers/${res?.profile?.slug || ""}`);
    } catch (err: any) {
      setError(err.message || "Could not save freelancer profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title={savedSlug ? "Edit Freelancer Profile" : "Register Freelancer Profile"}
      subtitle="Linked to your account without changing your main dashboard. Priced in normal currency."
    >
      <div className="max-w-2xl mx-auto">
        <div className="pg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-5 pb-3 border-b border-border">
            <div className="flex gap-1.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStep(n)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    step === n ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {n === 1 ? "1. Basics" : n === 2 ? "2. Rates & Skills" : "3. Portfolio & Bio"}
                </button>
              ))}
            </div>
            {savedSlug && (
              <Link href={`/freelancers/${savedSlug}`} className="text-xs font-semibold text-primary hover:underline">
                View public page
              </Link>
            )}
          </div>

          {error && <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">{error}</div>}

          <form onSubmit={handleSave} className="space-y-4">
            {step === 1 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Display name</label>
                    <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Profile photo URL</label>
                    <input value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Professional title *</label>
                  <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Full-Stack Web Developer & UI Designer" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Bio / overview</label>
                  <textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Describe your expertise, process, and the value you bring to clients..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Primary category</label>
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary">
                      {FREELANCE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Availability</label>
                    <select value={availability} onChange={(e) => setAvailability(e.target.value)} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary">
                      <option value="available">Available</option>
                      <option value="part_time">Part-time</option>
                      <option value="busy">Busy</option>
                      <option value="unavailable">Unavailable</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Hourly rate</label>
                    <input type="number" step="0.01" min="0" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} placeholder="25" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Starting price</label>
                    <input type="number" step="0.01" min="0" value={startingPrice} onChange={(e) => setStartingPrice(e.target.value)} placeholder="50" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Currency</label>
                    <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full rounded-lg border border-input bg-background px-2 py-2 text-sm outline-none focus:border-primary">
                      {COMMON_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Skills (comma separated)</label>
                  <input value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="React, TypeScript, Figma, SEO" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Country code</label>
                    <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} placeholder="US" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Languages (comma separated)</label>
                    <input value={languagesText} onChange={(e) => setLanguagesText(e.target.value)} placeholder="English, French" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">Experience (optional)</label>
                  <textarea rows={2} value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Share relevant work experience..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Education (optional)</label>
                  <input value={education} onChange={(e) => setEducation(e.target.value)} placeholder="University / degree / certification" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website URL (opt)" className="rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-primary" />
                  <input value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="LinkedIn URL (opt)" className="rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-primary" />
                  <input value={github} onChange={(e) => setGithub(e.target.value)} placeholder="GitHub URL (opt)" className="rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-primary" />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold">Portfolio items (optional)</label>
                    <button type="button" onClick={addPortfolioItem} className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                      <Plus className="h-3.5 w-3.5" /> Add item
                    </button>
                  </div>
                  {portfolio.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-border p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          value={item.title}
                          onChange={(e) => {
                            const copy = [...portfolio];
                            copy[idx].title = e.target.value;
                            setPortfolio(copy);
                          }}
                          placeholder="Project title"
                          className="flex-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                        <button type="button" onClick={() => setPortfolio(portfolio.filter((_, i) => i !== idx))} className="text-destructive p-1">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        value={item.description}
                        onChange={(e) => {
                          const copy = [...portfolio];
                          copy[idx].description = e.target.value;
                          setPortfolio(copy);
                        }}
                        placeholder="Short description"
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={item.link}
                          onChange={(e) => {
                            const copy = [...portfolio];
                            copy[idx].link = e.target.value;
                            setPortfolio(copy);
                          }}
                          placeholder="Project URL"
                          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                        <input
                          value={item.imageUrl}
                          onChange={(e) => {
                            const copy = [...portfolio];
                            copy[idx].imageUrl = e.target.value;
                            setPortfolio(copy);
                          }}
                          placeholder="Image URL"
                          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-border">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40"
              >
                Back
              </button>
              <div className="flex gap-2">
                {step < 3 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(3, s + 1))}
                    className="rounded-lg border border-primary/40 bg-secondary px-4 py-2 text-xs font-bold text-primary"
                  >
                    Next Step
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
