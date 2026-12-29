import { useState, useEffect, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getGetTransactionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth, LinkedBank } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { CountrySelect } from "@/components/CountrySelect";
import { formatDiamonds } from "@/lib/paygigs-api";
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
import { formatLocalValue, useLiveCurrency } from "@/lib/currency";

interface PaymentConfig {
  countryCode: string;
  countryName?: string;
  isPaystackSupported: boolean;
  supportedCountries: string[];
  depositGateway: "paystack" | "paystack_card";
  payoutGateway: "paystack" | "nowpayments";
  nowpaymentsDepositEnabled?: boolean;
  nowpaymentsPayoutEnabled?: boolean;
  paystackConfigured: boolean;
  currency: string;
  currencySymbol: string;
  minWithdrawNgn: number;
  minWithdrawUsd: number;
  minWithdrawLocal: number;
  nowpaymentsMinWithdrawUsd?: number;
  nowpaymentsMinWithdrawLocal?: number;
  ngnPerUsd: number;
  localPerUsd: number;
  withdrawCommissionEnabled?: boolean;
  withdrawCommissionPercent?: number;
  withdrawCommissionRate: number;
}

interface PaystackBank {
  name: string;
  code: string;
  type: string;
  typeLabel?: string;
  currency: string;
  country: string;
}

interface BankTypeOption {
  type: string;
  label: string;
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
  const { currencyCode: fallbackCurr, currencySymbol: fallbackSym, rate: fallbackRate } = useLiveCurrency(user?.country);

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [method, setMethod] = useState<"paystack" | "nowpayments">("paystack");

