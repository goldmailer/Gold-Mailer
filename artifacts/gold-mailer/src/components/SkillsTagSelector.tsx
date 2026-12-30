import React, { useEffect, useMemo, useRef, useState } from "react";
import { X, Search, Check, Plus } from "lucide-react";
import { pgFetch } from "@/lib/paygigs-api";
import {
  getFallbackSkillsCatalog,
  makeCustomSkillItem,
  mergeWithFallbackSkills,
  smartFilterSkills,
  type SmartSkillItem,
} from "@/lib/smart-search";

export interface SkillOption extends SmartSkillItem {}

let cachedSkillsPromise: Promise<SkillOption[]> | null = null;
let cachedSkills: SkillOption[] | null = null;
const cacheListeners = new Set<() => void>();

export function invalidateSkillsCache() {
  cachedSkills = null;
  cachedSkillsPromise = null;
  cacheListeners.forEach((fn) => fn());
}

export async function fetchAllSkills(): Promise<SkillOption[]> {
  if (cachedSkills && cachedSkills.length > 0) return cachedSkills;
  if (!cachedSkillsPromise) {
    cachedSkillsPromise = pgFetch<{ skills: SkillOption[] }>("/api/mp/skills/all")
      .then((res) => {
        const apiList = Array.isArray(res?.skills) ? res.skills : [];
        cachedSkills = mergeWithFallbackSkills(apiList);
        return cachedSkills;
      })
      .catch(() => {
        cachedSkillsPromise = null;
        return getFallbackSkillsCatalog();
      });
  }
  return cachedSkillsPromise;
}

interface SkillsTagSelectorProps {
  selectedIds: number[];
  selectedNames?: string[];
  onChange: (ids: number[], skills: SkillOption[]) => void;
  maxSkills?: number;
  categoryId?: number;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  allowCustom?: boolean;
}

