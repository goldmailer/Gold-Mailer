import { useState, useEffect, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getGetTransactionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth, LinkedBank } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowUpRight,
  Banknote,
  Check,
  ShieldCheck,
  Wallet,
  WalletCards,
  Zap,
  Loader2,
  Building2,
  Link2,
  Unlink,
  Search,
} from "lucide-react";
import { AdUnit } from "@/components/AdUnit";

interface PaymentConfig {
  countryCode: string;
  isPaystackSupported: boolean;
  supportedCountries: string[];
  depositGateway: "paystack" | "paystack_card";
  payoutGateway: "paystack" | "nowpayments";
  paystackConfigured: boolean;
  currency: string;
  currencySymbol: string;
  minWithdrawNgn: number;
  minWithdrawUsd: number;
  minWithdrawLocal: number;
  ngnPerUsd: number;
  localPerUsd: number;
  withdrawCommissionRate: number;
}

interface PaystackBank {
  name: string;
  code: string;
  type: string;
  currency: string;
  country: string;
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function Withdraw() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);

  // Linked bank state (Paystack-supported countries)
  const [linkedBank, setLinkedBank] = useState<LinkedBank | null>(user?.linkedBank || null);
  const [editingBank, setEditingBank] = useState(false);
  const [banks, setBanks] = useState<PaystackBank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankCode, setSelectedBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [resolvedName, setResolvedName] = useState("");
  const [resolutionSupported, setResolutionSupported] = useState(true);
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [linkingBank, setLinkingBank] = useState(false);

  // Withdrawal amount state
  const [amountInput, setAmountInput] = useState("");
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // NOWPayments Crypto payout state (Non-Paystack countries)
  const [cryptoCurrency, setCryptoCurrency] = useState("usdttrc20");
  const [cryptoAddress, setCryptoAddress] = useState("");

  // Success screen state
  const [successInfo, setSuccessInfo] = useState<{
    type: "paystack" | "nowpayments";
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const countryParam = user?.country ? `?country=${encodeURIComponent(user.country)}` : "";
    fetch(`/api/payments/config${countryParam}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setConfig(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.country]);

  // Fetch user's linked Paystack bank
  useEffect(() => {
    fetch("/api/payments/paystack/linked-bank", {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && "linkedBank" in data) {
          setLinkedBank(data.linkedBank || null);
        }
      })
      .catch(() => {});
  }, [user?.id]);

  const isSupported = config?.isPaystackSupported ?? (!user?.country || user.country.toUpperCase() === "NG");
  const localCurrency = config?.currency || (isSupported ? "NGN" : "USD");
  const symbol = config?.currencySymbol || (localCurrency === "NGN" ? "₦" : "$");
  const localPerUsd = config?.localPerUsd || config?.ngnPerUsd || 1328.78;
  const ngnRate = config?.ngnPerUsd || 1328.78;
  const minUsd = config?.minWithdrawUsd ?? Number((1000 / ngnRate).toFixed(2));
  const minLocal = config?.minWithdrawLocal ?? (localCurrency === "NGN" ? 1000 : Math.ceil(minUsd * localPerUsd));
  const commissionRate = config?.withdrawCommissionRate ?? 0.3;

  // Load Paystack bank list when needed
  useEffect(() => {
    if (!isSupported || (linkedBank && !editingBank)) return;
    if (banks.length > 0) return;
    setBanksLoading(true);
    fetch(`/api/payments/paystack/banks?country=${encodeURIComponent(config?.countryCode || user?.country || "NG")}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load banks");
        if (Array.isArray(data.banks)) setBanks(data.banks);
      })
      .catch((err: any) => {
        toast({
          title: "Bank List Unavailable",
          description: err?.message || "Could not load Paystack bank list.",
          variant: "destructive",
        });
      })
      .finally(() => setBanksLoading(false));
  }, [isSupported, linkedBank, editingBank, banks.length, config?.countryCode, user?.country, toast]);

  const selectedBank = useMemo(
    () => banks.find((b) => b.code === selectedBankCode) || null,
    [banks, selectedBankCode],
  );

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter((b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q));
  }, [banks, bankSearch]);

  const resolveBankAccount = async (bankCodeOverride?: string, acctOverride?: string) => {
    const bCode = bankCodeOverride ?? selectedBankCode;
    const acct = (acctOverride ?? accountNumber).replace(/\s+/g, "");
    const bankObj = banks.find((b) => b.code === bCode);
    if (!bCode || !acct) return;

    setResolvingAccount(true);
    setResolvedName("");
    try {
      const res = await fetch("/api/payments/paystack/resolve-account", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          bankCode: bCode,
          accountNumber: acct,
          bankType: bankObj?.type,
          country: config?.countryCode || user?.country || "NG",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Account verification failed");
      if (data.resolutionSupported === false) {
        setResolutionSupported(false);
      } else {
        setResolutionSupported(true);
        setResolvedName(data.accountName || "");
      }
    } catch (err: any) {
      toast({
        title: "Account Lookup Failed",
        description: err?.message || "Check the bank and account number.",
        variant: "destructive",
      });
    } finally {
      setResolvingAccount(false);
    }
  };

  // Auto-resolve Nigerian 10-digit NUBAN when bank & account number are complete
  useEffect(() => {
    const country = (config?.countryCode || user?.country || "NG").toUpperCase();
    if (country === "NG" && selectedBankCode && /^\d{10}$/.test(accountNumber)) {
      const timer = setTimeout(() => {
        resolveBankAccount(selectedBankCode, accountNumber);
      }, 250);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedBankCode, accountNumber, config?.countryCode, user?.country]);

  const handleLinkBank = async () => {
    if (!selectedBank || !accountNumber.trim()) {
      toast({ title: "Select a bank and enter account number", variant: "destructive" });
      return;
    }
    if (!resolvedName.trim()) {
      toast({
        title: "Account name required",
        description: "Verify your bank account first to confirm the account holder name.",
        variant: "destructive",
      });
      return;
    }

    setLinkingBank(true);
    try {
      const res = await fetch("/api/payments/paystack/link-bank", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          bankCode: selectedBank.code,
          bankName: selectedBank.name,
          bankType: selectedBank.type,
          accountNumber: accountNumber.trim(),
          accountName: resolvedName.trim(),
          country: config?.countryCode || user?.country || "NG",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to link bank account");

      setLinkedBank(data.linkedBank);
      setEditingBank(false);
      setSelectedBankCode("");
      setAccountNumber("");
      setResolvedName("");
      refreshUser();
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({
        title: "Bank Account Linked",
        description: `${data.linkedBank.bankName} (${data.linkedBank.accountNumber}) is now ready for Paystack payouts.`,
      });
    } catch (err: any) {
      toast({
        title: "Could Not Link Bank",
        description: err?.message || "Please verify your bank details and try again.",
        variant: "destructive",
      });
    } finally {
      setLinkingBank(false);
    }
  };

  const handleUnlinkBank = async () => {
    try {
      const res = await fetch("/api/payments/paystack/linked-bank", {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to unlink bank");
      setLinkedBank(null);
      setEditingBank(true);
      refreshUser();
      toast({ title: "Bank unlinked", description: "You can link a different bank account below." });
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Could not unlink bank", variant: "destructive" });
    }
  };

  const balanceUsd = Number(user?.balance ?? 0);
  const balanceLocal = Number((balanceUsd * localPerUsd).toFixed(2));
  const numericInput = parseFloat(amountInput) || 0;

  const usdGross = isSupported
    ? Number((numericInput / localPerUsd).toFixed(2))
    : Number(numericInput.toFixed(2));
  const commissionUsd = Number((usdGross * commissionRate).toFixed(2));
  const netPayoutUsd = Number((usdGross - commissionUsd).toFixed(2));
  const netPayoutLocal = Number((netPayoutUsd * localPerUsd).toFixed(2));

  const belowMinimum = isSupported
    ? localCurrency === "NGN"
      ? numericInput < minLocal
      : usdGross * ngnRate + 1 < 1000
    : usdGross < minUsd && usdGross * ngnRate + 1 < 1000;

  const exceedsBalance = usdGross > balanceUsd + 0.005;

  const handlePaystackWithdraw = async () => {
    if (!linkedBank) {
      toast({ title: "Link your bank first", variant: "destructive" });
      return;
    }
    if (belowMinimum) {
      toast({
        title: "Below minimum withdrawal",
        description: `Minimum withdrawal is ${symbol}${minLocal.toLocaleString()} ${localCurrency}.`,
        variant: "destructive",
      });
      return;
    }
    if (exceedsBalance) {
      toast({
        title: "Insufficient Earning Wallet balance",
        description: `Available balance: $${balanceUsd.toFixed(2)} USD (≈ ${symbol}${balanceLocal.toLocaleString()}).`,
        variant: "destructive",
      });
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await fetch("/api/payments/paystack/withdraw", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          amount: numericInput,
          inputCurrency: localCurrency,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Paystack payout failed");

      queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      refreshUser();
      setSuccessInfo({
        type: "paystack",
        message:
          data.message ||
          `Paystack payout initiated to ${linkedBank.bankName} (${linkedBank.accountNumber}).`,
      });
    } catch (err: any) {
      toast({
        title: "Payout Failed",
        description: err?.message || "Unable to complete Paystack payout.",
        variant: "destructive",
      });
    } finally {
      setSubmittingPayout(false);
    }
  };

  const cryptoMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/payments/nowpayments/withdraw", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          amount: Number(usdGross.toFixed(2)),
          currency: cryptoCurrency,
          address: cryptoAddress.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to request NOWPayments payout");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      refreshUser();
      setSuccessInfo({
        type: "nowpayments",
        message:
          data.message ||
          "Your NOWPayments crypto withdrawal has been submitted for payout processing.",
      });
    },
    onError: (error: any) =>
      toast({ title: "Withdrawal failed", description: error.message, variant: "destructive" }),
  });

  if (successInfo) {
    return (
      <div className="min-h-screen bg-background">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-16 lg:pl-72">
          <div className="rounded-3xl border border-emerald-500/30 bg-card p-10 text-center w-full">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
              <Check size={32} className="text-emerald-300" />
            </div>
            <h2 className="mb-2 text-2xl font-black">Payout Submitted</h2>
            <p className="mb-6 text-sm text-muted-foreground">{successInfo.message}</p>
            <Button
              className="bg-primary text-primary-foreground font-bold"
              onClick={() => {
                setSuccessInfo(null);
                setAmountInput("");
                setCryptoAddress("");
              }}
            >
              Make Another Withdrawal
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="mx-auto max-w-4xl px-4 py-8 pt-16 sm:px-6 lg:py-12 lg:pl-72">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet transfers</p>
            <h1 className="mt-2 text-3xl font-black">Withdraw funds</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {isSupported
                ? `Link your bank account via Paystack and cash out directly. Minimum withdrawal is ${symbol}${minLocal.toLocaleString()} ${localCurrency}.`
                : `Withdraw your earnings via NOWPayments Crypto Payout. Minimum withdrawal is $${minUsd.toFixed(2)} USD (≈ ₦1,000).`}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck size={14} /> {isSupported ? "Paystack Payouts" : "NOWPayments Crypto"}
          </div>
        </header>

        {/* Task Earning Wallet Balance Card */}
        <div className="mb-6 rounded-2xl border border-primary/25 bg-primary/5 p-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Wallet size={15} className="text-primary" />
              <span>Task Earning Wallet</span>
            </div>
            <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
              Region: {config?.countryCode || user?.country || "NG"}
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-black text-primary tabular-nums" data-testid="withdraw-available-balance">
            {isSupported
              ? `${symbol}${balanceLocal.toLocaleString()} ${localCurrency} ($${balanceUsd.toFixed(2)} USD)`
              : `$${balanceUsd.toFixed(2)} USD`}
          </p>
          {isSupported && (
            <p className="mt-1 text-xs text-muted-foreground">
              Live rate: $1.00 USD = {symbol}{Math.round(localPerUsd).toLocaleString()} {localCurrency}
            </p>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
          <section className="rounded-3xl border border-border bg-card p-6 space-y-6">
            {configLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 size={18} className="animate-spin text-primary" /> Loading payout gateway...
              </div>
            ) : isSupported ? (
              <>
                {/* Step 1: Link Bank Account via Paystack */}
                <div className="rounded-2xl border border-border bg-background/40 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                        <Building2 size={18} />
                      </span>
                      <div>
                        <h2 className="text-sm font-bold">Paystack Linked Bank Account</h2>
                        <p className="text-[11px] text-muted-foreground">
                          Verified transfer recipient required for instant bank payouts
                        </p>
                      </div>
                    </div>
                    {linkedBank && !editingBank && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                        <Check size={12} /> Linked
                      </span>
                    )}
                  </div>

                  {linkedBank && !editingBank ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-xs text-muted-foreground">{linkedBank.bankName}</p>
                          <p className="text-lg font-mono font-black text-foreground">
                            {linkedBank.accountNumber}
                          </p>
                          <p className="text-xs font-bold text-emerald-400">{linkedBank.accountName}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingBank(true)}
                            className="text-xs"
                          >
                            Change Bank
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={handleUnlinkBank}
                            className="text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                          >
                            <Unlink size={14} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                          Search & Select Bank ({localCurrency})
                        </label>
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            value={bankSearch}
                            onChange={(e) => setBankSearch(e.target.value)}
                            placeholder="Search bank (e.g. OPay, Moniepoint, Kuda, GTBank...)"
                            className="pl-8 h-9 text-xs"
                          />
                        </div>
                        <select
                          value={selectedBankCode}
                          onChange={(e) => {
                            setSelectedBankCode(e.target.value);
                            setResolvedName("");
                          }}
                          disabled={banksLoading}
                          className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none"
                        >
                          <option value="">
                            {banksLoading ? "Loading banks from Paystack..." : "-- Select your bank --"}
                          </option>
                          {filteredBanks.map((bank) => (
                            <option key={`${bank.code}:${bank.type}`} value={bank.code}>
                              {bank.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                          Account Number
                        </label>
                        <div className="flex gap-2">
                          <Input
                            value={accountNumber}
                            maxLength={20}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/\D/g, "");
                              setAccountNumber(cleaned);
                              setResolvedName("");
                            }}
                            placeholder={
                              (config?.countryCode || "NG") === "NG"
                                ? "10-digit NUBAN account number"
                                : "Bank account / mobile money number"
                            }
                          />
                          <Button
                            type="button"
                            variant="outline"
                            disabled={!selectedBankCode || !accountNumber || resolvingAccount}
                            onClick={() => resolveBankAccount()}
                            className="shrink-0"
                          >
                            {resolvingAccount ? <Loader2 size={15} className="animate-spin" /> : "Verify"}
                          </Button>
                        </div>
                      </div>

                      {resolutionSupported ? (
                        resolvedName && (
                          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs">
                            <span className="text-muted-foreground">Verified Account Name: </span>
                            <strong className="text-emerald-400">{resolvedName}</strong>
                          </div>
                        )
                      ) : (
                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                            Account Holder Name
                          </label>
                          <Input
                            value={resolvedName}
                            onChange={(e) => setResolvedName(e.target.value)}
                            placeholder="Exact registered account name"
                          />
                        </div>
                      )}

                      <div className="flex gap-2 pt-1">
                        <Button
                          type="button"
                          onClick={handleLinkBank}
                          disabled={linkingBank || !selectedBankCode || !accountNumber || !resolvedName}
                          className="flex-1 bg-primary font-bold text-primary-foreground flex items-center justify-center gap-1.5"
                        >
                          {linkingBank ? (
                            <>
                              <Loader2 size={15} className="animate-spin" /> Linking Bank...
                            </>
                          ) : (
                            <>
                              <Link2 size={15} /> Link Bank via Paystack
                            </>
                          )}
                        </Button>
                        {linkedBank && (
                          <Button type="button" variant="ghost" onClick={() => setEditingBank(false)}>
                            Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 2: Paystack Bank Payout Amount */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Banknote size={18} className="text-primary" />
                      <h2 className="font-bold text-sm">Paystack Bank Payout</h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                      <Zap size={10} /> Instant Transfer
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-bold">Amount ({localCurrency})</label>
                      <button
                        type="button"
                        onClick={() => setAmountInput(String(Math.floor(balanceLocal)))}
                        className="text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        Use Max ({symbol}{Math.floor(balanceLocal).toLocaleString()})
                      </button>
                    </div>
                    <Input
                      type="number"
                      min={minLocal}
                      step="50"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder={`Enter amount in ${localCurrency} (min ${symbol}${minLocal.toLocaleString()})`}
                      className="h-12 text-base font-semibold"
                    />
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {(localCurrency === "NGN" ? [1000, 2500, 5000, 10000] : [minLocal, minLocal * 2, minLocal * 5]).map(
                        (preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAmountInput(String(preset))}
                            className="rounded-lg border border-border bg-background/60 px-3 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
                          >
                            {symbol}{preset.toLocaleString()}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {numericInput > 0 && (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs space-y-1.5">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Withdrawal Amount</span>
                        <span className="font-mono font-semibold text-foreground">
                          {symbol}{numericInput.toLocaleString()} (${usdGross.toFixed(2)} USD)
                        </span>
                      </div>
                      <div className="flex justify-between text-amber-400">
                        <span>Administrator Commission (30% fee)</span>
                        <span className="font-mono font-semibold">
                          -${commissionUsd.toFixed(2)} USD
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold text-[#00ff88]">
                        <span>Net Payout to Bank (70%)</span>
                        <span className="font-mono">
                          {symbol}{netPayoutLocal.toLocaleString()} (${netPayoutUsd.toFixed(2)} USD)
                        </span>
                      </div>
                    </div>
                  )}

                  {numericInput > 0 && belowMinimum && (
                    <p className="text-xs font-semibold text-destructive">
                      Minimum withdrawal is {symbol}{minLocal.toLocaleString()} {localCurrency}.
                    </p>
                  )}
                  {numericInput > 0 && exceedsBalance && (
                    <p className="text-xs font-semibold text-destructive">
                      Amount exceeds your available balance (${balanceUsd.toFixed(2)} USD).
                    </p>
                  )}

                  <Button
                    type="button"
                    onClick={handlePaystackWithdraw}
                    disabled={
                      submittingPayout ||
                      !linkedBank ||
                      numericInput <= 0 ||
                      belowMinimum ||
                      exceedsBalance
                    }
                    className="w-full h-12 bg-primary font-bold text-primary-foreground flex items-center justify-center gap-2"
                  >
                    {submittingPayout ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> Sending Paystack Payout...
                      </>
                    ) : (
                      <>
                        <ArrowUpRight size={16} /> Withdraw to Linked Bank via Paystack
                      </>
                    )}
                  </Button>
                </div>
              </>
            ) : (
              /* Non-Paystack Countries -> NOWPayments Crypto Payout ONLY */
              <div className="space-y-5">
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-bold flex items-center gap-2 text-sm">
                      <WalletCards size={18} className="text-primary" /> NOWPayments Crypto Payout
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                      <Zap size={11} /> Crypto Payout
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Your region uses NOWPayments crypto payouts. Minimum withdrawal is{" "}
                    <strong>${minUsd.toFixed(2)} USD</strong> (equivalent to ₦1,000).
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-bold">Amount (USD)</label>
                    <button
                      type="button"
                      onClick={() => setAmountInput(balanceUsd.toFixed(2))}
                      className="text-xs font-bold text-primary hover:underline cursor-pointer"
                    >
                      Use Max (${balanceUsd.toFixed(2)})
                    </button>
                  </div>
                  <Input
                    type="number"
                    min={minUsd}
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder={`Enter amount in USD (min $${minUsd.toFixed(2)})`}
                    className="h-12 text-base font-semibold"
                  />
                </div>

                {numericInput > 0 && (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs space-y-1.5">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Withdrawal Amount</span>
                      <span className="font-mono font-semibold text-foreground">${usdGross.toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between text-amber-400">
                      <span>Administrator Commission (30% fee)</span>
                      <span className="font-mono font-semibold">-${commissionUsd.toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold text-[#00ff88]">
                      <span>Net Crypto Payout (70%)</span>
                      <span className="font-mono">${netPayoutUsd.toFixed(2)} USD</span>
                    </div>
                  </div>
                )}

                {numericInput > 0 && belowMinimum && (
                  <p className="text-xs font-semibold text-destructive">
                    Minimum withdrawal is ${minUsd.toFixed(2)} USD (equivalent to ₦1,000).
                  </p>
                )}
                {numericInput > 0 && exceedsBalance && (
                  <p className="text-xs font-semibold text-destructive">
                    Amount exceeds your available balance (${balanceUsd.toFixed(2)} USD).
                  </p>
                )}

                <div>
                  <label className="mb-2 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Select Crypto Network
                  </label>
                  <select
                    value={cryptoCurrency}
                    onChange={(e) => setCryptoCurrency(e.target.value)}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none"
                  >
                    <option value="usdttrc20">USDT (TRC20)</option>
                    <option value="btc">Bitcoin (BTC)</option>
                    <option value="eth">Ethereum (ETH)</option>
                    <option value="ltc">Litecoin (LTC)</option>
                    <option value="trx">TRON (TRX)</option>
                    <option value="sol">Solana (SOL)</option>
                    <option value="ton">Toncoin (TON)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Destination Wallet Address
                  </label>
                  <Input
                    value={cryptoAddress}
                    onChange={(e) => setCryptoAddress(e.target.value)}
                    placeholder="Enter your crypto wallet address"
                  />
                </div>

                <Button
                  className="w-full h-12 bg-primary font-bold text-primary-foreground"
                  disabled={
                    cryptoMutation.isPending ||
                    numericInput <= 0 ||
                    belowMinimum ||
                    exceedsBalance ||
                    !cryptoAddress.trim()
                  }
                  onClick={() => cryptoMutation.mutate()}
                >
                  {cryptoMutation.isPending ? (
                    <span className="flex items-center gap-2">
                      <Loader2 size={16} className="animate-spin" /> Processing Crypto Payout...
                    </span>
                  ) : (
                    "Request NOWPayments Crypto Payout"
                  )}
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
                <li>
                  Minimum withdrawal is <strong>₦1,000</strong> (or live USD equivalent).
                </li>
                <li>
                  {isSupported
                    ? "Supported countries must link a Paystack-verified bank account before requesting a bank payout."
                    : "Non-Paystack countries withdraw exclusively via NOWPayments crypto payout."}
                </li>
                <li>A 30% administrator commission fee is automatically deducted from withdrawals.</li>
                <li>Double-check your linked bank or wallet address before submitting.</li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
