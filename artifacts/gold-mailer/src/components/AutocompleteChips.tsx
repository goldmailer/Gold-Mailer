import React, { useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { smartFilterStrings } from "@/lib/smart-search";

interface AutocompleteChipsProps {
  values: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
  recommended?: string[];
  placeholder?: string;
  max?: number;
  allowCustom?: boolean;
  label?: string;
  helperText?: string;
  isTools?: boolean;
}

export function AutocompleteChips({
  values,
  onChange,
  suggestions,
  recommended = [],
  placeholder = "Search",
  max = 15,
  allowCustom = true,
  label,
  helperText,
  isTools = false,
}: AutocompleteChipsProps) {
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const normalizedSet = useMemo(
    () => new Set(values.map((v) => v.trim().toLowerCase())),
    [values]
  );

  const trimmed = input.trim();

  const filteredSuggestions = useMemo(() => {
    if (!trimmed) return [];
    return smartFilterStrings(suggestions, trimmed, normalizedSet, isTools, 12);
  }, [trimmed, suggestions, normalizedSet, isTools]);

  const availableRecommended = useMemo(() => {
    return recommended.filter((r) => !normalizedSet.has(r.toLowerCase())).slice(0, 8);
  }, [recommended, normalizedSet]);

  const addValue = (raw: string) => {
    const clean = raw.trim().replace(/,+$/, "").replace(/\s+/g, " ");
    if (!clean) return;
    if (values.length >= max) return;
    if (normalizedSet.has(clean.toLowerCase())) {
      setInput("");
      return;
    }
    onChange([...values, clean]);
    setInput("");
    setFocused(true);
    inputRef.current?.focus();
  };

  const removeValue = (val: string) => {
    onChange(values.filter((v) => v !== val));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val.includes(",")) {
      const parts = val.split(",");
      const toAdd = parts.slice(0, -1).map((p) => p.trim()).filter(Boolean);
      const rest = parts[parts.length - 1] ?? "";
      if (toAdd.length > 0 && values.length < max) {
        const next = [...values];
        const lowerSet = new Set(next.map((v) => v.toLowerCase()));
        for (const p of toAdd) {
          if (next.length >= max) break;
          if (!lowerSet.has(p.toLowerCase())) {
            lowerSet.add(p.toLowerCase());
            next.push(p);
          }
        }
        onChange(next);
      }
      setInput(rest);
      return;
    }
    setInput(val);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (filteredSuggestions.length > 0 && trimmed.length > 0) {
        addValue(filteredSuggestions[0]);
      } else if (allowCustom && trimmed) {
        addValue(trimmed);
      }
    } else if (e.key === "Backspace" && !input && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  const atLimit = values.length >= max;
  const showDropdown = focused && trimmed.length > 0 && !atLimit;

  return (
    <div className="space-y-2 w-full min-w-0">
      {label && (
        <div className="flex items-center justify-between gap-2 min-w-0">
          <label className="text-xs font-bold text-foreground truncate min-w-0">{label}</label>
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums shrink-0 whitespace-nowrap">
            {values.length}/{max} selected
          </span>
        </div>
      )}

      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((val, idx) => (
            <span
              key={val}
              className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary max-w-full"
            >
              <span className="truncate">
                {val}
                {idx < values.length - 1 ? "," : ""}
              </span>
              <button
                type="button"
                onClick={() => removeValue(val)}
                className="rounded hover:bg-primary/20 p-0.5 transition-colors shrink-0"
                aria-label={`Remove ${val}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative w-full min-w-0">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={input}
            disabled={atLimit}
            onChange={handleChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 160)}
            onKeyDown={handleKeyDown}
            placeholder={atLimit ? `Maximum of ${max} items added` : placeholder}
            className="w-full min-w-0 rounded-xl border border-input bg-background pl-9 pr-3 py-2.5 text-sm text-foreground outline-none focus:border-primary disabled:opacity-50"
            autoComplete="off"
          />
        </div>

        {showDropdown && (
          <div className="relative z-40 mt-2 w-full rounded-xl border border-border bg-card shadow-lg overflow-hidden">
            {filteredSuggestions.length > 0 ? (
              <div className="max-h-52 overflow-y-auto py-1">
                {filteredSuggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addValue(item)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs sm:text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <span className="truncate">{item}</span>
                    <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-3 py-2.5 text-xs text-muted-foreground text-center">
                No match found for &ldquo;{trimmed}&rdquo;
              </div>
            )}

            {allowCustom &&
              !suggestions.some((s) => s.toLowerCase() === trimmed.toLowerCase()) &&
              !normalizedSet.has(trimmed.toLowerCase()) && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => addValue(trimmed)}
                  className="flex w-full items-center gap-2 border-t border-border px-3 py-2.5 text-left text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Add &ldquo;{trimmed}&rdquo;</span>
                </button>
              )}
          </div>
        )}
      </div>

      {availableRecommended.length > 0 && !atLimit && (
        <div className="pt-1 space-y-1.5">
          <div className="text-[11px] font-medium text-muted-foreground">Popular</div>
          <div className="flex flex-wrap gap-1.5">
            {availableRecommended.map((rec) => (
              <button
                key={rec}
                type="button"
                onClick={() => addValue(rec)}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Plus className="h-3 w-3 text-primary" />
                {rec}
              </button>
            ))}
          </div>
        </div>
      )}

      {helperText && <p className="text-[11px] text-muted-foreground">{helperText}</p>}
    </div>
  );
}
