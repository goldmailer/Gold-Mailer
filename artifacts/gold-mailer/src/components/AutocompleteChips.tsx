import React, { useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";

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
}

export function AutocompleteChips({
  values,
  onChange,
  suggestions,
  recommended = [],
  placeholder = "Type to search...",
  max = 15,
  allowCustom = true,
  label,
  helperText,
}: AutocompleteChipsProps) {
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const normalizedSet = useMemo(
    () => new Set(values.map((v) => v.trim().toLowerCase())),
    [values]
  );

  const filteredSuggestions = useMemo(() => {
    const q = input.trim().toLowerCase();
    if (!q) return [];
    return suggestions
      .filter((s) => s.toLowerCase().includes(q) && !normalizedSet.has(s.toLowerCase()))
      .slice(0, 10);
  }, [input, suggestions, normalizedSet]);

  const availableRecommended = useMemo(() => {
    return recommended.filter((r) => !normalizedSet.has(r.toLowerCase())).slice(0, 10);
  }, [recommended, normalizedSet]);

  const addValue = (raw: string) => {
    const clean = raw.trim().replace(/\s+/g, " ");
    if (!clean) return;
    if (values.length >= max) return;
    if (normalizedSet.has(clean.toLowerCase())) {
      setInput("");
      return;
    }
    onChange([...values, clean]);
    setInput("");
    inputRef.current?.focus();
  };

  const removeValue = (val: string) => {
    onChange(values.filter((v) => v !== val));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (filteredSuggestions.length > 0 && input.trim().length > 0) {
        // Exact match wins, otherwise allow custom if typed
        const exact = filteredSuggestions.find(
          (s) => s.toLowerCase() === input.trim().toLowerCase()
        );
        if (exact) {
          addValue(exact);
        } else if (allowCustom) {
          addValue(input);
        } else {
          addValue(filteredSuggestions[0]);
        }
      } else if (allowCustom && input.trim()) {
        addValue(input);
      }
    } else if (e.key === "Backspace" && !input && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  const atLimit = values.length >= max;

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-foreground">{label}</label>
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
            {values.length}/{max} selected
          </span>
        </div>
      )}

      {/* Selected chips */}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((val) => (
            <span
              key={val}
              className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
            >
              <span>{val}</span>
              <button
                type="button"
                onClick={() => removeValue(val)}
                className="rounded hover:bg-primary/20 p-0.5 transition-colors"
                aria-label={`Remove ${val}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input + instant popup suggestions */}
      <div className="relative">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={input}
            disabled={atLimit}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 160)}
            onKeyDown={handleKeyDown}
            placeholder={atLimit ? `Maximum of ${max} items added` : placeholder}
            className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2.5 text-sm text-foreground outline-none focus:border-primary disabled:opacity-50"
          />
        </div>

        {focused && input.trim().length > 0 && !atLimit && (
          <div className="absolute left-0 right-0 z-40 mt-1 rounded-xl border border-border bg-card shadow-2xl overflow-hidden">
            {filteredSuggestions.length > 0 ? (
              <div className="max-h-56 overflow-y-auto py-1">
                {filteredSuggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addValue(item)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs sm:text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <span>{item}</span>
                    <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
                  </button>
                ))}
              </div>
            ) : null}

            {allowCustom &&
              !suggestions.some(
                (s) => s.toLowerCase() === input.trim().toLowerCase()
              ) &&
              !normalizedSet.has(input.trim().toLowerCase()) && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => addValue(input)}
                  className="flex w-full items-center gap-2 border-t border-border px-3 py-2.5 text-left text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Add &ldquo;{input.trim()}&rdquo;</span>
                </button>
              )}
          </div>
        )}
      </div>

      {/* Category-recommended chips before typing */}
      {availableRecommended.length > 0 && !atLimit && (
        <div className="pt-1 space-y-1.5">
          <div className="text-[11px] font-medium text-muted-foreground">
            Suggested — tap to add:
          </div>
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
