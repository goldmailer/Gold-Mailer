
function checkNameMatch(bankAccountName: string, profileName: string): "match" | "partial" | "mismatch" {
  if (!bankAccountName.trim() || !profileName.trim()) return "mismatch";
  const a = bankAccountName.trim().toLowerCase().replace(/\s+/g, " ");
  const b = profileName.trim().toLowerCase().replace(/\s+/g, " ");
  if (a === b) return "match";
  const aWords = a.split(" ").filter(Boolean);
  const bWords = b.split(" ").filter(Boolean);
  const allIn = bWords.every(w => aWords.some(x => x === w || x.includes(w) || w.includes(x)));
  if (allIn) return "match";
  const someIn = bWords.some(w => aWords.some(x => x === w || x.includes(w) || w.includes(x)));
  if (someIn) return "partial";
  return "mismatch";
}
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSubmitWithdrawal, getGetTransactionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { ArrowUpRight, Banknote, Check, CreditCard, ShieldCheck, Wallet, WalletCards } from "lucide-react";
import { useLiveCurrency } from "@/lib/currency";
import { AdUnit } from "@/components/AdUnit";

const MIN_WITHDRAWAL_USD = 5;

const BANKS_BY_COUNTRY: Record<string, string[]> = {
  NG: [
    "Access Bank", "Citibank Nigeria", "Ecobank Nigeria", "Fidelity Bank",
    "First Bank of Nigeria", "First City Monument Bank (FCMB)", "Globus Bank",
    "Guaranty Trust Bank (GTBank)", "Heritage Bank", "Jaiz Bank", "Keystone Bank",
    "Kuda Bank", "Moniepoint MFB", "OPay", "PalmPay", "Parallex Bank",
    "Polaris Bank", "PremiumTrust Bank", "Providus Bank", "Stanbic IBTC Bank",
    "Standard Chartered Bank", "Sterling Bank", "SunTrust Bank", "TajBank",
    "Titan Trust Bank", "Union Bank of Nigeria", "United Bank for Africa (UBA)",
    "Unity Bank", "VFD Microfinance Bank", "Wema Bank", "Zenith Bank",
  ],
};

