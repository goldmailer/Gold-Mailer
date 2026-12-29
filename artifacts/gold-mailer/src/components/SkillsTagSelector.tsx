import React, { useEffect, useMemo, useRef, useState } from "react";
import { X, Search, Check } from "lucide-react";
import { pgFetch } from "@/lib/paygigs-api";

export interface SkillOption {
  id: number;
  name: string;
  slug: string;
  categoryId: number;
  categoryName: string;
}

let cachedSkillsPromise: Promise<SkillOption[]> | null = null;
let cachedSkills: SkillOption[] | null = null;
const cacheListeners = new Set<() => void>();

export function invalidateSkillsCache() {
  cachedSkills = null;
  cachedSkillsPromise = null;
  cacheListeners.forEach((fn) => fn());
}

export async function fetchAllSkills(): Promise<SkillOption[]> {
  if (cachedSkills) return cachedSkills;
  if (!cachedSkillsPromise) {
    cachedSkillsPromise = pgFetch<{ skills: SkillOption[] }>("/api/mp/skills/all")
      .then((res) => {
        cachedSkills = Array.isArray(res?.skills) ? res.skills : [];
        return cachedSkills;
      })
      .catch((err) => {
        cachedSkillsPromise = null;
        throw err;
      });
  }
  return cachedSkillsPromise;
}

interface SkillsTagSelectorProps {
  selectedIds: number[];
  onChange: (ids: number[], skills: SkillOption[]) => void;
  maxSkills?: number;
  categoryId?: number;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
}

export function SkillsTagSelector({
  selectedIds,
  onChange,
  maxSkills = 20,
  categoryId,
  label,
  placeholder = "Type a skill (e.g. React, Logo Design, SEO)...",
  disabled = false,
  compact = false,
}: SkillsTagSelectorProps) {
  const [allSkills, setAllSkills] = useState<SkillOption[]>(cachedSkills || []);
  const [loading, setLoading] = useState(!cachedSkills);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [version, setVersion] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onInvalidate = () => setVersion((v) => v + 1);
    cacheListeners.add(onInvalidate);
    return () => {
      cacheListeners.delete(onInvalidate);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchAllSkills()
      .then((list) => {
        if (alive) {
          setAllSkills(list);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [version]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, []);

  const skillById = useMemo(() => {
    const m = new Map<number, SkillOption>();
    for (const s of allSkills) m.set(Number(s.id), s);
    return m;
  }, [allSkills]);

  const selectedSet = useMemo(() => new Set(selectedIds.map(Number)), [selectedIds]);
  const selectedSkills = useMemo(
    () =>
      selectedIds
        .map((id) => skillById.get(Number(id)))
        .filter((s): s is SkillOption => Boolean(s)),
    [selectedIds, skillById]
  );

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = allSkills.filter((s) => {
      if (selectedSet.has(Number(s.id))) return false;
      if (categoryId && Number(categoryId) > 0 && Number(s.categoryId) !== Number(categoryId)) {
        if (!q) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.categoryName.toLowerCase().includes(q)
      );
    });

    if (q) {
      filtered.sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      });
    } else if (categoryId && Number(categoryId) > 0) {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    return filtered.slice(0, 30);
  }, [allSkills, query, selectedSet, categoryId]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, suggestions.length]);

  const atLimit = selectedIds.length >= maxSkills;

  const addSkill = (skill: SkillOption) => {
    if (disabled || atLimit || selectedSet.has(Number(skill.id))) return;
    const nextIds = [...selectedIds, Number(skill.id)];
    const nextSkills = [...selectedSkills, skill];
    onChange(nextIds, nextSkills);
    setQuery("");
    setHighlightIndex(0);
    inputRef.current?.focus();
  };

  const removeSkill = (id: number) => {
    if (disabled) return;
    const nextIds = selectedIds.filter((s) => Number(s) !== Number(id));
    const nextSkills = nextIds
      .map((sid) => skillById.get(Number(sid)))
      .filter((s): s is SkillOption => Boolean(s));
    onChange(nextIds, nextSkills);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !query && selectedIds.length > 0) {
      removeSkill(selectedIds[selectedIds.length - 1]);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((i) => Math.min(suggestions.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter" && open && suggestions[highlightIndex]) {
      e.preventDefault();
      addSkill(suggestions[highlightIndex]);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        {label ? (
          <label className="text-xs font-bold text-foreground">{label}</label>
        ) : (
          <span />
        )}
        <span
          className={`text-[11px] font-semibold tabular-nums ${
            atLimit ? "text-amber-500" : "text-muted-foreground"
          }`}
        >
          {selectedIds.length} / {maxSkills} skills selected
        </span>
      </div>

      <div
        onClick={() => {
          if (!disabled) {
            inputRef.current?.focus();
            setOpen(true);
          }
        }}
        className={`flex flex-wrap items-center gap-1.5 rounded-xl border bg-background transition-colors cursor-text ${
          compact ? "px-2.5 py-1.5 min-h-[38px]" : "px-3 py-2 min-h-[44px]"
        } ${
          open
            ? "border-primary ring-2 ring-primary/20"
            : "border-border hover:border-primary/50"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        {selectedSkills.map((skill) => (
          <span
            key={skill.id}
            className="inline-flex items-center gap-1 rounded-lg bg-primary/15 border border-primary/25 text-primary px-2 py-0.5 text-xs font-semibold max-w-full"
          >
            <span className="truncate max-w-[180px]">{skill.name}</span>
            {!disabled && (
              <button
                type="button"
                aria-label={`Remove ${skill.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeSkill(skill.id);
                }}
                className="rounded-full p-0.5 hover:bg-primary/25 transition-colors shrink-0"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}

        {!atLimit && !disabled && (
          <div className="flex items-center gap-1.5 flex-1 min-w-[140px]">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={selectedIds.length === 0 ? placeholder : "Add another skill..."}
              className="w-full bg-transparent text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
        )}

        {atLimit && (
          <span className="text-[11px] font-medium text-amber-500 px-1">
            Skill limit reached
          </span>
        )}
      </div>

      {open && !atLimit && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-border bg-card shadow-xl"
        >
          {loading ? (
            <div className="px-3 py-4 text-xs text-muted-foreground text-center">
              Loading skills...
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3 py-4 text-xs text-muted-foreground text-center">
              {query
                ? `No matching skills found for "${query}".`
                : "Start typing to search all skills."}
            </div>
          ) : (
            suggestions.map((skill, idx) => (
              <button
                key={skill.id}
                type="button"
                role="option"
                aria-selected={idx === highlightIndex}
                onMouseEnter={() => setHighlightIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  addSkill(skill);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors border-b border-border/50 last:border-b-0 ${
                  idx === highlightIndex
                    ? "bg-primary/10 text-foreground"
                    : "text-foreground hover:bg-muted/60"
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="font-bold">{skill.name}</span>
                  <span className="text-muted-foreground"> — {skill.categoryName}</span>
                </span>
                <Check className="h-3.5 w-3.5 text-primary opacity-60 shrink-0" />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
