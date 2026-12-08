import React from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";

export function CurrencyToggle({ className = "" }: { className?: string }) {
  const { user } = useAuth();
  const { currencyCode, currencySymbol } = useLiveCurrency(user?.country);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141414] px-3 py-1.5 text-xs font-semibold text-[#00ff88] ${className}`}
      title={`Local currency: ${currencyCode}`}
    >
      <span>{currencySymbol}</span>
      <span>{currencyCode}</span>
    </div>
  );
}
