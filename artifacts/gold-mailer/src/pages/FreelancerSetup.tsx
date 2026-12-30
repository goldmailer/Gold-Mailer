import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth, getDashboardPath } from "@/contexts/AuthContext";
import { PayGigsLogo } from "@/components/PayGigsLogo";
import { CountrySelect } from "@/components/CountrySelect";
import { AutocompleteChips } from "@/components/AutocompleteChips";
import { SkillsTagSelector } from "@/components/SkillsTagSelector";
import { FREELANCE_CATEGORIES, pgFetch, safeExternalUrl } from "@/lib/paygigs-api";
import { getCountryFlag, getCountryInfo } from "@/lib/countries";
import {
  ALL_SKILLS,
  AVAILABILITY_OPTIONS,
  CATEGORY_RECOMMENDED_SKILLS,
  LANGUAGES_LIST,
  PROFESSIONAL_TITLES,
  TOOLS_AND_SOFTWARE,
} from "@/lib/freelancer-data";
import { useToast } from "@/hooks/use-toast";

const DRAFT_KEY = "paygigs_freelancer_setup_draft_v1";
const TOTAL_STEPS = 6;

const STEP_LABELS = [
  "Title & Category",
  "Skills & Tools",
  "Bio & Background",
  "Rates & Location",
  "Photo & Portfolio",
  "Review & Publish",
];

interface PortfolioItem {
  title: string;
  description: string;
  link: string;
  imageUrl: string;
}

interface DraftState {
  step: number;
  title: string;
  category: string;
  skills: string[];
  skillIds?: number[];
  tools: string[];
  bio: string;
  experience: string;
  education: string;
  hourlyRate: string;
  startingPrice: string;
  country: string;
  currency: string;
  languages: string[];
  availability: string;
  photoUrl: string;
  portfolio: PortfolioItem[];
}

const emptyDraft = (defaultCountry = "US", defaultCurrency = "USD"): DraftState => ({
  step: 1,
  title: "",
  category: "",
  skills: [],
  skillIds: [],
  tools: [],
  bio: "",
  experience: "",
  education: "",
  hourlyRate: "",
  startingPrice: "",
  country: defaultCountry,
  currency: defaultCurrency,
  languages: ["English"],
  availability: "available",
  photoUrl: "",
  portfolio: [],
});

async function uploadImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
    throw new Error("Please select a PNG, JPG, WEBP, or GIF image.");
  }
  if (file.size > 2.5 * 1024 * 1024) {
    throw new Error("Image must be 2.5 MB or smaller.");
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
  const res = await pgFetch<{ url: string }>("/api/uploads/image", {
    method: "POST",
    body: JSON.stringify({ dataUrl }),
  });
  if (!res?.url) throw new Error("Upload failed.");
  return res.url;
}

