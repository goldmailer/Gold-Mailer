import React, { useEffect, useState, useCallback } from "react";
import { Link } from "wouter";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Briefcase,
  Receipt,
  Wallet,
} from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { pgFetch, formatCurrency, formatDiamonds } from "@/lib/paygigs-api";
import { useToast } from "@/hooks/use-toast";

interface DiamondTx {
  id: number;
  type: string;
  diamonds: number;
  currency: string;
  localAmount: number;
  status: string;
  reference: string | null;
  notes: string | null;
  createdAt: string;
}

interface WalletResponse {
  accountType: string;
  currency: string;
  symbol: string;
  earnerDiamonds: number;
  earnerLocalValue: number;
  advertiserDiamonds: number;
  advertiserLocalValue: number;
  freelancerLocalBalance: number;
  minWithdrawDiamonds: number;
  minWithdrawLocal: number;
  transactions: DiamondTx[];
}

export default function WalletDiamonds() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<WalletResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Converter state (Diamonds <-> Local Currency ONLY — never displays USD conversion rule)
  const [calcDiamonds, setCalcDiamonds] = useState("");
  const [calcLocal, setCalcLocal] = useState("");
  const [quoting, setQuoting] = useState(false);

  // Earner withdrawal request state
  const [withdrawDiamonds, setWithdrawDiamonds] = useState("");
  const [payoutDetails, setPayoutDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isAdvertiser = user?.accountType === "advertiser";
  const isHirer = user?.accountType === "hirer";
  const isSpendWallet = isAdvertiser || isHirer;

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pgFetch<WalletResponse>("/api/wallet/diamonds");
      setData(res);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to load wallet",
        description: err?.message || "Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const quoteFromDiamonds = async (raw: string) => {
    setCalcDiamonds(raw);
    const num = Number(raw);
    if (!raw || !Number.isFinite(num) || num < 0) {
      setCalcLocal("");
      return;
    }
    setQuoting(true);
    try {
      const q = await pgFetch<{ localAmount: number }>("/api/wallet/diamonds/quote", {
        method: "POST",
        body: JSON.stringify({ diamonds: num }),
      });
      setCalcLocal(q.localAmount.toFixed(2));
    } catch {
      // keep silent on partial input
    } finally {
      setQuoting(false);
    }
  };

  const quoteFromLocal = async (raw: string) => {
    setCalcLocal(raw);
    const num = Number(raw);
    if (!raw || !Number.isFinite(num) || num < 0) {
      setCalcDiamonds("");
      return;
    }
    setQuoting(true);
    try {
      const q = await pgFetch<{ diamonds: number }>("/api/wallet/diamonds/quote", {
        method: "POST",
        body: JSON.stringify({ localAmount: num }),
      });
      setCalcDiamonds(String(q.diamonds));
    } catch {
      // keep silent on partial input
    } finally {
      setQuoting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = Math.round(Number(withdrawDiamonds));
    if (!Number.isFinite(d) || d <= 0) {
      toast({
        variant: "destructive",
        title: "Invalid amount",
        description: "Enter the number of Diamonds to withdraw.",
      });
      return;
    }
    if (!payoutDetails.trim()) {
      toast({
        variant: "destructive",
        title: "Payout details required",
        description: "Enter your bank, mobile money, or wallet destination.",
      });
      return;
    }
    setSubmitting(true);
    try {
      await pgFetch("/api/wallet/diamonds/withdraw", {
        method: "POST",
        body: JSON.stringify({
          diamonds: d,
          payoutDetails: payoutDetails.trim(),
        }),
      });
      toast({
        title: "Withdrawal requested",
        description: "Your payout request is now pending review.",
      });
      setWithdrawDiamonds("");
      setPayoutDetails("");
      await loadWallet();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Withdrawal failed",
        description: err?.message || "Please check your balance and try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const currency = data?.currency || user?.preferredCurrency || "USD";

  return (
    <DashboardLayout
      title={
        isHirer
          ? "Freelancer Hiring Wallet"
          : isAdvertiser
            ? "Advertiser Wallet"
            : "Earner Diamonds Wallet"
      }
      subtitle={
        isHirer
          ? "Manage your balance for hiring freelancers and posting jobs."
          : isAdvertiser
            ? "Manage your advertising Diamonds balance for posting social media tasks."
            : "View your Diamonds balance, local currency value, and payout history."
      }
    >
      {loading || !data ? (
        <div className="pg-card p-6 text-sm text-muted-foreground">
          Loading wallet details...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Primary Wallet Card (STRICTLY separated by account type) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {isSpendWallet ? (
              <div className="pg-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {isHirer ? "Hiring Balance" : "Advertising Balance"}
                  </span>
                  <DiamondIcon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-3xl font-extrabold text-foreground">
                    {formatDiamonds(data.advertiserDiamonds)}{" "}
                    <span className="text-base font-semibold text-primary">
                      Diamonds
                    </span>
                  </p>
                  <p className="mt-1 text-sm font-medium text-muted-foreground">
                    Approx. value:{" "}
                    <span className="font-semibold text-foreground">
                      {formatCurrency(data.advertiserLocalValue, currency)}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/deposit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                    Add Funds
                  </Link>
                  <Link
                    href={isHirer ? "/post-job" : "/post-task"}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
                  >
                    {isHirer ? "Post a Job" : "Post a Task"}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="pg-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Task Earnings Balance
                  </span>
                  <DiamondIcon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-3xl font-extrabold text-foreground">
                    {formatDiamonds(data.earnerDiamonds)}{" "}
                    <span className="text-base font-semibold text-primary">
                      Diamonds
                    </span>
                  </p>
                  <p className="mt-1 text-sm font-medium text-muted-foreground">
                    Local value:{" "}
                    <span className="font-semibold text-foreground">
                      {formatCurrency(data.earnerLocalValue, currency)}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/withdraw"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                  >
                    <ArrowUpFromLine className="h-3.5 w-3.5" />
                    Withdraw Options
                  </Link>
                  <Link
                    href="/tasks"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
                  >
                    Earn More Diamonds
                  </Link>
                </div>
              </div>
            )}

            {/* Separate Freelancer Wallet (NORMAL CURRENCY ONLY — NO DIAMONDS) */}
            {user?.hasFreelancerProfile && (
              <div className="pg-card p-6 space-y-4 border-primary/30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Freelancer Contract Balance
                  </span>
                  <Briefcase className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-3xl font-extrabold text-foreground">
                    {formatCurrency(data.freelancerLocalBalance, currency)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Normal currency earnings from completed freelance contracts.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/freelancer/dashboard"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
                  >
                    Freelancer Dashboard
                  </a>
                  <Link
                    href="/withdraw"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                  >
                    Request Payout
                  </Link>
                </div>
              </div>
            )}

            {/* Live Diamonds <-> Local Currency Converter */}
            <div className="pg-card p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <ArrowLeftRight className="h-4 w-4 text-primary" />
                Quick Value Converter ({currency})
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Diamonds
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={calcDiamonds}
                    onChange={(e) => quoteFromDiamonds(e.target.value)}
                    placeholder="e.g. 500"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Estimated Value ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={calcLocal}
                    onChange={(e) => quoteFromLocal(e.target.value)}
                    placeholder="e.g. 5.00"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {quoting
                  ? "Calculating live estimate..."
                  : `Estimates update automatically using your selected currency (${currency}).`}
              </p>
            </div>
          </div>

          {/* Direct Diamond Withdrawal Request Form (Earner only) */}
          {!isSpendWallet && (
            <section className="pg-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold text-foreground">
                  Request Diamond Withdrawal
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">
                Minimum withdrawal:{" "}
                <strong className="text-foreground">
                  {formatDiamonds(data.minWithdrawDiamonds)} Diamonds
                </strong>{" "}
                ({formatCurrency(data.minWithdrawLocal, currency)}).
              </p>
              <form
                onSubmit={handleWithdraw}
                className="grid grid-cols-1 gap-4 md:grid-cols-3"
              >
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Diamonds to Withdraw
                  </label>
                  <input
                    type="number"
                    min={data.minWithdrawDiamonds}
                    step="1"
                    value={withdrawDiamonds}
                    onChange={(e) => setWithdrawDiamonds(e.target.value)}
                    placeholder={String(data.minWithdrawDiamonds)}
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Payout Destination Details
                  </label>
                  <input
                    type="text"
                    value={payoutDetails}
                    onChange={(e) => setPayoutDetails(e.target.value)}
                    placeholder="Bank name + account number, mobile money number, or wallet address"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Submit Withdrawal Request"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Diamond Transactions History */}
          <section className="pg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold text-foreground">
                  Diamond Activity
                </h2>
              </div>
              <Link
                href="/transactions"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Full history
              </Link>
            </div>

            {data.transactions.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-semibold text-foreground">
                  No diamond transactions yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Completed tasks, deposits, and withdrawals will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Diamonds</th>
                      <th className="py-2.5 pr-4">Value</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4 font-semibold capitalize text-foreground">
                          {tx.type.replace(/_/g, " ")}
                          {tx.notes && (
                            <p className="text-[11px] font-normal text-muted-foreground">
                              {tx.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-bold text-primary">
                          {formatDiamonds(tx.diamonds)}
                        </td>
                        <td className="py-3 pr-4 text-foreground">
                          {formatCurrency(tx.localAmount, tx.currency)}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              tx.status === "completed" ||
                              tx.status === "paid" ||
                              tx.status === "approved"
                                ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                                : tx.status === "rejected"
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                            }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-muted-foreground">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
