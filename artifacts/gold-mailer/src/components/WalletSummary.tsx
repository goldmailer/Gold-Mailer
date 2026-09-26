import { Link } from "wouter";
import { ArrowUpRight, Wallet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Wallets } from "@/lib/marketplace";
import { USD_TO_NGN_RATE } from "@/lib/currency";

export function WalletSummary({ compact: _compact = false }: { compact?: boolean }) {
  const { data, isLoading } = useQuery<Wallets>({
    queryKey: ["marketplace-wallets"],
    queryFn: async () => {
      const response = await fetch("/api/marketplace/wallets", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load wallets");
      return response.json();
    },
    staleTime: 15_000,
  });

  const usdVal = Number(data?.earningWallet ?? 0);
  const ngnVal = Math.round(usdVal * USD_TO_NGN_RATE).toLocaleString("en-US");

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
      <p className="mt-3 text-2xl font-black text-[#00ff88]">
        {isLoading ? "—" : "Available: $" + usdVal.toFixed(2) + " (≈ ₦" + ngnVal + ")"}
      </p>
      <p className="mt-1 text-[11px] text-[#888888]">Withdrawable via Bank Transfer or Crypto (1 USD = ₦1,550)</p>
    </div>
  );
}