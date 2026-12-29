import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { ALL_COUNTRIES, type CountryInfo, getCountryByCode, getCountryFlag } from "@/lib/countries";

interface CountrySelectProps {
  value: string;
  onChange: (countryCode: string, country: CountryInfo) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  showCurrency?: boolean;
}

export function CountrySelect({
  value,
  onChange,
  placeholder = "Select country",
  disabled = false,
  className = "",
  id,
  showCurrency = true,
}: CountrySelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(() => (value ? getCountryByCode(value) : undefined), [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_COUNTRIES;
    return ALL_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.currencyCode.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const handleSelect = (country: CountryInfo) => {
    onChange(country.code, country);
    setQuery("");
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2.5 text-left text-sm text-foreground outline-none transition-colors hover:border-primary/60 focus:border-primary disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected ? (
            <>
              <span className="text-base leading-none shrink-0" aria-hidden="true">
                {getCountryFlag(selected.code)}
              </span>
              <span className="truncate font-medium">{selected.name}</span>
              <span className="text-[11px] text-muted-foreground shrink-0">
                ({selected.code}{showCurrency ? ` · ${selected.currencyCode}` : ""})
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 z-50 mt-1.5 rounded-xl border border-border bg-card shadow-2xl overflow-hidden"
          role="listbox"
        >
          <div className="flex items-center gap-2 border-b border-border px-3 py-2 bg-muted/40">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country, code, or currency..."
              className="w-full bg-transparent text-xs sm:text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                No matching countries found
              </div>
            ) : (
              filtered.map((country) => {
                const isSelected = selected?.code === country.code;
                return (
                  <button
                    key={country.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(country)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs sm:text-sm transition-colors ${
                      isSelected
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {getCountryFlag(country.code)}
                      </span>
                      <span className="truncate">{country.name}</span>
                      <span className="text-[11px] text-muted-foreground shrink-0">{country.code}</span>
                    </span>
                    {showCurrency && (
                      <span className="text-[11px] font-semibold text-muted-foreground shrink-0 tabular-nums">
                        {country.currencySymbol} {country.currencyCode}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