export default function Withdraw() {
  const { user } = useAuth();
  const profileName = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<"bank" | "stripe" | "crypto">("bank");
  const [amount, setAmount] = useState("");
  const [bankForm, setBankForm] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [customBank, setCustomBank] = useState("");

  // Stripe payout state
  const [stripePayoutType, setStripePayoutType] = useState("stripe_connect");
  const [stripeDestination, setStripeDestination] = useState("");
  const [stripeAccountHolder, setStripeAccountHolder] = useState("");
  const [stripeLoading, setStripeLoading] = useState(false);

  // Crypto payout state
  const [cryptoCurrency, setCryptoCurrency] = useState("usdttrc20");
  const [cryptoAddress, setCryptoAddress] = useState("");
  const [cryptoLoading, setCryptoLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const country = user?.country ?? "NG";
  const bankList = BANKS_BY_COUNTRY[country] ?? [];

  // Unified Task Earning Wallet in USD with live exchange rate conversion for all countries
  const { convert: convertCurrency, formatDual } = useLiveCurrency(user?.country);
  const balanceUsd = Number(user?.balance ?? 0);
  const balanceConv = convertCurrency(balanceUsd);
  const availableText = balanceConv.currencyCode !== "USD"
    ? `Available: $${balanceUsd.toFixed(2)} (≈ ${balanceConv.symbol}${balanceConv.formatted} ${balanceConv.currencyCode})`
    : `Available: $${balanceUsd.toFixed(2)} USD`;
  const enteredUsd = parseFloat(amount) || 0;
  const withdrawCommissionUsd = Number((enteredUsd * 0.30).toFixed(2));
  const netPayoutUsd = Number((enteredUsd - withdrawCommissionUsd).toFixed(2));
  const enteredConv = convertCurrency(enteredUsd);
  const netPayoutConv = convertCurrency(netPayoutUsd);

  const mutation = useSubmitWithdrawal({
    mutation: {
      onSuccess: () => {
        setSuccess(true);
        queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      },
      onError: (err: any) =>
        toast({
          title: "Withdrawal failed",
          description: err?.data?.error || err?.message || "Please try again",
          variant: "destructive",
        }),
    },
  });

  const stripeMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/payments/stripe/withdraw", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(enteredUsd.toFixed(2)),
          payoutType: stripePayoutType,
          destination: stripeDestination.trim(),
          accountHolderName: stripeAccountHolder.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to request Stripe payout");
      return data;
    },
    onSuccess: () => {
      setSuccess(true);
      queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    },
    onError: (error: any) =>
      toast({ title: "Stripe payout failed", description: error.message, variant: "destructive" }),
  });

  const cryptoMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/payments/nowpayments/withdraw", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(enteredUsd.toFixed(2)),
          currency: cryptoCurrency,
          address: cryptoAddress.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to request crypto payout");
      return data;
    },
    onSuccess: () => {
      setSuccess(true);
      queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    },
    onError: (error: any) =>
      toast({ title: "Withdrawal failed", description: error.message, variant: "destructive" }),
  });

  const submitManual = () => {
    if (!Number.isFinite(enteredUsd) || enteredUsd < MIN_WITHDRAWAL_USD) {
      toast({
        title: "Minimum withdrawal is $" + MIN_WITHDRAWAL_USD.toFixed(2),
        description: "Please enter at least $" + MIN_WITHDRAWAL_USD.toFixed(2) + " USD.",
        variant: "destructive",
      });
      return;
    }
    if (enteredUsd > balanceUsd) {
      toast({
        title: "Insufficient balance",
        description: availableText,
        variant: "destructive",
      });
      return;
    }
    const resolvedBank = bankList.length > 0 ? bankForm.bankName : customBank;
    if (!resolvedBank || !bankForm.accountNumber || !bankForm.accountName) {
      toast({ title: "Complete all bank fields", variant: "destructive" });
      return;
    }
    if (profileName && checkNameMatch(bankForm.accountName, profileName) === "mismatch") {
      toast({
        title: "Account Name Mismatch",
        description: `The bank account name must match your registered profile name ("${profileName}"). Third-party withdrawals are not permitted for security.`,
        variant: "destructive",
      });
      return;
    }
    {
      mutation.mutate({
        data: {
          amount: Number(enteredUsd.toFixed(2)),
          bankName: resolvedBank,
          accountNumber: bankForm.accountNumber,
          accountName: bankForm.accountName,
        },
      });
    }
  };

  const reset = () => {
    setSuccess(false);
    setAmount("");
    setBankForm({ bankName: "", accountNumber: "", accountName: "" });
    setCustomBank("");
    setStripeDestination("");
    setStripeAccountHolder("");
    setCryptoAddress("");
  };

  if (success) {
    return (
      <div className="min-h-screen bg-background">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-16">
          <div className="rounded-3xl border border-border bg-card p-10 text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
              <Check size={32} className="text-emerald-300" />
            </div>
            <h2 className="mb-2 text-2xl font-black">Withdrawal submitted</h2>
            <p className="mb-6 text-muted-foreground">
              Your request is pending approval. Approved funds are sent via your selected payout gateway.
            </p>
            <Button className="bg-primary text-primary-foreground" onClick={reset}>
              New withdrawal
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="mx-auto max-w-4xl px-4 py-8 pt-16 sm:px-6 lg:py-12 lg:pl-72">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet transfers</p>
            <h1 className="mt-2 text-3xl font-black">Withdraw funds</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Choose Bank Transfer, Stripe Payout, or Crypto to receive your task earnings.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck size={14} /> No deposit required to withdraw
          </div>
        </header>

        {/* Single Unified Task Earning Wallet in USD with Naira Display Conversion */}
        <div className="mb-6 rounded-2xl border border-primary/25 bg-primary/5 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Wallet size={15} className="text-primary" />
            <span>Task Earning Wallet</span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-black text-primary" data-testid="withdraw-available-balance">
            {availableText}
          </p>
          {balanceConv.currencyCode !== "USD" && (
            <p className="mt-1 text-xs text-muted-foreground">
              Exchange rate: 1 USD = {balanceConv.symbol}{balanceConv.rate.toLocaleString()} {balanceConv.currencyCode}
            </p>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
          <section className="rounded-3xl border border-border bg-card p-6">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <ArrowUpRight size={19} />
              </span>
              <div>
                <h2 className="font-bold">Select payout gateway</h2>
                <p className="text-xs text-muted-foreground">Use accurate details to avoid delays.</p>
              </div>
            </div>

            <div className="mb-6 grid grid-cols-3 gap-2">
              {([
                ["bank", "Bank transfer", Banknote],
                ["stripe", "Stripe", CreditCard],
                ["crypto", "Crypto", WalletCards],
              ] as const).map(([value, label, Icon]) => (
                <button
                  key={value}
                  onClick={() => setMethod(value)}
                  className={
                    "rounded-2xl border p-3 text-left transition-colors cursor-pointer " +
                    (method === value ? "border-primary bg-primary/10" : "border-border hover:border-primary/40")
                  }
                >
                  <Icon size={17} className="mb-2 text-primary" />
                  <p className="text-xs font-bold">{label}</p>
                </button>
              ))}
            </div>

            {/* Unified Amount (USD) Input + Live Naira Converter + 30% Administrator Commission Breakdown */}
            <div className="mb-5">
              <label className="mb-2 block text-sm font-bold">Amount (USD)</label>
              <Input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="Enter amount in USD (e.g. 10)"
              />
              {enteredUsd > 0 && (
                <div className="mt-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Withdrawal amount</span>
                    <span className="font-mono font-semibold text-foreground">${enteredUsd.toFixed(2)} USD</span>
                  </div>
                  <div className="flex justify-between text-amber-400">
                    <span>Administrator commission (30% fee)</span>
                    <span className="font-mono font-semibold">-${withdrawCommissionUsd.toFixed(2)} USD</span>
                  </div>
                  <div className="flex justify-between border-t border-border/60 pt-1 font-bold text-primary">
                    <span>Net payout you receive (70%)</span>
                    <span className="font-mono">${netPayoutUsd.toFixed(2)} USD</span>
                  </div>
                </div>
              )}
              {netPayoutConv.currencyCode !== "USD" && enteredUsd > 0 && (
                <p className="mt-2 text-sm font-extrabold text-primary" data-testid="live-naira-converter">
                  ≈ {netPayoutConv.symbol}{netPayoutConv.formatted} {netPayoutConv.currencyCode} net payout will be sent after 30% fee (Live Rate: 1 USD = {netPayoutConv.symbol}{netPayoutConv.rate.toLocaleString()})
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {availableText}
              </p>
              {enteredUsd > balanceUsd && (
                <p className="mt-1 text-xs font-semibold text-destructive">
                  Amount exceeds your available balance ($
                  {balanceUsd.toFixed(2)} USD).
                </p>
              )}
            </div>

            {method === "stripe" ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-indigo-400/25 bg-indigo-500/10 p-4">
                  <p className="font-semibold flex items-center gap-2">
                    <CreditCard size={16} className="text-primary" /> Stripe Payout (Connect / Instant Card / Bank)
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Withdraw your earnings directly via Stripe Connect, Instant Debit Card, or Global Bank Account (ACH/IBAN). Minimum withdrawal is $5.00 USD.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Stripe Payout Method
                  </label>
                  <select
                    value={stripePayoutType}
                    onChange={(event) => setStripePayoutType(event.target.value)}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none"
                  >
                    <option value="stripe_connect">Stripe Connect Account / Email</option>
                    <option value="instant_card">Instant Debit Card Payout</option>
                    <option value="bank_account">Global Bank Account (ACH / IBAN / SEPA)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {stripePayoutType === "stripe_connect"
                      ? "Stripe Connect Account ID (acct_...) or Stripe Email"
                      : stripePayoutType === "instant_card"
                      ? "Debit Card Number or Stripe Card Token"
                      : "IBAN / Routing + Account Number"}
                  </label>
                  <Input
                    value={stripeDestination}
                    onChange={(event) => setStripeDestination(event.target.value)}
                    placeholder={
                      stripePayoutType === "stripe_connect"
                        ? "e.g. acct_1Pxyz... or email@domain.com"
                        : stripePayoutType === "instant_card"
                        ? "Enter card token or recipient debit card"
                        : "Enter IBAN or Routing + Account Number"
                    }
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Recipient Full Name
                  </label>
                  <Input
                    value={stripeAccountHolder}
                    onChange={(event) => setStripeAccountHolder(event.target.value)}
                    placeholder="Account or card holder full name"
                  />
                </div>

                <Button
                  className="w-full bg-primary font-bold text-primary-foreground"
                  disabled={
                    stripeLoading ||
                    enteredUsd < MIN_WITHDRAWAL_USD ||
                    enteredUsd > balanceUsd ||
                    !stripeDestination.trim()
                  }
                  onClick={() => {
                    setStripeLoading(true);
                    stripeMutation.mutate(undefined, { onSettled: () => setStripeLoading(false) });
                  }}
                >
                  {stripeLoading ? "Requesting Stripe payout..." : "Request Stripe payout"}
                </Button>
              </div>
            ) : method === "crypto" ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                  <p className="font-semibold">NowPayments crypto payout</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Withdraw directly in USDT, BTC, ETH, or LTC. Minimum withdrawal is $5.00 USD.
                  </p>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Select Crypto Network
                  </label>
                  <select
                    value={cryptoCurrency}
                    onChange={(event) => setCryptoCurrency(event.target.value)}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none"
                  >
                    <option value="usdttrc20">USDT TRC20</option>
                    <option value="btc">Bitcoin</option>
                    <option value="eth">Ethereum</option>
                    <option value="ltc">Litecoin</option>
                  </select>
                </div>
                <Input
                  value={cryptoAddress}
                  onChange={(event) => setCryptoAddress(event.target.value)}
                  placeholder="Destination wallet address"
                />
                <Button
                  className="w-full bg-primary font-bold text-primary-foreground"
                  disabled={
                    cryptoLoading ||
                    enteredUsd < MIN_WITHDRAWAL_USD ||
                    enteredUsd > balanceUsd ||
                    !cryptoAddress.trim()
                  }
                  onClick={() => {
                    setCryptoLoading(true);
                    cryptoMutation.mutate(undefined, { onSettled: () => setCryptoLoading(false) });
                  }}
                >
                  {cryptoLoading ? "Requesting payout..." : "Request crypto payout"}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-4 rounded-2xl border border-border bg-background/40 p-4">
                  <h3 className="text-sm font-bold">Bank details</h3>
                  {bankList.length ? (
                    <Select
                      value={bankForm.bankName}
                      onValueChange={(value) => setBankForm({ ...bankForm, bankName: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select your bank" />
                      </SelectTrigger>
                      <SelectContent className="max-h-64">
                        {bankList.map((bank) => (
                          <SelectItem key={bank} value={bank}>
                            {bank}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={customBank}
                      onChange={(event) => setCustomBank(event.target.value)}
                      placeholder="Enter your bank name"
                    />
                  )}
                  <Input
                    value={bankForm.accountNumber}
                    onChange={(event) =>
                      setBankForm({ ...bankForm, accountNumber: event.target.value.slice(0, 30) })
                    }
                    placeholder="Account number"
                  />
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs text-muted-foreground font-medium">Bank Account Name</label>
                      {profileName && (
                        <button
                          type="button"
                          onClick={() => setBankForm({ ...bankForm, accountName: profileName })}
                          className="text-[11px] text-[#00ff88] hover:underline font-bold"
                        >
                          Use Profile Name ({profileName})
                        </button>
                      )}
                    </div>
                    <Input
                      value={bankForm.accountName}
                      onChange={(event) => setBankForm({ ...bankForm, accountName: event.target.value })}
                      placeholder={profileName || "Account holder name"}
                    />
                    {profileName && bankForm.accountName && (
                      <div className="mt-1.5 text-xs">
                        {checkNameMatch(bankForm.accountName, profileName) === "mismatch" ? (
                          <p className="text-red-400 flex items-center gap-1 font-medium">
                            ⚠️ Bank name must match your profile name: <strong>{profileName}</strong>
                          </p>
                        ) : (
                          <p className="text-emerald-400 flex items-center gap-1 font-medium">
                            ✓ Matches registered profile name ({profileName})
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <Button
                  className="w-full bg-primary font-bold text-primary-foreground"
                  onClick={submitManual}
                  disabled={mutation.isPending || !amount || enteredUsd < MIN_WITHDRAWAL_USD || enteredUsd > balanceUsd}
                >
                  {mutation.isPending ? "Submitting..." : "Submit withdrawal request"}
                </Button>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <AdUnit
              placement="withdrawPage"
              zoneId={import.meta.env.VITE_MONETAG_ZONE_WITHDRAW || import.meta.env.VITE_MONETAG_ZONE_FEED || "284731"}
              label="Sponsored"
            />
            <div className="rounded-3xl border border-border bg-card p-6">
              <h2 className="font-bold">Withdrawal checklist</h2>
              <ul className="mt-5 space-y-4 text-sm text-muted-foreground">
                <li>Make sure the recipient name matches your account.</li>
                <li>Every withdrawal has a 30% administrator commission fee deducted automatically.</li>
                <li>Stripe, Bank transfer, and Crypto payouts are supported.</li>
                <li>Minimum withdrawal is $5.00 USD (no deposit required).</li>
                <li>Follow status updates in Transactions.</li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