export function SkillsTagSelector({
  selectedIds,
  selectedNames = [],
  onChange,
  maxSkills = 15,
  categoryId: _categoryId,
  label,
  placeholder = "Search skills",
  disabled = false,
  compact = false,
  allowCustom = true,
}: SkillsTagSelectorProps) {
  const [allSkills, setAllSkills] = useState<SkillOption[]>(
    () => cachedSkills || getFallbackSkillsCatalog()
  );
  const [customSkills, setCustomSkills] = useState<SkillOption[]>([]);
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
    fetchAllSkills().then((list) => {
      if (alive && list.length > 0) {
        setAllSkills(list);
      }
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

  const combinedCatalog = useMemo(() => {
    if (customSkills.length === 0) return allSkills;
    const seen = new Set(allSkills.map((s) => s.name.toLowerCase()));
    const extras = customSkills.filter((c) => !seen.has(c.name.toLowerCase()));
    return [...allSkills, ...extras];
  }, [allSkills, customSkills]);

  const skillById = useMemo(() => {
    const m = new Map<number, SkillOption>();
    for (const s of combinedCatalog) m.set(Number(s.id), s);
    return m;
  }, [combinedCatalog]);

  const skillByName = useMemo(() => {
    const m = new Map<string, SkillOption>();
    for (const s of combinedCatalog) m.set(s.name.toLowerCase(), s);
    return m;
  }, [combinedCatalog]);

  const selectedSkills = useMemo(() => {
    const out: SkillOption[] = [];
    const seenIds = new Set<number>();
    const seenNames = new Set<string>();

    for (const id of selectedIds) {
      const found = skillById.get(Number(id));
      if (found && !seenIds.has(Number(found.id))) {
        seenIds.add(Number(found.id));
        seenNames.add(found.name.toLowerCase());
        out.push(found);
      }
    }
    for (const name of selectedNames) {
      const clean = String(name || "").trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seenNames.has(lower)) continue;
      const matched = skillByName.get(lower) || makeCustomSkillItem(clean);
      seenIds.add(Number(matched.id));
      seenNames.add(lower);
      out.push(matched);
    }
    return out;
  }, [selectedIds, selectedNames, skillById, skillByName]);

  const selectedIdSet = useMemo(
    () => new Set(selectedSkills.map((s) => Number(s.id))),
    [selectedSkills]
  );

  const selectedNameSet = useMemo(
    () => new Set(selectedSkills.map((s) => s.name.toLowerCase())),
    [selectedSkills]
  );

  const trimmedQuery = query.trim();

  const suggestions = useMemo(() => {
    if (!trimmedQuery) return [];
    return smartFilterSkills(combinedCatalog, trimmedQuery, selectedIdSet, 20).filter(
      (s) => !selectedNameSet.has(s.name.toLowerCase())
    );
  }, [combinedCatalog, trimmedQuery, selectedIdSet, selectedNameSet]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [trimmedQuery, suggestions.length]);

  const atLimit = selectedSkills.length >= maxSkills;

  const commitSkills = (nextSkills: SkillOption[]) => {
    onChange(
      nextSkills.map((s) => Number(s.id)),
      nextSkills
    );
  };

  const addSkill = (skill: SkillOption) => {
    if (disabled || atLimit) return;
    if (selectedIdSet.has(Number(skill.id)) || selectedNameSet.has(skill.name.toLowerCase())) {
      setQuery("");
      return;
    }
    if (!skillById.has(Number(skill.id))) {
      setCustomSkills((prev) => [...prev, skill]);
    }
    commitSkills([...selectedSkills, skill]);
    setQuery("");
    setHighlightIndex(0);
    setOpen(false);
    inputRef.current?.focus();
  };

  const addCustomFromQuery = () => {
    const clean = trimmedQuery.replace(/,+$/, "").trim();
    if (!clean || !allowCustom) return;
    const exactMatch = combinedCatalog.find(
      (s) => s.name.toLowerCase() === clean.toLowerCase()
    );
    if (exactMatch) {
      addSkill(exactMatch);
      return;
    }
    addSkill(makeCustomSkillItem(clean));
  };

  const removeSkill = (skillToRemove: SkillOption) => {
    if (disabled) return;
    const nextSkills = selectedSkills.filter(
      (s) =>
        Number(s.id) !== Number(skillToRemove.id) &&
        s.name.toLowerCase() !== skillToRemove.name.toLowerCase()
    );
    commitSkills(nextSkills);
    inputRef.current?.focus();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val.includes(",")) {
      const parts = val.split(",");
      const toAdd = parts.slice(0, -1).map((p) => p.trim()).filter(Boolean);
      const rest = parts[parts.length - 1] ?? "";
      if (toAdd.length > 0 && !atLimit) {
        let next = [...selectedSkills];
        for (const piece of toAdd) {
          if (next.length >= maxSkills) break;
          const lower = piece.toLowerCase();
          if (next.some((s) => s.name.toLowerCase() === lower)) continue;
          const match =
            smartFilterSkills(combinedCatalog, piece, new Set(next.map((s) => s.id)), 1)[0];
          const item =
            match && match.name.toLowerCase() === lower
              ? match
              : makeCustomSkillItem(piece);
          if (!skillById.has(item.id)) {
            setCustomSkills((prev) => [...prev, item]);
          }
          next.push(item);
        }
        commitSkills(next);
      }
      setQuery(rest);
      setOpen(rest.trim().length > 0);
      return;
    }
    setQuery(val);
    setOpen(val.trim().length > 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !query && selectedSkills.length > 0) {
      removeSkill(selectedSkills[selectedSkills.length - 1]);
      return;
    }
    if (e.key === "ArrowDown" && suggestions.length > 0) {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((i) => Math.min(suggestions.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp" && suggestions.length > 0) {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (suggestions.length > 0 && trimmedQuery) {
        const picked = suggestions[highlightIndex] || suggestions[0];
        addSkill(picked);
      } else if (allowCustom && trimmedQuery) {
        addCustomFromQuery();
      }
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showDropdown = open && trimmedQuery.length > 0 && !atLimit && !disabled;
  const hasExact = combinedCatalog.some(
    (s) => s.name.toLowerCase() === trimmedQuery.toLowerCase()
  );

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
        {label ? (
          <label className="text-xs font-bold text-foreground truncate min-w-0">{label}</label>
        ) : (
          <span />
        )}
        <span
          className={`text-[11px] font-semibold tabular-nums shrink-0 whitespace-nowrap ${
            atLimit ? "text-amber-500" : "text-muted-foreground"
          }`}
        >
          {selectedSkills.length}/{maxSkills} selected
        </span>
      </div>

      <div
        onClick={() => {
          if (!disabled) {
            inputRef.current?.focus();
          }
        }}
        className={`flex flex-wrap items-center gap-1.5 rounded-xl border bg-background transition-colors cursor-text w-full min-w-0 ${
          compact ? "px-2.5 py-1.5 min-h-[38px]" : "px-3 py-2 min-h-[44px]"
        } ${
          open && trimmedQuery.length > 0
            ? "border-primary ring-2 ring-primary/20"
            : "border-border hover:border-primary/50"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        {selectedSkills.map((skill, idx) => (
          <span
            key={`${skill.id}-${skill.name}`}
            className="inline-flex items-center gap-1 rounded-lg bg-primary/15 border border-primary/25 text-primary px-2 py-0.5 text-xs font-semibold max-w-full"
          >
            <span className="truncate max-w-[160px] sm:max-w-[200px]">
              {skill.name}
              {idx < selectedSkills.length - 1 ? "," : ""}
            </span>
            {!disabled && (
              <button
                type="button"
                aria-label={`Remove ${skill.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeSkill(skill);
                }}
                className="rounded-full p-0.5 hover:bg-primary/25 transition-colors shrink-0"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}

        {!atLimit && !disabled && (
          <div className="flex items-center gap-1.5 flex-1 min-w-[110px]">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => {
                if (trimmedQuery.length > 0) setOpen(true);
              }}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={selectedSkills.length === 0 ? placeholder : "Add skill"}
              className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
        )}

        {atLimit && (
          <span className="text-[11px] font-medium text-amber-500 px-1">
            Limit reached
          </span>
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          className="relative z-40 mt-2 w-full max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-lg"
        >
          {suggestions.length === 0 ? (
            <div className="px-3 py-3 text-xs text-muted-foreground text-center space-y-2">
              <div>No skill found for &ldquo;{trimmedQuery}&rdquo;</div>
              {allowCustom && !selectedNameSet.has(trimmedQuery.toLowerCase()) && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addCustomFromQuery();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add &ldquo;{trimmedQuery}&rdquo;
                </button>
              )}
            </div>
          ) : (
            <>
              {suggestions.map((skill, idx) => (
                <button
                  key={`${skill.id}-${skill.name}`}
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
                    {skill.categoryName && skill.categoryName !== "Custom" && (
                      <span className="text-muted-foreground"> · {skill.categoryName}</span>
                    )}
                  </span>
                  <Check className="h-3.5 w-3.5 text-primary opacity-60 shrink-0" />
                </button>
              ))}
              {allowCustom && !hasExact && !selectedNameSet.has(trimmedQuery.toLowerCase()) && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addCustomFromQuery();
                  }}
                  className="w-full flex items-center gap-1.5 px-3 py-2 text-left text-xs font-semibold text-primary hover:bg-primary/10 border-t border-border transition-colors"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Add &ldquo;{trimmedQuery}&rdquo;</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
