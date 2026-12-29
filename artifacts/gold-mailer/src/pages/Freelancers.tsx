import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { MapPin, Search, Star, SlidersHorizontal } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { SkillsTagSelector } from "@/components/SkillsTagSelector";
import { FREELANCE_CATEGORIES, formatCurrency } from "@/lib/paygigs-api";

export default function Freelancers() {
  const [freelancers, setFreelancers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [skill, setSkill] = useState("");
  const [country, setCountry] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minRating, setMinRating] = useState("");
  const [availability, setAvailability] = useState("all");
  const [sort, setSort] = useState("newest");
  const [showFilters, setShowFilters] = useState(false);
  const [skillIds, setSkillIds] = useState<number[]>([]);
  const [onlineOnly, setOnlineOnly] = useState(false);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (category && category !== "all") params.set("category", category);
    if (skill.trim()) params.set("skill", skill.trim());
    if (country.trim()) params.set("country", country.trim().toUpperCase());
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minRating) params.set("minRating", minRating);
    if (availability && availability !== "all") params.set("availability", availability);
    if (sort) params.set("sort", sort);

    try {
      if (skillIds.length > 0 || onlineOnly) {
        const mp = new URLSearchParams();
        if (search.trim()) mp.set("q", search.trim());
        if (skillIds.length > 0) mp.set("skillIds", skillIds.join(","));
        if (country.trim()) mp.set("country", country.trim().toUpperCase());
        if (maxPrice) mp.set("maxRate", maxPrice);
        if (onlineOnly) mp.set("onlineOnly", "1");
        const res = await fetch(`/api/mp/freelancers?${mp.toString()}`);
        const data = await res.json();
        setFreelancers(
          (data?.freelancers || []).map((f: any) => ({
            ...f,
            startingPrice: f.startingPrice ?? f.hourlyRate ?? 0,
            category: f.category || f.headline || "Freelancer",
            rating: f.rating ?? f.avgRating ?? 0,
          }))
        );
      } else {
        const res = await fetch(`/api/freelancers?${params.toString()}`);
        const data = await res.json();
        setFreelancers(data?.freelancers || []);
      }
    } catch {
      setFreelancers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, availability, sort]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-foreground">Hire Freelancers Online</h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Browse real registered freelancers on PayGigs. Filter by skills, category, country, rate, and rating.
            </p>
          </div>
          <a
            href="/freelancer/setup"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 whitespace-nowrap"
          >
            Register Freelancer Profile
          </a>
        </div>

        {/* Search & Filters */}
        <div className="pg-card p-3.5 mb-6 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && load()}
                placeholder="Search by name, title, or skill..."
                className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary"
            >
              <option value="all">All Categories</option>
              {FREELANCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold outline-none focus:border-primary"
            >
              <option value="newest">Newest</option>
              <option value="rating">Top Rated</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
            </button>
            <button
              type="button"
              onClick={load}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
            >
              Search
            </button>
          </div>

          <SkillsTagSelector
            selectedIds={skillIds}
            onChange={(ids) => setSkillIds(ids)}
            maxSkills={10}
            label="Filter by Skills"
            placeholder="Search skills (e.g. React, UI/UX, Copywriting)..."
            compact
          />

          <div className="flex items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-muted-foreground">
              <input
                type="checkbox"
                checked={onlineOnly}
                onChange={(e) => setOnlineOnly(e.target.checked)}
              />
              Online now only
            </label>
            <Link href="/projects" className="text-primary font-bold hover:underline">
              Browse Open Projects →
            </Link>
          </div>

          {showFilters && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-border">
              <input
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="Skill (e.g. React)"
                className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))}
                placeholder="Country (e.g. US)"
                className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
              <input
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min price"
                className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max price"
                className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
              <div className="flex gap-1.5">
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(e.target.value)}
                  className="flex-1 rounded-lg border border-input bg-background px-2 py-1.5 text-xs outline-none focus:border-primary"
                >
                  <option value="">Any rating</option>
                  <option value="4">4.0+ stars</option>
                  <option value="3">3.0+ stars</option>
                </select>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                  className="flex-1 rounded-lg border border-input bg-background px-2 py-1.5 text-xs outline-none focus:border-primary"
                >
                  <option value="all">Any status</option>
                  <option value="available">Available</option>
                  <option value="part_time">Part-time</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="pg-card h-44 animate-pulse bg-muted/60" />
            ))}
          </div>
        ) : freelancers.length === 0 ? (
          <div className="pg-card p-10 text-center">
            <h2 className="text-base font-bold text-foreground">No freelancers yet</h2>
            <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
              Only real registered freelancer profiles appear here. Adjust your filters or create your freelancer profile now.
            </p>
            <a
              href="/freelancer/setup"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
            >
              Create Freelancer Profile
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {freelancers.map((f) => (
              <Link
                key={f.id}
                href={`/freelancers/${f.slug}`}
                className="pg-card p-3.5 transition-all hover:border-primary/50 hover:-translate-y-0.5 flex flex-col"
              >
                <div className="flex items-center gap-2.5">
                  {f.photoUrl ? (
                    <img src={f.photoUrl} alt={f.name} className="h-10 w-10 rounded-full object-cover border border-border shrink-0" />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                      {(f.name || "F").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">{f.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{f.title}</div>
                  </div>
                </div>

                <p className="mt-2.5 text-xs text-muted-foreground line-clamp-2 flex-1">{f.bio || f.category}</p>

                {Array.isArray(f.skills) && f.skills.length > 0 && (
                  <div className="mt-2 text-[11px] text-primary truncate">
                    {f.skills.slice(0, 3).join(" · ")}
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                    <span className="font-semibold text-foreground tabular-nums">
                      {f.rating > 0 ? f.rating.toFixed(1) : "New"}
                    </span>
                    {f.reviewCount > 0 && <span>({f.reviewCount})</span>}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {f.country}
                  </span>
                </div>

                <div className="mt-2.5 pt-2.5 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground capitalize">{String(f.availability).replace(/_/g, " ")}</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {formatCurrency(f.hourlyRate || f.startingPrice, f.currency)}
                    {f.hourlyRate > 0 ? "/hr" : ""}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
