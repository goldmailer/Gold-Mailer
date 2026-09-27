import { Link } from "wouter";
import { ArrowUpRight, Wallet, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Wallets } from "@/lib/marketplace";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";

export function WalletSummary({ compact: _compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { convert } = useLiveCurrency(user?.country);

  const { data, isLoading } = useQuery<Wallets>({
    queryKey: ["marketplace-wallets"],
    queryFn: async () => {
      const response = await fetch("/api/marketplace/wallets", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load wallets");
      return response.json();
    },
    staleTime: 15_000,
  });

  const usdVal = Number(data?.earningWallet ?? user?.balance ?? 0);
  const conversion = convert(usdVal);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#1a1a1a] p-4">
      <div className="flex items-center justify-between text-xs text-[#888888]">
        <span className="flex items-center gap-2">
          <Wallet size={14} className="text-[#00ff88]" /> Task Earning Wallet (USD)
        </span>
        <Link href="/withdraw" className="text-[#888888] hover:text-[#00ff88] transition-colors">
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <p className="mt-3 text-2xl font-black text-[#00ff88] tabular-nums">
        {isLoading
          ? "—"
          : conversion.currencyCode !== "USD"
          ? `Available: $${usdVal.toFixed(2)} (≈ ${conversion.symbol}${conversion.formatted} ${conversion.currencyCode})`
          : `Available: $${usdVal.toFixed(2)} USD`}
      </p>

      <p className="mt-1 text-[11px] text-[#888888] flex items-center gap-1">
        <Sparkles size={11} className="text-[#00ff88]" />
        Withdrawable via Bank Transfer or Crypto
        {conversion.currencyCode !== "USD" && (
          <span>· Live rate: 1 USD = {conversion.symbol}{conversion.rate.toLocaleString()}</span>
        )}
      </p>
    </div>
  );
}
