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
    <div className="rounded-2xl border border-border bg-muted p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <Wallet size={14} className="text-primary" /> Task Earning Wallet ({conversion.currencyCode})
        </span>
        <Link href="/withdraw" className="text-muted-foreground hover:text-primary transition-colors">
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <p className="mt-3 text-2xl font-black text-primary tabular-nums">
        {isLoading
          ? "—"
          : `${conversion.symbol}${conversion.formatted} ${conversion.currencyCode}`}
      </p>

      <p className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
        <Sparkles size={11} className="text-primary" />
        Withdrawable via Bank Transfer or Crypto
      </p>
    </div>
  );
}