export default function FreelancerSetup() {
  const { user, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const defaultCountry = user?.country || "US";
  const defaultCurrency = user?.preferredCurrency || getCountryInfo(defaultCountry).currencyCode || "USD";

  const [draft, setDraft] = useState<DraftState>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...emptyDraft(defaultCountry, defaultCurrency), ...parsed };
      }
    } catch {}
    return emptyDraft(defaultCountry, defaultCurrency);
  });

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [titleFocused, setTitleFocused] = useState(false);
  const [catFocused, setCatFocused] = useState(false);
  const [stepError, setStepError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingPortfolioIdx, setUploadingPortfolioIdx] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [newPortTitle, setNewPortTitle] = useState("");
  const [newPortDesc, setNewPortDesc] = useState("");
  const [newPortLink, setNewPortLink] = useState("");
  const [newPortImage, setNewPortImage] = useState("");
  const newPortInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingNewPort, setUploadingNewPort] = useState(false);

  const dashboardHref = getDashboardPath(user?.accountType);

  // Load existing server profile (if editing) — never overwrite non-empty local draft silently
  useEffect(() => {
    let active = true;
    pgFetch("/api/freelancers/me/profile")
      .then((res) => {
        if (!active || !res?.freelancer) return;
        const f = res.freelancer;
        const hasLocal = Boolean(localStorage.getItem(DRAFT_KEY));
        if (!hasLocal || !draft.title) {
          setDraft((prev) => ({
            ...prev,
            title: f.title || prev.title,
            category: f.category || prev.category,
            skills: Array.isArray(f.skills) && f.skills.length > 0 ? f.skills : prev.skills,
            bio: f.bio || prev.bio,
            experience: f.experience || prev.experience,
            education: f.education || prev.education,
            hourlyRate: f.hourlyRate ? String(f.hourlyRate) : prev.hourlyRate,
            startingPrice: f.startingPrice ? String(f.startingPrice) : prev.startingPrice,
            country: f.country || prev.country,
            currency: f.currency || prev.currency,
            languages: Array.isArray(f.languages) && f.languages.length > 0 ? f.languages : prev.languages,
            availability: f.availability || prev.availability,
            photoUrl: f.photoUrl || prev.photoUrl,
            portfolio: Array.isArray(f.portfolio) ? f.portfolio : prev.portfolio,
          }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save draft progress to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {}
  }, [draft]);

  const titleMatches = useMemo(() => {
    const q = draft.title.trim().toLowerCase();
    if (!q) return PROFESSIONAL_TITLES.slice(0, 8);
    return PROFESSIONAL_TITLES.filter((t) => t.toLowerCase().includes(q)).slice(0, 8);
  }, [draft.title]);

  const categoryMatches = useMemo(() => {
    const q = draft.category.trim().toLowerCase();
    if (!q) return FREELANCE_CATEGORIES;
    return FREELANCE_CATEGORIES.filter((c) => c.toLowerCase().includes(q));
  }, [draft.category]);

  const recommendedSkills = useMemo(() => {
    if (draft.category && CATEGORY_RECOMMENDED_SKILLS[draft.category]) {
      return CATEGORY_RECOMMENDED_SKILLS[draft.category];
    }
    return [
      "Web Design",
      "Graphic Design",
      "Social Media Management",
      "Video Editing",
      "Copywriting",
      "Virtual Assistant",
      "WordPress",
      "Data Entry",
    ];
  }, [draft.category]);

  const update = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setStepError("");
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (draft.title.trim().length < 3) return "Enter a clear professional title (at least 3 characters).";
      if (!draft.category.trim()) return "Select or enter your main category.";
    }
    if (s === 2) {
      if (draft.skills.length === 0) return "Add at least 1 skill so clients can find you.";
    }
    if (s === 3) {
      if (draft.bio.trim().length < 30) return "Write a short bio/overview (at least 30 characters).";
    }
    if (s === 4) {
      const hr = Number(draft.hourlyRate);
      const sp = Number(draft.startingPrice);
      const hasHr = draft.hourlyRate.trim() !== "" && Number.isFinite(hr) && hr > 0;
      const hasSp = draft.startingPrice.trim() !== "" && Number.isFinite(sp) && sp > 0;
      if (!hasHr && !hasSp) return "Enter your hourly rate or starting price (must be greater than 0).";
      if (!draft.country) return "Select your country.";
      if (draft.languages.length === 0) return "Add at least 1 language.";
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(draft.step);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError("");
    setDraft((prev) => ({ ...prev, step: Math.min(TOTAL_STEPS, prev.step + 1) }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBack = () => {
    setStepError("");
    setDraft((prev) => ({ ...prev, step: Math.max(1, prev.step - 1) }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveAndExit = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {}
    toast({
      title: "Draft saved",
      description: "You can continue setting up your freelancer profile anytime.",
    });
    setLocation(user?.hasFreelancerProfile ? "/freelancer/dashboard" : dashboardHref);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setStepError("");
    try {
      const url = await uploadImageFile(file);
      update("photoUrl", url);
      toast({ title: "Photo uploaded", description: "Your profile photo preview is ready." });
    } catch (err: any) {
      setStepError(err?.message || "Could not upload profile photo.");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleNewPortImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNewPort(true);
    setStepError("");
    try {
      const url = await uploadImageFile(file);
      setNewPortImage(url);
    } catch (err: any) {
      setStepError(err?.message || "Could not upload portfolio image.");
    } finally {
      setUploadingNewPort(false);
      e.target.value = "";
    }
  };

  const handleExistingPortImageUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPortfolioIdx(idx);
    try {
      const url = await uploadImageFile(file);
      setDraft((prev) => ({
        ...prev,
        portfolio: prev.portfolio.map((p, i) => (i === idx ? { ...p, imageUrl: url } : p)),
      }));
    } catch (err: any) {
      setStepError(err?.message || "Could not upload portfolio image.");
    } finally {
      setUploadingPortfolioIdx(null);
      e.target.value = "";
    }
  };

  const addPortfolioItem = () => {
    if (!newPortTitle.trim()) {
      setStepError("Add a title for your portfolio item before adding it.");
      return;
    }
    const cleanLink = newPortLink.trim();
    if (cleanLink && !safeExternalUrl(cleanLink)) {
      setStepError("Portfolio link must start with https:// or http://");
      return;
    }
    setStepError("");
    setDraft((prev) => ({
      ...prev,
      portfolio: [
        ...prev.portfolio,
        {
          title: newPortTitle.trim(),
          description: newPortDesc.trim(),
          link: cleanLink,
          imageUrl: newPortImage,
        },
      ],
    }));
    setNewPortTitle("");
    setNewPortDesc("");
    setNewPortLink("");
    setNewPortImage("");
  };

  const removePortfolioItem = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      portfolio: prev.portfolio.filter((_, i) => i !== idx),
    }));
  };

  const handlePublish = async () => {
    for (let s = 1; s <= 4; s++) {
      const err = validateStep(s);
      if (err) {
        setStepError(err);
        setDraft((prev) => ({ ...prev, step: s }));
        return;
      }
    }

    setPublishing(true);
    setStepError("");
    try {
      const combinedExperience = draft.tools.length > 0
        ? [draft.experience.trim(), `Tools & Software: ${draft.tools.join(", ")}`].filter(Boolean).join("\n\n")
        : draft.experience.trim();

      const mergedSkills = Array.from(new Set(draft.skills)).slice(0, 15);

      const res = await pgFetch("/api/freelancers/profile", {
        method: "POST",
        body: JSON.stringify({
          title: draft.title.trim(),
          category: draft.category.trim(),
          skills: mergedSkills,
          bio: draft.bio.trim(),
          experience: combinedExperience,
          education: draft.education.trim(),
          hourlyRate: draft.hourlyRate.trim() ? Number(draft.hourlyRate) : 0,
          startingPrice: draft.startingPrice.trim() ? Number(draft.startingPrice) : 0,
          country: draft.country,
          currency: draft.currency || "USD",
          languages: draft.languages,
          availability: draft.availability,
          photoUrl: draft.photoUrl || null,
          portfolio: draft.portfolio,
          isPublished: true,
        }),
      });

      const positiveSkillIds = Array.isArray(draft.skillIds)
        ? draft.skillIds.filter((id) => Number(id) > 0)
        : [];
      if (positiveSkillIds.length > 0) {
        await pgFetch("/api/mp/freelancer/profile", {
          method: "PATCH",
          body: JSON.stringify({
            headline: draft.title.trim(),
            skillIds: positiveSkillIds,
            hourlyRate: draft.hourlyRate.trim() ? Number(draft.hourlyRate) : undefined,
            isOnline: true,
          }),
        }).catch(() => {});
      }

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}

      await refreshUser?.().catch(() => {});

      toast({
        title: "Freelancer profile published",
        description: "Your profile is now live on PayGigs.",
      });
      setLocation("/freelancer/dashboard");
    } catch (err: any) {
      setStepError(err?.message || "Could not publish profile. Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  const progressPct = Math.round((draft.step / TOTAL_STEPS) * 100);
  const countryInfo = getCountryInfo(draft.country);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Dedicated Standalone Header — NO sidebar, NO earner bottom nav, NO dashboard menu */}
      <header className="sticky top-0 z-30 border-b border-border pg-glass">
        <div className="mx-auto max-w-3xl px-4 h-14 flex items-center justify-between gap-3">
          <Link href={dashboardHref} className="shrink-0">
            <PayGigsLogo size="sm" />
          </Link>

          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span>Step {draft.step} of {TOTAL_STEPS}</span>
            <span>·</span>
            <span className="text-foreground">{STEP_LABELS[draft.step - 1]}</span>
          </div>

          <button
            type="button"
            onClick={handleSaveAndExit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted shrink-0"
          >
            <Save className="h-3.5 w-3.5 text-primary" />
            Save & Exit
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1 w-full bg-muted">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-3 sm:px-4 py-5 sm:py-10 pb-16 min-w-0">
        {/* Step pills strip (horizontal scroll on narrow mobile) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-5 pb-1">
          {STEP_LABELS.map((lbl, idx) => {
            const num = idx + 1;
            const active = draft.step === num;
            const done = draft.step > num;
            return (
              <button
                key={lbl}
                type="button"
                onClick={() => {
                  if (num <= draft.step) {
                    setStepError("");
                    setDraft((p) => ({ ...p, step: num }));
                  }
                }}
                disabled={num > draft.step}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : done
                    ? "bg-primary/15 text-primary cursor-pointer"
                    : "bg-muted text-muted-foreground cursor-default"
                }`}
              >
                <span>{done ? "✓" : num}</span>
                <span>{lbl}</span>
              </button>
            );
          })}
        </div>

        {loadingProfile ? (
          <div className="pg-card p-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading setup...
          </div>
        ) : (
          <div className="pg-card p-4 sm:p-7 space-y-6 w-full min-w-0 box-border">
            {stepError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
                {stepError}
              </div>
            )}

            {/* STEP 1 — Professional Title & Category */}
            {draft.step === 1 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-extrabold text-foreground">What do you specialize in?</h1>
                  <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                    Add a clear professional title and choose the category that best describes your services.
                  </p>
                </div>

                <div className="relative space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">Professional title</label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => update("title", e.target.value)}
                    onFocus={() => setTitleFocused(true)}
                    onBlur={() => setTimeout(() => setTitleFocused(false), 160)}
                    placeholder="e.g. Full-Stack Web Developer, Graphic Designer..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                  />
                  {titleFocused && titleMatches.length > 0 && (
                    <div className="relative z-30 mt-2 max-h-52 overflow-y-auto rounded-xl border border-border bg-card shadow-lg py-1">
                      {titleMatches.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            update("title", t);
                            setTitleFocused(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs sm:text-sm text-foreground hover:bg-muted"
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative space-y-1.5 min-w-0">
                  <label className="block text-xs font-bold text-foreground">Main category</label>
                  <input
                    type="text"
                    value={draft.category}
                    onChange={(e) => update("category", e.target.value)}
                    onFocus={() => setCatFocused(true)}
                    onBlur={() => setTimeout(() => setCatFocused(false), 160)}
                    placeholder="Search categories"
                    className="w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                  />
                  {catFocused && categoryMatches.length > 0 && (
                    <div className="relative z-30 mt-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-lg py-1">
                      {categoryMatches.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            update("category", c);
                            setCatFocused(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs sm:text-sm text-foreground hover:bg-muted"
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {FREELANCE_CATEGORIES.slice(0, 10).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => update("category", cat)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        draft.category === cat
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 2 — Skills & Tools */}
            {draft.step === 2 && (
              <div className="space-y-6 w-full min-w-0">
                <div className="min-w-0">
                  <h1 className="text-xl font-extrabold text-foreground">Skills &amp; tools</h1>
                  <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                    Add skills clients can hire you for.
                  </p>
                </div>

                <div className="w-full min-w-0">
                  <SkillsTagSelector
                    selectedIds={Array.isArray(draft.skillIds) ? draft.skillIds : []}
                    selectedNames={draft.skills}
                    onChange={(ids, selectedSkills) => {
                      update("skillIds", ids);
                      update("skills", selectedSkills.map((s) => s.name));
                    }}
                    maxSkills={15}
                    label="Skills"
                    placeholder="Search skills"
                  />
                </div>

                <div className="border-t border-border pt-5 w-full min-w-0">
                  <AutocompleteChips
                    label="Tools & software (optional)"
                    values={draft.tools}
                    onChange={(next) => update("tools", next)}
                    suggestions={TOOLS_AND_SOFTWARE}
                    recommended={["Figma", "Adobe Photoshop", "Canva", "WordPress", "CapCut", "Google Workspace", "Microsoft Excel"]}
                    placeholder="Search tools"
                    max={15}
                    isTools
                  />
                </div>
              </div>
            )}

            {/* STEP 3 — Bio, Experience & Education */}
            {draft.step === 3 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-extrabold text-foreground">Tell clients about yourself</h1>
                  <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                    Highlight your strengths, what results you deliver, and why clients should hire you.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">Bio / Overview</label>
                  <textarea
                    rows={5}
                    value={draft.bio}
                    onChange={(e) => update("bio", e.target.value)}
                    placeholder="Describe your services, workflow, and the kinds of projects you love working on..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                  />
                  <div className="text-[11px] text-muted-foreground text-right tabular-nums">
                    {draft.bio.trim().length} characters (min 30)
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">Work experience (optional)</label>
                  <textarea
                    rows={3}
                    value={draft.experience}
                    onChange={(e) => update("experience", e.target.value)}
                    placeholder="e.g. 3 years building business websites and landing pages for startups..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">Education &amp; certifications (optional)</label>
                  <textarea
                    rows={2}
                    value={draft.education}
                    onChange={(e) => update("education", e.target.value)}
                    placeholder="e.g. B.Sc. Computer Science, Google Digital Marketing Certificate..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            {/* STEP 4 — Rates, Country, Languages & Availability */}
            {draft.step === 4 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-extrabold text-foreground">Rates, country &amp; availability</h1>
                  <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                    Set your own freelance pricing in your currency. Choose your country to auto-select currency.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-foreground">Country</label>
                    <CountrySelect
                      value={draft.country}
                      onChange={(code, info) => {
                        setStepError("");
                        setDraft((prev) => ({
                          ...prev,
                          country: code,
                          currency: info.currencyCode || prev.currency,
                        }));
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-foreground">Pricing currency</label>
                    <input
                      type="text"
                      readOnly
                      value={`${countryInfo.currencySymbol} ${draft.currency} — ${countryInfo.name}`}
                      className="w-full rounded-lg border border-input bg-muted/50 px-3 py-2.5 text-sm font-semibold text-foreground"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-foreground">
                      Hourly rate ({draft.currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.hourlyRate}
                      onChange={(e) => update("hourlyRate", e.target.value)}
                      placeholder={`e.g. ${draft.currency === "NGN" ? "15000" : "25"}`}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-foreground">
                      Starting project price ({draft.currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.startingPrice}
                      onChange={(e) => update("startingPrice", e.target.value)}
                      placeholder={`e.g. ${draft.currency === "NGN" ? "50000" : "100"}`}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">Availability</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {AVAILABILITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => update("availability", opt.value)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          draft.availability === opt.value
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-card text-foreground hover:border-primary/50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <AutocompleteChips
                  label="Languages spoken"
                  values={draft.languages}
                  onChange={(next) => update("languages", next)}
                  suggestions={LANGUAGES_LIST}
                  recommended={["English", "French", "Spanish", "Arabic", "Portuguese"]}
                  placeholder="Type a language..."
                  max={10}
                />
              </div>
            )}

            {/* STEP 5 — Profile Photo & Portfolio */}
            {draft.step === 5 && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-xl font-extrabold text-foreground">Profile photo &amp; portfolio</h1>
                  <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                    Upload a real photo and showcase your best work. PNG, JPG, WEBP, or GIF up to 2.5 MB each.
                  </p>
                </div>

                {/* Profile Photo Upload */}
                <div className="rounded-xl border border-border bg-muted/30 p-4 flex flex-col sm:flex-row items-center gap-4">
                  <div className="h-24 w-24 rounded-full overflow-hidden border-2 border-primary/30 bg-card flex items-center justify-center shrink-0">
                    {draft.photoUrl ? (
                      <img src={draft.photoUrl} alt="Profile preview" className="h-full w-full object-cover" />
                    ) : (
                      <ImagePlus className="h-8 w-8 text-muted-foreground" />
                    )}
                  </div>
                  <div className="space-y-2 text-center sm:text-left">
                    <div className="text-sm font-bold text-foreground">Profile photo</div>
                    <p className="text-xs text-muted-foreground">
                      Profiles with a clear headshot earn more client trust and hire offers.
                    </p>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                      >
                        {uploadingPhoto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {draft.photoUrl ? "Change photo" : "Upload photo"}
                      </button>
                      {draft.photoUrl && (
                        <button
                          type="button"
                          onClick={() => update("photoUrl", "")}
                          className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-destructive"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Existing Portfolio Items */}
                <div className="space-y-3">
                  <h2 className="text-sm font-bold text-foreground">
                    Portfolio items ({draft.portfolio.length})
                  </h2>

                  {draft.portfolio.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-border p-3.5 flex flex-col sm:flex-row gap-3">
                      <div className="h-24 w-full sm:w-32 rounded-lg overflow-hidden border border-border bg-muted/40 flex items-center justify-center shrink-0 relative">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                        ) : (
                          <ImagePlus className="h-6 w-6 text-muted-foreground" />
                        )}
                        <label className="absolute bottom-1 right-1 cursor-pointer rounded-md bg-background/90 border border-border px-2 py-0.5 text-[10px] font-bold hover:bg-muted">
                          {uploadingPortfolioIdx === idx ? "..." : "Upload"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) => handleExistingPortImageUpload(idx, e)}
                          />
                        </label>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold text-foreground truncate">{item.title}</div>
                          <button
                            type="button"
                            onClick={() => removePortfolioItem(idx)}
                            className="text-muted-foreground hover:text-destructive p-1"
                            aria-label="Remove portfolio item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {item.description && (
                          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{item.description}</p>
                        )}
                        {item.link && safeExternalUrl(item.link) && (
                          <a
                            href={safeExternalUrl(item.link)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                          >
                            {item.link} <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Add New Portfolio Item Form */}
                  <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4 space-y-3">
                    <div className="text-xs font-bold text-primary">Add a portfolio project (optional)</div>
                    <input
                      type="text"
                      value={newPortTitle}
                      onChange={(e) => setNewPortTitle(e.target.value)}
                      placeholder="Project title (e.g. SaaS Landing Page Redesign)"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                    <textarea
                      rows={2}
                      value={newPortDesc}
                      onChange={(e) => setNewPortDesc(e.target.value)}
                      placeholder="Brief description of what you delivered..."
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                    <input
                      type="url"
                      value={newPortLink}
                      onChange={(e) => setNewPortLink(e.target.value)}
                      placeholder="Live project link (optional, https://...)"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        ref={newPortInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={handleNewPortImageUpload}
                      />
                      <button
                        type="button"
                        disabled={uploadingNewPort}
                        onClick={() => newPortInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold hover:bg-muted"
                      >
                        {uploadingNewPort ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5 text-primary" />}
                        {newPortImage ? "Change image" : "Upload image"}
                      </button>
                      {newPortImage && (
                        <img src={newPortImage} alt="Preview" className="h-9 w-14 rounded-md object-cover border border-border" />
                      )}
                      <button
                        type="button"
                        onClick={addPortfolioItem}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add item
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 6 — Review & Publish */}
            {draft.step === 6 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-extrabold text-foreground">Review your freelancer profile</h1>
                  <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                    Double-check your details before publishing. Once published, clients can discover and hire you on PayGigs.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-muted/25 p-4 sm:p-5 space-y-4">
                  <div className="flex items-start gap-3.5">
                    {draft.photoUrl ? (
                      <img src={draft.photoUrl} alt="Profile" className="h-16 w-16 rounded-full object-cover border border-border shrink-0" />
                    ) : (
                      <div className="h-16 w-16 rounded-full bg-secondary flex items-center justify-center text-xl font-extrabold text-primary shrink-0">
                        {(user?.firstName || user?.email || "F").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-base font-extrabold text-foreground">
                        {[user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Your Name"}
                      </div>
                      <div className="text-sm font-semibold text-primary">{draft.title}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {draft.category} · {getCountryFlag(draft.country)} {countryInfo.name} ·{" "}
                        {AVAILABILITY_OPTIONS.find((a) => a.value === draft.availability)?.label}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-y border-border py-3 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Hourly rate</span>
                      <span className="font-bold text-foreground tabular-nums">
                        {draft.hourlyRate ? `${countryInfo.currencySymbol}${Number(draft.hourlyRate).toLocaleString()} ${draft.currency}/hr` : "Not set"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Starting price</span>
                      <span className="font-bold text-foreground tabular-nums">
                        {draft.startingPrice ? `${countryInfo.currencySymbol}${Number(draft.startingPrice).toLocaleString()} ${draft.currency}` : "Not set"}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-foreground mb-1">Overview</div>
                    <p className="text-xs text-muted-foreground whitespace-pre-line">{draft.bio}</p>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-foreground mb-1.5">Skills ({draft.skills.length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.skills.map((s) => (
                        <span key={s} className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  {draft.tools.length > 0 && (
                    <div>
                      <div className="text-xs font-bold text-foreground mb-1">Tools &amp; software</div>
                      <p className="text-xs text-muted-foreground">{draft.tools.join(", ")}</p>
                    </div>
                  )}

                  {draft.languages.length > 0 && (
                    <div>
                      <div className="text-xs font-bold text-foreground mb-1">Languages</div>
                      <p className="text-xs text-muted-foreground">{draft.languages.join(", ")}</p>
                    </div>
                  )}

                  {draft.portfolio.length > 0 && (
                    <div>
                      <div className="text-xs font-bold text-foreground mb-2">Portfolio ({draft.portfolio.length})</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {draft.portfolio.map((p, idx) => (
                          <div key={idx} className="rounded-lg border border-border bg-card p-2.5 flex items-center gap-2.5">
                            {p.imageUrl && (
                              <img src={p.imageUrl} alt={p.title} className="h-12 w-16 rounded object-cover border border-border shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{p.title}</div>
                              {p.description && <div className="text-[11px] text-muted-foreground truncate">{p.description}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Wizard Navigation Buttons — Back/Next ONLY on Steps 1–5; Publish ONLY on Step 6 */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-border">
              <button
                type="button"
                disabled={draft.step === 1 || publishing}
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-bold text-foreground hover:bg-muted disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>

              {draft.step < TOTAL_STEPS ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-90"
                >
                  Next Step <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={handlePublish}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {publishing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {publishing ? "Publishing..." : "Publish Profile"}
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
