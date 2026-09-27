import React, { useState, useMemo, useRef, useEffect } from "react";
import { ChevronDown, Search, Check } from "lucide-react";
import { ALL_COUNTRY_DIAL_CODES, CountryDialInfo } from "@/lib/countryCodes";

interface CountryCodeSelectProps {
  value: string; // Country code, e.g. "NG"
  onChange: (country: CountryDialInfo) => void;
  disabled?: boolean;
}

export function CountryCodeSelect({ value, onChange, disabled }: CountryCodeSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedCountry = useMemo(() => {
    return (
      ALL_COUNTRY_DIAL_CODES.find((c) => c.code === value) ||
      ALL_COUNTRY_DIAL_CODES.find((c) => c.code === "US") || ALL_COUNTRY_DIAL_CODES[0]
    );
  }, [value]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_COUNTRY_DIAL_CODES;
    return ALL_COUNTRY_DIAL_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleSelect = (c: CountryDialInfo) => {
    onChange(c);
    setIsOpen(false);
    setSearch("");
  };

  return (
    <div className="relative inline-block" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        data-testid="country-code-trigger"
        className="flex items-center gap-1.5 h-11 px-3 bg-muted/50 border border-input rounded-xl hover:bg-muted/80 text-foreground text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-primary/20 shrink-0"
        title={`${selectedCountry.name} (${selectedCountry.dialCode})`}
      >
        <span className="text-lg leading-none select-none">{selectedCountry.flag}</span>
        <span className="font-mono text-xs font-bold text-foreground">
          {selectedCountry.dialCode}
        </span>
        <ChevronDown size={14} className={`text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-72 max-h-80 bg-card border border-border rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col animate-in fade-in-0 zoom-in-95 duration-150">
          <div className="p-2 border-b border-border bg-muted/30">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country or code..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-input rounded-lg focus:outline-none focus:border-primary text-foreground placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <div className="overflow-y-auto max-h-60 p-1 divide-y divide-border/20">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                No country found
              </div>
            ) : (
              filtered.map((c) => {
                const isSelected = c.code === selectedCountry.code;
                return (
                  <button
                    key={`${c.code}-${c.dialCode}`}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className={`w-full flex items-center justify-between px-3 py-2 text-left rounded-lg text-xs transition-colors ${
                      isSelected
                        ? "bg-primary/10 text-primary font-bold"
                        : "hover:bg-accent text-foreground"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <span className="text-base select-none">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="font-mono font-bold text-[11px] text-muted-foreground">
                        {c.dialCode}
                      </span>
                      {isSelected && <Check size={14} className="text-primary" />}
                    </div>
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