  // Linked bank state (Paystack-supported African countries only)
  const [linkedBank, setLinkedBank] = useState<LinkedBank | null>(user?.linkedBank || null);
  const [editingBank, setEditingBank] = useState(false);
  const [banks, setBanks] = useState<PaystackBank[]>([]);
  const [bankTypes, setBankTypes] = useState<BankTypeOption[]>([]);
  const [selectedBankTypeFilter, setSelectedBankTypeFilter] = useState<string>("all");
  const [banksCountryCode, setBanksCountryCode] = useState<string>("");
  const [banksLoading, setBanksLoading] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankKey, setSelectedBankKey] = useState(""); // `${code}::${type}`
  const [accountNumber, setAccountNumber] = useState("");
  const [resolvedName, setResolvedName] = useState("");
  const [resolutionSupported, setResolutionSupported] = useState(true);
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [linkingBank, setLinkingBank] = useState(false);

  // Paystack payout amount state (user's own country currency)
  const [amountInput, setAmountInput] = useState("");
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // NOWPayments Crypto payout state (available for ALL countries, in user's own country currency)
  const [cryptoAmountInput, setCryptoAmountInput] = useState("");
  const [cryptoCurrency, setCryptoCurrency] = useState("usdttrc20");
  const [cryptoAddress, setCryptoAddress] = useState("");
  const [npMinState, setNpMinState] = useState<{
    minWithdrawLocal: number;
    minWithdrawCrypto: number | null;
  } | null>(null);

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
        if (active && data) {
          setConfig(data);
          setMethod(data.isPaystackSupported ? "paystack" : "nowpayments");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.country]);

  // Fetch live NOWPayments normal minimum withdrawal whenever selected coin or country changes
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ currency: cryptoCurrency });
    if (user?.country) params.set("country", user.country);
    fetch(`/api/payments/nowpayments/minimums?${params.toString()}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.minWithdrawLocal) {
          setNpMinState({
            minWithdrawLocal: Number(data.minWithdrawLocal),
            minWithdrawCrypto: data.minWithdrawCrypto ? Number(data.minWithdrawCrypto) : null,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [cryptoCurrency, user?.country]);

  const isSupported = config?.isPaystackSupported ?? (!user?.country || user.country.toUpperCase() === "NG");
  const effectiveMethod = isSupported ? method : "nowpayments";
  const localCurrency = config?.currency || fallbackCurr || "NGN";
  const symbol = config?.currencySymbol || fallbackSym || "₦";
  const localPerUsd = config?.localPerUsd || fallbackRate || 1;
  const isNigeria = !user?.country || user.country.trim().toUpperCase() === "NG" || localCurrency === "NGN";
  const ngnRate = config?.ngnPerUsd || 1328.78;
  const minUsd = config?.minWithdrawUsd ?? (isNigeria ? Number((500 / ngnRate).toFixed(2)) : 1);
  const minLocal =
    config?.minWithdrawLocal ??
    (localCurrency === "NGN"
      ? 500
      : localPerUsd >= 50
        ? Math.ceil(minUsd * localPerUsd)
        : Number((minUsd * localPerUsd).toFixed(2)));
  const minLocalFormatted = formatLocalValue(minLocal, symbol, localCurrency, localPerUsd);

  const npFallbackLocal =
    localPerUsd >= 50 ? Math.ceil(7.15 * localPerUsd) : Number((7.15 * localPerUsd).toFixed(2));
  const cryptoMinLocal =
    npMinState?.minWithdrawLocal ?? config?.nowpaymentsMinWithdrawLocal ?? npFallbackLocal;
  const cryptoMinFormatted = formatLocalValue(cryptoMinLocal, symbol, localCurrency, localPerUsd);
  const withdrawCommissionEnabled = config?.withdrawCommissionEnabled ?? true;
  const withdrawCommissionPercent =
    withdrawCommissionEnabled
      ? (config?.withdrawCommissionPercent ?? (config?.withdrawCommissionRate !== undefined ? Number((config.withdrawCommissionRate * 100).toFixed(2)) : 15))
      : 0;
  const commissionRate = withdrawCommissionEnabled ? withdrawCommissionPercent / 100 : 0;

  // Fetch user's linked Paystack bank (only valid if it matches current country)
  useEffect(() => {
    if (!isSupported) {
      setLinkedBank(null);
      return;
    }
    fetch("/api/payments/paystack/linked-bank", {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && "linkedBank" in data) {
          const lb = data.linkedBank as LinkedBank | null;
          if (lb && config?.countryCode && lb.country && lb.country.toUpperCase() !== config.countryCode.toUpperCase()) {
            setLinkedBank(null);
          } else {
            setLinkedBank(lb || null);
          }
        }
      })
      .catch(() => {});
  }, [user?.id, isSupported, config?.countryCode]);

  // Reset cached bank list if user's country changes so another country's banks NEVER display
  useEffect(() => {
    const activeCountry = (config?.countryCode || user?.country || "NG").toUpperCase();
    if (banksCountryCode && banksCountryCode !== activeCountry) {
      setBanks([]);
      setBankTypes([]);
      setSelectedBankKey("");
      setSelectedBankTypeFilter("all");
      setResolvedName("");
    }
  }, [config?.countryCode, user?.country, banksCountryCode]);

  // Load ALL Paystack banks & bank types for the user's OWN supported African country ONLY
  useEffect(() => {
    if (!isSupported || effectiveMethod !== "paystack") return;
    if (linkedBank && !editingBank) return;
    const activeCountry = (config?.countryCode || user?.country || "NG").toUpperCase();
    if (banks.length > 0 && banksCountryCode === activeCountry) return;

    setBanksLoading(true);
    fetch(`/api/payments/paystack/banks?country=${encodeURIComponent(activeCountry)}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Unable to load banks");
        const respCountry = String(data.countryCode || activeCountry).toUpperCase();
        // Enforce strict country isolation on the client as well
        const strictCountryBanks = (Array.isArray(data.banks) ? data.banks : []).filter(
          (b: PaystackBank) => String(b.country || respCountry).toUpperCase() === respCountry,
        );
        setBanks(strictCountryBanks);
        setBankTypes(Array.isArray(data.bankTypes) ? data.bankTypes : []);
        setBanksCountryCode(respCountry);
      })
      .catch((err: any) => {
        toast({
          title: "Bank List Unavailable",
          description: err?.message || "Could not load Paystack bank list for your country.",
          variant: "destructive",
        });
      })
      .finally(() => setBanksLoading(false));
  }, [isSupported, effectiveMethod, linkedBank, editingBank, banks.length, banksCountryCode, config?.countryCode, user?.country, toast]);

  const selectedBank = useMemo(() => {
    if (!selectedBankKey) return null;
    const [code, type] = selectedBankKey.split("::");
    return banks.find((b) => b.code === code && b.type === type) || null;
  }, [banks, selectedBankKey]);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return banks.filter((b) => {
      if (selectedBankTypeFilter !== "all" && b.type !== selectedBankTypeFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.typeLabel || b.type).toLowerCase().includes(q)
      );
    });
  }, [banks, bankSearch, selectedBankTypeFilter]);

  const resolveBankAccount = async (bankOverride?: PaystackBank | null, acctOverride?: string) => {
    const bankObj = bankOverride ?? selectedBank;
    const acct = (acctOverride ?? accountNumber).replace(/\s+/g, "");
    if (!bankObj || !acct) return;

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
          bankCode: bankObj.code,
          accountNumber: acct,
          bankType: bankObj.type,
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
    if (
      country === "NG" &&
      selectedBank &&
      selectedBank.type === "nuban" &&
      /^\d{10}$/.test(accountNumber)
    ) {
      const timer = setTimeout(() => {
        resolveBankAccount(selectedBank, accountNumber);
      }, 250);
      return () => clearTimeout(timer);
    }
    if (selectedBank && (selectedBank.type === "mobile_money" || selectedBank.type === "mobile_money_business")) {
      setResolutionSupported(false);
    }
    return undefined;
  }, [selectedBank, accountNumber, config?.countryCode, user?.country]);

  const handleLinkBank = async () => {
    if (!selectedBank || !accountNumber.trim()) {
      toast({ title: "Select a bank and enter account number", variant: "destructive" });
      return;
    }
    if (!resolvedName.trim()) {
      toast({
        title: "Account name required",
        description: resolutionSupported
          ? "Verify your bank account first to confirm the account holder name."
          : "Enter the exact registered account holder name.",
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
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to link bank account");

      setLinkedBank(data.linkedBank);
      setEditingBank(false);
      setSelectedBankKey("");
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
  const balanceLocalFormatted = formatLocalValue(balanceLocal, symbol, localCurrency, localPerUsd);
  const maxLocalInputValue =
    localPerUsd >= 50 ? String(Math.floor(balanceLocal)) : balanceLocal.toFixed(2);
  const inputStep = localPerUsd >= 50 ? "50" : localPerUsd >= 5 ? "1" : "0.01";

  // Paystack calculations in ONLY user's country currency
  const numericLocalInput = parseFloat(amountInput) || 0;
  const paystackCommissionLocal = Number((numericLocalInput * commissionRate).toFixed(2));
  const paystackNetLocal = Number((numericLocalInput - paystackCommissionLocal).toFixed(2));
  const belowMinPaystack = numericLocalInput + 0.001 < minLocal;
  const exceedsBalancePaystack = numericLocalInput > balanceLocal + (localPerUsd >= 50 ? 1 : 0.02);

  // NOWPayments calculations in ONLY user's country currency (ALL countries, NOWPayments normal minimum)
  const numericCryptoLocal = parseFloat(cryptoAmountInput) || 0;
  const cryptoCommissionLocal = Number((numericCryptoLocal * commissionRate).toFixed(2));
  const cryptoNetLocal = Number((numericCryptoLocal - cryptoCommissionLocal).toFixed(2));
  const belowMinCrypto = numericCryptoLocal + 0.001 < cryptoMinLocal;
  const exceedsBalanceCrypto = numericCryptoLocal > balanceLocal + (localPerUsd >= 50 ? 1 : 0.02);

  const handlePaystackWithdraw = async () => {
    if (!linkedBank) {
      toast({ title: "Link your bank first", variant: "destructive" });
      return;
    }
    if (belowMinPaystack) {
      toast({
        title: "Below minimum withdrawal",
        description: `Minimum withdrawal is ${minLocalFormatted} ${localCurrency}.`,
        variant: "destructive",
      });
      return;
    }
    if (exceedsBalancePaystack) {
      toast({
        title: "Insufficient Earning Wallet balance",
        description: `Available balance: ${balanceLocalFormatted} ${localCurrency}.`,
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
          amount: numericLocalInput,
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
          amount: Number(numericCryptoLocal.toFixed(2)),
          inputCurrency: localCurrency,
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
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-20 pb-24">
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
                setCryptoAmountInput("");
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
      <main className="mx-auto max-w-4xl px-4 py-8 pt-22 pb-28 sm:px-6 lg:pb-12">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet transfers</p>
            <h1 className="mt-2 text-3xl font-black">Withdraw funds</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {isSupported
                ? `Withdraw via Paystack Bank Transfer (${config?.countryName || config?.countryCode}, min ${minLocalFormatted} ${localCurrency}) or NOWPayments Crypto (min ${cryptoMinFormatted} ${localCurrency}).`
                : `Withdraw your earnings via NOWPayments Crypto Payout (available worldwide, min ${cryptoMinFormatted} ${localCurrency}).`}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary shrink-0">
            <ShieldCheck size={14} /> {isSupported ? "Paystack + NOWPayments" : "NOWPayments Crypto"}
          </div>
        </header>

        {/* Task Earning Wallet Balance Card */}
        <div className="mb-6 pg-card border-primary/25 bg-primary/5 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <DiamondIcon className="h-4 w-4 shrink-0" />
              <span>Task Earning Wallet</span>
            </div>
            <p className="mt-1.5 text-2xl sm:text-3xl font-black text-foreground tabular-nums flex items-center gap-2" data-testid="withdraw-available-balance">
              <span>{formatDiamonds(Math.round(Number(user?.balance || 0) * 1000))}</span>
              <span className="text-sm font-bold text-primary">Diamonds</span>
            </p>
            <p className="text-xs font-semibold text-primary tabular-nums">
              ≈ {balanceLocalFormatted} {localCurrency}
            </p>
          </div>
          <div className="w-full sm:w-64 shrink-0 space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              Payout Country &amp; Currency
            </label>
            <CountrySelect
              value={config?.countryCode || user?.country || "US"}
              onChange={async (code, info) => {
                try {
                  const res = await fetch("/api/user/profile", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({ country: code, preferredCurrency: info.currencyCode }),
                  });
                  if (res.ok) {
                    await refreshUser();
                    queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
                    toast({ title: "Country updated", description: `Switched to ${info.name} (${info.currencyCode}).` });
                  } else {
                    toast({ title: "Update failed", description: "Could not update country.", variant: "destructive" });
                  }
                } catch {}
              }}
              placeholder="Select country"
            />
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
          <section className="rounded-3xl border border-border bg-card p-6 space-y-6">
            {configLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 size={18} className="animate-spin text-primary" /> Loading payout gateways...
              </div>
            ) : (
              <>
                {/* Gateway Switcher: Supported African countries see Paystack + NOWPayments; other countries see NOWPayments */}
                <div className={`grid gap-3 ${isSupported ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
                  {isSupported && (
                    <button
                      type="button"
                      onClick={() => setMethod("paystack")}
                      className={
                        "rounded-2xl border p-3.5 text-left transition-colors cursor-pointer " +
                        (effectiveMethod === "paystack"
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40")
                      }
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <Banknote size={18} className="text-primary" />
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          <Zap size={10} /> Instant Bank
                        </span>
                      </div>
                      <p className="text-xs font-bold">Paystack Bank Payout</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {config?.countryName || config?.countryCode} ({localCurrency}) · Min {minLocalFormatted}
                      </p>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMethod("nowpayments")}
                    className={
                      "rounded-2xl border p-3.5 text-left transition-colors cursor-pointer " +
                      (effectiveMethod === "nowpayments"
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/40")
                    }
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <WalletCards size={18} className="text-primary" />
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                        All Countries
                      </span>
                    </div>
                    <p className="text-xs font-bold">NOWPayments Crypto Payout</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      USDT, BTC, ETH, LTC, TRX, SOL · Min {cryptoMinFormatted}
                    </p>
                  </button>
                </div>

                {effectiveMethod === "paystack" && isSupported ? (
                  <>
                    {/* Step 1: Link Bank Account via Paystack (Strictly user's OWN African country) */}
                    <div className="rounded-2xl border border-border bg-background/40 p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                            <Building2 size={18} />
                          </span>
                          <div>
                            <h2 className="text-sm font-bold">
                              Paystack Linked Account ({config?.countryName || config?.countryCode})
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                              Showing only {config?.countryName || config?.countryCode} ({localCurrency}) institutions & channels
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
                              <div className="flex items-center gap-2">
                                <p className="text-xs text-muted-foreground">{linkedBank.bankName}</p>
                                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                                  {linkedBank.type}
                                </span>
                              </div>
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
                          {/* Filter by Paystack bank type for this African country */}
                          {bankTypes.length > 0 && (
                            <div>
                              <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                                Account / Channel Type ({config?.countryName || config?.countryCode})
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBankTypeFilter("all");
                                    setSelectedBankKey("");
                                  }}
                                  className={
                                    "rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer " +
                                    (selectedBankTypeFilter === "all"
                                      ? "border-primary bg-primary/15 text-primary"
                                      : "border-border text-muted-foreground hover:text-foreground")
                                  }
                                >
                                  All Types ({banks.length})
                                </button>
                                {bankTypes.map((bt) => {
                                  const count = banks.filter((b) => b.type === bt.type).length;
                                  return (
                                    <button
                                      key={bt.type}
                                      type="button"
                                      onClick={() => {
                                        setSelectedBankTypeFilter(bt.type);
                                        setSelectedBankKey("");
                                      }}
                                      className={
                                        "rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer " +
                                        (selectedBankTypeFilter === bt.type
                                          ? "border-primary bg-primary/15 text-primary"
                                          : "border-border text-muted-foreground hover:text-foreground")
                                      }
                                    >
                                      {bt.label} ({count})
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                              Search & Select {config?.countryName || config?.countryCode} Bank / Channel ({localCurrency})
                            </label>
                            <div className="relative mb-2">
                              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                              <Input
                                value={bankSearch}
                                onChange={(e) => setBankSearch(e.target.value)}
                                placeholder={`Search ${config?.countryName || ""} banks or mobile money...`}
                                className="pl-8 h-9 text-xs"
                              />
                            </div>
                            <select
                              value={selectedBankKey}
                              onChange={(e) => {
                                setSelectedBankKey(e.target.value);
                                setResolvedName("");
                                setResolutionSupported(true);
                              }}
                              disabled={banksLoading}
                              className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none"
                            >
                              <option value="">
                                {banksLoading
                                  ? `Loading ${config?.countryName || ""} banks from Paystack...`
                                  : `-- Select from ${filteredBanks.length} ${config?.countryName || ""} institutions --`}
                              </option>
                              {filteredBanks.map((bank) => (
                                <option key={`${bank.code}:${bank.type}`} value={`${bank.code}::${bank.type}`}>
                                  {bank.name} [{bank.typeLabel || bank.type}]
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                              {selectedBank?.type === "mobile_money" || selectedBank?.type === "mobile_money_business"
                                ? "Mobile Money / Till Number"
                                : "Account Number"}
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
                                  (config?.countryCode || "NG") === "NG" && selectedBank?.type !== "mobile_money"
                                    ? "10-digit NUBAN account number"
                                    : "Enter account or mobile money number"
                                }
                              />
                              <Button
                                type="button"
                                variant="outline"
                                disabled={!selectedBank || !accountNumber || resolvingAccount}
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
                                placeholder="Exact registered account holder name"
                              />
                            </div>
                          )}

                          <div className="flex gap-2 pt-1">
                            <Button
                              type="button"
                              onClick={handleLinkBank}
                              disabled={linkingBank || !selectedBank || !accountNumber || !resolvedName}
                              className="flex-1 bg-primary font-bold text-primary-foreground flex items-center justify-center gap-1.5"
                            >
                              {linkingBank ? (
                                <>
                                  <Loader2 size={15} className="animate-spin" /> Linking Account...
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
                          <h2 className="font-bold text-sm">Paystack Payout Amount</h2>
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
                            onClick={() => setAmountInput(maxLocalInputValue)}
                            className="text-xs font-bold text-primary hover:underline cursor-pointer"
                          >
                            Use Max ({balanceLocalFormatted})
                          </button>
                        </div>
                        <Input
                          type="number"
                          min={minLocal}
                          step={inputStep}
                          value={amountInput}
                          onChange={(e) => setAmountInput(e.target.value)}
                          placeholder={`Enter amount in ${localCurrency} (min ${minLocalFormatted})`}
                          className="h-12 text-base font-semibold"
                        />
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {(localPerUsd >= 50
                            ? [Math.round(minLocal), Math.round(minLocal * 2.5), Math.round(minLocal * 5), Math.round(minLocal * 10)]
                            : [minLocal, Number((minLocal * 2).toFixed(2)), Number((minLocal * 5).toFixed(2))]
                          ).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setAmountInput(String(preset))}
                              className="rounded-lg border border-border bg-background/60 px-3 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
                            >
                              {formatLocalValue(preset, symbol, localCurrency, localPerUsd)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {numericLocalInput > 0 && (
                        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs space-y-1.5">
                          <div className="flex justify-between text-muted-foreground">
                            <span>Withdraw Amount</span>
                            <span className="font-mono font-semibold text-foreground">
                              {formatLocalValue(numericLocalInput, symbol, localCurrency, localPerUsd)} {localCurrency}
                            </span>
                          </div>
                          <div className="flex justify-between text-amber-400">
                            <span>
                              Admin Commission Fee ({withdrawCommissionEnabled && withdrawCommissionPercent > 0 ? `${withdrawCommissionPercent}%` : "OFF · 0%"})
                            </span>
                            <span className="font-mono font-semibold">
                              -{formatLocalValue(paystackCommissionLocal, symbol, localCurrency, localPerUsd)} {localCurrency}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold text-primary">
                            <span>Amount You Will Receive</span>
                            <span className="font-mono">
                              {formatLocalValue(paystackNetLocal, symbol, localCurrency, localPerUsd)} {localCurrency}
                            </span>
                          </div>
                        </div>
                      )}

                      {numericLocalInput > 0 && belowMinPaystack && (
                        <p className="text-xs font-semibold text-destructive">
                          Minimum withdrawal is {minLocalFormatted} {localCurrency}.
                        </p>
                      )}
                      {numericLocalInput > 0 && exceedsBalancePaystack && (
                        <p className="text-xs font-semibold text-destructive">
                          Amount exceeds your available balance ({balanceLocalFormatted} {localCurrency}).
                        </p>
                      )}

                      <Button
                        type="button"
                        onClick={handlePaystackWithdraw}
                        disabled={
                          submittingPayout ||
                          !linkedBank ||
                          numericLocalInput <= 0 ||
                          belowMinPaystack ||
                          exceedsBalancePaystack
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
                  /* NOWPayments Crypto Payout — Available for ALL countries, strictly in user's country currency */
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                      <div className="flex items-center justify-between">
                        <p className="font-bold flex items-center gap-2 text-sm">
                          <WalletCards size={18} className="text-primary" /> NOWPayments Crypto Payout
                        </p>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                          All Countries Worldwide
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Available for every country. NOWPayments normal minimum for{" "}
                        <strong>{cryptoCurrency.toUpperCase()}</strong> is{" "}
                        <strong>{cryptoMinFormatted} {localCurrency}</strong>
                        {npMinState?.minWithdrawCrypto
                          ? ` (net payout min ${npMinState.minWithdrawCrypto} ${cryptoCurrency.toUpperCase()})`
                          : ""}
                        .
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-bold">Amount ({localCurrency})</label>
                        <button
                          type="button"
                          onClick={() => setCryptoAmountInput(maxLocalInputValue)}
                          className="text-xs font-bold text-primary hover:underline cursor-pointer"
                        >
                          Use Max ({balanceLocalFormatted})
                        </button>
                      </div>
                      <Input
                        type="number"
                        min={cryptoMinLocal}
                        step={inputStep}
                        value={cryptoAmountInput}
                        onChange={(e) => setCryptoAmountInput(e.target.value)}
                        placeholder={`Enter amount in ${localCurrency} (min ${cryptoMinFormatted})`}
                        className="h-12 text-base font-semibold"
                      />
                    </div>

                    {numericCryptoLocal > 0 && (
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs space-y-1.5">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Withdraw Amount</span>
                          <span className="font-mono font-semibold text-foreground">
                            {formatLocalValue(numericCryptoLocal, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        <div className="flex justify-between text-amber-400">
                          <span>
                            Admin Commission Fee ({withdrawCommissionEnabled && withdrawCommissionPercent > 0 ? `${withdrawCommissionPercent}%` : "OFF · 0%"})
                          </span>
                          <span className="font-mono font-semibold">
                            -{formatLocalValue(cryptoCommissionLocal, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold text-primary">
                          <span>Amount You Will Receive</span>
                          <span className="font-mono">
                            {formatLocalValue(cryptoNetLocal, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                      </div>
                    )}

                    {numericCryptoLocal > 0 && belowMinCrypto && (
                      <p className="text-xs font-semibold text-destructive">
                        NOWPayments normal minimum withdrawal for {cryptoCurrency.toUpperCase()} is {cryptoMinFormatted} {localCurrency}.
                      </p>
                    )}
                    {numericCryptoLocal > 0 && exceedsBalanceCrypto && (
                      <p className="text-xs font-semibold text-destructive">
                        Amount exceeds your available balance ({balanceLocalFormatted} {localCurrency}).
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
                        numericCryptoLocal <= 0 ||
                        belowMinCrypto ||
                        exceedsBalanceCrypto ||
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
              </>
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
                  Paystack minimum withdrawal is <strong>{minLocalFormatted} {localCurrency}</strong>.
                </li>
                <li>
                  NOWPayments uses NOWPayments&apos; normal coin minimum (currently{" "}
                  <strong>{cryptoMinFormatted} {localCurrency}</strong> for {cryptoCurrency.toUpperCase()}).
                </li>
                <li>
                  {isSupported
                    ? `Paystack Bank Payouts show only institutions & channel types for ${config?.countryName || config?.countryCode}.`
                    : "Paystack bank payouts are reserved for Nigeria and supported African countries."}
                </li>
                <li>
                  {withdrawCommissionEnabled && withdrawCommissionPercent > 0
                    ? `A ${withdrawCommissionPercent}% administrator commission fee is automatically deducted from withdrawals.`
                    : "Withdrawal commission is currently OFF — you receive 100% of your withdrawal amount."}
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
