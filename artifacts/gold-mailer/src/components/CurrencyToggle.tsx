import React, { useState, useEffect } from "react";
import { getActiveCurrencyMode, setActiveCurrencyMode } from "@/lib/currency";

export function CurrencyToggle({ className = "" }: { className?: string }) {
  const [currency, setCurrency] = useState<"USD" | "NGN">(getActiveCurrencyMode());

  useEffect(() => {
    setCurrency(getActiveCurrencyMode());
  }, []);

  const handleToggle = (next: "USD" | "NGN") => {
    setActiveCurrencyMode(next);
    setCurrency(next);
  };

  return (
    <div className={`inline-flex items-center rounded-lg border border-white/10 bg-[#141414] p-0.5 text-xs ${className}`}>
      <button
        type="button"
        onClick={() => handleToggle("USD")}
        className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
          currency === "USD"
            ? "bg-[#00ff88] text-black shadow-sm"
            : "text-zinc-400 hover:text-white"
        }`}
        title="Default Currency: United States Dollar ($)"
      >
        $ USD
      </button>
      <button
        type="button"
        onClick={() => handleToggle("NGN")}
        className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
          currency === "NGN"
            ? "bg-[#00ff88] text-black shadow-sm"
            : "text-zinc-400 hover:text-white"
        }`}
        title="Switch to Nigerian Naira (₦)"
      >
        ₦ NGN
      </button>
    </div>
  );
}
