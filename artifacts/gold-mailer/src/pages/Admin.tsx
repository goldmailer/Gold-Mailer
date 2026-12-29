import React, { Component, ErrorInfo, ReactNode, useState, useEffect, useRef, useMemo } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  useAdminGetUsers, useAdminDeleteUser, useAdminTopUpBalance, useAdminUpdateUser,
  useAdminGetTransactions, useAdminApproveTransaction, useAdminDeclineTransaction,
  getAdminGetUsersQueryKey, getAdminGetTransactionsQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ALL_COUNTRIES } from "@/lib/countries";
import { taskTypes, TASK_PRICING_OPTIONS } from "@/lib/marketplace";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Plus, Check, X, ArrowLeft, ArrowRight, Settings, Users, List, Pencil, ToggleLeft, ToggleRight, MessageSquare, Send, ShieldCheck, ClipboardList, Eye, Clock, Phone, DollarSign, Tv, Bell, Mail, Zap, BellRing, Loader2, Menu, BarChart3, TrendingUp, TrendingDown, Wallet, RefreshCw, Share2, ShieldAlert, Globe, ExternalLink, Smartphone, Key, Upload, Film, Download } from "lucide-react";
import { Link } from "wouter";
import { AdminSocialVerifications } from "@/components/AdminSocialVerifications";
import { AdminPayGigsTab } from "@/components/AdminPayGigsTab";
import { resetAdsSettingsCache, resetMasterAdsCache } from "@/components/AdUnit";
import { getLiveUsdToNgnRate, convertUsdToLocal } from "@/lib/currency";

function fmt(n: number) {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-yellow-500/15 text-yellow-400",
    approved: "bg-green-500/15 text-green-400",
    declined: "bg-red-500/15 text-red-400",
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles[status] ?? styles.pending}`}>{status.toUpperCase()}</span>;
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={`flex items-center gap-3 w-full p-3 rounded-lg border transition-all ${value ? "bg-green-500/10 border-green-500/40" : "bg-red-500/10 border-red-500/40"}`}
    >
      {value
        ? <ToggleRight size={22} className="text-green-500 shrink-0" />
        : <ToggleLeft size={22} className="text-red-500 shrink-0" />}
      <span className={`text-sm font-medium ${value ? "text-green-500" : "text-red-500"}`}>{label}</span>
      <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded-full ${value ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"}`}>
        {value ? "ON" : "OFF"}
      </span>
    </button>
  );
}

function TopUpModal({ userId, onClose }: { userId: number; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");

  const mutation = useAdminTopUpBalance({
    mutation: {
      onSuccess: () => {
        toast({ title: "Balance topped up" });
        queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() });
        onClose();
      },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="bg-card border border-border rounded-2xl p-6 w-80 shadow-2xl">
        <h3 className="font-bold mb-4">Top Up Balance</h3>
        <div className="relative mb-4">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">$</span>
          <Input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount (USD ledger)" className="pl-7" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1 bg-primary text-primary-foreground" disabled={!amount || mutation.isPending}
            onClick={() => mutation.mutate({ id: userId, data: { amount: parseFloat(amount) } })}>
            {mutation.isPending ? "..." : "Add Funds"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function EditUserModal({ user, onClose }: { user: any; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.email ?? "",
    country: user.country ?? "NG",
    phone: user.phone ?? "",
  });

  const mutation = useAdminUpdateUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "User updated" });
        queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() });
        onClose();
      },
      onError: (err: any) => toast({ title: err?.data?.error || "Failed to update user", variant: "destructive" }),
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="bg-card border border-border rounded-2xl p-6 w-96 shadow-2xl">
        <h3 className="font-bold mb-1">Edit User</h3>
        <p className="text-xs text-muted-foreground mb-4">{user.email}</p>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1 block">First Name</label>
              <Input value={form.firstName} onChange={e => setForm({ ...form, firstName: e.target.value })} placeholder="First name" />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Last Name</label>
              <Input value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })} placeholder="Last name" />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Email</label>
            <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Email address" />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Country</label>
            <Select value={form.country} onValueChange={val => setForm({ ...form, country: val })}>
              <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
              <SelectContent>
                {ALL_COUNTRIES.map(c => <SelectItem key={c.code} value={c.code}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Phone</label>
            <Input type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Phone number" />
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1 bg-primary text-primary-foreground" disabled={mutation.isPending}
            onClick={() => mutation.mutate({ id: user.id, data: { firstName: form.firstName, lastName: form.lastName, email: form.email, country: form.country, phone: form.phone } })}>
            {mutation.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}


class AdminErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Admin view error caught by boundary:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-card border border-destructive/30 rounded-2xl p-8 my-6 text-center shadow-lg">
          <div className="w-12 h-12 rounded-full bg-destructive/15 text-destructive flex items-center justify-center mx-auto mb-3">
            <span className="font-bold text-lg">!</span>
          </div>
          <h3 className="font-bold text-lg text-foreground mb-1">Section Display Issue</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {this.state.error?.message || "An unexpected error occurred while rendering this tab."}
          </p>
          <Button
            onClick={() => this.setState({ hasError: false, error: null })}
            size="sm"
            variant="outline"
            className="mr-2"
          >
            Try Again
          </Button>
          <Button
            onClick={() => window.location.reload()}
            size="sm"
            className="bg-primary text-primary-foreground"
          >
            Reload Page
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Admin() {
  const token = typeof window !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('authToken') || localStorage.getItem('access_token') || localStorage.getItem('adminToken') || sessionStorage.getItem('token')) : null;
  console.log('Using token:', token ? 'found' : 'NOT FOUND');

  const getInitialTab = (): "analysis" | "users" | "transactions" | "settings" | "support" | "kyc" | "tasks" | "marketplace" | "sms" | "ads" | "email" | "socials" | "reports" | "videos" => {
    if (typeof window === "undefined") return "users";
    const path = window.location.pathname.toLowerCase();
    if (path.includes("/admin/reports")) return "reports";
    if (path.includes("/admin/socials") || path.includes("/admin/social-verifications")) return "socials";
    if (path.includes("/admin/analysis")) return "analysis";
    if (path.includes("/admin/email")) return "email";
    if (path.includes("/admin/ads")) return "ads";
    if (path.includes("/admin/payouts") || path.includes("/admin/marketplace")) return "marketplace";
    if (path.includes("/admin/tasks")) return "tasks";
    if (path.includes("/admin/kyc")) return "kyc";
    if (path.includes("/admin/support")) return "support";
    if (path.includes("/admin/transactions")) return "transactions";
    if (path.includes("/admin/sms")) return "sms";
    if (path.includes("/admin/videos")) return "videos";
    if (path.includes("/admin/settings")) return "settings";
    return "users";
  };

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [optionsDrawerOpen, setOptionsDrawerOpen] = useState(false);
  const [analysisFilter, setAnalysisFilter] = useState<"all" | "payin" | "payout" | "pending">("all");
  
  const [tab, setTab] = useState<"paygigs" | "analysis" | "users" | "transactions" | "settings" | "support" | "kyc" | "tasks" | "marketplace" | "sms" | "ads" | "email" | "socials" | "reports" | "videos">(getInitialTab);

  const [isPushingReminders, setIsPushingReminders] = useState(false);
  const [pushingUserId, setPushingUserId] = useState<number | null>(null);
  const [clearingUserId, setClearingUserId] = useState<number | null>(null);

  // Deposit Fee & Withdraw Commission Settings
  const [depositFeeEnabled, setDepositFeeEnabled] = useState(false);
  const [depositFeePercent, setDepositFeePercent] = useState("0");
  const [withdrawCommissionEnabled, setWithdrawCommissionEnabled] = useState(true);
  const [withdrawCommissionPercent, setWithdrawCommissionPercent] = useState("15");
  const [savingFeeSettings, setSavingFeeSettings] = useState(false);

  // Confirmation modal for destructive admin reset/delete actions
  const [confirmModal, setConfirmModal] = useState<
    | { type: "delete-balances" }
    | { type: "clear-transactions" }
    | { type: "delete-single-tx"; id: number; txType: string; amount: number }
    | null
  >(null);
  const [dangerActionLoading, setDangerActionLoading] = useState(false);

  const authHeaders = (json = false): Record<string, string> => {
    const h: Record<string, string> = {};
    if (json) h["Content-Type"] = "application/json";
    if (token) h["Authorization"] = `Bearer ${token}`;
    return h;
  };

  const handleSaveFeeSettings = async () => {
    const depPct = Number(depositFeePercent);
    const wdPct = Number(withdrawCommissionPercent);
    if (!Number.isFinite(depPct) || depPct < 0 || depPct > 50) {
      toast({ title: "Invalid Deposit Fee %", description: "Enter a percentage between 0 and 50.", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(wdPct) || wdPct < 0 || wdPct > 90) {
      toast({ title: "Invalid Withdraw Commission %", description: "Enter a percentage between 0 and 90.", variant: "destructive" });
      return;
    }
    setSavingFeeSettings(true);
    try {
      const res = await fetch("/api/admin/settings/fees", {
        method: "POST",
        credentials: "include",
        headers: authHeaders(true),
        body: JSON.stringify({
          depositFeeEnabled,
          depositFeePercent: depPct,
          withdrawCommissionEnabled,
          withdrawCommissionPercent: wdPct,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save fee settings");
      setDepositFeeEnabled(Boolean(data.depositFeeEnabled));
      setDepositFeePercent(String(data.depositFeePercent ?? depPct));
      setWithdrawCommissionEnabled(Boolean(data.withdrawCommissionEnabled));
      setWithdrawCommissionPercent(String(data.withdrawCommissionPercent ?? wdPct));
      toast({
        title: "Fee & Commission Settings Saved",
        description: `Deposit Fee: ${data.depositFeeEnabled ? `${data.depositFeePercent}% ON` : "OFF"} · Withdraw Commission: ${data.withdrawCommissionEnabled ? `${data.withdrawCommissionPercent}% ON` : "OFF"}`,
      });
      queryClient.invalidateQueries({ queryKey: ["payment-config"] });
      queryClient.invalidateQueries({ queryKey: ["admin-balance-summary"] });
    } catch (err: any) {
      toast({ title: "Save Failed", description: err?.message || "Could not save fee settings", variant: "destructive" });
    } finally {
      setSavingFeeSettings(false);
    }
  };

  const executeConfirmedDangerAction = async () => {
    if (!confirmModal) return;
    setDangerActionLoading(true);
    try {
      if (confirmModal.type === "delete-balances") {
        const res = await fetch("/api/admin/delete-all-balances", {
          method: "POST",
          credentials: "include",
          headers: authHeaders(true),
          body: JSON.stringify({ confirmation: "DELETE_ALL_BALANCES" }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to delete all balances");
        toast({ title: "All Balances Reset to ₦0", description: "User wallets, admin balance, and commission balance wiped to 0." });
      } else if (confirmModal.type === "clear-transactions") {
        const res = await fetch("/api/admin/clear-all-transactions", {
          method: "POST",
          credentials: "include",
          headers: authHeaders(true),
          body: JSON.stringify({ confirmation: "CLEAR_ALL_TRANSACTIONS" }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to clear all transactions");
        toast({ title: "All Transactions Cleared", description: "All deposit and withdrawal transaction records have been deleted." });
      } else if (confirmModal.type === "delete-single-tx") {
        const res = await fetch(`/api/admin/transactions/${confirmModal.id}`, {
          method: "DELETE",
          credentials: "include",
          headers: authHeaders(false),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to delete transaction");
        toast({ title: `Transaction #${confirmModal.id} Deleted` });
      }
      setConfirmModal(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getAdminGetTransactionsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: ["admin-balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-wallet"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-marketplace"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-financial-analysis"] }),
      ]);
    } catch (err: any) {
      toast({ title: "Action Failed", description: err?.message || "Please try again", variant: "destructive" });
    } finally {
      setDangerActionLoading(false);
    }
  };

  const handleClearWallet = async (u: any) => {
    const balanceUsd = Number(u.balance) || 0;
    const conv = convertUsdToLocal(balanceUsd, u.country);
    if (!confirm(`Clear ${conv.symbol}${conv.formatted} ${conv.currencyCode} to 0? This cannot be undone.`)) return;

    setClearingUserId(u.id);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/admin/clear-wallet", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ userId: u.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to clear wallet");
      }
      console.log(`Admin cleared wallet for ${u.email}`);
      toast({
        title: "Wallet Cleared to $0",
        description: `Admin cleared wallet for ${u.email}`,
      });
      await queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() });
      await queryClient.invalidateQueries({ queryKey: ["admin-balance-summary"] });
      window.location.reload();
    } catch (err: any) {
      toast({
        title: "Clear Wallet Failed",
        description: err?.message || "Failed to clear wallet",
        variant: "destructive",
      });
    } finally {
      setClearingUserId(null);
    }
  };


  const handlePushVerificationReminder = async (userId?: number) => {
    const targetLabel = userId ? "this user" : "all unverified accounts";
    if (!confirm(`Send verification code reminder to ${targetLabel}?`)) return;

    if (userId) {
      setPushingUserId(userId);
    } else {
      setIsPushingReminders(true);
    }

    try {
      const res = await fetch("/api/admin/users/push-verification-reminder", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userId ? { userId } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to push verification reminders");
      toast({
        title: "Push Notification Sent",
        description: data.message || `Successfully sent verification email to ${data.sentCount} account(s).`,
      });
    } catch (err: any) {
      toast({
        title: "Push Failed",
        description: err.message || "Failed to send reminders.",
        variant: "destructive",
      });
    } finally {
      setIsPushingReminders(false);
      setPushingUserId(null);
    }
  };

  const [isPushingTaskReminders, setIsPushingTaskReminders] = useState(false);
  const handlePushTaskReminders = async () => {
    if (!confirm("Send push notification reminders to all users for undone/available tasks?")) return;
    setIsPushingTaskReminders(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/tasks/push-reminder", {
        method: "POST",
        credentials: "include",
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to push task reminders");
      toast({
        title: data.success ? "🔔 Task Push Reminders Sent!" : "Notice",
        description: data.message || `Sent reminders to ${data.count} users for ${data.tasksCount} task(s).`,
      });
    } catch (err: any) {
      toast({
        title: "Push Failed",
        description: err.message || "Failed to send task reminders.",
        variant: "destructive",
      });
    } finally {
      setIsPushingTaskReminders(false);
    }
  };

  const [monetagLoading, setMonetagLoading] = useState(false);
  const [monetagResult, setMonetagResult] = useState<any>(null);

  const triggerMonetagAction = async (action: string, extra: any = {}) => {
    setMonetagLoading(true);
    setMonetagResult(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      headers["x-admin-email"] = "gaway8283@gmail.com";

      const res = await fetch("/api/monetag", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action, siteId: 3506554, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to execute Monetag MCP action");
      setMonetagResult(data);
      toast({
        title: "Monetag MCP Success",
        description: data.message || `Action ${action} completed for paygigs.online (ID 3506554)`,
      });
      refetchAdTags();
    } catch (err: any) {
      toast({
        title: "Monetag MCP Notice",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setMonetagLoading(false);
    }
  };

  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [topUpUserId, setTopUpUserId] = useState<number | null>(null);
  const [editUser, setEditUser] = useState<any | null>(null);

  // Support chat state
  const [supportUserId, setSupportUserId] = useState<number | null>(null);
  const [supportInput, setSupportInput] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const supportMsgsEndRef = useRef<HTMLDivElement>(null);

  // KYC state
  const [kycImagePreview, setKycImagePreview] = useState<string | null>(null);
  const [proofImagePreview, setProofImagePreview] = useState<string | null>(null);
  const [kycDeclineId, setKycDeclineId] = useState<number | null>(null);
  const [kycDeclineNote, setKycDeclineNote] = useState("");
  const [kycFilter, setKycFilter] = useState<"all" | "pending" | "approved" | "declined">("all");

  const KYC_QUERY_KEY = ["admin-kyc"];

  const { data: kycSubmissions = [], refetch: refetchKyc, isLoading: kycLoading, isFetching: kycFetching } = useQuery({
    queryKey: KYC_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch("/api/admin/kyc", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    staleTime: 0,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 20000,
  });

  const approveKyc = async (id: number) => {
    const res = await fetch(`/api/admin/kyc/${id}/approve`, { method: "POST", credentials: "include" });
    const data = await res.json();
    if (res.ok) {
      toast({ title: "KYC approved! Bonus credited." });
      queryClient.setQueryData(KYC_QUERY_KEY, (old: any[]) =>
        (old ?? []).map((s: any) => s.id === id ? { ...s, status: "approved" } : s)
      );
      refetchKyc();
    } else {
      toast({ title: "Error", description: data.error, variant: "destructive" });
    }
  };

  const declineKyc = async () => {
    if (!kycDeclineId) return;
    const res = await fetch(`/api/admin/kyc/${kycDeclineId}/decline`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: kycDeclineNote }),
    });
    const data = await res.json();
    if (res.ok) {
      toast({ title: "KYC declined." });
      const declinedId = kycDeclineId;
      const declineNote = kycDeclineNote;
      setKycDeclineId(null);
      setKycDeclineNote("");
      queryClient.setQueryData(KYC_QUERY_KEY, (old: any[]) =>
        (old ?? []).map((s: any) => s.id === declinedId ? { ...s, status: "declined", notes: declineNote } : s)
      );
      refetchKyc();
    } else {
      toast({ title: "Error", description: data.error, variant: "destructive" });
    }
  };

  // Tasks state
  const { data: taskSubmissions = [], refetch: refetchTasks } = useQuery({
    queryKey: ["admin-tasks"],
    queryFn: async () => {
      const res = await fetch("/api/admin/tasks", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: tab === "tasks",
    refetchInterval: tab === "tasks" ? 10000 : false,
  });

  const approveTask = async (id: number) => {
    const res = await fetch(`/api/admin/tasks/${id}/approve`, { method: "POST", credentials: "include" });
    const data = await res.json();
    if (res.ok) { toast({ title: data.message }); refetchTasks(); }
    else toast({ title: "Error", description: data.error, variant: "destructive" });
  };

  const declineTask = async (id: number) => {
    const res = await fetch(`/api/admin/tasks/${id}/decline`, { method: "POST", credentials: "include" });
    const data = await res.json();
    if (res.ok) { toast({ title: "Task declined." }); refetchTasks(); }
    else toast({ title: "Error", description: data.error, variant: "destructive" });
  };

  // Reports state & queries
  const { data: reportsData = [], refetch: refetchReports, isLoading: reportsLoading } = useQuery({
    queryKey: ["admin-reports"],
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/reports", { credentials: "include", headers });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: tab === "reports",
    refetchInterval: tab === "reports" ? 8000 : false,
  });

  const pendingReportsCount = useMemo(() => {
    return Array.isArray(reportsData) ? reportsData.filter((r: any) => r.status === "pending").length : 0;
  }, [reportsData]);

  const handleReportAction = async (reportId: number, action: "warn" | "delete_post" | "ban_user" | "dismiss") => {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/reports/${reportId}/action`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      toast({ title: "Action completed", description: data.message || `Action ${action} executed successfully` });
      refetchReports();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    }
  };

  // Tasks vs Microjobs pricing config (blank default)
  const [taskFixedPrice, setTaskFixedPrice] = useState<string>("");
  const [microjobFixedPrice, setMicrojobFixedPrice] = useState<string>("");
  const [savingSeparatePricing, setSavingSeparatePricing] = useState(false);

  // Editable Deposit & Withdrawal Minimums setup (Nigeria Only + Other Countries + Per-Country Overrides)
  const [minDepositAmount, setMinDepositAmount] = useState<string>("1000");
  const [minDepositCurrency, setMinDepositCurrency] = useState<"NGN" | "USD">("NGN");
  const [minWithdrawAmount, setMinWithdrawAmount] = useState<string>("1000");
  const [minWithdrawCurrency, setMinWithdrawCurrency] = useState<"NGN" | "USD">("NGN");
  const [otherMinDepositAmount, setOtherMinDepositAmount] = useState<string>("1");
  const [otherMinDepositCurrency, setOtherMinDepositCurrency] = useState<"NGN" | "USD">("USD");
  const [otherMinWithdrawAmount, setOtherMinWithdrawAmount] = useState<string>("1");
  const [otherMinWithdrawCurrency, setOtherMinWithdrawCurrency] = useState<"NGN" | "USD">("USD");
  const [countryOverrides, setCountryOverrides] = useState<
    Record<
      string,
      {
        minDepositAmount: string;
        minDepositCurrency: string;
        minWithdrawAmount: string;
        minWithdrawCurrency: string;
      }
    >
  >({});
  const [availableCountries, setAvailableCountries] = useState<
    Array<{ countryCode: string; countryName: string; currencyCode: string; currencySymbol: string }>
  >(() =>
    ALL_COUNTRIES.filter((c) => c.code !== "NG").map((c) => ({
      countryCode: c.code,
      countryName: c.name,
      currencyCode: c.currencyCode,
      currencySymbol: c.currencySymbol,
    })),
  );
  const [selectedOverrideCountry, setSelectedOverrideCountry] = useState<string>("");
  const [savingMinimums, setSavingMinimums] = useState(false);
  const [appDownloadUrl, setAppDownloadUrl] = useState<string>("");
  const [savingAppDownload, setSavingAppDownload] = useState(false);

  const [appetizeTokenInput, setAppetizeTokenInput] = useState<string>("");
  const [appetizePublicKeyInput, setAppetizePublicKeyInput] = useState<string>("");
  const [appetizeEmbedEnabled, setAppetizeEmbedEnabled] = useState<boolean>(false);
  const [appetizeHasToken, setAppetizeHasToken] = useState<boolean>(false);
  const [appetizeMaskedToken, setAppetizeMaskedToken] = useState<string>("");
  const [appetizeTokenSource, setAppetizeTokenSource] = useState<string>("none");
  const [appetizePlayUrl, setAppetizePlayUrl] = useState<string>("");
  const [appetizeMeta, setAppetizeMeta] = useState<any>(null);
  const [appetizeApps, setAppetizeApps] = useState<any[]>([]);
  const [savingAppetize, setSavingAppetize] = useState(false);
  const [syncingAppetize, setSyncingAppetize] = useState(false);
  const [uploadingAppetize, setUploadingAppetize] = useState(false);

  const applyAppetizeResponse = (d: any) => {
    if (!d) return;
    setAppetizeHasToken(Boolean(d.hasToken));
    setAppetizeMaskedToken(String(d.maskedToken || ""));
    setAppetizeTokenSource(String(d.tokenSource || "none"));
    setAppetizePublicKeyInput(String(d.publicKey || ""));
    setAppetizeEmbedEnabled(Boolean(d.embedEnabled));
    setAppetizePlayUrl(String(d.playUrl || ""));
    setAppetizeMeta(
      d.publicKey
        ? {
            appName: d.appName || "PayGigs - Earn by Completing",
            bundle: d.bundle || "",
            platform: d.platform || "android",
            versionName: d.versionName || "",
            updated: d.updated || "",
            playUrl: d.playUrl || "",
            embedUrl: d.embedUrl || "",
          }
        : null
    );
    if (Array.isArray(d.apps)) setAppetizeApps(d.apps);
  };

  const [keepAliveStatus, setKeepAliveStatus] = useState<any>(null);
  const [keepAliveEnabled, setKeepAliveEnabled] = useState<boolean>(true);
  const [keepAliveInterval, setKeepAliveInterval] = useState<string>("4");
  const [keepAliveUrlsText, setKeepAliveUrlsText] = useState<string>("");
  const [cronjobApiKeyInput, setCronjobApiKeyInput] = useState<string>("");
  const [savingKeepAlive, setSavingKeepAlive] = useState(false);
  const [pingingKeepAlive, setPingingKeepAlive] = useState(false);
  const [settingUpCronjob, setSettingUpCronjob] = useState(false);

  const applyKeepAliveResponse = (d: any) => {
    if (!d) return;
    setKeepAliveStatus(d);
    if (typeof d.enabled === "boolean") setKeepAliveEnabled(d.enabled);
    if (d.intervalMinutes !== undefined) setKeepAliveInterval(String(d.intervalMinutes));
    if (Array.isArray(d.customUrls)) setKeepAliveUrlsText(d.customUrls.join("\n"));
  };

  const [ipqsStatus, setIpqsStatus] = useState<any>(null);
  const [ipqsKeyInput, setIpqsKeyInput] = useState<string>("");
  const [ipqsEnabled, setIpqsEnabled] = useState<boolean>(true);
  const [ipqsBlockFraudReg, setIpqsBlockFraudReg] = useState<boolean>(true);
  const [ipqsBlockVpn, setIpqsBlockVpn] = useState<boolean>(false);
  const [ipqsBlockTor, setIpqsBlockTor] = useState<boolean>(true);
  const [ipqsMaxScore, setIpqsMaxScore] = useState<string>("85");
  const [savingIpqs, setSavingIpqs] = useState(false);
  const [testingIpqs, setTestingIpqs] = useState(false);
  const [ipqsTestResult, setIpqsTestResult] = useState<any>(null);
  const [ipqsTestError, setIpqsTestError] = useState<string | null>(null);

  const applyIpqsResponse = (d: any) => {
    if (!d) return;
    setIpqsStatus(d);
    if (d.config) {
      setIpqsEnabled(Boolean(d.config.enabled));
      setIpqsBlockFraudReg(Boolean(d.config.blockRegistrationOnFraud));
      setIpqsBlockVpn(Boolean(d.config.blockVpn));
      setIpqsBlockTor(Boolean(d.config.blockTor));
      if (d.config.maxFraudScore !== undefined) setIpqsMaxScore(String(d.config.maxFraudScore));
    }
  };

  const [videoStyleFilter, setVideoStyleFilter] = useState<"all" | "10s-virtual" | "20s-still" | "30s-story" | "custom">("all");
  const [videoTopicFilter, setVideoTopicFilter] = useState<string>("all");
  const [videoSearch, setVideoSearch] = useState<string>("");
  const [videoDisplayLimit, setVideoDisplayLimit] = useState<number>(24);
  const [showAddVideoForm, setShowAddVideoForm] = useState<boolean>(false);
  const [addVideoMode, setAddVideoMode] = useState<"generate" | "link">("generate");
  const [newVidTitle, setNewVidTitle] = useState<string>("");
  const [newVidTopic, setNewVidTopic] = useState<string>("PayGigs Sign Up");
  const [newVidDuration, setNewVidDuration] = useState<string>("10");
  const [newVidHeadline, setNewVidHeadline] = useState<string>("");
  const [newVidSubline, setNewVidSubline] = useState<string>("");
  const [newVidCta, setNewVidCta] = useState<string>("Join Now - paygigs.online");
  const [newVidUrl, setNewVidUrl] = useState<string>("");
  const [submittingVideo, setSubmittingVideo] = useState(false);
  const [downloadingVideoId, setDownloadingVideoId] = useState<string | null>(null);

  useEffect(() => {
    if (tab === "settings") {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      fetch("/api/settings/app-download")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.downloadUrl !== undefined) setAppDownloadUrl(String(d.downloadUrl || ""));
        })
        .catch(() => {});

      fetch("/api/admin/settings/appetize", { credentials: "include", headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => applyAppetizeResponse(d))
        .catch(() => {});

      fetch("/api/admin/keep-alive", { credentials: "include", headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => applyKeepAliveResponse(d))
        .catch(() => {});

      fetch("/api/admin/settings/ipqs", { credentials: "include", headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => applyIpqsResponse(d))
        .catch(() => {});

      fetch("/api/admin/settings/pricing-config", { credentials: "include", headers })
        .then((r) => r.json())
        .then((d) => {
          setTaskFixedPrice(d.taskPrice !== null && d.taskPrice !== undefined ? String(d.taskPrice) : "");
          setMicrojobFixedPrice(d.microjobPrice !== null && d.microjobPrice !== undefined ? String(d.microjobPrice) : "");
        })
        .catch(() => {});

      fetch("/api/admin/settings/payment-minimums", { credentials: "include", headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          if (d.minDepositAmount !== undefined) setMinDepositAmount(String(d.minDepositAmount));
          if (d.minDepositCurrency === "USD" || d.minDepositCurrency === "NGN") {
            setMinDepositCurrency(d.minDepositCurrency);
          }
          if (d.minWithdrawAmount !== undefined) setMinWithdrawAmount(String(d.minWithdrawAmount));
          if (d.minWithdrawCurrency === "USD" || d.minWithdrawCurrency === "NGN") {
            setMinWithdrawCurrency(d.minWithdrawCurrency);
          }
          if (d.otherCountries && typeof d.otherCountries === "object") {
            if (d.otherCountries.minDepositAmount !== undefined) {
              setOtherMinDepositAmount(String(d.otherCountries.minDepositAmount));
            }
            if (d.otherCountries.minDepositCurrency === "USD" || d.otherCountries.minDepositCurrency === "NGN") {
              setOtherMinDepositCurrency(d.otherCountries.minDepositCurrency);
            }
            if (d.otherCountries.minWithdrawAmount !== undefined) {
              setOtherMinWithdrawAmount(String(d.otherCountries.minWithdrawAmount));
            }
            if (d.otherCountries.minWithdrawCurrency === "USD" || d.otherCountries.minWithdrawCurrency === "NGN") {
              setOtherMinWithdrawCurrency(d.otherCountries.minWithdrawCurrency);
            }
          }
          if (d.countryOverrides && typeof d.countryOverrides === "object") {
            const mapped: Record<
              string,
              {
                minDepositAmount: string;
                minDepositCurrency: string;
                minWithdrawAmount: string;
                minWithdrawCurrency: string;
              }
            > = {};
            for (const [code, entry] of Object.entries(d.countryOverrides as Record<string, any>)) {
              if (!entry || typeof entry !== "object") continue;
              mapped[code] = {
                minDepositAmount: String(entry.minDepositAmount ?? "1"),
                minDepositCurrency: String(entry.minDepositCurrency || "USD"),
                minWithdrawAmount: String(entry.minWithdrawAmount ?? "1"),
                minWithdrawCurrency: String(entry.minWithdrawCurrency || "USD"),
              };
            }
            setCountryOverrides(mapped);
          }
          if (Array.isArray(d.countries) && d.countries.length > 0) {
            setAvailableCountries(d.countries);
          }
        })
        .catch(() => {});

      fetch("/api/admin/settings/fees", { credentials: "include", headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          setDepositFeeEnabled(Boolean(d.depositFeeEnabled));
          if (d.depositFeePercent !== undefined) setDepositFeePercent(String(d.depositFeePercent));
          setWithdrawCommissionEnabled(d.withdrawCommissionEnabled !== false);
          if (d.withdrawCommissionPercent !== undefined) setWithdrawCommissionPercent(String(d.withdrawCommissionPercent));
        })
        .catch(() => {});
    }
  }, [tab, token]);

  const handleAddCountryOverride = () => {
    const code = selectedOverrideCountry.trim().toUpperCase();
    if (!code || code === "NG" || countryOverrides[code]) return;
    const countryMeta = availableCountries.find((c) => c.countryCode === code);
    const fallbackCurr = otherMinDepositCurrency === "USD" ? "USD" : (countryMeta?.currencyCode || "USD");
    const fallbackWdCurr = otherMinWithdrawCurrency === "USD" ? "USD" : (countryMeta?.currencyCode || "USD");
    setCountryOverrides((prev) => ({
      ...prev,
      [code]: {
        minDepositAmount: otherMinDepositAmount || "1",
        minDepositCurrency: fallbackCurr,
        minWithdrawAmount: otherMinWithdrawAmount || "1",
        minWithdrawCurrency: fallbackWdCurr,
      },
    }));
    setSelectedOverrideCountry("");
  };

  const handleSavePaymentMinimums = async () => {
    const dep = Number(minDepositAmount);
    const wd = Number(minWithdrawAmount);
    const ocDep = Number(otherMinDepositAmount);
    const ocWd = Number(otherMinWithdrawAmount);
    if (!Number.isFinite(dep) || dep <= 0 || !Number.isFinite(wd) || wd <= 0) {
      toast({
        title: "Invalid Nigeria Limit",
        description: "Nigeria minimum deposit and minimum withdrawal must be greater than 0.",
        variant: "destructive",
      });
      return;
    }
    if (!Number.isFinite(ocDep) || ocDep <= 0 || !Number.isFinite(ocWd) || ocWd <= 0) {
      toast({
        title: "Invalid Other Countries Limit",
        description: "Default other countries deposit and withdrawal minimums must be greater than 0.",
        variant: "destructive",
      });
      return;
    }
    const normalizedOverrides: Record<
      string,
      {
        minDepositAmount: number;
        minDepositCurrency: string;
        minWithdrawAmount: number;
        minWithdrawCurrency: string;
      }
    > = {};
    for (const [code, entry] of Object.entries(countryOverrides)) {
      const cDep = Number(entry.minDepositAmount);
      const cWd = Number(entry.minWithdrawAmount);
      if (!Number.isFinite(cDep) || cDep <= 0 || !Number.isFinite(cWd) || cWd <= 0) {
        const meta = availableCountries.find((c) => c.countryCode === code);
        toast({
          title: "Invalid Country Override",
          description: `Minimum deposit and withdrawal for ${meta?.countryName || code} must be greater than 0.`,
          variant: "destructive",
        });
        return;
      }
      normalizedOverrides[code] = {
        minDepositAmount: cDep,
        minDepositCurrency: entry.minDepositCurrency,
        minWithdrawAmount: cWd,
        minWithdrawCurrency: entry.minWithdrawCurrency,
      };
    }

    setSavingMinimums(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/payment-minimums", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          minDepositAmount: dep,
          minDepositCurrency,
          minWithdrawAmount: wd,
          minWithdrawCurrency,
          otherCountries: {
            minDepositAmount: ocDep,
            minDepositCurrency: otherMinDepositCurrency,
            minWithdrawAmount: ocWd,
            minWithdrawCurrency: otherMinWithdrawCurrency,
          },
          countryOverrides: normalizedOverrides,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save payment minimums");
      const overrideCount = Object.keys(normalizedOverrides).length;
      toast({
        title: "Payment Minimums Saved",
        description: `Nigeria: ${minDepositCurrency === "NGN" ? "₦" : "$"}${dep.toLocaleString()} / ${minWithdrawCurrency === "NGN" ? "₦" : "$"}${wd.toLocaleString()} · Other countries: ${otherMinDepositCurrency === "NGN" ? "₦" : "$"}${ocDep.toLocaleString()} / ${otherMinWithdrawCurrency === "NGN" ? "₦" : "$"}${ocWd.toLocaleString()}${overrideCount > 0 ? ` · ${overrideCount} custom country rule${overrideCount > 1 ? "s" : ""}` : ""}`,
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingMinimums(false);
    }
  };

  const handleSaveSeparatePricing = async () => {
    setSavingSeparatePricing(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/pricing-config", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          taskPrice: taskFixedPrice.trim() === "" ? null : Number(taskFixedPrice),
          microjobPrice: microjobFixedPrice.trim() === "" ? null : Number(microjobFixedPrice),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update pricing");
      toast({ title: "Pricing Updated", description: "Task and Microjob base pricing updated. Blank values allow advertisers to set custom pay." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingSeparatePricing(false);
    }
  };

  const handleSaveAppDownloadUrl = async () => {
    setSavingAppDownload(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/app-download", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ downloadUrl: appDownloadUrl.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save download URL");
      toast({
        title: "App Download Link Saved",
        description: data.downloadUrl
          ? "The Hero Page Download PayGigs button now links directly to your APK / App URL."
          : "Cleared direct APK URL. Hero page will show instant mobile install prompt.",
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingAppDownload(false);
    }
  };

  const handleSaveAppetizeSettings = async () => {
    setSavingAppetize(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/appetize", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          apiToken: appetizeTokenInput.trim() || undefined,
          publicKey: appetizePublicKeyInput.trim(),
          embedEnabled: appetizeEmbedEnabled,
          autoSync: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save Appetize settings");
      applyAppetizeResponse(data);
      setAppetizeTokenInput("");
      toast({
        title: data.syncWarning ? "Appetize Saved (Sync Warning)" : "Appetize API Connected",
        description: data.syncWarning
          ? data.syncWarning
          : data.playUrl
            ? `Live Appetize Play URL active (${data.syncedAppsCount ?? 1} app synced).`
            : "Appetize configuration saved.",
        variant: data.syncWarning ? "destructive" : "default",
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingAppetize(false);
    }
  };

  const handleSyncAppetize = async (selectedKey?: string) => {
    setSyncingAppetize(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/appetize/sync", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ publicKey: selectedKey || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to sync Appetize apps");
      applyAppetizeResponse(data);
      toast({
        title: "Appetize Apps Synced",
        description: `Loaded ${data.syncedAppsCount || 0} app(s) from your Appetize account.`,
      });
    } catch (err: any) {
      toast({ title: "Sync Failed", description: err.message, variant: "destructive" });
    } finally {
      setSyncingAppetize(false);
    }
  };

  const handleUploadToAppetize = async () => {
    setUploadingAppetize(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/appetize/upload", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          appUrl: appDownloadUrl.trim() || undefined,
          publicKey: appetizePublicKeyInput.trim() || undefined,
          platform: "android",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to upload build to Appetize");
      applyAppetizeResponse(data);
      toast({
        title: "Build Pushed to Appetize",
        description: `Updated live Appetize app ${data.uploaded?.publicKey || ""}.`,
      });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setUploadingAppetize(false);
    }
  };

  const handleSaveKeepAlive = async () => {
    setSavingKeepAlive(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/keep-alive", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          enabled: keepAliveEnabled,
          intervalMinutes: Number(keepAliveInterval) || 4,
          customUrlsText: keepAliveUrlsText,
          cronjobApiKey: cronjobApiKeyInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save keep-alive settings");
      applyKeepAliveResponse(data);
      setCronjobApiKeyInput("");
      toast({
        title: "24/7 Keep-Alive Saved",
        description: `Heartbeat scheduled every ${data.intervalMinutes || 4} minute(s).`,
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingKeepAlive(false);
    }
  };

  const handlePingKeepAliveNow = async () => {
    setPingingKeepAlive(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/keep-alive/ping-now", {
        method: "POST",
        credentials: "include",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Ping failed");
      applyKeepAliveResponse(data);
      const okCount = (data.cycle?.results || []).filter((r: any) => r.ok).length;
      const totalCount = (data.cycle?.results || []).length;
      toast({
        title: "Keep-Alive Ping Complete",
        description: `${okCount}/${totalCount} public URL(s) awake · DB ping ${data.cycle?.dbLatencyMs ?? 0}ms`,
      });
    } catch (err: any) {
      toast({ title: "Ping Failed", description: err.message, variant: "destructive" });
    } finally {
      setPingingKeepAlive(false);
    }
  };

  const handleSetupCronjobMonitor = async () => {
    setSettingUpCronjob(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      if (cronjobApiKeyInput.trim()) {
        await fetch("/api/admin/keep-alive", {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({ cronjobApiKey: cronjobApiKeyInput.trim() }),
        });
        setCronjobApiKeyInput("");
      }
      const res = await fetch("/api/admin/keep-alive/setup-cronjob", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to activate external monitor");
      applyKeepAliveResponse(data);
      toast({
        title: "24/7 Cloud Monitor Active",
        description: `External 5-minute pinger active for ${data.created?.url || "PayGigs"}.`,
      });
    } catch (err: any) {
      toast({ title: "Monitor Setup Failed", description: err.message, variant: "destructive" });
    } finally {
      setSettingUpCronjob(false);
    }
  };

  const handleSaveIpqsSettings = async () => {
    setSavingIpqs(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/settings/ipqs", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          apiKey: ipqsKeyInput.trim() || undefined,
          enabled: ipqsEnabled,
          blockRegistrationOnFraud: ipqsBlockFraudReg,
          blockVpn: ipqsBlockVpn,
          blockTor: ipqsBlockTor,
          maxFraudScore: Number(ipqsMaxScore) || 85,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save IPQS settings");
      applyIpqsResponse(data);
      setIpqsKeyInput("");
      toast({
        title: "IPQS Anti-Fraud Saved",
        description: data.hasApiKey
          ? "IPQualityScore API protection is active on server."
          : "Saved IPQS settings.",
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingIpqs(false);
    }
  };

  const handleTestIpqs = async () => {
    setTestingIpqs(true);
    setIpqsTestResult(null);
    setIpqsTestError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      if (ipqsKeyInput.trim()) {
        const saveRes = await fetch("/api/admin/settings/ipqs", {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({ apiKey: ipqsKeyInput.trim() }),
        });
        const saveData = await saveRes.json().catch(() => ({}));
        if (!saveRes.ok) throw new Error(saveData.error || "Failed to save IPQS API key");
        applyIpqsResponse(saveData);
        setIpqsKeyInput("");
      }
      const res = await fetch("/api/admin/settings/ipqs/test", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ ip: "8.8.8.8", email: "partner@paygigs.online" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "IPQS test check failed");
      setIpqsTestResult(data);
      toast({
        title: "IPQS Key Verified",
        description: `Fraud score: ${data.ipResult?.fraudScore ?? 0}/100 · Country: ${data.ipResult?.countryCode || "US"}`,
      });
    } catch (err: any) {
      const msg = err?.message || "IPQS test check failed";
      setIpqsTestError(msg);
      toast({ title: "Test Failed", description: msg, variant: "destructive" });
    } finally {
      setTestingIpqs(false);
    }
  };

  const { data: supportChats, refetch: refetchChats } = useQuery({
    queryKey: ["admin-support-chats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/support/chats", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    refetchInterval: 5000,
    enabled: tab === "support",
  });

  const { data: supportMessages, refetch: refetchMessages } = useQuery({
    queryKey: ["admin-support-messages", supportUserId],
    queryFn: async () => {
      if (!supportUserId) return [];
      const res = await fetch(`/api/admin/support/chats/${supportUserId}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!supportUserId,
    refetchInterval: 3000,
  });

  useEffect(() => {
    setTimeout(() => supportMsgsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
  }, [supportMessages]);

  const sendSupportReply = async () => {
    if (!supportInput.trim() || !supportUserId || supportSending) return;
    setSupportSending(true);
    try {
      await fetch(`/api/admin/support/chats/${supportUserId}/reply`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: supportInput.trim() }),
      });
      setSupportInput("");
      refetchMessages();
      refetchChats();
    } finally {
      setSupportSending(false);
    }
  };

  // SMS state
  const [smsUserId, setSmsUserId] = useState<number | null>(null);
  const [smsInput, setSmsInput] = useState("");
  const [smsSending, setSmsSending] = useState(false);
  const smsMsgsEndRef = useRef<HTMLDivElement>(null);

  const [emailTestTo, setEmailTestTo] = useState("partner@paygigs.online");
  const [emailTesting, setEmailTesting] = useState(false);
  const [emailSwitching, setEmailSwitching] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpForm, setSmtpForm] = useState({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    user: "",
    pass: "",
    fromEmail: "noreply@paygigs.online",
    fromName: "PayGigs",
  });

  const { data: emailSettings, refetch: refetchEmailSettings } = useQuery({
    queryKey: ["admin-email-provider-settings"],
    queryFn: async () => {
      const res = await fetch("/api/admin/email-settings", {
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      if (json?.smtpConfig) {
        setSmtpForm((prev) => ({
          ...prev,
          host: json.smtpConfig.host || prev.host || "smtp.gmail.com",
          port: json.smtpConfig.port || 587,
          secure: Boolean(json.smtpConfig.secure),
          user: json.smtpConfig.user || "",
          pass: "",
          fromEmail: json.smtpConfig.fromEmail || "noreply@paygigs.online",
          fromName: json.smtpConfig.fromName || "PayGigs",
        }));
      }
      return json;
    },
    enabled: tab === "email",
  });

  const handleSwitchEmailProvider = async (provider: "brevo" | "resend" | "smtp") => {
    setEmailSwitching(true);
    try {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ activeProvider: provider, fallbackEnabled: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({ title: "Provider Switched", description: `Active email provider set to ${provider.toUpperCase()}` });
        refetchEmailSettings();
      } else {
        toast({ title: "Error", description: data.error || "Failed to switch provider", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setEmailSwitching(false);
    }
  };

  const handleSaveSmtpConfig = async () => {
    setSmtpSaving(true);
    try {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          fallbackEnabled: true,
          smtpConfig: {
            host: smtpForm.host.trim(),
            port: Number(smtpForm.port) || 587,
            secure: Boolean(smtpForm.secure),
            user: smtpForm.user.trim(),
            pass: smtpForm.pass || undefined,
            fromEmail: smtpForm.fromEmail.trim() || smtpForm.user.trim(),
            fromName: smtpForm.fromName.trim() || "PayGigs",
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSmtpForm((p) => ({ ...p, pass: "" }));
        toast({ title: "SMTP Settings Saved", description: "Provider 3 (SMTP) configured for automatic failover." });
        refetchEmailSettings();
      } else {
        toast({ title: "Error", description: data.error || "Failed to save SMTP settings", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setSmtpSaving(false);
    }
  };

  const [broadcastBusy, setBroadcastBusy] = useState<string | null>(null);
  const { data: notifJobsStatus, refetch: refetchNotifJobs } = useQuery({
    queryKey: ["admin-notifications-status-inline"],
    queryFn: async () => {
      const res = await fetch("/api/admin/notifications/status", {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: tab === "email",
  });

  const handleSendNotificationBroadcast = async (kind: "surveys" | "tasks-jobs" | "world-news") => {
    setBroadcastBusy(kind);
    try {
      const res = await fetch(`/api/admin/notifications/send-${kind}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({ title: "Broadcast Dispatched", description: data.message || "Notification emails sent." });
        refetchNotifJobs();
        refetchEmailSettings();
      } else {
        toast({ title: "Broadcast Failed", description: data.error || "Could not send broadcast", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setBroadcastBusy(null);
    }
  };

  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushUrl, setPushUrl] = useState("/tasks");
  const [pushSending, setPushSending] = useState(false);

  const { data: adminPushStatus, refetch: refetchAdminPush } = useQuery({
    queryKey: ["admin-push-status-inline"],
    queryFn: async () => {
      const res = await fetch("/api/admin/push/status", {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: tab === "email",
  });

  const handleSendAdminPushBroadcast = async () => {
    if (!pushTitle.trim() || !pushBody.trim()) {
      toast({ title: "Enter push title and message", variant: "destructive" });
      return;
    }
    setPushSending(true);
    try {
      const res = await fetch("/api/admin/push/send", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          title: pushTitle.trim(),
          body: pushBody.trim(),
          url: pushUrl.trim() || "/tasks",
          alsoInbox: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({ title: "Push Notification Sent!", description: data.message || "Broadcast dispatched." });
        setPushTitle("");
        setPushBody("");
        refetchAdminPush();
      } else {
        toast({ title: "Push Broadcast Failed", description: data.error || "Could not dispatch push notification", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setPushSending(false);
    }
  };

  const handleResetEmailQuotas = async () => {
    setEmailSwitching(true);
    try {
      const res = await fetch("/api/admin/email-settings/reset-quota", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast({ title: "Quotas Reset", description: data.message || "Daily provider counters reset." });
        refetchEmailSettings();
      } else {
        toast({ title: "Error", description: data.error || "Failed to reset quotas", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setEmailSwitching(false);
    }
  };

  const handleSendEmailTest = async (provider?: "brevo" | "resend" | "smtp") => {
    setEmailTesting(true);
    try {
      const res = await fetch("/api/admin/email-settings/test", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ to: emailTestTo.trim(), provider }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast({ title: "Email Sent Successfully!", description: data.message });
        refetchEmailSettings();
      } else {
        toast({ title: "Email Test Result", description: data.error || data.message || "Failed to dispatch test", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setEmailTesting(false);
    }
  };

  const { data: smsConversations = [] } = useQuery({
    queryKey: ["admin-sms-conversations"],
    queryFn: async () => {
      const res = await fetch("/api/admin/sms/conversations", { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    refetchInterval: tab === "sms" ? 6000 : false,
    enabled: tab === "sms",
  });

  const { data: smsMessages = [], refetch: refetchSmsMessages } = useQuery({
    queryKey: ["admin-sms-messages", smsUserId],
    queryFn: async () => {
      if (!smsUserId) return [];
      const res = await fetch(`/api/admin/sms/conversations/${smsUserId}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!smsUserId,
    refetchInterval: 4000,
  });

  useEffect(() => {
    setTimeout(() => smsMsgsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
  }, [smsMessages]);

  const sendSmsReply = async () => {
    if (!smsInput.trim() || !smsUserId || smsSending) return;
    setSmsSending(true);
    try {
      await fetch(`/api/admin/sms/conversations/${smsUserId}/send`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: smsInput.trim() }),
      });
      setSmsInput("");
      refetchSmsMessages();
    } finally {
      setSmsSending(false);
    }
  };

  // Card Required setting
  const [cardRequired, setCardRequired] = useState<boolean>(true);
  const [cardRequiredLoading, setCardRequiredLoading] = useState(false);

  // ── Master ad switches: Main Banner Ads + Popup Ads ──
  // Persisted to localStorage (instant local feedback) AND to the backend.
  const [adsMain, setAdsMain] = useState<boolean>(() => localStorage.getItem("adsEnabledMain") !== "false");
  const [adsPopup, setAdsPopup] = useState<boolean>(() => localStorage.getItem("adsEnabledPopup") !== "false");
  const [adsSaving, setAdsSaving] = useState(false);

  // ── Granular per-placement ad toggles (5) ──
  const [adsSettings, setAdsSettings] = useState({
    heroPageAdsEnabled: true,
    dashboardAdsEnabled: true,
    withdrawPageAdsEnabled: true,
    generalAdsEnabled: true,
    sidebarAdsEnabled: true,
  });
  const [adsPlacementSaving, setAdsPlacementSaving] = useState<string | null>(null);

  const { data: adsMasterData } = useQuery({
    queryKey: ["admin-ads-master"],
    queryFn: async () => {
      const res = await fetch("/api/admin/ads-settings", { credentials: "include" });
      return res.ok ? res.json() : null;
    },
    enabled: tab === "settings" || tab === "ads",
  });
  useEffect(() => {
    if (adsMasterData) {
      const main = (adsMasterData as any).main !== false;
      const popup = (adsMasterData as any).popup !== false;
      setAdsMain(main);
      setAdsPopup(popup);
      localStorage.setItem("adsEnabledMain", String(main));
      localStorage.setItem("adsEnabledPopup", String(popup));
      window.dispatchEvent(new Event("storage"));
    }
  }, [adsMasterData]);

  const toggleAdsMaster = async (which: "main" | "popup", value: boolean) => {
    setAdsSaving(true);
    if (which === "main") {
      setAdsMain(value);
      localStorage.setItem("adsEnabledMain", String(value));
    } else {
      setAdsPopup(value);
      localStorage.setItem("adsEnabledPopup", String(value));
    }
    window.dispatchEvent(new Event("storage"));
    const adminToken = localStorage.getItem("token") || localStorage.getItem("adminToken");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (adminToken) headers["Authorization"] = `Bearer ${adminToken}`;
    try {
      const response = await fetch("/api/admin/ads-settings", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ main: which === "main" ? value : adsMain, popup: which === "popup" ? value : adsPopup }),
      });
      if (!response.ok) throw new Error("Unable to save ads settings");
      resetAdsSettingsCache();
      resetMasterAdsCache();
      queryClient.invalidateQueries({ queryKey: ["admin-ads-master"] });
      toast({ title: `${which === "main" ? "Main banner" : "Popup"} ads ${value ? "enabled" : "disabled"}` });
    } catch (error: any) {
      // Revert on failure
      if (which === "main") setAdsMain(!value); else setAdsPopup(!value);
      localStorage.setItem(which === "main" ? "adsEnabledMain" : "adsEnabledPopup", String(!value));
      toast({ title: "Could not save ads setting", description: error.message, variant: "destructive" });
    } finally {
      setAdsSaving(false);
    }
  };

  // ── Granular per-placement ad settings (5 toggles) ──
  const { data: adsSettingsData } = useQuery({
    queryKey: ["admin-ads-settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings/ads", { credentials: "include" });
      return res.ok ? res.json() : null;
    },
    enabled: tab === "settings" || tab === "ads",
  });
  useEffect(() => {
    if (adsSettingsData) setAdsSettings((current) => ({ ...current, ...adsSettingsData }));
  }, [adsSettingsData]);
  const toggleAdsSetting = async (key: keyof typeof adsSettings, value: boolean) => {
    const next = { ...adsSettings, [key]: value };
    setAdsSettings(next);
    setAdsPlacementSaving(key);
    const adminToken = localStorage.getItem("token") || localStorage.getItem("adminToken");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (adminToken) headers["Authorization"] = `Bearer ${adminToken}`;
    try {
      const response = await fetch("/api/settings/ads", {
        method: "PUT",
        credentials: "include",
        headers,
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error("Unable to save ads settings");
      resetAdsSettingsCache();
      queryClient.invalidateQueries({ queryKey: ["admin-ads-settings"] });
      toast({ title: `${key.replace("AdsEnabled", "")} ads ${value ? "enabled" : "disabled"}` });
    } catch (error: any) {
      setAdsSettings(adsSettings);
      toast({ title: "Could not save ads setting", description: error.message, variant: "destructive" });
    } finally {
      setAdsPlacementSaving(null);
    }
  };

  const [tagInputs, setTagInputs] = useState<Record<string, string>>({
    "Tag 1": "",
    "Tag 2": "",
    "Tag 3": "",
    "Tag 4": "",
    "Tag 5": "",
  });
  const [tagSaving, setTagSaving] = useState<string | null>(null);

  const { data: adTagsData, refetch: refetchAdTags } = useQuery({
    queryKey: ["admin-ad-tags"],
    queryFn: async () => {
      const res = await fetch("/api/admin/ad-tags", { credentials: "include" });
      return res.ok ? res.json() : null;
    },
    enabled: tab === "ads",
  });

  useEffect(() => {
    if (adTagsData) {
      const nextInputs: Record<string, string> = {};
      for (let i = 1; i <= 5; i++) {
        const slot = `Tag ${i}`;
        nextInputs[slot] = adTagsData[slot]?.tag_code || "";
      }
      setTagInputs(nextInputs);
    }
  }, [adTagsData]);

  const handleTagAction = async (slot: string, action: "connect" | "disconnect") => {
    setTagSaving(slot);
    try {
      const res = await fetch("/api/admin/ad-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tag_slot: slot,
          tag_code: tagInputs[slot] || "",
          action,
        }),
      });
      if (!res.ok) throw new Error("Failed to update ad tag");
      await refetchAdTags();
      toast({
        title: action === "connect" ? `${slot} Installed & Connected` : `${slot} Disconnected`,
        description: action === "connect" ? "Injected into website header automatically." : "Tag code preserved.",
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setTagSaving(null);
    }
  };

  const { data: cardRequiredData } = useQuery({
    queryKey: ["admin-card-required"],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/card-required", { credentials: "include" });
      return res.ok ? res.json() : { required: true };
    },
    enabled: tab === "settings",
  });
  useEffect(() => {
    if (cardRequiredData !== undefined) setCardRequired((cardRequiredData as any)?.required ?? true);
  }, [cardRequiredData]);

  const toggleCardRequired = async (v: boolean) => {
    setCardRequiredLoading(true);
    try {
      await fetch("/api/admin/settings/card-required", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ required: v }),
      });
      setCardRequired(v);
      queryClient.invalidateQueries({ queryKey: ["admin-card-required"] });
      toast({ title: v ? "Card step enabled" : "Card step disabled — users can skip adding a card" });
    } finally {
      setCardRequiredLoading(false);
    }
  };

  const [taskPrices, setTaskPrices] = useState<Record<string, string>>({});
  const [taskPriceSaving, setTaskPriceSaving] = useState(false);
  const { data: taskPricesData } = useQuery({
    queryKey: ["admin-task-prices"],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/task-prices", { credentials: "include" });
      return res.ok ? res.json() : { prices: { "__default": 0.70 } };
    },
    enabled: tab === "settings",
  });
  useEffect(() => {
    if (taskPricesData !== undefined) {
      const saved = (taskPricesData as any)?.prices ?? {};
      const fallback = Number(saved.__default ?? 0.70).toFixed(2);
      setTaskPrices(Object.fromEntries(taskTypes.map((type) => [type, Number(saved[type] ?? fallback).toFixed(2)])));
    }
  }, [taskPricesData]);

  const saveTaskPrices = async () => {
    const prices = Object.fromEntries(Object.entries(taskPrices).map(([type, raw]) => [type, Number(raw)]));
    if (Object.values(prices).some((price) => !Number.isFinite(price) || price < 0.01 || price > 100)) {
      toast({ title: "Each price must be between $0.01 and $100", variant: "destructive" });
      return;
    }
    setTaskPriceSaving(true);
    try {
      const response = await fetch("/api/admin/settings/task-prices", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prices }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save task prices");
      setTaskPrices(Object.fromEntries(taskTypes.map((type) => [type, Number(data.prices[type]).toFixed(2)])));
      toast({ title: "Task pricing updated", description: "Each task type now has its own worker rate." });
      queryClient.invalidateQueries({ queryKey: ["admin-task-prices"] });
    } catch (error: any) {
      toast({ title: "Could not save task pricing", description: error.message, variant: "destructive" });
    } finally {
      setTaskPriceSaving(false);
    }
  };

  // Crypto wallets
  const [cryptoWallets, setCryptoWallets] = useState<{ coin: string; symbol: string; address: string; network: string }[]>([]);
  const [newWallet, setNewWallet] = useState({ coin: "", symbol: "", address: "", network: "" });
  const [savingWallets, setSavingWallets] = useState(false);
  const { data: cryptoWalletsData } = useQuery({
    queryKey: ["admin-crypto-wallets"],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/crypto-wallets", { credentials: "include" });
      return res.ok ? res.json() : { wallets: [] };
    },
    enabled: tab === "settings",
  });
  useEffect(() => {
    if (cryptoWalletsData !== undefined) setCryptoWallets((cryptoWalletsData as any)?.wallets ?? []);
  }, [cryptoWalletsData]);

  const addWallet = () => {
    if (!newWallet.coin.trim() || !newWallet.address.trim()) {
      toast({ title: "Coin name and wallet address are required", variant: "destructive" });
      return;
    }
    setCryptoWallets(prev => [...prev, { ...newWallet }]);
    setNewWallet({ coin: "", symbol: "", address: "", network: "" });
  };

  const removeWallet = (idx: number) => setCryptoWallets(prev => prev.filter((_, i) => i !== idx));

  const saveWallets = async () => {
    setSavingWallets(true);
    try {
      const res = await fetch("/api/admin/settings/crypto-wallets", {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallets: cryptoWallets }),
      });
      if (res.ok) {
        toast({ title: `Saved ${cryptoWallets.length} crypto wallet(s)` });
        queryClient.invalidateQueries({ queryKey: ["admin-crypto-wallets"] });
      }
    } finally {
      setSavingWallets(false);
    }
  };

  // Balance summary
  const { data: balanceSummary } = useQuery({
    queryKey: ["admin-balance-summary"],
    queryFn: async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch("/api/admin/users/balance-summary", { credentials: "include", headers });
        return res.ok ? await res.json() : { totalBalance: 0, totalAdBalance: 0, userCount: 0, adminBalance: 0, adminCommissionBalance: 0, totalCommission: 0 };
      } catch {
        return { totalBalance: 0, totalAdBalance: 0, userCount: 0, adminBalance: 0, adminCommissionBalance: 0, totalCommission: 0 };
      }
    },
    enabled: tab === "users",
    refetchInterval: tab === "users" ? 30000 : false,
  });

  const { data: usersRaw, isLoading: usersLoading } = useAdminGetUsers();
  const { data: transactionsRaw, isLoading: txLoading } = useAdminGetTransactions();
  const allUsers = Array.isArray(usersRaw) ? usersRaw : [];
  const transactions = Array.isArray(transactionsRaw) ? transactionsRaw : [];

  const users = countryFilter === "all"
    ? allUsers
    : allUsers.filter((u: any) => (u.country ?? "NG") === countryFilter);

  const countryStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const u of allUsers) {
      const c = (u as any).country ?? "NG";
      counts[c] = (counts[c] ?? 0) + 1;
    }
    return counts;
  }, [allUsers]);

  const countriesWithUsers = useMemo(() =>
    ALL_COUNTRIES.filter(c => countryStats[c.code])
      .sort((a, b) => (countryStats[b.code] ?? 0) - (countryStats[a.code] ?? 0)),
    [countryStats]);

  const countriesWithoutUsers = useMemo(() =>
    ALL_COUNTRIES.filter(c => !countryStats[c.code]),
    [countryStats]);

  const deleteMutation = useAdminDeleteUser({
    mutation: {
      onSuccess: () => { toast({ title: "User deleted" }); queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() }); },
      onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
    },
  });

  const approveMutation = useAdminApproveTransaction({
    mutation: {
      onSuccess: () => {
        toast({ title: "Transaction approved", description: "Administrator commission credited to admin balance." });
        queryClient.invalidateQueries({ queryKey: getAdminGetTransactionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() });
        queryClient.invalidateQueries({ queryKey: ["admin-balance-summary"] });
        queryClient.invalidateQueries({ queryKey: ["admin-wallet"] });
        queryClient.invalidateQueries({ queryKey: ["admin-marketplace"] });
      },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    },
  });

  const declineMutation = useAdminDeclineTransaction({
    mutation: {
      onSuccess: () => {
        toast({ title: "Transaction declined" });
        queryClient.invalidateQueries({ queryKey: getAdminGetTransactionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getAdminGetUsersQueryKey() });
        queryClient.invalidateQueries({ queryKey: ["admin-balance-summary"] });
        queryClient.invalidateQueries({ queryKey: ["admin-wallet"] });
        queryClient.invalidateQueries({ queryKey: ["admin-marketplace"] });
      },
      onError: () => toast({ title: "Failed", variant: "destructive" }),
    },
  });

  const totalUnread = Array.isArray(supportChats)
    ? supportChats.reduce((s: number, c: any) => s + (c.unreadCount ?? 0), 0)
    : 0;

  const pendingKycCount = Array.isArray(kycSubmissions) ? kycSubmissions.filter((k: any) => k.status === "pending").length : 0;
  const pendingTasksCount = Array.isArray(taskSubmissions) ? taskSubmissions.filter((t: any) => t.status === "pending").length : 0;

  const { data: marketplaceAdminData = { summary: {}, tasks: [], submissions: [], payouts: [] }, refetch: refetchMarketplace } = useQuery({
    queryKey: ["admin-marketplace"],
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const [summary, tasks, submissions, payouts] = await Promise.all([
        fetch("/api/admin/marketplace/summary", { credentials: "include", headers }).then(r => r.ok ? r.json() : {}).catch(() => ({})),
        fetch("/api/admin/marketplace/tasks", { credentials: "include", headers }).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch("/api/admin/marketplace/submissions", { credentials: "include", headers }).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch("/api/admin/marketplace/payouts", { credentials: "include", headers }).then(r => r.ok ? r.json() : []).catch(() => []),
      ]);
      return { summary, tasks, submissions, payouts };
    },
    enabled: tab === "marketplace",
    refetchInterval: tab === "marketplace" ? 15000 : false,
  });
  const { data: adminWallet = { balance: 0, commissionBalance: 0, history: [] }, refetch: refetchAdminWallet } = useQuery({
    queryKey: ["admin-wallet"],
    queryFn: async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const response = await fetch("/api/admin/wallet", { credentials: "include", headers });
        if (!response.ok) return { balance: 0, commissionBalance: 0, history: [] };
        return await response.json();
      } catch {
        return { balance: 0, commissionBalance: 0, history: [] };
      }
    },
    refetchInterval: 15000,
  });
  const [adminWalletAmount, setAdminWalletAmount] = useState("");
  const [adminWalletDescription, setAdminWalletDescription] = useState("");
  const adjustAdminWallet = async (type: "deposit" | "withdrawal") => {
    const amount = Number(adminWalletAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ title: "Enter a positive amount", variant: "destructive" });
      return;
    }
    const response = await fetch(`/api/admin/wallet/${type === "deposit" ? "deposit" : "withdraw"}`, {
      method: "POST",
      credentials: "include",
      headers: authHeaders(true),
      body: JSON.stringify({ amount, description: adminWalletDescription || undefined }),
    });
    const data = await response.json();
    if (!response.ok) {
      toast({ title: "Wallet update failed", description: data.error, variant: "destructive" });
      return;
    }
    setAdminWalletAmount("");
    setAdminWalletDescription("");
    toast({ title: type === "deposit" ? "Admin wallet funded" : "Admin wallet withdrawal recorded" });
    refetchAdminWallet();
  };

  const clearVolumeBalance = async () => {
    if (!confirm("Are you sure you want to clear the volume balance to $0.00? This will reset the total marketplace volume counter.")) return;
    try {
      const response = await fetch("/api/admin/marketplace/clear-volume", {
        method: "POST",
        credentials: "include",
        headers: authHeaders(false),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to clear volume balance");
      toast({ title: "Volume Balance Cleared", description: "Marketplace volume counter reset to $0.00." });
      refetchMarketplace();
    } catch (err: any) {
      toast({ title: "Clear Failed", description: err.message, variant: "destructive" });
    }
  };

  const clearCommissionBalance = async () => {
    if (!confirm("Are you sure you want to clear the commission balance to $0.00? This will reset marketplace commission earnings and admin commission wallet.")) return;
    try {
      const response = await fetch("/api/admin/marketplace/clear-commission", {
        method: "POST",
        credentials: "include",
        headers: authHeaders(false),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to clear commission balance");
      toast({ title: "Commission Balance Cleared", description: "Marketplace commission and admin commission balance reset to $0.00." });
      refetchMarketplace();
      refetchAdminWallet();
      queryClient.invalidateQueries({ queryKey: ["admin-balance-summary"] });
    } catch (err: any) {
      toast({ title: "Clear Failed", description: err.message, variant: "destructive" });
    }
  };

  const marketplaceDecision = async (path: string, successMessage: string) => {
    const response = await fetch(path, { method: "POST", credentials: "include", headers: authHeaders(false) });
    const data = await response.json();
    if (!response.ok) {
      toast({ title: "Action failed", description: data.error || "Please try again", variant: "destructive" });
      return;
    }
    toast({ title: successMessage });
    refetchMarketplace();
  };

  const approvePayout = async (id: number | string) => {
    const token = localStorage.getItem('token') || localStorage.getItem('authToken') || localStorage.getItem('access_token');
    if(!token){ alert('You are not logged in - please login again as admin'); return; }
    try{
      const res = await fetch(`/api/admin/approve-payout/${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if(res.ok){ alert('Approved! $'+(data.amount ?? "")+' sent'); location.reload(); }
      else { alert('Action failed: ' + (data.error || data.message)); }
    }catch(e: any){ alert('Network error: '+e.message); }
  };

  const rejectPayout = async (id: number | string) => {
    const token = localStorage.getItem('token') || localStorage.getItem('authToken') || localStorage.getItem('access_token');
    if(!token){ alert('You are not logged in - please login again as admin'); return; }
    try{
      const res = await fetch(`/api/admin/reject-payout/${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if(res.ok){ alert('Rejected! Payout cancelled'); location.reload(); }
      else { alert('Action failed: ' + (data.error || data.message)); }
    }catch(e: any){ alert('Network error: '+e.message); }
  };

  const tabs = [
    { key: "paygigs", label: "PayGigs Controls", icon: Globe },
    { key: "analysis", label: "Profit & Cashflow Analysis", icon: BarChart3 },
    { key: "users", label: "Users", icon: Users },
    { key: "transactions", label: "Transactions", icon: List },
    { key: "tasks", label: "Task Submissions", icon: ClipboardList, badge: pendingTasksCount },
    { key: "marketplace", label: "Marketplace", icon: DollarSign },
    { key: "kyc", label: "KYC Verification", icon: ShieldCheck, badge: pendingKycCount },
    { key: "ads", label: "Ads", icon: Tv },
    { key: "videos", label: "Ad Videos & Studio", icon: Film },
    { key: "settings", label: "Settings", icon: Settings },
    { key: "support", label: "Support", icon: MessageSquare, badge: totalUnread },
    { key: "socials", label: "Social Verifications", icon: Share2 },
    { key: "reports", label: "Reports & Safety", icon: ShieldAlert, badge: pendingReportsCount },
    { key: "sms", label: "SMS", icon: Phone },
    { key: "email", label: "Email Provider", icon: Mail },
  ] as const;

  const { data: financialAnalysis, refetch: refetchFinancialAnalysis, isFetching: analysisFetching } = useQuery({
    queryKey: ["admin-financial-analysis"],
    queryFn: async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch("/api/admin/financial-analysis", { credentials: "include", headers });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },
    refetchInterval: 15000,
  });

  const { data: trafficAnalytics, refetch: refetchTrafficAnalytics, isFetching: trafficFetching } = useQuery({
    queryKey: ["admin-traffic-analytics"],
    queryFn: async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch("/api/admin/analytics/traffic", { credentials: "include", headers });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },
    enabled: tab === "analysis",
    refetchInterval: 30000,
  });

  const { data: adminVideosData, refetch: refetchAdminVideos, isFetching: loadingAdminVideos } = useQuery({
    queryKey: ["admin-promo-videos"],
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/admin/videos", { credentials: "include", headers });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: tab === "videos",
  });

  const handleDownloadPromoVideo = async (video: any) => {
    setDownloadingVideoId(video.id);
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/videos/${encodeURIComponent(video.id)}/download`, {
        credentials: "include",
        headers,
      });
      if (!res.ok) {
        if (video.url) {
          window.open(video.url, "_blank", "noopener,noreferrer");
          return;
        }
        throw new Error("Download failed");
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `PayGigs-${video.filename || `${video.id}.mp4`}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err: any) {
      toast({ title: "Download Failed", description: err.message, variant: "destructive" });
    } finally {
      setDownloadingVideoId(null);
    }
  };

  const handleAddPromoVideo = async () => {
    setSubmittingVideo(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const endpoint = addVideoMode === "generate" ? "/api/admin/videos/generate" : "/api/admin/videos";
      const payload =
        addVideoMode === "generate"
          ? {
              title: newVidTitle.trim() || `${newVidTopic} (${newVidDuration}s)`,
              topic: newVidTopic,
              durationSeconds: Number(newVidDuration),
              headline: newVidHeadline.trim() || newVidTitle.trim() || newVidTopic.toUpperCase(),
              subline: newVidSubline.trim() || "Tasks, Surveys & Instant Payouts",
              cta: newVidCta.trim() || "Join Now - paygigs.online",
            }
          : {
              title: newVidTitle.trim(),
              topic: newVidTopic,
              durationSeconds: Number(newVidDuration),
              videoUrl: newVidUrl.trim(),
            };
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to add video");
      toast({
        title: addVideoMode === "generate" ? "Video Generated!" : "Video Added!",
        description: `"${data.video?.title}" is ready to preview and download.`,
      });
      setNewVidTitle("");
      setNewVidHeadline("");
      setNewVidSubline("");
      setNewVidUrl("");
      setShowAddVideoForm(false);
      refetchAdminVideos();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmittingVideo(false);
    }
  };

  const handleDeleteCustomVideo = async (videoId: string) => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/videos/${encodeURIComponent(videoId)}`, {
        method: "DELETE",
        credentials: "include",
        headers,
      });
      if (!res.ok) throw new Error("Failed to remove custom video");
      toast({ title: "Custom Video Removed" });
      refetchAdminVideos();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const payInStats = financialAnalysis?.payIn ?? {
    approvedUsd: 0,
    pendingUsd: 0,
    declinedUsd: 0,
    approvedCount: 0,
    pendingCount: 0,
    declinedCount: 0,
    manualBankUsd: 0,
    cryptoUsd: 0,
    recent: [],
  };
  const payOutStats = financialAnalysis?.payOut ?? {
    approvedGrossUsd: 0,
    approvedNetUsd: 0,
    pendingGrossUsd: 0,
    pendingNetUsd: 0,
    declinedUsd: 0,
    approvedCount: 0,
    pendingCount: 0,
    declinedCount: 0,
    manualBankNetUsd: 0,
    cryptoNetUsd: 0,
    recent: [],
  };
  const profitStats = financialAnalysis?.profit ?? {
    netCashflowUsd: 0,
    totalCommissionProfitUsd: 0,
    depositFeeProfitUsd: 0,
    withdrawalFeeProfitUsd: 0,
    adminWalletBalanceUsd: 0,
    profitMarginPercent: 0,
  };
  const platformStats = financialAnalysis?.platform ?? {
    totalUsers: allUsers.length,
    userEarningWalletsUsd: 0,
    userAdWalletsUsd: 0,
    totalTasksCount: 0,
    totalTaskVolumeUsd: 0,
    lockedTaskBudgetUsd: 0,
  };
  const dailyTrend: Array<{ date: string; payIn: number; payOut: number; profit: number; netFlow: number }> =
    Array.isArray(financialAnalysis?.dailyTrend) ? financialAnalysis.dailyTrend : [];

  const totalActionBadges = (pendingTasksCount || 0) + (pendingKycCount || 0) + (totalUnread || 0) + (payInStats.pendingCount || 0) + (payOutStats.pendingCount || 0);
  const activeTabObj = tabs.find(t => t.key === tab) ?? tabs[0];
  const ActiveTabIcon = activeTabObj.icon;

  return (
    <div className="min-h-screen bg-background">
      {topUpUserId !== null && <TopUpModal userId={topUpUserId} onClose={() => setTopUpUserId(null)} />}
      {editUser !== null && <EditUserModal user={editUser} onClose={() => setEditUser(null)} />}

      {/* 3-Line Slide-Out Admin Options Drawer */}
      {optionsDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-end transition-opacity"
          onClick={() => setOptionsDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[88vw] h-full bg-[#0d1017] border-l border-border shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-border flex items-center justify-between bg-card/50">
              <div className="flex items-center gap-2.5">
                <img src="/favicon.svg" alt="PayGigs" className="w-6 h-6 rounded-md" />
                <div>
                  <h2 className="font-bold text-sm text-foreground">Admin Options</h2>
                  <p className="text-[11px] text-muted-foreground">Navigation & Controls</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOptionsDrawerOpen(false)}
                className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close options menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              {/* Section 1: Admin Sections */}
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold text-muted-foreground tracking-wider">
                  Dashboard Sections
                </p>
                <div className="space-y-1">
                  {tabs.map(({ key, label, icon: Icon, ...rest }) => {
                    const isActive = tab === key;
                    const badge = (rest as any).badge || 0;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setTab(key);
                          setOptionsDrawerOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                          isActive
                            ? "bg-primary text-primary-foreground font-bold shadow-sm"
                            : "text-foreground hover:text-foreground hover:bg-white/5"
                        }`}
                      >
                        <Icon size={16} className={isActive ? "text-black" : "text-primary"} />
                        <span className="truncate">{label}</span>
                        {badge > 0 && (
                          <span
                            className={`ml-auto px-2 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums ${
                              isActive ? "bg-black/20 text-black" : "bg-red-500/20 text-red-400"
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Active Payment & Payout Gateways */}
              <div className="pt-2 border-t border-border">
                <p className="px-3 mb-2 text-[11px] font-semibold text-muted-foreground tracking-wider">
                  Payment & Payout Gateways
                </p>
                <div className="px-3 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 space-y-1">
                  <p className="font-bold">Paystack + NOWPayments Active</p>
                  <p className="text-[11px] text-muted-foreground">Automated deposits, Paystack bank linking & payouts, and NOWPayments crypto payouts.</p>
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-border bg-card/30 flex items-center justify-between text-xs text-muted-foreground">
              <span>PayGigs Admin</span>
              <Link href="/">
                <span className="text-primary hover:underline cursor-pointer">Return to Site →</span>
              </Link>
            </div>
          </div>
        </div>
      )}

            {/* Task Proof Screenshot Modal */}
      {proofImagePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setProofImagePreview(null)}>
          <div className="relative max-w-2xl w-full bg-card border border-border rounded-2xl p-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
              <h3 className="font-bold text-foreground text-sm">Proof Screenshot / Transfer Receipt</h3>
              <button onClick={() => setProofImagePreview(null)} className="text-muted-foreground hover:text-foreground p-1 rounded-lg">
                <X size={18} />
              </button>
            </div>
            <img src={proofImagePreview} alt="Task proof" className="w-full max-h-[75vh] object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* KYC Image Preview Modal */}
      {kycImagePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setKycImagePreview(null)}>
          <div className="relative max-w-lg w-full" onClick={e => e.stopPropagation()}>
            <img src={kycImagePreview} alt="ID" className="w-full rounded-xl" />
            <button onClick={() => setKycImagePreview(null)} className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 hover:bg-black/80">
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* KYC Decline Note Modal */}
      {kycDeclineId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-card border border-border rounded-2xl p-6 w-80 shadow-2xl">
            <h3 className="font-bold mb-3">Decline KYC — Add Note</h3>
            <textarea
              value={kycDeclineNote}
              onChange={e => setKycDeclineNote(e.target.value)}
              placeholder="Reason for decline (shown to user)..."
              rows={3}
              className="w-full bg-background border border-border rounded-xl p-3 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary mb-4"
            />
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => { setKycDeclineId(null); setKycDeclineNote(""); }}>Cancel</Button>
              <Button className="flex-1 bg-destructive text-destructive-foreground" onClick={declineKyc}>
                Confirm Decline
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Header with 3-Line Slide-Out Options Bar */}
      <div className="border-b border-border bg-card/40 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center gap-3">
          <Link href="/">
            <button className="p-2 rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground cursor-pointer">
              <ArrowLeft size={18} />
            </button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <img src="/favicon.svg" alt="PayGigs" className="w-6 h-6 rounded-md" />
              <h1 className="font-black text-lg sm:text-xl text-foreground">
                Pay<span className="text-primary">Gigs</span>
              </h1>
              <span className="text-xs text-muted-foreground hidden sm:inline">· Admin Panel</span>
            </div>
          </div>

          {/* Active Section Indicator */}
          <div className="hidden md:flex items-center gap-2 ml-4 pl-4 border-l border-border text-sm text-foreground font-medium">
            <ActiveTabIcon size={15} className="text-primary" />
            <span>{activeTabObj.label}</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab(tab === "analysis" ? "users" : "analysis")}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer border ${
                tab === "analysis"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-primary/10 border-primary/30 text-primary hover:bg-primary/20"
              }`}
            >
              <BarChart3 size={15} />
              <span>{tab === "analysis" ? "Viewing Profit Analysis" : "Profit & Cashflow"}</span>
            </button>

            {/* 3-Line Slide-Out Options Bar Button */}
            <button
              type="button"
              onClick={() => setOptionsDrawerOpen(true)}
              className="relative flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-border text-foreground text-xs font-bold transition-colors cursor-pointer"
              aria-label="Open Admin Options Menu"
            >
              <Menu size={18} className="text-primary" />
              <span>Options</span>
              {totalActionBadges > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-red-500 text-white text-[10px] font-mono font-bold tabular-nums">
                  {totalActionBadges}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 py-6">
        <AdminErrorBoundary>

        {/* Live Executive Pay-In, Pay-Out & Profit Summary Strip (STRICTLY ONLY ON Profit & Cashflow Analysis Option) */}
        {tab === "analysis" && (
        <div className="mb-6 bg-card/60 border border-border rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <BarChart3 size={16} className="text-primary" />
                <span>Pay-In, Pay-Out & Profit Overview</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time inflows, payouts, and platform commission profit across Paystack & NOWPayments Crypto
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  refetchFinancialAnalysis();
                  refetchTrafficAnalytics();
                }}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Refresh metrics"
              >
                <RefreshCw size={14} className={analysisFetching || trafficFetching ? "animate-spin text-primary" : ""} />
              </button>
              <button
                type="button"
                onClick={() => setTab("users")}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-foreground font-semibold text-xs hover:bg-white/15 transition-colors cursor-pointer"
              >
                Back to Users
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Total Pay-In */}
            <div
              onClick={() => { setTab("analysis"); setAnalysisFilter("payin"); }}
              className="p-3.5 rounded-xl bg-background/80 border border-border hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Total Pay-In (Deposits)</span>
                <TrendingUp size={14} className="text-emerald-400" />
              </div>
              <p className="text-lg sm:text-xl font-black font-mono tabular-nums text-emerald-400">
                {fmt(payInStats.approvedUsd)}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-1 font-mono tabular-nums">
                <span>{payInStats.approvedCount} approved</span>
                <span>·</span>
                <span className="text-amber-400">{payInStats.pendingCount} pending ({fmt(payInStats.pendingUsd)})</span>
              </div>
            </div>

            {/* Total Pay-Out */}
            <div
              onClick={() => { setTab("analysis"); setAnalysisFilter("payout"); }}
              className="p-3.5 rounded-xl bg-background/80 border border-border hover:border-amber-500/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Total Pay-Out (Paid)</span>
                <TrendingDown size={14} className="text-amber-400" />
              </div>
              <p className="text-lg sm:text-xl font-black font-mono tabular-nums text-amber-400">
                {fmt(payOutStats.approvedNetUsd)}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-1 font-mono tabular-nums">
                <span>{payOutStats.approvedCount} paid</span>
                <span>·</span>
                <span className="text-yellow-400">{payOutStats.pendingCount} pending ({fmt(payOutStats.pendingNetUsd)})</span>
              </div>
            </div>

            {/* Commission Profit */}
            <div
              onClick={() => { setTab("analysis"); setAnalysisFilter("all"); }}
              className="p-3.5 rounded-xl bg-background/80 border border-border hover:border-primary/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Commission Profit</span>
                <DollarSign size={14} className="text-primary" />
              </div>
              <p className="text-lg sm:text-xl font-black font-mono tabular-nums text-primary">
                {fmt(profitStats.totalCommissionProfitUsd)}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-1 font-mono tabular-nums">
                <span>In Fee: {fmt(profitStats.depositFeeProfitUsd)}</span>
                <span>·</span>
                <span>Out Comm: {fmt(profitStats.withdrawalFeeProfitUsd)}</span>
              </div>
            </div>

            {/* Net Cashflow Profit */}
            <div
              onClick={() => { setTab("analysis"); setAnalysisFilter("all"); }}
              className="p-3.5 rounded-xl bg-background/80 border border-border hover:border-sky-500/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Net Cashflow (In − Out)</span>
                <Wallet size={14} className="text-sky-400" />
              </div>
              <p className={`text-lg sm:text-xl font-black font-mono tabular-nums ${profitStats.netCashflowUsd >= 0 ? "text-sky-400" : "text-red-400"}`}>
                {profitStats.netCashflowUsd >= 0 ? "+" : ""}{fmt(profitStats.netCashflowUsd)}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-1 font-mono tabular-nums flex-wrap">
                <span>Admin: {fmt(profitStats.adminWalletBalanceUsd)}</span>
                <span>·</span>
                <span className="text-primary">Comm: {fmt((profitStats as any).adminCommissionBalanceUsd ?? 0)}</span>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* ── PROFIT, PAY-IN & PAY-OUT + VISITOR TRAFFIC ANALYSIS TAB ── */}
        {tab === "analysis" && (
          <div className="space-y-6">
            {/* Visitor & Page View Analytics (with Google Analytics G-SMVYQKQ7ES) */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Globe size={18} className="text-sky-400" />
                    <h3 className="font-bold text-base text-foreground">Visitor & Page View Analytics</h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
                      Google Analytics: {trafficAnalytics?.googleAnalytics?.measurementId || "G-SMVYQKQ7ES"}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30 font-mono">
                      GTM: {trafficAnalytics?.googleAnalytics?.gtmId || "GTM-PWZTCVRK"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Real-time SPA page view tracking synced with Google Analytics and server-side visitor records.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => refetchTrafficAnalytics()}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-border text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} className={trafficFetching ? "animate-spin text-primary" : ""} />
                    Refresh Traffic
                  </button>
                  <a
                    href="https://analytics.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold text-xs flex items-center gap-1.5 hover:opacity-90"
                  >
                    Google Analytics <ExternalLink size={12} />
                  </a>
                </div>
              </div>

              {/* Traffic KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-background/80 border border-border">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span>Total Page Views</span>
                    <Eye size={14} className="text-sky-400" />
                  </div>
                  <p className="text-xl font-black font-mono tabular-nums text-foreground">
                    {Number(trafficAnalytics?.totalPageViews ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-emerald-400 mt-1 font-mono tabular-nums">
                    +{Number(trafficAnalytics?.todayPageViews ?? 0).toLocaleString()} today (UTC)
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-background/80 border border-border">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span>Unique Visitors</span>
                    <Users size={14} className="text-emerald-400" />
                  </div>
                  <p className="text-xl font-black font-mono tabular-nums text-emerald-400">
                    {Number(trafficAnalytics?.totalUniqueVisitors ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono tabular-nums">
                    {Number(trafficAnalytics?.todayUniqueVisitors ?? 0).toLocaleString()} unique today
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-background/80 border border-border">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span>Last 7 Days</span>
                    <TrendingUp size={14} className="text-purple-400" />
                  </div>
                  <p className="text-xl font-black font-mono tabular-nums text-purple-400">
                    {Number(trafficAnalytics?.last7dPageViews ?? 0).toLocaleString()} views
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono tabular-nums">
                    {Number(trafficAnalytics?.last7dUniqueVisitors ?? 0).toLocaleString()} visitors
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-background/80 border border-border">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span>Last 30 Days</span>
                    <BarChart3 size={14} className="text-amber-400" />
                  </div>
                  <p className="text-xl font-black font-mono tabular-nums text-amber-400">
                    {Number(trafficAnalytics?.last30dPageViews ?? 0).toLocaleString()} views
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 font-mono tabular-nums">
                    {Number(trafficAnalytics?.last30dUniqueVisitors ?? 0).toLocaleString()} visitors · {Number(trafficAnalytics?.loggedInVisitors30d ?? 0).toLocaleString()} signed-in
                  </p>
                </div>
              </div>

              {/* 14-Day Daily Visitors & Views + Top Pages / Referrers */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* 14-Day Daily Traffic */}
                <div className="bg-background/60 border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm text-foreground">14-Day Visitors & Views</h4>
                    <span className="text-[10px] text-muted-foreground uppercase">Daily UTC</span>
                  </div>
                  {(() => {
                    const series: Array<{ date: string; pageViews: number; uniqueVisitors: number }> =
                      Array.isArray(trafficAnalytics?.dailySeries) ? trafficAnalytics.dailySeries : [];
                    const maxViews = Math.max(...series.map((d) => d.pageViews), 1);
                    if (series.length === 0) {
                      return <p className="text-xs text-muted-foreground py-6 text-center">Waiting for traffic data...</p>;
                    }
                    return (
                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                        {series.slice().reverse().map((row) => (
                          <div key={row.date} className="flex items-center gap-2 text-xs">
                            <span className="w-20 shrink-0 font-mono text-muted-foreground">{row.date.slice(5)}</span>
                            <div className="flex-1 h-2.5 rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-sky-400"
                                style={{ width: `${Math.max(row.pageViews > 0 ? 6 : 0, Math.round((row.pageViews / maxViews) * 100))}%` }}
                              />
                            </div>
                            <span className="w-24 text-right font-mono tabular-nums text-foreground shrink-0">
                              {row.pageViews}v / {row.uniqueVisitors}u
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Top Viewed Pages */}
                <div className="bg-background/60 border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm text-foreground">Top Pages (30d)</h4>
                    <span className="text-[10px] text-muted-foreground uppercase">Views / Visitors</span>
                  </div>
                  {Array.isArray(trafficAnalytics?.topPages) && trafficAnalytics.topPages.length > 0 ? (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {trafficAnalytics.topPages.map((pg: any) => (
                        <div key={pg.path} className="flex items-center justify-between gap-2 text-xs border-b border-border/40 pb-1.5">
                          <span className="font-mono text-foreground truncate">{pg.path}</span>
                          <span className="font-mono font-bold text-primary shrink-0 tabular-nums">
                            {pg.pageViews} ({pg.uniqueVisitors})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-6 text-center">No page views recorded yet.</p>
                  )}
                </div>

                {/* Top Referrers & Countries */}
                <div className="bg-background/60 border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm text-foreground">Top Referrers (30d)</h4>
                    <span className="text-[10px] text-muted-foreground uppercase">Visits</span>
                  </div>
                  {Array.isArray(trafficAnalytics?.topReferrers) && trafficAnalytics.topReferrers.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {trafficAnalytics.topReferrers.map((ref: any) => (
                        <div key={ref.referrer} className="flex items-center justify-between gap-2 text-xs border-b border-border/40 pb-1.5">
                          <span className="text-foreground truncate">{ref.referrer}</span>
                          <span className="font-mono font-bold text-sky-400 shrink-0 tabular-nums">
                            {ref.visits} ({ref.uniqueVisitors})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">No external referrers yet.</p>
                  )}
                  {Array.isArray(trafficAnalytics?.topCountries) && trafficAnalytics.topCountries.length > 0 && (
                    <div className="pt-2 border-t border-border/60">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1.5">Top Visitor Countries</p>
                      <div className="flex flex-wrap gap-1.5">
                        {trafficAnalytics.topCountries.map((c: any) => (
                          <span key={c.country} className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white/5 border border-border text-foreground">
                            {c.country}: {c.uniqueVisitors}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Detailed Channel & Profit Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Pay-In Breakdown Card */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-base text-foreground">Pay-In Breakdown</h3>
                    <p className="text-xs text-muted-foreground">All user deposits & advertiser funding</p>
                  </div>
                  <TrendingUp size={18} className="text-emerald-400" />
                </div>
                <div className="space-y-2.5 pt-2 border-t border-border text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Approved Pay-In</span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {fmt(payInStats.approvedUsd)} ({payInStats.approvedCount})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Paystack Checkouts</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(payInStats.manualBankUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Crypto (NOWPayments)</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(payInStats.cryptoUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <span className="text-amber-400">Pending Approval</span>
                    <span className="font-mono font-bold text-amber-400 tabular-nums">
                      {fmt(payInStats.pendingUsd)} ({payInStats.pendingCount})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Declined / Cancelled</span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {fmt(payInStats.declinedUsd)} ({payInStats.declinedCount})
                    </span>
                  </div>
                </div>
              </div>

              {/* Pay-Out Breakdown Card */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-base text-foreground">Pay-Out Breakdown</h3>
                    <p className="text-xs text-muted-foreground">All worker withdrawals & net payouts</p>
                  </div>
                  <TrendingDown size={18} className="text-amber-400" />
                </div>
                <div className="space-y-2.5 pt-2 border-t border-border text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Gross Requested (Approved)</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(payOutStats.approvedGrossUsd)} ({payOutStats.approvedCount})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Net Paid to Users</span>
                    <span className="font-mono font-bold text-amber-400 tabular-nums">
                      {fmt(payOutStats.approvedNetUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Paystack Bank Payouts</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(payOutStats.manualBankNetUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Crypto Payouts (NOWPayments)</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(payOutStats.cryptoNetUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <span className="text-yellow-400">Pending Withdrawals (Net)</span>
                    <span className="font-mono font-bold text-yellow-400 tabular-nums">
                      {fmt(payOutStats.pendingNetUsd)} ({payOutStats.pendingCount})
                    </span>
                  </div>
                </div>
              </div>

              {/* Profit & Platform Economics Card */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-base text-foreground">Profit & Reserve Analysis</h3>
                    <p className="text-xs text-muted-foreground">Platform fees, margin & wallet liabilities</p>
                  </div>
                  <DollarSign size={18} className="text-primary" />
                </div>
                <div className="space-y-2.5 pt-2 border-t border-border text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Admin Commission Balance</span>
                    <span className="font-mono font-bold text-primary tabular-nums">
                      {fmt((profitStats as any).adminCommissionBalanceUsd ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Total Commission Profit</span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {fmt(profitStats.totalCommissionProfitUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Withdrawal Commission Profit</span>
                    <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                      +{fmt(profitStats.withdrawalFeeProfitUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Deposit Fee Profit</span>
                    <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                      +{fmt(profitStats.depositFeeProfitUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <span className="text-muted-foreground">User Earning Wallets</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(platformStats.userEarningWalletsUsd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Locked Task Escrow</span>
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {fmt(platformStats.lockedTaskBudgetUsd)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 14-Day Daily Pay-In, Pay-Out & Profit Trend */}
            {dailyTrend.length > 0 && (
              <div className="bg-card border border-border rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <div>
                    <h3 className="font-bold text-base text-foreground">14-Day Pay-In vs. Pay-Out & Profit History</h3>
                    <p className="text-xs text-muted-foreground">Daily approved deposits, net withdrawals paid, and commission profit</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm text-left">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2.5 pr-4 font-medium">Date</th>
                        <th className="py-2.5 px-4 font-medium text-right">Pay-In (Deposits)</th>
                        <th className="py-2.5 px-4 font-medium text-right">Pay-Out (Net Paid)</th>
                        <th className="py-2.5 px-4 font-medium text-right">Commission Profit</th>
                        <th className="py-2.5 pl-4 font-medium text-right">Net Cashflow</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50 font-mono tabular-nums">
                      {dailyTrend.slice().reverse().slice(0, 10).map((row) => (
                        <tr key={row.date} className="hover:bg-white/5">
                          <td className="py-2.5 pr-4 text-foreground">{row.date}</td>
                          <td className="py-2.5 px-4 text-right text-emerald-400">+{fmt(row.payIn)}</td>
                          <td className="py-2.5 px-4 text-right text-amber-400">-{fmt(row.payOut)}</td>
                          <td className="py-2.5 px-4 text-right text-primary font-bold">+{fmt(row.profit)}</td>
                          <td className={`py-2.5 pl-4 text-right font-bold ${row.netFlow >= 0 ? "text-sky-400" : "text-red-400"}`}>
                            {row.netFlow >= 0 ? "+" : ""}{fmt(row.netFlow)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Complete Pay-In & Pay-Out Ledger */}
            <div className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                <div>
                  <h3 className="font-bold text-base text-foreground">All Pay-In & Pay-Out Ledger</h3>
                  <p className="text-xs text-muted-foreground">
                    Inspect every deposit and withdrawal with gross amount, platform fee profit, and net settlement
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-background rounded-xl border border-border">
                  {([
                    { key: "all", label: "All" },
                    { key: "payin", label: `Pay-In (${payInStats.recent.length})` },
                    { key: "payout", label: `Pay-Out (${payOutStats.recent.length})` },
                    { key: "pending", label: `Pending (${payInStats.pendingCount + payOutStats.pendingCount})` },
                  ] as const).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setAnalysisFilter(item.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        analysisFilter === item.key
                          ? "bg-primary text-primary-foreground font-bold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const combinedLedger = [
                  ...payInStats.recent.map((r: any) => ({
                    ...r,
                    direction: "PAY-IN" as const,
                    gross: Number(r.amount || 0),
                    profitFee: Number(r.fee || 0),
                    net: Number(r.netCredited || r.amount || 0),
                    detail: `${r.bankOrCoin || ""} · Ref: ${r.reference || "—"}`,
                  })),
                  ...payOutStats.recent.map((r: any) => ({
                    ...r,
                    direction: "PAY-OUT" as const,
                    gross: Number(r.grossAmount || 0),
                    profitFee: Number(r.fee || 0),
                    net: Number(r.netPayout || 0),
                    detail: `${r.bankOrCoin || ""} · ${r.destination || "—"}`,
                  })),
                ]
                  .filter((item) => {
                    if (analysisFilter === "payin") return item.direction === "PAY-IN";
                    if (analysisFilter === "payout") return item.direction === "PAY-OUT";
                    if (analysisFilter === "pending") return item.status === "pending";
                    return true;
                  })
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

                if (combinedLedger.length === 0) {
                  return (
                    <div className="text-center py-10 text-sm text-muted-foreground">
                      No matching Pay-In or Pay-Out records found.
                    </div>
                  );
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="py-2.5 pr-3 font-medium">Type</th>
                          <th className="py-2.5 px-3 font-medium">User</th>
                          <th className="py-2.5 px-3 font-medium">Channel & Details</th>
                          <th className="py-2.5 px-3 font-medium text-right">Gross</th>
                          <th className="py-2.5 px-3 font-medium text-right">Profit Fee</th>
                          <th className="py-2.5 px-3 font-medium text-right">Net</th>
                          <th className="py-2.5 px-3 font-medium">Status</th>
                          <th className="py-2.5 pl-3 font-medium text-right">Date / Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {combinedLedger.map((entry) => (
                          <tr key={`${entry.direction}-${entry.id}`} className="hover:bg-white/5">
                            <td className="py-3 pr-3 font-mono font-bold whitespace-nowrap">
                              <span className={entry.direction === "PAY-IN" ? "text-emerald-400" : "text-amber-400"}>
                                {entry.direction}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-foreground truncate max-w-[160px]">{entry.userName}</p>
                              <p className="text-[11px] text-muted-foreground truncate max-w-[160px]">{entry.userEmail}</p>
                            </td>
                            <td className="py-3 px-3">
                              <p className="text-foreground font-medium">{entry.source}</p>
                              <p className="text-[11px] text-muted-foreground truncate max-w-[220px]">{entry.detail}</p>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-foreground font-semibold">
                              {fmt(entry.gross)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-primary font-bold">
                              +{fmt(entry.profitFee)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-foreground">
                              {fmt(entry.net)}
                            </td>
                            <td className="py-3 px-3">
                              <StatusBadge status={entry.status} />
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap">
                              {entry.status === "pending" && String(entry.id).startsWith("TX-") ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    className="h-7 px-2.5 bg-green-600 hover:bg-green-700 text-white text-xs"
                                    onClick={() =>
                                      approveTx.mutate(
                                        { id: entry.rawId },
                                        { onSuccess: () => refetchFinancialAnalysis() }
                                      )
                                    }
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    className="h-7 px-2.5 text-xs"
                                    onClick={() =>
                                      declineTx.mutate(
                                        { id: entry.rawId },
                                        { onSuccess: () => refetchFinancialAnalysis() }
                                      )
                                    }
                                  >
                                    Decline
                                  </Button>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground font-mono">
                                  {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString() : "—"}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ── USERS TAB ── */}
        {tab === "users" && (
          <div>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <h2 className="font-bold text-lg">
                {countryFilter === "all"
                  ? "All Users"
                  : (ALL_COUNTRIES.find(c => c.code === countryFilter)?.name ?? countryFilter) + " Users"
                } ({users.length})
              </h2>
              {/* Country switcher */}
              <Select value={countryFilter} onValueChange={setCountryFilter}>
                <SelectTrigger className="w-52 h-9 text-xs">
                  <SelectValue placeholder="Filter by country" />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  <SelectItem value="all">All Countries ({allUsers.length})</SelectItem>
                  {countriesWithUsers.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="text-xs text-primary">Countries with users</SelectLabel>
                      {countriesWithUsers.map(c => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.name} ({countryStats[c.code]})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {countriesWithoutUsers.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="text-xs text-muted-foreground">No users yet</SelectLabel>
                      {countriesWithoutUsers.map(c => (
                        <SelectItem key={c.code} value={c.code}>{c.name}</SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Balance summary */}
                      {/* Verification Alert & Push Action */}
            {allUsers.filter((u: any) => !u.isVerified).length > 0 && (
              <div className="flex items-center justify-between flex-wrap gap-3 bg-primary/10 border border-primary/30 rounded-xl p-4 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                    <Bell size={20} className="animate-pulse" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                      <span>Unverified Accounts Pending</span>
                      <span className="bg-primary text-primary-foreground font-extrabold text-xs px-2 py-0.5 rounded-full">
                        {allUsers.filter((u: any) => !u.isVerified).length} unverified
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Send a fresh 6-digit verification code with direct inbox delivery to all unverified users so they can complete their activation.
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => handlePushVerificationReminder()}
                  disabled={isPushingReminders}
                  className="bg-primary text-primary-foreground font-bold text-xs h-9 px-4 gap-2 hover:bg-primary/90 shadow-md"
                >
                  <Mail size={14} className={isPushingReminders ? "animate-spin" : ""} />
                  {isPushingReminders ? "Sending Notifications..." : "Push Verification Email to All"}
                </Button>
              </div>
            )}

          {balanceSummary && (
            <div className="space-y-3 mb-5">
              <div className="flex flex-wrap gap-3">
                <div className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Total User Balances</p>
                    <p className="text-lg font-black text-primary">${parseFloat((balanceSummary as any).totalBalance ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>
                    <p className="text-[10px] text-muted-foreground">Ad Wallets: ${parseFloat((balanceSummary as any).totalAdBalance ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Admin Balance</p>
                    <p className="text-lg font-black text-emerald-400">${Number((balanceSummary as any).adminBalance ?? adminWallet?.balance ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>
                    <p className="text-[10px] text-muted-foreground">Main admin wallet</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-primary/10 border border-primary/30 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-xs text-primary font-semibold">Admin Commission Balance</p>
                    <p className="text-lg font-black text-primary">${Number((balanceSummary as any).adminCommissionBalance ?? (adminWallet as any)?.commissionBalance ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>
                    <p className="text-[10px] text-muted-foreground">Separate withdraw &amp; fee commission earned</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Registered Users</p>
                    <p className="text-lg font-black">{(balanceSummary as any).userCount ?? 0}</p>
                  </div>
                </div>
              </div>

              {/* Admin-Only Big Reset Controls */}
              <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-red-950/25 border border-red-500/35">
                <div className="flex items-center gap-2 text-xs text-red-300 font-semibold mr-auto">
                  <ShieldAlert size={16} className="text-red-400 shrink-0" />
                  <span>Owner / Admin Quick Reset Controls</span>
                </div>
                <Button
                  type="button"
                  onClick={() => setConfirmModal({ type: "delete-balances" })}
                  className="bg-red-600 hover:bg-red-700 text-white font-black text-xs sm:text-sm px-5 py-2.5 h-auto rounded-xl shadow-lg shadow-red-600/25 cursor-pointer gap-2"
                >
                  <Trash2 size={15} />
                  DELETE ALL BALANCES
                </Button>
                <Button
                  type="button"
                  onClick={() => setConfirmModal({ type: "clear-transactions" })}
                  className="bg-red-700 hover:bg-red-800 text-white font-black text-xs sm:text-sm px-5 py-2.5 h-auto rounded-xl shadow-lg shadow-red-700/25 cursor-pointer gap-2"
                >
                  <Trash2 size={15} />
                  CLEAR ALL TRANSACTIONS
                </Button>
              </div>
            </div>
          )}

          {usersLoading ? (
              <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 rounded-xl bg-card border border-border animate-pulse" />)}</div>
            ) : !users.length ? (
              <p className="text-muted-foreground text-center py-12">No users found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
                      <th className="text-left py-3 px-3">User</th>
                      <th className="text-left py-3 px-3">Password</th>
                      <th className="text-left py-3 px-3">Balance</th>
                      <th className="text-left py-3 px-3">Country</th>
                      <th className="text-left py-3 px-3">Status</th>
                      <th className="text-left py-3 px-3">Referrals</th>
                      <th className="text-left py-3 px-3">Ref. Code</th>
                      <th className="text-left py-3 px-3">Joined</th>
                      <th className="text-left py-3 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u: any) => (
                      <tr key={u.id} className="border-b border-border/50 hover:bg-card/50 transition-colors">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium">{u.email}</p>
                            {u.isAdmin && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/20 text-primary font-bold uppercase">Admin</span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{u.firstName} {u.lastName}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono text-xs bg-background px-2 py-1 rounded border border-border">{u.plainPassword ?? "—"}</span>
                        </td>
                        <td className="py-3 px-3">
                          {(() => {
                            try {
                              const conv = convertUsdToLocal(Number(u.balance) || 0, u.country);
                              return (
                                <span className="font-bold text-primary block">
                                  {conv.symbol}{conv.formatted} {conv.currencyCode}
                                </span>
                              );
                            } catch {
                              return <span className="font-bold text-primary block">{fmt(Number(u.balance) || 0)}</span>;
                            }
                          })()}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-mono font-bold ${u.country === "US" ? "bg-blue-500/15 text-blue-400" : "bg-muted text-muted-foreground"}`}>
                            {u.country ?? "NG"}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${u.isVerified ? "bg-green-500/15 text-green-400" : "bg-yellow-500/15 text-yellow-400"}`}>
                            {u.isVerified ? "Verified" : "Unverified"}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-xs">
                            <span className="font-bold text-foreground">{u.referralCount ?? 0}</span>
                            <span className="text-muted-foreground"> refs</span>
                          </div>
                          {(u.referralEarned ?? 0) > 0 && <p className="text-xs text-green-400 font-medium">{fmt(u.referralEarned)}</p>}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono text-xs bg-background px-2 py-1 rounded border border-border">{u.referralCode ?? "—"}</span>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-xs">{new Date(u.createdAt).toLocaleDateString()}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setEditUser(u)}>
                              <Pencil size={11} /> Edit
                            </Button>
                            {!u.isVerified && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1 border-primary/40 text-primary hover:bg-primary/10"
                                disabled={pushingUserId === u.id || isPushingReminders}
                                onClick={() => handlePushVerificationReminder(u.id)}
                                title="Send new verification email to this user"
                              >
                                <Mail size={11} className={pushingUserId === u.id ? "animate-spin" : ""} />
                                {pushingUserId === u.id ? "Sending..." : "Push OTP"}
                              </Button>
                            )}
                            <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setTopUpUserId(u.id)}>
                              <Plus size={12} /> Top Up
                            </Button>
                            <Button size="sm" variant="outline"
                              className="h-7 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive text-xs gap-1"
                              disabled={deleteMutation.isPending}
                              onClick={() => { if (confirm(`Delete user ${u.email}? This cannot be undone.`)) deleteMutation.mutate({ id: u.id }); }}>
                              <Trash2 size={12} /> Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── TRANSACTIONS TAB ── */}
        {tab === "transactions" && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="font-bold text-lg">All Transactions ({transactions.length})</h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  onClick={() => setConfirmModal({ type: "clear-transactions" })}
                  className="bg-red-600 hover:bg-red-700 text-white font-black text-xs sm:text-sm px-5 py-2.5 h-auto rounded-xl shadow-lg shadow-red-600/25 cursor-pointer gap-2"
                >
                  <Trash2 size={15} />
                  CLEAR ALL TRANSACTIONS
                </Button>
                <Button
                  type="button"
                  onClick={() => setConfirmModal({ type: "delete-balances" })}
                  className="bg-red-700 hover:bg-red-800 text-white font-black text-xs sm:text-sm px-5 py-2.5 h-auto rounded-xl shadow-lg shadow-red-700/25 cursor-pointer gap-2"
                >
                  <Trash2 size={15} />
                  DELETE ALL BALANCES
                </Button>
              </div>
            </div>
            {txLoading ? (
              <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 rounded-xl bg-card border border-border animate-pulse" />)}</div>
            ) : !transactions.length ? (
              <p className="text-muted-foreground text-center py-12">No transactions yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
                      <th className="text-left py-3 px-3">ID</th>
                      <th className="text-left py-3 px-3">Type</th>
                      <th className="text-left py-3 px-3">Amount</th>
                      <th className="text-left py-3 px-3">Status</th>
                      <th className="text-left py-3 px-3">Details</th>
                      <th className="text-left py-3 px-3">Date</th>
                      <th className="text-left py-3 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t: any) => {
                      const rawNotes = String(t.notes ?? "");
                      const feeMatch = rawNotes.match(/\[ADMIN_FEE:([0-9.]+)\]/);
                      const rateMatch = rawNotes.match(/\[COMMISSION_RATE:([0-9.]+)\]/);
                      const feeAmount = feeMatch ? Number(feeMatch[1]) : 0;
                      const feeRatePct = rateMatch ? Math.round(Number(rateMatch[1]) * 10000) / 100 : null;
                      const cleanNotes = rawNotes
                        .replace(/\[PROOF_IMAGE:.*?\]/g, "")
                        .replace(/\[COMMISSION_RATE:[0-9.]+\]/g, "")
                        .replace(/\[ADMIN_FEE:[0-9.]+\]/g, "")
                        .replace(/\s*\[COMMISSION_APPLIED\]/g, "")
                        .trim();

                      return (
                      <tr key={t.id} className="border-b border-border/50 hover:bg-card/50 transition-colors">
                        <td className="py-3 px-3 text-muted-foreground text-xs">#{t.id}</td>
                        <td className="py-3 px-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${t.type === "deposit" ? "bg-green-500/15 text-green-400" : "bg-orange-500/15 text-orange-400"}`}>
                            {t.type.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-primary block">{fmt(Number(t.amount) || 0)}</span>
                          {t.type === "withdrawal" && feeRatePct !== null && (
                            <span className="text-[11px] text-amber-400 block">
                              Commission ({feeRatePct}%): {fmt(feeAmount)} · Payout: {fmt(Math.max(0, (Number(t.amount) || 0) - feeAmount))}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3"><StatusBadge status={t.status} /></td>
                        <td className="py-3 px-3 text-xs text-muted-foreground">
                          {t.type === "deposit" ? (
                            <span>Ref: {t.transactionId ?? "—"}</span>
                          ) : (
                            <span>{t.bankName}<br />{t.accountNumber} · {t.accountName}</span>
                          )}
                          {cleanNotes && (
                            <p className="text-[11px] text-muted-foreground/80 mt-0.5">
                              {cleanNotes}
                            </p>
                          )}
                          {(() => {
                            const proofMatch = t.notes && String(t.notes).match(/\[PROOF_IMAGE:(.*?)\]/);
                            const proofUrl = proofMatch ? proofMatch[1] : null;
                            if (!proofUrl) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => setProofImagePreview(proofUrl)}
                                className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/20 hover:bg-primary/30 text-primary text-[11px] font-bold transition cursor-pointer"
                              >
                                <Eye size={12} /> View Proof Screenshot
                              </button>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-xs">{new Date(t.createdAt).toLocaleDateString()}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            {t.status === "pending" ? (
                              <>
                                <Button size="sm" className="h-7 bg-green-600 hover:bg-green-700 text-white text-xs gap-1"
                                  onClick={() => approveMutation.mutate({ id: t.id })} disabled={approveMutation.isPending}>
                                  <Check size={11} /> Approve
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-destructive border-destructive/30 hover:bg-destructive/10 text-xs gap-1"
                                  onClick={() => declineMutation.mutate({ id: t.id })} disabled={declineMutation.isPending}>
                                  <X size={11} /> Decline
                                </Button>
                              </>
                            ) : (
                              <span className="text-xs text-muted-foreground italic">Processed</span>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmModal({ type: "delete-single-tx", id: t.id, txType: t.type, amount: Number(t.amount) || 0 })}
                              className="h-7 text-xs gap-1 border-red-500/40 text-red-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                              title="Delete this single transaction"
                            >
                              <Trash2 size={11} /> Clear
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── ADS TAB ── */}
        {tab === "ads" && (
          <div className="max-w-2xl space-y-8">
            {/* Monetag MCP Server AI Automation Card */}
            <div className="bg-gradient-to-r from-violet-950/40 via-purple-950/30 to-emerald-950/40 border border-violet-500/30 rounded-2xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/40 flex items-center justify-center text-violet-300 shrink-0">
                    <Zap size={20} className="text-amber-300" />
                  </div>
                  <div>
                    <h3 className="font-black text-base text-foreground flex items-center gap-2 flex-wrap">
                      <span>Monetag MCP Server (AI Zone Creator)</span>
                      <span className="bg-primary/20 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full border border-primary/30">
                        mcp.monetag.com
                      </span>
                    </h3>
                    <p className="text-xs text-foreground">
                      Site: <strong>paygigs.online</strong> (ID: 3506554) · Model Context Protocol Connected
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => triggerMonetagAction("listSites")}
                  disabled={monetagLoading}
                  className="border-border hover:bg-white/5 text-xs font-bold text-foreground h-9 cursor-pointer"
                >
                  📋 List Sites & Zones
                </Button>
                <Button
                  type="button"
                  onClick={() => triggerMonetagAction("createZone", { type: "multitag", url: "/discover" })}
                  disabled={monetagLoading}
                  className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 text-white font-extrabold text-xs h-9 shadow-md shadow-violet-500/20 cursor-pointer"
                >
                  ⚡ Create MultiTag (/discover)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => triggerMonetagAction("createZone", { type: "push", url: "/tasks" })}
                  disabled={monetagLoading}
                  className="border-border hover:bg-white/5 text-xs font-bold text-foreground h-9 cursor-pointer"
                >
                  🔔 Create Push Zone (/tasks)
                </Button>
              </div>

              {/* Result output display */}
              {monetagResult && (
                <div className="bg-background border border-border rounded-xl p-3.5 space-y-2 text-xs font-mono">
                  <div className="flex items-center justify-between text-muted-foreground border-b border-border pb-1">
                    <span className="text-primary font-bold">✓ MCP Operation Completed</span>
                    <button
                      type="button"
                      onClick={() => setMonetagResult(null)}
                      className="text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <pre className="text-foreground text-[11px] overflow-x-auto whitespace-pre-wrap max-h-40">
                    {typeof monetagResult === "string" ? monetagResult : JSON.stringify(monetagResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Tag Slots 1 to 5 */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="font-bold text-lg mb-1">Monetag Tag Manager (Tag 1 to Tag 5)</h2>
                  <p className="text-muted-foreground text-sm">
                    Paste Monetag tags for pop-up ads, in-app push ads, interstitials, and banners. Click <strong>Connect</strong> to save and inject into the website header automatically. Click <strong>Disconnect</strong> to remove from header without deleting the code.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <a
                      href="/monetag-ads/ads.php"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition flex items-center gap-1"
                    >
                      monetag-ads/ads.php ↗
                    </a>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                {(["Tag 1", "Tag 2", "Tag 3", "Tag 4", "Tag 5"] as const).map((slot, index) => {
                  const tagInfo = adTagsData?.[slot];
                  const isConnected = tagInfo?.status === "connected";
                  const slotPurposes = [
                    "Pop-up / Pop-under ad tag",
                    "In-App Push notification ad tag",
                    "Vignette / Interstitial ad tag",
                    "Native Banner / In-Page ad tag",
                    "Custom Ad Script / Pixel code",
                  ];
                  const isSavingThis = tagSaving === slot;

                  return (
                    <div key={slot} className="border border-border/80 rounded-xl p-4 bg-background/50 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm">{slot}</span>
                          <span className="text-xs text-muted-foreground">({slotPurposes[index]})</span>
                        </div>
                        <div>
                          {isConnected ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                              Installed / Connected
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
                              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60" />
                              Disconnected
                            </span>
                          )}
                        </div>
                      </div>

                      <textarea
                        value={tagInputs[slot] || ""}
                        onChange={(e) => setTagInputs({ ...tagInputs, [slot]: e.target.value })}
                        placeholder={`Paste Monetag tag code for ${slot}...`}
                        className="w-full min-h-[75px] text-xs font-mono bg-card border border-border rounded-lg p-3 text-foreground focus:outline-none focus:border-primary resize-y"
                      />

                      <div className="flex items-center justify-end gap-2">
                        {isConnected && (
                          <button
                            type="button"
                            disabled={isSavingThis}
                            onClick={() => handleTagAction(slot, "disconnect")}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/10 transition"
                          >
                            {isSavingThis ? "Updating..." : "Disconnect"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSavingThis}
                          onClick={() => handleTagAction(slot, "connect")}
                          className="text-xs font-semibold px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition shadow-sm"
                        >
                          {isSavingThis ? "Saving..." : isConnected ? "Update & Keep Connected" : "Connect"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Master Switches & Per-Placement Control */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-bold text-lg mb-1">Monetag Ads Placement Control</h2>
                <p className="text-muted-foreground text-sm">Choose where Monetag ads can appear. Ads are always completely blocked inside the admin panel.</p>
              </div>
              <div className="space-y-2">
                <Toggle
                  value={adsMain}
                  onChange={(value) => !adsSaving && toggleAdsMaster("main", value)}
                  label={adsSaving ? "Saving..." : "Main Banner Ads (master switch)"}
                />
                <Toggle
                  value={adsPopup}
                  onChange={(value) => !adsSaving && toggleAdsMaster("popup", value)}
                  label={adsSaving ? "Saving..." : "Popup Ads (master switch)"}
                />
              </div>
              <div className="border-t border-border pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Per-Placement Control</p>
                <div className="space-y-2">
                  {([
                    ["heroPageAdsEnabled", "Hero page ads"],
                    ["dashboardAdsEnabled", "Dashboard ads"],
                    ["withdrawPageAdsEnabled", "Withdraw page ads"],
                    ["generalAdsEnabled", "General page ads"],
                    ["sidebarAdsEnabled", "Sidebar ads"],
                  ] as const).map(([key, label]) => (
                    <Toggle
                      key={key}
                      value={adsSettings[key]}
                      onChange={(value) => adsPlacementSaving === null && toggleAdsSetting(key, value)}
                      label={adsPlacementSaving === key ? "Saving..." : label}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── SETTINGS TAB ── */}
        {tab === "settings" && (
          <div className="max-w-xl space-y-8">

            {/* ── Deposit Fee & Withdraw Commission Settings ── */}
            <div className="bg-card border border-primary/30 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg mb-1">Deposit Fee &amp; Withdraw Commission</h2>
                  <p className="text-muted-foreground text-xs">
                    Changes save to the database and apply immediately to all new deposits and withdrawals.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/15 text-primary border border-primary/30 shrink-0">
                  Live Fees
                </span>
              </div>

              {/* Withdraw Commission Setting */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                <Toggle
                  value={withdrawCommissionEnabled}
                  onChange={setWithdrawCommissionEnabled}
                  label="Withdraw Admin Commission Fee"
                />
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    Withdraw Commission Percentage (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      max="90"
                      value={withdrawCommissionPercent}
                      onChange={(e) => setWithdrawCommissionPercent(e.target.value)}
                      disabled={!withdrawCommissionEnabled}
                      className="text-sm font-bold"
                    />
                    <span className="text-sm font-bold text-muted-foreground">%</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    {withdrawCommissionEnabled
                      ? `Example: User withdraws ₦1,000 → ${Number(withdrawCommissionPercent) || 0}% (₦${((1000 * (Number(withdrawCommissionPercent) || 0)) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}) goes to Admin Commission Balance, user receives ₦${(1000 - (1000 * (Number(withdrawCommissionPercent) || 0)) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}.`
                      : "Commission OFF: No admin fee is deducted. Users receive 100% of their withdrawal amount."}
                  </p>
                </div>
              </div>

              {/* Deposit Fee Setting */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                <Toggle
                  value={depositFeeEnabled}
                  onChange={setDepositFeeEnabled}
                  label="Platform Deposit Fee (Added On Top)"
                />
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    Platform Deposit Fee Percentage (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      max="50"
                      value={depositFeePercent}
                      onChange={(e) => setDepositFeePercent(e.target.value)}
                      disabled={!depositFeeEnabled}
                      className="text-sm font-bold"
                    />
                    <span className="text-sm font-bold text-muted-foreground">%</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    {depositFeeEnabled
                      ? `Platform fee (${Number(depositFeePercent) || 0}%) + Paystack transaction fee are added ON TOP of the deposit amount so users receive 100% of what they enter.`
                      : "Platform Deposit Fee OFF: Users only pay Deposit Amount + actual Paystack fee and receive 100% of their Deposit Amount."}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                onClick={handleSaveFeeSettings}
                disabled={savingFeeSettings}
                className="w-full bg-primary text-primary-foreground font-bold h-10"
              >
                {savingFeeSettings ? "Saving Fee Settings..." : "Save Fee & Commission Settings"}
              </Button>
            </div>

            {/* ── Owner Danger Zone (Reset All Balances & Clear Transactions) ── */}
            <div className="bg-red-950/20 border border-red-500/40 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldAlert size={20} className="text-red-400 shrink-0" />
                <div>
                  <h2 className="font-bold text-base text-red-300">Owner / Admin Reset Controls</h2>
                  <p className="text-xs text-red-200/70">
                    Irreversible system-wide reset actions visible only to Admins.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button
                  type="button"
                  onClick={() => setConfirmModal({ type: "delete-balances" })}
                  className="bg-red-600 hover:bg-red-700 text-white font-black text-sm py-3 h-auto rounded-xl shadow-lg shadow-red-600/30 cursor-pointer gap-2"
                >
                  <Trash2 size={16} />
                  DELETE ALL BALANCES
                </Button>
                <Button
                  type="button"
                  onClick={() => setConfirmModal({ type: "clear-transactions" })}
                  className="bg-red-700 hover:bg-red-800 text-white font-black text-sm py-3 h-auto rounded-xl shadow-lg shadow-red-700/30 cursor-pointer gap-2"
                >
                  <Trash2 size={16} />
                  CLEAR ALL TRANSACTIONS
                </Button>
              </div>
            </div>

            {/* ── Deposit & Withdrawal Minimum Setup ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg mb-1">Deposit &amp; Withdrawal Minimum Setup</h2>
                  <p className="text-muted-foreground text-xs">
                    Set separate deposit and withdrawal minimums for Nigeria only vs. other countries. NOWPayments crypto checkout &amp; payouts automatically use live coin minimums.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                  Editable Limits
                </span>
              </div>

              {/* 1. Nigeria (NG Only) */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">Nigeria (NG Only)</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Applies strictly to users registered in Nigeria.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMinDepositAmount("500");
                      setMinDepositCurrency("NGN");
                      setMinWithdrawAmount("500");
                      setMinWithdrawCurrency("NGN");
                    }}
                    className="text-[11px] h-7 px-2.5 text-muted-foreground shrink-0"
                  >
                    Reset to ₦500
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground block">
                      Minimum Deposit (Nigeria)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={minDepositAmount}
                        onChange={(e) => setMinDepositAmount(e.target.value)}
                        placeholder="1000"
                        className="text-sm font-semibold"
                      />
                      <select
                        value={minDepositCurrency}
                        onChange={(e) => setMinDepositCurrency(e.target.value === "USD" ? "USD" : "NGN")}
                        className="h-10 rounded-lg border border-border bg-background px-2.5 text-xs font-bold outline-none"
                      >
                        <option value="NGN">₦ NGN</option>
                        <option value="USD">$ USD</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground block">
                      Minimum Withdrawal (Nigeria)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={minWithdrawAmount}
                        onChange={(e) => setMinWithdrawAmount(e.target.value)}
                        placeholder="1000"
                        className="text-sm font-semibold"
                      />
                      <select
                        value={minWithdrawCurrency}
                        onChange={(e) => setMinWithdrawCurrency(e.target.value === "USD" ? "USD" : "NGN")}
                        className="h-10 rounded-lg border border-border bg-background px-2.5 text-xs font-bold outline-none"
                      >
                        <option value="NGN">₦ NGN</option>
                        <option value="USD">$ USD</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Other Countries (Default) */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">Other Countries (Default)</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Applies to all countries outside Nigeria (unless overridden below), converted to each user&apos;s currency.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOtherMinDepositAmount("1");
                      setOtherMinDepositCurrency("USD");
                      setOtherMinWithdrawAmount("1");
                      setOtherMinWithdrawCurrency("USD");
                    }}
                    className="text-[11px] h-7 px-2.5 text-muted-foreground shrink-0"
                  >
                    Reset to $1
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground block">
                      Minimum Deposit (Other Countries)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={otherMinDepositAmount}
                        onChange={(e) => setOtherMinDepositAmount(e.target.value)}
                        placeholder="1"
                        className="text-sm font-semibold"
                      />
                      <select
                        value={otherMinDepositCurrency}
                        onChange={(e) => setOtherMinDepositCurrency(e.target.value === "NGN" ? "NGN" : "USD")}
                        className="h-10 rounded-lg border border-border bg-background px-2.5 text-xs font-bold outline-none"
                      >
                        <option value="USD">$ USD</option>
                        <option value="NGN">₦ NGN</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground block">
                      Minimum Withdrawal (Other Countries)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={otherMinWithdrawAmount}
                        onChange={(e) => setOtherMinWithdrawAmount(e.target.value)}
                        placeholder="1"
                        className="text-sm font-semibold"
                      />
                      <select
                        value={otherMinWithdrawCurrency}
                        onChange={(e) => setOtherMinWithdrawCurrency(e.target.value === "NGN" ? "NGN" : "USD")}
                        className="h-10 rounded-lg border border-border bg-background px-2.5 text-xs font-bold outline-none"
                      >
                        <option value="USD">$ USD</option>
                        <option value="NGN">₦ NGN</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Specific Country Overrides (Optional) */}
              <div className="rounded-xl border border-border bg-background/40 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Specific Country Rules (Optional)</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Set custom deposit and withdrawal minimums for individual non-Nigeria countries (e.g., Ghana, Kenya, South Africa, UK, US).
                  </p>
                </div>

                <div className="flex gap-2">
                  <select
                    value={selectedOverrideCountry}
                    onChange={(e) => setSelectedOverrideCountry(e.target.value)}
                    className="flex-1 h-9 rounded-lg border border-border bg-background px-3 text-xs font-medium outline-none"
                  >
                    <option value="">Select a country to customize...</option>
                    {availableCountries
                      .filter((c) => !countryOverrides[c.countryCode])
                      .map((c) => (
                        <option key={c.countryCode} value={c.countryCode}>
                          {c.countryName} ({c.countryCode} · {c.currencyCode})
                        </option>
                      ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddCountryOverride}
                    disabled={!selectedOverrideCountry}
                    className="h-9 px-3 text-xs font-semibold shrink-0"
                  >
                    <Plus size={14} className="mr-1" />
                    Add Country
                  </Button>
                </div>

                {Object.keys(countryOverrides).length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {Object.entries(countryOverrides).map(([code, rule]) => {
                      const meta = availableCountries.find((c) => c.countryCode === code);
                      const localCode = meta?.currencyCode || "USD";
                      const localSym = meta?.currencySymbol || "$";
                      const currencyChoices =
                        localCode === "USD"
                          ? [{ code: "USD", label: "$ USD" }]
                          : [
                              { code: localCode, label: `${localSym} ${localCode}` },
                              { code: "USD", label: "$ USD" },
                            ];

                      return (
                        <div
                          key={code}
                          className="rounded-lg border border-border bg-card p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground">
                              {meta?.countryName || code} ({code})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCountryOverrides((prev) => {
                                  const next = { ...prev };
                                  delete next[code];
                                  return next;
                                });
                              }}
                              className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"
                            >
                              <Trash2 size={13} />
                              Remove
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-muted-foreground block">
                                Min Deposit
                              </label>
                              <div className="flex gap-1.5">
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={rule.minDepositAmount}
                                  onChange={(e) =>
                                    setCountryOverrides((prev) => ({
                                      ...prev,
                                      [code]: { ...prev[code], minDepositAmount: e.target.value },
                                    }))
                                  }
                                  className="h-8 text-xs font-semibold"
                                />
                                <select
                                  value={rule.minDepositCurrency}
                                  onChange={(e) =>
                                    setCountryOverrides((prev) => ({
                                      ...prev,
                                      [code]: { ...prev[code], minDepositCurrency: e.target.value },
                                    }))
                                  }
                                  className="h-8 rounded-md border border-border bg-background px-2 text-[11px] font-bold outline-none"
                                >
                                  {currencyChoices.map((opt) => (
                                    <option key={opt.code} value={opt.code}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-muted-foreground block">
                                Min Withdrawal
                              </label>
                              <div className="flex gap-1.5">
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={rule.minWithdrawAmount}
                                  onChange={(e) =>
                                    setCountryOverrides((prev) => ({
                                      ...prev,
                                      [code]: { ...prev[code], minWithdrawAmount: e.target.value },
                                    }))
                                  }
                                  className="h-8 text-xs font-semibold"
                                />
                                <select
                                  value={rule.minWithdrawCurrency}
                                  onChange={(e) =>
                                    setCountryOverrides((prev) => ({
                                      ...prev,
                                      [code]: { ...prev[code], minWithdrawCurrency: e.target.value },
                                    }))
                                  }
                                  className="h-8 rounded-md border border-border bg-background px-2 text-[11px] font-bold outline-none"
                                >
                                  {currencyChoices.map((opt) => (
                                    <option key={opt.code} value={opt.code}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  onClick={handleSavePaymentMinimums}
                  disabled={savingMinimums}
                  className="w-full bg-primary text-primary-foreground font-bold text-xs"
                >
                  {savingMinimums ? "Saving..." : "Save Minimum Limits"}
                </Button>
              </div>
            </div>

            {/* ── Separate Pricing for Tasks vs Microjobs (Blank Default) ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-lg mb-1">Task vs Microjob Pricing (Blank Default)</h2>
                  <p className="text-muted-foreground text-xs">
                    Admin sets base price for Task and Microjob separately. Leave blank to let advertisers set their own custom pay per worker.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/15 text-primary border border-primary/30">
                  Custom / Fixed
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>Task Price ($)</span>
                    <span className="text-[10px] text-muted-foreground">Blank = Custom</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono text-sm">$</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Blank (Custom Pay)"
                      value={taskFixedPrice}
                      onChange={(e) => setTaskFixedPrice(e.target.value)}
                      className="pl-7 text-sm font-semibold"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">Default for regular /post-task</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>Microjob Price ($)</span>
                    <span className="text-[10px] text-muted-foreground">Blank = Custom</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono text-sm">$</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Blank (Custom Pay)"
                      value={microjobFixedPrice}
                      onChange={(e) => setMicrojobFixedPrice(e.target.value)}
                      className="pl-7 text-sm font-semibold"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">Default for /post-microjob</p>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTaskFixedPrice("");
                    setMicrojobFixedPrice("");
                  }}
                  className="text-xs text-muted-foreground"
                >
                  Clear to Blank
                </Button>
                <Button
                  onClick={handleSaveSeparatePricing}
                  disabled={savingSeparatePricing}
                  className="flex-1 bg-primary text-primary-foreground font-bold text-xs"
                >
                  {savingSeparatePricing ? "Saving..." : "Save Pricing Config"}
                </Button>
              </div>
            </div>

            {/* ── PayGigs Mobile App Download URL (WebToNative ID: 6b190cac5619f3153d1bb235) ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg mb-1">PayGigs Mobile App Download (Hero Page)</h2>
                  <p className="text-muted-foreground text-xs">
                    Paste your WebToNative APK / Google Play / Direct download link for App ID <span className="font-mono text-primary">6b190cac5619f3153d1bb235</span>. Visitors clicking &ldquo;Download PayGigs&rdquo; on the Hero Page will download it directly.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/15 text-primary border border-primary/30 shrink-0">
                  Hero CTA
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="url"
                  placeholder="https://... (e.g. direct PayGigs APK or Store URL)"
                  value={appDownloadUrl}
                  onChange={(e) => setAppDownloadUrl(e.target.value)}
                  className="flex-1 text-xs"
                />
                <Button
                  type="button"
                  onClick={handleSaveAppDownloadUrl}
                  disabled={savingAppDownload}
                  className="bg-primary text-primary-foreground font-bold text-xs shrink-0"
                >
                  {savingAppDownload ? "Saving..." : "Save App Link"}
                </Button>
              </div>
            </div>

            {/* ── Appetize.io REST API Integration (Live Android App Preview) ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
                    <Smartphone size={18} className="text-primary" />
                    Appetize.io Live Preview API
                  </h2>
                  <p className="text-muted-foreground text-xs">
                    Connect your Appetize API Token (<span className="font-mono text-foreground">tok_...</span>) to auto-sync your PayGigs Android build (<span className="font-mono text-foreground">b_...</span>) and add a live browser Android preview on the Hero Page.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
                    appetizePlayUrl
                      ? "bg-green-500/15 text-green-400 border-green-500/30"
                      : appetizeHasToken
                        ? "bg-yellow-500/15 text-yellow-400 border-yellow-500/30"
                        : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  {appetizePlayUrl
                    ? "Live Preview Ready"
                    : appetizeHasToken
                      ? "Token Saved"
                      : "Not Configured"}
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Key size={13} /> Appetize API Token
                    {appetizeHasToken && (
                      <span className="ml-auto font-mono text-[10px] text-green-400">
                        {appetizeTokenSource === "env" ? "From .env" : appetizeMaskedToken || "Saved"}
                      </span>
                    )}
                  </label>
                  <Input
                    type="password"
                    autoComplete="off"
                    placeholder={appetizeHasToken ? "Leave blank to keep saved token" : "tok_qn..."}
                    value={appetizeTokenInput}
                    onChange={(e) => setAppetizeTokenInput(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Appetize Public Key or Play URL
                  </label>
                  <Input
                    type="text"
                    placeholder="Auto-filled on sync (or paste https://appetize.io/app/b_...)"
                    value={appetizePublicKeyInput}
                    onChange={(e) => setAppetizePublicKeyInput(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
              </div>

              <Toggle
                value={appetizeEmbedEnabled}
                onChange={setAppetizeEmbedEnabled}
                label="Enable inline Appetize iframe embed (requires paid Appetize plan; Play URL new-tab preview always works free)"
              />

              {appetizeMeta && appetizePlayUrl && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-foreground truncate">{appetizeMeta.appName}</p>
                    <p className="text-muted-foreground font-mono text-[11px] truncate">
                      {appetizeMeta.bundle || "Android App"} · {appetizeMeta.platform?.toUpperCase()}
                      {appetizeMeta.versionName ? ` · v${appetizeMeta.versionName}` : ""}
                    </p>
                  </div>
                  <a
                    href={appetizePlayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold text-xs shrink-0 hover:opacity-90"
                  >
                    Open Appetize Play <ExternalLink size={12} />
                  </a>
                </div>
              )}

              {appetizeApps.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    Select Active Appetize Build ({appetizeApps.length})
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {appetizeApps.map((app) => (
                      <button
                        key={app.publicKey}
                        type="button"
                        onClick={() => handleSyncAppetize(app.publicKey)}
                        className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                          app.publicKey === appetizePublicKeyInput
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:border-primary/50"
                        }`}
                      >
                        <p className="font-bold truncate">{app.appDisplayName || app.name}</p>
                        <p className="font-mono text-[10px] truncate">{app.publicKey} · {app.bundle || app.platform}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={handleSaveAppetizeSettings}
                  disabled={savingAppetize}
                  className="bg-primary text-primary-foreground font-bold text-xs"
                >
                  {savingAppetize ? "Saving & Syncing..." : "Save & Sync Appetize API"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSyncAppetize()}
                  disabled={syncingAppetize || !appetizeHasToken}
                  className="text-xs font-semibold gap-1.5"
                >
                  <RefreshCw size={13} className={syncingAppetize ? "animate-spin" : ""} />
                  {syncingAppetize ? "Syncing..." : "Refresh Apps"}
                </Button>
                {appDownloadUrl.trim() && appetizeHasToken && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleUploadToAppetize}
                    disabled={uploadingAppetize}
                    className="text-xs font-semibold gap-1.5"
                  >
                    <Upload size={13} />
                    {uploadingAppetize ? "Uploading APK..." : "Push APK Link to Appetize"}
                  </Button>
                )}
              </div>
            </div>

            {/* ── 24/7 Keep-Alive & Always-On Monitor ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
                    <Zap size={18} className="text-green-400" />
                    24/7 Always-On Keep-Alive Engine
                  </h2>
                  <p className="text-muted-foreground text-xs">
                    Automatically runs a PostgreSQL warmup &amp; public HTTPS heartbeat every {keepAliveInterval || 4} minutes so PayGigs never goes idle or drops connections.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-green-500/15 text-green-400 border border-green-500/30 shrink-0">
                  {keepAliveStatus?.running ? "Active 24/7" : "Standby"}
                  {keepAliveStatus?.uptimeSeconds !== undefined
                    ? ` · ${Math.floor(keepAliveStatus.uptimeSeconds / 3600)}h ${Math.floor((keepAliveStatus.uptimeSeconds % 3600) / 60)}m up`
                    : ""}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl border border-border bg-background/50 p-3">
                  <p className="text-muted-foreground text-[11px]">DB Heartbeat</p>
                  <p className="font-bold text-foreground mt-0.5">
                    {keepAliveStatus?.lastDbOk === false ? "Warning" : "Warm"}
                    {keepAliveStatus?.lastDbLatencyMs !== null && keepAliveStatus?.lastDbLatencyMs !== undefined
                      ? ` · ${keepAliveStatus.lastDbLatencyMs}ms`
                      : ""}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-background/50 p-3">
                  <p className="text-muted-foreground text-[11px]">Total Cycles</p>
                  <p className="font-bold text-foreground mt-0.5">{keepAliveStatus?.totalPings ?? 0}</p>
                </div>
                <div className="rounded-xl border border-border bg-background/50 p-3">
                  <p className="text-muted-foreground text-[11px]">Interval</p>
                  <p className="font-bold text-foreground mt-0.5">Every {keepAliveStatus?.intervalMinutes ?? 4} min</p>
                </div>
                <div className="rounded-xl border border-border bg-background/50 p-3">
                  <p className="text-muted-foreground text-[11px]">External Cloud Cron</p>
                  <p className="font-bold text-foreground mt-0.5">
                    {keepAliveStatus?.cronjob?.enabled ? "Active (5m)" : "Optional"}
                  </p>
                </div>
              </div>

              <Toggle
                value={keepAliveEnabled}
                onChange={setKeepAliveEnabled}
                label="Keep PayGigs active 24 hours (auto-ping public health URL & warm PostgreSQL pool)"
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Heartbeat Interval (Minutes)
                  </label>
                  <Select value={keepAliveInterval} onValueChange={setKeepAliveInterval}>
                    <SelectTrigger className="text-xs">
                      <SelectValue placeholder="4 minutes" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2">Every 2 minutes</SelectItem>
                      <SelectItem value="4">Every 4 minutes (Recommended)</SelectItem>
                      <SelectItem value="5">Every 5 minutes</SelectItem>
                      <SelectItem value="10">Every 10 minutes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    External 24/7 Cloud Monitor Key (cron-job.org)
                    {keepAliveStatus?.cronjob?.hasApiKey && (
                      <span className="ml-auto font-mono text-[10px] text-green-400">
                        {keepAliveStatus.cronjob.maskedKey || "Saved"}
                      </span>
                    )}
                  </label>
                  <Input
                    type="password"
                    autoComplete="off"
                    placeholder={
                      keepAliveStatus?.cronjob?.hasApiKey
                        ? "Leave blank to keep saved API key"
                        : "Optional: paste free cron-job.org API key"
                    }
                    value={cronjobApiKeyInput}
                    onChange={(e) => setCronjobApiKeyInput(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Extra Public Keep-Alive URLs (optional, one per line — e.g. Render URL)
                </label>
                <textarea
                  rows={2}
                  placeholder="https://your-app.onrender.com/api/healthz"
                  value={keepAliveUrlsText}
                  onChange={(e) => setKeepAliveUrlsText(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs font-mono"
                />
                {Array.isArray(keepAliveStatus?.lastResults) && keepAliveStatus.lastResults.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {keepAliveStatus.lastResults.map((r: any) => (
                      <span
                        key={r.url}
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-md border ${
                          r.ok
                            ? "bg-green-500/10 text-green-400 border-green-500/30"
                            : "bg-yellow-500/10 text-yellow-400 border-yellow-500/30"
                        }`}
                      >
                        {r.url.replace(/^https?:\/\//, "")} · {r.ok ? `${r.statusCode} (${r.latencyMs}ms)` : r.error || "Check"}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={handleSaveKeepAlive}
                  disabled={savingKeepAlive}
                  className="bg-primary text-primary-foreground font-bold text-xs"
                >
                  {savingKeepAlive ? "Saving..." : "Save 24/7 Keep-Alive"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePingKeepAliveNow}
                  disabled={pingingKeepAlive}
                  className="text-xs font-semibold gap-1.5"
                >
                  <RefreshCw size={13} className={pingingKeepAlive ? "animate-spin" : ""} />
                  {pingingKeepAlive ? "Pinging..." : "Ping Now"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSetupCronjobMonitor}
                  disabled={settingUpCronjob || (!cronjobApiKeyInput.trim() && !keepAliveStatus?.cronjob?.hasApiKey)}
                  className="text-xs font-semibold gap-1.5"
                >
                  <Globe size={13} />
                  {settingUpCronjob ? "Activating..." : "Activate External 5-Min Cloud Pinger"}
                </Button>
              </div>
            </div>

            {/* ── IPQualityScore (IPQS) Anti-Fraud & VPN/Proxy Protection ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
                    <ShieldCheck size={18} className="text-primary" />
                    IPQualityScore (IPQS) Anti-Fraud API
                  </h2>
                  <p className="text-muted-foreground text-xs">
                    Save your IPQS API key directly here (no environment variable setup needed) to detect proxy/VPN/Tor abuse and disposable emails on registration.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
                    ipqsStatus?.hasApiKey
                      ? "bg-green-500/15 text-green-400 border-green-500/30"
                      : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  {ipqsStatus?.hasApiKey ? "IPQS Connected" : "Not Configured"}
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Key size={13} /> IPQS API Key
                    {ipqsStatus?.hasApiKey && (
                      <span className="ml-auto font-mono text-[10px] text-green-400">
                        {ipqsStatus.source === "env" ? "From .env" : ipqsStatus.maskedKey || "Saved"}
                      </span>
                    )}
                  </label>
                  <Input
                    type="password"
                    autoComplete="off"
                    placeholder={ipqsStatus?.hasApiKey ? "Leave blank to keep saved IPQS key" : "Paste IPQS API key..."}
                    value={ipqsKeyInput}
                    onChange={(e) => setIpqsKeyInput(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Max Allowed Fraud Score (40–100)
                  </label>
                  <Input
                    type="number"
                    min={40}
                    max={100}
                    value={ipqsMaxScore}
                    onChange={(e) => setIpqsMaxScore(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <Toggle value={ipqsEnabled} onChange={setIpqsEnabled} label="Enable IPQS fraud screening" />
                <Toggle value={ipqsBlockFraudReg} onChange={setIpqsBlockFraudReg} label="Block high-risk signups" />
                <Toggle value={ipqsBlockTor} onChange={setIpqsBlockTor} label="Block Tor exit nodes" />
                <Toggle value={ipqsBlockVpn} onChange={setIpqsBlockVpn} label="Block VPN / proxy signups" />
              </div>

              {ipqsStatus?.stats && (
                <p className="text-[11px] text-muted-foreground">
                  Checks run: <strong className="text-foreground">{ipqsStatus.stats.totalChecks}</strong> · Blocked:{" "}
                  <strong className="text-foreground">{ipqsStatus.stats.blockedCount}</strong>
                </p>
              )}

              {ipqsTestResult && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs font-mono">
                  IP {ipqsTestResult.ip}: score {ipqsTestResult.ipResult?.fraudScore ?? 0}/100 · VPN:{" "}
                  {String(Boolean(ipqsTestResult.ipResult?.vpn))} · Proxy:{" "}
                  {String(Boolean(ipqsTestResult.ipResult?.proxy))} · Country:{" "}
                  {ipqsTestResult.ipResult?.countryCode || "N/A"}
                </div>
              )}

              {ipqsTestError && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  {ipqsTestError}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={handleSaveIpqsSettings}
                  disabled={savingIpqs}
                  className="bg-primary text-primary-foreground font-bold text-xs"
                >
                  {savingIpqs ? "Saving..." : "Save IPQS API Key"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestIpqs}
                  disabled={testingIpqs || (!ipqsKeyInput.trim() && !ipqsStatus?.hasApiKey)}
                  className="text-xs font-semibold gap-1.5"
                >
                  <ShieldCheck size={13} />
                  {testingIpqs ? "Testing..." : "Test Live IPQS Check"}
                </Button>
              </div>
            </div>

            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-bold text-lg mb-1">Marketplace Task Pricing & Tags</h2>
                <p className="text-muted-foreground text-sm">Set the worker payout for each task type ($0.01 – $10.00). Advertisers are charged this exact rate.</p>
              </div>

              {/* Quick Bulk Setting */}
              <div className="rounded-xl border border-border bg-background/50 p-3 space-y-2">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Quick bulk set all rates:</span>
                <div className="flex flex-wrap gap-1.5">
                  {["0.05", "0.10", "0.20", "0.30", "0.50", "0.70", "1.00"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        const updated: Record<string, string> = {};
                        taskTypes.forEach((t) => { updated[t] = preset; });
                        setTaskPrices(updated);
                        toast({ title: `All rates set to ${preset}`, description: "Click 'Save all task rates' below to confirm." });
                      }}
                      className="px-2.5 py-1 text-xs font-bold rounded-lg border border-border bg-card hover:border-primary hover:text-primary transition-colors cursor-pointer"
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {taskTypes.map((type) => (
                  <label key={type} className="flex items-center gap-3 text-sm p-2 rounded-xl hover:bg-white/[0.02] border border-transparent hover:border-border transition-colors">
                    <span className="min-w-0 flex-1 font-medium">{type}</span>
                    <span className="text-muted-foreground font-mono">$</span>
                    <select
                      value={taskPrices[type] ?? "0.70"}
                      onChange={(event) => setTaskPrices((current) => ({ ...current, [type]: event.target.value }))}
                      className="w-32 rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm font-semibold focus:outline-none focus:border-primary"
                    >
                      {TASK_PRICING_OPTIONS.map((price) => (
                        <option key={price} value={price}>
                          ${price}
                        </option>
                      ))}
                      {taskPrices[type] && !TASK_PRICING_OPTIONS.includes(taskPrices[type] as any) && (
                        <option value={taskPrices[type]}>${taskPrices[type]}</option>
                      )}
                    </select>
                  </label>
                ))}
              </div>

              <Button onClick={saveTaskPrices} disabled={taskPriceSaving} className="w-full bg-primary text-primary-foreground font-black py-3">
                {taskPriceSaving ? "Saving..." : "Save all task rates"}
              </Button>
            </div>

            {/* ── Ads Control ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-bold text-lg mb-1">Ads Control</h2>
                <p className="text-muted-foreground text-sm">Choose where Monetag ads can appear. Ads are always disabled inside the admin panel.</p>
              </div>
              <div className="space-y-2">
                <Toggle
                  value={adsMain}
                  onChange={(value) => !adsSaving && toggleAdsMaster("main", value)}
                  label={adsSaving ? "Saving..." : "Main Banner Ads (master switch)"}
                />
                <Toggle
                  value={adsPopup}
                  onChange={(value) => !adsSaving && toggleAdsMaster("popup", value)}
                  label={adsSaving ? "Saving..." : "Popup Ads (master switch)"}
                />
              </div>
              <div className="border-t border-border pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Per-Placement Control</p>
                <div className="space-y-2">
                  {([
                    ["heroPageAdsEnabled", "Hero page ads"],
                    ["dashboardAdsEnabled", "Dashboard ads"],
                    ["withdrawPageAdsEnabled", "Withdraw page ads"],
                    ["generalAdsEnabled", "General page ads"],
                    ["sidebarAdsEnabled", "Sidebar ads"],
                  ] as const).map(([key, label]) => (
                    <Toggle
                      key={key}
                      value={adsSettings[key]}
                      onChange={(value) => adsPlacementSaving === null && toggleAdsSetting(key, value)}
                      label={adsPlacementSaving === key ? "Saving..." : label}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* ── Card Step Toggle ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-bold text-lg mb-1">Card Step</h2>
                <p className="text-muted-foreground text-sm">Control whether new users are required to add a payment card during signup. When OFF, users see a "Skip" option.</p>
              </div>
              <Toggle
                value={cardRequired}
                onChange={v => !cardRequiredLoading && toggleCardRequired(v)}
                label={cardRequired ? "Card required during signup" : "Card step is optional (users can skip)"}
              />
            </div>

            {/* ── Crypto Wallets ── */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-bold text-lg mb-1">Crypto Wallet Addresses</h2>
                <p className="text-muted-foreground text-sm">Add wallet addresses for each coin. Users will see these on the Deposit page under the Crypto tab.</p>
              </div>

              {/* Existing wallets list */}
              {cryptoWallets.length > 0 && (
                <div className="space-y-2">
                  {cryptoWallets.map((w, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 bg-background border border-border rounded-xl">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold">{w.coin}{w.symbol ? ` (${w.symbol})` : ""}{w.network ? ` — ${w.network}` : ""}</p>
                        <p className="text-xs text-muted-foreground font-mono truncate">{w.address}</p>
                      </div>
                      <button
                        onClick={() => removeWallet(i)}
                        className="text-xs px-2 py-1 rounded-lg bg-destructive/15 text-destructive hover:bg-destructive/25 font-medium shrink-0"
                      >Remove</button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new wallet form */}
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Add Wallet</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium mb-1 block">Coin Name <span className="text-destructive">*</span></label>
                    <Input value={newWallet.coin} onChange={e => setNewWallet(p => ({ ...p, coin: e.target.value }))} placeholder="e.g. Bitcoin" />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">Symbol</label>
                    <Input value={newWallet.symbol} onChange={e => setNewWallet(p => ({ ...p, symbol: e.target.value }))} placeholder="e.g. BTC" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block">Network</label>
                  <Input value={newWallet.network} onChange={e => setNewWallet(p => ({ ...p, network: e.target.value }))} placeholder="e.g. ERC-20, TRC-20, BEP-20" />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block">Wallet Address <span className="text-destructive">*</span></label>
                  <Input value={newWallet.address} onChange={e => setNewWallet(p => ({ ...p, address: e.target.value }))} placeholder="0x..." className="font-mono text-xs" />
                </div>
                <Button type="button" variant="outline" onClick={addWallet} className="w-full gap-2">
                  <Plus size={14} /> Add to List
                </Button>
              </div>

              {/* Save button */}
              <Button
                onClick={saveWallets}
                disabled={savingWallets}
                className="w-full bg-primary text-primary-foreground hover:opacity-90 font-bold py-5"
              >
                {savingWallets ? "Saving..." : `Save ${cryptoWallets.length} Wallet${cryptoWallets.length !== 1 ? "s" : ""}`}
              </Button>
            </div>

          </div>
        )}
        {/* ── KYC TAB ── */}
        {tab === "kyc" && (
          <div>
            <div className="flex items-start justify-between flex-wrap gap-2 mb-1">
              <h2 className="font-bold text-lg">KYC Verifications ({(kycSubmissions as any[]).length})</h2>
              <button onClick={() => refetchKyc()} className="text-xs text-primary flex items-center gap-1 hover:underline" disabled={kycFetching}>
                {kycFetching ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-4">Review and approve identity documents. Approving credits $20 to the user.</p>

            {/* Filter tabs */}
            <div className="flex gap-1.5 mb-5 flex-wrap">
              {(["all", "pending", "approved", "declined"] as const).map(f => {
                const count = f === "all"
                  ? (kycSubmissions as any[]).length
                  : (kycSubmissions as any[]).filter((s: any) => s.status === f).length;
                return (
                  <button
                    key={f}
                    onClick={() => setKycFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                      kycFilter === f
                        ? f === "pending" ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                        : f === "approved" ? "bg-green-500/20 text-green-400 border border-green-500/40"
                        : f === "declined" ? "bg-red-500/20 text-red-400 border border-red-500/40"
                        : "bg-primary/20 text-primary border border-primary/40"
                        : "bg-card border border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f} ({count})
                  </button>
                );
              })}
            </div>

            {kycLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <div key={i} className="bg-card border border-border rounded-xl p-5 animate-pulse">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-3 flex-1">
                        <div className="flex gap-2">
                          <div className="h-5 w-16 rounded-full bg-border" />
                          <div className="h-5 w-12 rounded-full bg-border" />
                        </div>
                        <div className="h-5 w-48 rounded bg-border" />
                        <div className="h-4 w-36 rounded bg-border" />
                        <div className="h-4 w-56 rounded bg-border" />
                      </div>
                      <div className="space-y-2 shrink-0">
                        <div className="h-8 w-28 rounded-lg bg-border" />
                        <div className="flex gap-2">
                          <div className="h-8 w-24 rounded-lg bg-border" />
                          <div className="h-8 w-20 rounded-lg bg-border" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (() => {
              const filtered = kycFilter === "all"
                ? (kycSubmissions as any[])
                : (kycSubmissions as any[]).filter((s: any) => s.status === kycFilter);
              return !filtered.length ? (
              <div className="text-center py-16 bg-card border border-border rounded-2xl">
                <ShieldCheck size={36} className="text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">{kycFilter === "all" ? "No KYC submissions yet." : `No ${kycFilter} submissions.`}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filtered.map((sub: any) => (
                  <div key={sub.id} className={`bg-card border rounded-xl p-5 ${sub.status === "pending" ? "border-amber-500/30" : sub.status === "approved" ? "border-green-500/30" : "border-red-500/30"}`}>
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold">{sub.user?.firstName ?? ""} {sub.user?.lastName ?? ""}</p>
                          <StatusBadge status={sub.status} />
                          <span className="text-xs text-muted-foreground">#{sub.id}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">{sub.user?.email}</p>
                        <p className="text-xs font-medium text-primary capitalize">
                          ID Type: {sub.idType.replace("_", " ").toUpperCase()}
                        </p>
                        {sub.notes && (
                          <p className="text-xs text-red-400 mt-1">Decline note: {sub.notes}</p>
                        )}
                        <p className="text-xs text-muted-foreground">{new Date(sub.createdAt).toLocaleString()}</p>
                      </div>

                      <div className="flex flex-col gap-2 items-end shrink-0">
                        <Button size="sm" variant="outline" className="h-8 text-xs gap-1"
                          onClick={() => setKycImagePreview(sub.idImageUrl)}>
                          <Eye size={11} /> View ID Photo
                        </Button>
                        {sub.status === "pending" && (
                          <div className="flex gap-2">
                            <Button size="sm" className="h-8 bg-green-600 hover:bg-green-700 text-white text-xs gap-1"
                              onClick={() => approveKyc(sub.id)}>
                              <Check size={11} /> Approve (+$20)
                            </Button>
                            <Button size="sm" variant="outline" className="h-8 text-destructive border-destructive/30 hover:bg-destructive/10 text-xs gap-1"
                              onClick={() => { setKycDeclineId(sub.id); setKycDeclineNote(""); }}>
                              <X size={11} /> Decline
                            </Button>
                          </div>
                        )}
                        {sub.status !== "pending" && (
                          <span className="text-xs text-muted-foreground italic">Processed</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
            })()}
          </div>
        )}

        {/* ── TASKS TAB ── */}
        {tab === "tasks" && (
          <div>
            {/* Push Notification Button to Remind Users of Undone Tasks */}
            <div className="flex items-center justify-between flex-wrap gap-3 bg-gradient-to-r from-violet-950/40 via-purple-950/30 to-emerald-950/40 border border-violet-500/30 p-4 rounded-2xl mb-6 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-violet-400 shrink-0">
                  <BellRing size={20} className="text-amber-400" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-foreground">Push Notification: Remind Users of Undone Tasks</h3>
                  <p className="text-xs text-foreground">
                    Send instant push alerts & inbox reminders to all users for available tasks that have not been done.
                  </p>
                </div>
              </div>
              <Button
                disabled={isPushingTaskReminders}
                onClick={handlePushTaskReminders}
                className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-extrabold text-xs h-10 px-4 rounded-xl shadow-lg shadow-violet-500/25 flex items-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
              >
                {isPushingTaskReminders ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Pushing Task Reminders...</span>
                  </>
                ) : (
                  <>
                    <BellRing size={15} />
                    <span>Send Push Reminder (Undone Tasks)</span>
                  </>
                )}
              </Button>
            </div>

            <h2 className="font-bold text-lg mb-1">Task Submissions ({(taskSubmissions as any[]).length})</h2>
            <p className="text-sm text-muted-foreground mb-6">Review task proof submissions. Approving credits $0.70 to the user.</p>

            {!(taskSubmissions as any[]).length ? (
              <div className="text-center py-16 bg-card border border-border rounded-2xl">
                <ClipboardList size={36} className="text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No task submissions yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {(taskSubmissions as any[]).map((sub: any) => (
                  <div key={sub.id} className={`bg-card border rounded-xl p-5 ${sub.status === "pending" ? "border-amber-500/30" : sub.status === "approved" ? "border-green-500/30" : "border-red-500/30"}`}>
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-sm">{sub.websiteName}</p>
                          <StatusBadge status={sub.status} />
                          <span className="text-xs text-primary font-bold">+${sub.earnedAmount.toFixed(2)}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          User: {sub.user?.firstName ?? ""} {sub.user?.lastName ?? ""} ({sub.user?.email ?? `#${sub.userId}`})
                        </p>
                        <div className="bg-background border border-border rounded-lg p-3 mt-2">
                          <p className="text-xs font-bold text-muted-foreground mb-1 flex items-center gap-1">
                            <ClipboardList size={10} /> Proof submitted:
                          </p>
                          <p className="text-xs text-foreground break-words">{sub.proofText}</p>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{new Date(sub.createdAt).toLocaleString()}</p>
                      </div>

                      <div className="shrink-0 flex flex-col gap-2 items-end">
                        {sub.status === "pending" && (
                          <div className="flex gap-2">
                            <Button size="sm" className="h-8 bg-green-600 hover:bg-green-700 text-white text-xs gap-1"
                              onClick={() => approveTask(sub.id)}>
                              <Check size={11} /> Approve
                            </Button>
                            <Button size="sm" variant="outline" className="h-8 text-destructive border-destructive/30 hover:bg-destructive/10 text-xs gap-1"
                              onClick={() => declineTask(sub.id)}>
                              <X size={11} /> Decline
                            </Button>
                          </div>
                        )}
                        {sub.status !== "pending" && (
                          <span className="text-xs text-muted-foreground italic">Processed</span>
                        )}
                        <a href={sub.websiteUrl} target="_blank" rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline">
                          Visit site ↗
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── MARKETPLACE TAB ── */}
        {tab === "marketplace" && (
          <div className="space-y-6">
            <div>
              <h2 className="font-bold text-lg">Marketplace controls</h2>
              <p className="text-sm text-muted-foreground">Approve advertiser tasks, worker proof, and crypto payouts.</p>
            </div>
            <section className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-primary">Admin wallet</p>
                      <p className="mt-1 text-3xl font-black">{fmt(Number(adminWallet.balance ?? 0))}</p>
                    </div>
                    <div className="pt-1 border-t border-primary/20">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-400">Admin Commission Balance</p>
                      <p className="mt-0.5 text-xl font-black text-amber-300">{fmt(Number((adminWallet as any).commissionBalance ?? 0))}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">Tracks deposit fees and active withdraw commission separately.</p>
                  </div>
                  <DollarSign className="text-primary" />
                </div>
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  <Input type="number" min="0.01" value={adminWalletAmount} onChange={(event) => setAdminWalletAmount(event.target.value)} placeholder="Amount" />
                  <Input value={adminWalletDescription} onChange={(event) => setAdminWalletDescription(event.target.value)} placeholder="Description (optional)" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => adjustAdminWallet("deposit")}><ArrowLeft size={13} /> Deposit</Button>
                  <Button size="sm" variant="outline" onClick={() => adjustAdminWallet("withdrawal")}><ArrowRight size={13} /> Withdraw</Button>
                  <Link href="/post-task"><Button size="sm" variant="outline"><Plus size={13} /> Post task as admin</Button></Link>
                </div>
              </div>
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-destructive">Destructive maintenance</p>
                <h3 className="mt-2 font-bold">Balance and History Controls</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Reset all balances to ₦0, clear all transactions, or clear marketplace counters.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button type="button" size="sm" className="bg-red-600 hover:bg-red-700 text-white font-black" onClick={() => setConfirmModal({ type: "delete-balances" })}>
                    <Trash2 size={13} className="mr-1" /> DELETE ALL BALANCES
                  </Button>
                  <Button type="button" size="sm" className="bg-red-700 hover:bg-red-800 text-white font-black" onClick={() => setConfirmModal({ type: "clear-transactions" })}>
                    <Trash2 size={13} className="mr-1" /> CLEAR ALL TRANSACTIONS
                  </Button>
                  <Button variant="outline" size="sm" className="border-amber-500/40 text-amber-400 hover:bg-amber-500/10" onClick={clearVolumeBalance}>
                    <Trash2 size={13} className="mr-1" /> Clear Volume Balance
                  </Button>
                  <Button variant="outline" size="sm" className="border-amber-500/40 text-amber-400 hover:bg-amber-500/10" onClick={clearCommissionBalance}>
                    <Trash2 size={13} className="mr-1" /> Clear Commission Balance
                  </Button>
                </div>
              </div>
            </section>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Users</p>
                <p className="mt-1 text-xl font-black text-primary">{(marketplaceAdminData.summary as any).users ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Pending tasks</p>
                <p className="mt-1 text-xl font-black text-primary">{(marketplaceAdminData.summary as any).pending_tasks ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">Pending proof</p>
                <p className="mt-1 text-xl font-black text-primary">{(marketplaceAdminData.summary as any).pending_submissions ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Volume</p>
                  <p className="mt-1 text-xl font-black text-primary">${Number((marketplaceAdminData.summary as any).total_volume ?? 0).toFixed(2)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={clearVolumeBalance} className="mt-2 h-7 px-2 text-[11px] text-amber-400 hover:bg-amber-400/10 justify-start">
                  <Trash2 size={11} className="mr-1" /> Clear volume
                </Button>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Commission</p>
                  <p className="mt-1 text-xl font-black text-primary">${Number((marketplaceAdminData.summary as any).total_commission ?? 0).toFixed(2)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={clearCommissionBalance} className="mt-2 h-7 px-2 text-[11px] text-amber-400 hover:bg-amber-400/10 justify-start">
                  <Trash2 size={11} className="mr-1" /> Clear commission
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-3 bg-gradient-to-r from-violet-950/40 via-purple-950/30 to-emerald-950/40 border border-violet-500/30 p-4 rounded-2xl shadow-lg">
              <div>
                <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                  <BellRing size={16} className="text-amber-400" />
                  <span>Push Notification Reminder</span>
                </h3>
                <p className="text-xs text-foreground">
                  Notify all users about open advertiser tasks that have not been completed yet.
                </p>
              </div>
              <Button
                disabled={isPushingTaskReminders}
                onClick={handlePushTaskReminders}
                className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-extrabold text-xs h-9 px-4 rounded-xl shadow-lg shadow-violet-500/25 flex items-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
              >
                {isPushingTaskReminders ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Pushing Reminders...</span>
                  </>
                ) : (
                  <>
                    <BellRing size={14} />
                    <span>Send Task Reminder to Users</span>
                  </>
                )}
              </Button>
            </div>

            <section className="rounded-2xl border border-border bg-card p-5">
              <h3 className="font-bold">Advertiser tasks</h3>
              <div className="mt-4 space-y-3">
                {(marketplaceAdminData.tasks as any[]).length === 0 && <p className="text-sm text-muted-foreground">No marketplace tasks yet.</p>}
                {(marketplaceAdminData.tasks as any[]).map((task: any) => (
                  <div key={task.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4">
                    <div className="min-w-0 flex-1"><p className="font-bold">{task.title}</p><p className="text-xs text-muted-foreground">{task.creatorEmail} · {task.taskType} · ${Number(task.payPerTask).toFixed(2)} each</p></div>
                    <StatusBadge status={task.status} />
                    {task.status === "pending" && <div className="flex gap-2"><Button size="sm" className="bg-green-600 text-white" onClick={() => marketplaceDecision(`/api/admin/marketplace/tasks/${task.id}/approve`, "Task approved")}><Check size={13} /> Approve</Button><Button size="sm" variant="outline" onClick={() => marketplaceDecision(`/api/admin/marketplace/tasks/${task.id}/reject`, "Task rejected")}><X size={13} /> Reject</Button></div>}
                  </div>
                ))}
              </div>
            </section>
            <section className="rounded-2xl border border-border bg-card p-5">
              <h3 className="font-bold">Worker proof submissions</h3>
              <div className="mt-4 space-y-3">
                {(marketplaceAdminData.submissions as any[]).length === 0 && <p className="text-sm text-muted-foreground">No marketplace submissions yet.</p>}
                {(marketplaceAdminData.submissions as any[]).map((submission: any) => (
                  <div key={submission.id} className="rounded-xl border border-border bg-background p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold">{submission.title}</p><p className="text-xs text-muted-foreground">{submission.workerEmail} · ${Number(submission.amount).toFixed(2)}</p></div><StatusBadge status={submission.status} /></div>
                    <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{submission.proofText}</p>
                    {submission.proofUrl && <a href={submission.proofUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-primary hover:underline">Open proof link ↗</a>}
                    {submission.status === "pending" && <div className="mt-3 flex gap-2"><Button size="sm" className="bg-green-600 text-white" onClick={() => marketplaceDecision(`/api/admin/marketplace/submissions/${submission.id}/approve`, "Submission approved")}><Check size={13} /> Approve</Button><Button size="sm" variant="outline" onClick={() => marketplaceDecision(`/api/admin/marketplace/submissions/${submission.id}/reject`, "Submission rejected")}><X size={13} /> Reject</Button></div>}
                  </div>
                ))}
              </div>
            </section>
            <section className="rounded-2xl border border-border bg-card p-5">
              <h3 className="font-bold">Crypto payouts</h3>
              <div className="mt-4 space-y-3">
                {(marketplaceAdminData.payouts as any[]).length === 0 && <p className="text-sm text-muted-foreground">No payout requests yet.</p>}
                {(marketplaceAdminData.payouts as any[]).map((payout: any) => (
                  <div key={payout.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4">
                    <div><p className="font-bold">${Number(payout.amount).toFixed(2)} · {payout.pay_currency}</p><p className="max-w-md break-all text-xs text-muted-foreground">{payout.email} · {payout.payout_address}</p></div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={payout.status} />
                      {payout.status === "pending" && (
                        <>
                          <Button size="sm" className="bg-green-600 text-white" onClick={() => approvePayout(payout.id)}><Send size={13} /> Approve</Button>
                          <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => rejectPayout(payout.id)}><X size={13} /> Reject</Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ── SUPPORT TAB ── */}
        {tab === "support" && (
          <div className="flex flex-col lg:flex-row gap-4" style={{ minHeight: 520 }}>
            {/* Conversation list */}
            <div className="lg:w-72 shrink-0 bg-card border border-border rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-border">
                <p className="font-bold text-sm">Conversations</p>
                <p className="text-xs text-muted-foreground">Auto-refreshes every 5s</p>
              </div>
              <div className="overflow-y-auto flex-1">
                {!Array.isArray(supportChats) || supportChats.length === 0 ? (
                  <div className="p-6 text-center">
                    <MessageSquare size={28} className="text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">No messages yet.</p>
                  </div>
                ) : (
                  supportChats.map((chat: any) => (
                    <button
                      key={chat.userId}
                      onClick={() => setSupportUserId(chat.userId)}
                      className={`w-full text-left px-4 py-3 border-b border-border/50 hover:bg-accent transition-colors ${supportUserId === chat.userId ? "bg-primary/10 border-l-2 border-l-primary" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm truncate">{chat.firstName ?? ""} {chat.lastName ?? ""}</p>
                          <p className="text-xs text-muted-foreground truncate">{chat.email}</p>
                          <p className="text-xs text-muted-foreground truncate mt-0.5 italic">
                            {chat.lastSender === "admin" ? "You: " : ""}{chat.lastMessage}
                          </p>
                        </div>
                        {chat.unreadCount > 0 && (
                          <span className="shrink-0 w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold mt-0.5">
                            {chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Message panel */}
            {supportUserId ? (
              <div className="flex-1 bg-card border border-border rounded-2xl flex flex-col overflow-hidden" style={{ minHeight: 400 }}>
                <div className="px-4 py-3 border-b border-border shrink-0">
                  {(() => {
                    const c = Array.isArray(supportChats) ? supportChats.find((ch: any) => ch.userId === supportUserId) : null;
                    return c ? (
                      <div>
                        <p className="font-bold text-sm">{c.firstName ?? ""} {c.lastName ?? ""}</p>
                        <p className="text-xs text-muted-foreground">{c.email}</p>
                      </div>
                    ) : null;
                  })()}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {(Array.isArray(supportMessages) ? supportMessages : []).map((m: any) => (
                    <div key={m.id} className={`flex ${m.sender === "admin" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[78%] px-3 py-2 rounded-2xl text-sm ${
                        m.sender === "admin"
                          ? "bg-primary text-primary-foreground rounded-br-sm"
                          : "bg-muted text-foreground rounded-bl-sm border border-border"
                      }`}>
                        <p className="text-xs font-bold mb-0.5 opacity-60">{m.sender === "admin" ? "You (Admin)" : "User"}</p>
                        {m.imageUrl && (
                          <div className="mb-2">
                            <a href={m.imageUrl} target="_blank" rel="noreferrer" className="block">
                              <img
                                src={m.imageUrl}
                                alt="User attachment"
                                className="max-h-48 rounded-lg object-cover border border-border hover:opacity-90 transition-opacity"
                              />
                            </a>
                            <span className="text-[10px] opacity-60 mt-0.5 block">Click to view full photo</span>
                          </div>
                        )}
                        <p className="break-words">{m.message}</p>
                        <p className="text-xs opacity-40 mt-1 text-right">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={supportMsgsEndRef} />
                </div>

                <div className="border-t border-border p-3 flex gap-2 shrink-0">
                  <Input
                    value={supportInput}
                    onChange={e => setSupportInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendSupportReply(); } }}
                    placeholder="Type a reply to this user..."
                    className="flex-1 text-sm"
                  />
                  <Button
                    size="sm"
                    onClick={sendSupportReply}
                    disabled={!supportInput.trim() || supportSending}
                    className="bg-primary text-primary-foreground"
                  >
                    <Send size={14} />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex-1 bg-card border border-border rounded-2xl flex items-center justify-center">
                <div className="text-center">
                  <MessageSquare size={36} className="text-muted-foreground mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">Select a conversation to view and reply</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── SMS TAB ── */}
        {tab === "sms" && (
          <div className="space-y-4">
            

          <div className="flex flex-col lg:flex-row gap-4" style={{ minHeight: 520 }}>
            {/* Conversation list */}
            <div className="lg:w-72 shrink-0 bg-card border border-border rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-border">
                <p className="font-bold text-sm">SMS Conversations</p>
                <p className="text-xs text-muted-foreground">Users with verified phones</p>
              </div>
              <div className="overflow-y-auto flex-1">
                {!(smsConversations as any[]).length ? (
                  <div className="p-6 text-center">
                    <Phone size={28} className="text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">No SMS conversations yet.</p>
                    <p className="text-xs text-muted-foreground mt-1">Users must verify their phone first.</p>
                  </div>
                ) : (
                  (smsConversations as any[]).map((conv: any) => (
                    <button
                      key={conv.userId}
                      onClick={() => setSmsUserId(conv.userId)}
                      className={`w-full text-left px-4 py-3 border-b border-border/50 hover:bg-accent transition-colors ${smsUserId === conv.userId ? "bg-primary/10 border-l-2 border-l-primary" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm truncate">{conv.firstName ?? ""} {conv.lastName ?? ""}</p>
                          <p className="text-xs text-muted-foreground truncate">{conv.phone}</p>
                          <p className="text-xs text-muted-foreground truncate mt-0.5 italic">
                            {conv.lastDirection === "inbound" ? "→ " : "← "}{conv.lastMessage}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Message panel */}
            {smsUserId ? (
              <div className="flex-1 bg-card border border-border rounded-2xl flex flex-col overflow-hidden" style={{ minHeight: 400 }}>
                <div className="px-4 py-3 border-b border-border shrink-0">
                  {(() => {
                    const c = (smsConversations as any[]).find((ch: any) => ch.userId === smsUserId);
                    return c ? (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center">
                          <Phone size={14} className="text-primary" />
                        </div>
                        <div>
                          <p className="font-bold text-sm">{c.firstName ?? ""} {c.lastName ?? ""}</p>
                          <p className="text-xs text-muted-foreground">{c.phone} · {c.email}</p>
                        </div>
                        <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 font-medium">Verified</span>
                      </div>
                    ) : null;
                  })()}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {(smsMessages as any[]).map((m: any) => (
                    <div key={m.id} className={`flex ${m.direction === "inbound" ? "justify-start" : "justify-end"}`}>
                      <div className={`max-w-[78%] px-3 py-2 rounded-2xl text-sm ${
                        m.direction === "inbound"
                          ? "bg-muted text-foreground rounded-bl-sm border border-border"
                          : "bg-primary text-primary-foreground rounded-br-sm"
                      }`}>
                        <p className="text-xs font-bold mb-0.5 opacity-60">
                          {m.direction === "inbound" ? "User (SMS)" : "You (Sent via SMS)"}
                        </p>
                        <p className="break-words">{m.body}</p>
                        <p className="text-xs opacity-40 mt-1 text-right">
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={smsMsgsEndRef} />
                </div>

                <div className="border-t border-border p-3 flex gap-2 shrink-0">
                  <Input
                    value={smsInput}
                    onChange={e => setSmsInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendSmsReply(); } }}
                    placeholder="Type SMS to send to this user..."
                    className="flex-1 text-sm"
                  />
                  <Button
                    size="sm"
                    onClick={sendSmsReply}
                    disabled={!smsInput.trim() || smsSending}
                    className="bg-primary text-primary-foreground gap-1"
                  >
                    <Phone size={13} />
                    <Send size={13} />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex-1 bg-card border border-border rounded-2xl flex items-center justify-center">
                <div className="text-center">
                  <Phone size={36} className="text-muted-foreground mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">Select a conversation to view and reply via SMS</p>
                </div>
              </div>
            )}
          </div>
          </div>
        )}
        

        {tab === "email" && (
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Mail size={20} className="text-primary" />
                    <h2 className="text-xl font-black">3-Tier Email & SMTP Failover</h2>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 font-bold">
                      Brevo → Resend → SMTP
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Automatically switches from Provider 1 → Provider 2 → Provider 3 (SMTP) whenever a provider runs out of quota.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={emailSwitching}
                    onClick={handleResetEmailQuotas}
                    className="gap-1.5 text-xs"
                  >
                    <RefreshCw size={13} /> Reset Daily Quotas
                  </Button>
                  <Link href="/admin/marketplace">
                    <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                      Marketplace Admin <ArrowRight size={13} />
                    </Button>
                  </Link>
                  <Link href="/admin/email">
                    <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                      Open Full Page <ArrowRight size={13} />
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Status Banner */}
              {(() => {
                const active = (emailSettings?.activeProvider || "brevo") as "brevo" | "resend" | "smtp";
                const sentToday = emailSettings?.sentToday || { brevo: 0, resend: 0, smtp: 0 };
                const limits = emailSettings?.limits || { brevo: 300, resend: 100, smtp: 500 };
                const exhausted = (emailSettings?.exhaustedProviders || []) as string[];
                const smtpConfigured = Boolean(emailSettings?.providers?.smtp?.configured);
                return (
                  <>
                    <div className="mt-6 p-5 rounded-2xl bg-background/80 border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary">Active Verification Provider</span>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <h3 className="text-2xl font-black">
                            {active === "brevo"
                              ? "Brevo (Provider 1)"
                              : active === "resend"
                              ? "Resend (Provider 2)"
                              : "Custom SMTP (Provider 3)"}
                          </h3>
                          <span className="px-3 py-0.5 rounded-full text-xs font-black bg-primary/15 text-primary border border-primary/30">
                            {sentToday[active] || 0} / {limits[active] || 300} today
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Chain: <strong>Brevo (1) → Resend (2) → Custom SMTP (3)</strong>
                          {emailSettings?.lastFailoverReason ? ` · Last switch: ${emailSettings.lastFailoverReason}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          disabled={emailSwitching || active === "brevo"}
                          onClick={() => handleSwitchEmailProvider("brevo")}
                          className={active === "brevo" ? "bg-primary text-primary-foreground font-bold" : ""}
                          variant={active === "brevo" ? "default" : "outline"}
                        >
                          {active === "brevo" && <Check size={14} className="mr-1" />}
                          1. Brevo
                        </Button>
                        <Button
                          size="sm"
                          disabled={emailSwitching || active === "resend"}
                          onClick={() => handleSwitchEmailProvider("resend")}
                          className={active === "resend" ? "bg-primary text-primary-foreground font-bold" : ""}
                          variant={active === "resend" ? "default" : "outline"}
                        >
                          {active === "resend" && <Check size={14} className="mr-1" />}
                          2. Resend
                        </Button>
                        <Button
                          size="sm"
                          disabled={emailSwitching || active === "smtp" || !smtpConfigured}
                          onClick={() => handleSwitchEmailProvider("smtp")}
                          className={active === "smtp" ? "bg-primary text-primary-foreground font-bold" : ""}
                          variant={active === "smtp" ? "default" : "outline"}
                        >
                          {active === "smtp" && <Check size={14} className="mr-1" />}
                          3. SMTP
                        </Button>
                      </div>
                    </div>

                    {/* 3 Provider Cards */}
                    <div className="grid md:grid-cols-3 gap-5 mt-6">
                      {/* Provider 1: Brevo */}
                      <div className={`rounded-2xl p-5 border flex flex-col justify-between ${
                        active === "brevo" ? "bg-primary/5 border-primary/40 shadow-sm" : "bg-background/40 border-border"
                      }`}>
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center font-bold">
                                <Mail size={17} />
                              </div>
                              <div>
                                <span className="text-[10px] font-bold uppercase text-blue-400">Provider 1</span>
                                <h4 className="font-bold text-sm">Brevo</h4>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-500/15 text-blue-400 border border-blue-500/30">
                              {sentToday.brevo}/{limits.brevo}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-3">
                            {exhausted.includes("brevo")
                              ? "Daily quota reached — auto-switched to Provider 2."
                              : "Dispatches OTPs first; auto-switches to Resend when quota finishes."}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-border flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1 font-bold text-xs"
                            disabled={emailSwitching || active === "brevo"}
                            onClick={() => handleSwitchEmailProvider("brevo")}
                            variant={active === "brevo" ? "default" : "outline"}
                          >
                            {active === "brevo" ? "✓ Active" : "Activate"}
                          </Button>
                          <Button size="sm" variant="outline" disabled={emailTesting} onClick={() => handleSendEmailTest("brevo")}>
                            Test
                          </Button>
                        </div>
                      </div>

                      {/* Provider 2: Resend */}
                      <div className={`rounded-2xl p-5 border flex flex-col justify-between ${
                        active === "resend" ? "bg-primary/5 border-primary/40 shadow-sm" : "bg-background/40 border-border"
                      }`}>
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-primary flex items-center justify-center font-bold">
                                <Zap size={17} />
                              </div>
                              <div>
                                <span className="text-[10px] font-bold uppercase text-primary">Provider 2</span>
                                <h4 className="font-bold text-sm">Resend</h4>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-primary/15 text-primary border border-primary/30">
                              {sentToday.resend}/{limits.resend}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-3">
                            {exhausted.includes("resend")
                              ? "Daily quota reached — auto-switched to Provider 3 (SMTP)."
                              : "Takes over when Brevo quota finishes; auto-switches to SMTP when full."}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-border flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1 font-bold text-xs"
                            disabled={emailSwitching || active === "resend"}
                            onClick={() => handleSwitchEmailProvider("resend")}
                            variant={active === "resend" ? "default" : "outline"}
                          >
                            {active === "resend" ? "✓ Active" : "Activate"}
                          </Button>
                          <Button size="sm" variant="outline" disabled={emailTesting} onClick={() => handleSendEmailTest("resend")}>
                            Test
                          </Button>
                        </div>
                      </div>

                      {/* Provider 3: Custom SMTP */}
                      <div className={`rounded-2xl p-5 border flex flex-col justify-between ${
                        active === "smtp" ? "bg-primary/5 border-primary/40 shadow-sm" : "bg-background/40 border-border"
                      }`}>
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center font-bold">
                                <Send size={17} />
                              </div>
                              <div>
                                <span className="text-[10px] font-bold uppercase text-purple-400">Provider 3</span>
                                <h4 className="font-bold text-sm">Custom SMTP</h4>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-purple-500/15 text-purple-300 border border-purple-500/30">
                              {sentToday.smtp}/{limits.smtp}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-3">
                            {smtpConfigured
                              ? `Connected: ${emailSettings?.smtpConfig?.host}:${emailSettings?.smtpConfig?.port}`
                              : "Configure SMTP below to enable 3rd failover for verification codes."}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-border flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1 font-bold text-xs"
                            disabled={emailSwitching || active === "smtp" || !smtpConfigured}
                            onClick={() => handleSwitchEmailProvider("smtp")}
                            variant={active === "smtp" ? "default" : "outline"}
                          >
                            {active === "smtp" ? "✓ Active" : "Activate"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={emailTesting || !smtpConfigured}
                            onClick={() => handleSendEmailTest("smtp")}
                          >
                            Test
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* SMTP Config Section */}
                    <div className="mt-6 pt-6 border-t border-border space-y-4">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <h4 className="font-bold text-sm">SMTP Settings (Provider 3 Failover)</h4>
                          <p className="text-xs text-muted-foreground">
                            Use Gmail SMTP (smtp.gmail.com, port 587 + App Password) or your domain webmail SMTP.
                          </p>
                        </div>
                        {emailSettings?.smtpConfig?.passConfigured && (
                          <span className="text-[11px] font-bold text-primary bg-primary/10 border border-primary/30 px-2.5 py-0.5 rounded-full">
                            SMTP Password Saved
                          </span>
                        )}
                      </div>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <Input
                          placeholder="SMTP Host (e.g. smtp.gmail.com)"
                          value={smtpForm.host}
                          onChange={(e) => setSmtpForm((p) => ({ ...p, host: e.target.value }))}
                          className="h-9 text-xs"
                        />
                        <Input
                          type="number"
                          placeholder="Port (587 or 465)"
                          value={smtpForm.port}
                          onChange={(e) => {
                            const portVal = Number(e.target.value) || 587;
                            setSmtpForm((p) => ({
                              ...p,
                              port: portVal,
                              secure: portVal === 465 ? true : portVal === 587 || portVal === 2525 ? false : p.secure,
                            }));
                          }}
                          className="h-9 text-xs"
                        />
                        <select
                          value={smtpForm.secure ? "ssl" : "starttls"}
                          onChange={(e) => {
                            const isSsl = e.target.value === "ssl";
                            setSmtpForm((p) => ({
                              ...p,
                              secure: isSsl,
                              port: isSsl ? (p.port === 587 || p.port === 2525 ? 465 : p.port) : p.port === 465 ? 587 : p.port,
                            }));
                          }}
                          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                        >
                          <option value="starttls">STARTTLS (Port 587)</option>
                          <option value="ssl">SSL/TLS (Port 465)</option>
                        </select>
                        <Input
                          placeholder="SMTP Username / Email"
                          value={smtpForm.user}
                          onChange={(e) => setSmtpForm((p) => ({ ...p, user: e.target.value }))}
                          className="h-9 text-xs"
                        />
                        <Input
                          type="password"
                          placeholder={emailSettings?.smtpConfig?.passConfigured ? "•••••• (leave blank to keep)" : "SMTP Password / App Password"}
                          value={smtpForm.pass}
                          onChange={(e) => setSmtpForm((p) => ({ ...p, pass: e.target.value }))}
                          className="h-9 text-xs"
                        />
                        <Input
                          placeholder="From Email (e.g. noreply@paygigs.online)"
                          value={smtpForm.fromEmail}
                          onChange={(e) => setSmtpForm((p) => ({ ...p, fromEmail: e.target.value }))}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          disabled={smtpSaving || !smtpForm.host.trim() || !smtpForm.user.trim()}
                          onClick={handleSaveSmtpConfig}
                          className="font-bold text-xs"
                        >
                          {smtpSaving ? "Saving SMTP..." : "Save SMTP Configuration"}
                        </Button>
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* Test Dispatch Console */}
              <div className="mt-6 pt-6 border-t border-border">
                <h4 className="font-bold text-sm mb-2">Send Live Email Test</h4>
                <div className="flex flex-wrap gap-2 items-center">
                  <Input
                    placeholder="Recipient email address"
                    value={emailTestTo}
                    onChange={(e) => setEmailTestTo(e.target.value)}
                    className="flex-1 min-w-[220px] h-9 text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={emailTesting || !emailTestTo.trim()}
                    onClick={() => handleSendEmailTest()}
                    className="font-bold gap-1 text-xs"
                  >
                    <Send size={13} /> {emailTesting ? "Dispatching..." : "Send Test (Auto Failover)"}
                  </Button>
                </div>
              </div>
            </div>

            {/* Automated Email Alerts & Daily Random Worldwide News */}
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Globe size={20} className="text-primary" />
                    <h3 className="text-lg font-black">Surveys, Tasks &amp; Jobs, and Daily World News Emails</h3>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Dispatches automated and manual alerts to opted-in users via your 3-tier failover email pipeline.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => refetchNotifJobs()} className="text-xs gap-1.5">
                  <RefreshCw size={13} /> Refresh
                </Button>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-primary">New Surveys Alert</span>
                    <p className="text-2xl font-black mt-1">{notifJobsStatus?.subscribers?.surveys ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">Subscribed users · Runs automatically every 12h</p>
                  </div>
                  <Button
                    size="sm"
                    disabled={broadcastBusy !== null}
                    onClick={() => handleSendNotificationBroadcast("surveys")}
                    className="w-full font-bold text-xs"
                  >
                    {broadcastBusy === "surveys" ? "Sending..." : "Send Survey Alert Now"}
                  </Button>
                </div>

                <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-blue-400">Tasks &amp; Microjobs Alert</span>
                    <p className="text-2xl font-black mt-1">{notifJobsStatus?.subscribers?.tasksAndJobs ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">Subscribed users · Sent on new posts + manual digest</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={broadcastBusy !== null}
                    onClick={() => handleSendNotificationBroadcast("tasks-jobs")}
                    className="w-full font-bold text-xs"
                  >
                    {broadcastBusy === "tasks-jobs" ? "Sending..." : "Send Tasks & Jobs Digest"}
                  </Button>
                </div>

                <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-amber-400">Daily Random World News</span>
                    <p className="text-2xl font-black mt-1">{notifJobsStatus?.subscribers?.worldNews ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">Subscribed users · Daily random global digest</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={broadcastBusy !== null}
                    onClick={() => handleSendNotificationBroadcast("world-news")}
                    className="w-full font-bold text-xs"
                  >
                    {broadcastBusy === "world-news" ? "Sending..." : "Send Random World News"}
                  </Button>
                </div>
              </div>

              {Array.isArray(notifJobsStatus?.previewWorldNews) && notifJobsStatus.previewWorldNews.length > 0 && (
                <div className="rounded-2xl border border-border bg-background/40 p-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Today&apos;s Random Worldwide News Preview
                  </p>
                  <div className="space-y-1.5">
                    {notifJobsStatus.previewWorldNews.slice(0, 4).map((art: any, idx: number) => (
                      <div key={idx} className="text-xs flex items-baseline gap-2 border-b border-border/50 last:border-0 pb-1.5 last:pb-0">
                        <span className="text-[10px] font-bold uppercase text-primary shrink-0">[{art.source}]</span>
                        <span className="text-foreground/90">{art.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Instant PayGigs Push Notification Broadcast */}
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <BellRing size={20} className="text-primary" />
                    <h3 className="text-lg font-black">PayGigs Web Push Notifications</h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 font-bold">
                      {adminPushStatus?.totalSubscriptions ?? 0} Active Devices ({adminPushStatus?.distinctUsers ?? 0} Users)
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Send instant background push notifications to subscribed browsers, mobile PWAs, and Android users.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => refetchAdminPush()} className="text-xs gap-1.5">
                  <RefreshCw size={13} /> Refresh
                </Button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <Input
                  placeholder="Push notification title (e.g. New High-Paying Tasks Open!)"
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  className="h-10 text-xs"
                />
                <select
                  value={pushUrl}
                  onChange={(e) => setPushUrl(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-xs font-medium"
                >
                  <option value="/tasks">Open Tasks Feed (/tasks)</option>
                  <option value="/microjobs">Open Microjobs Feed (/microjobs)</option>
                  <option value="/surveys">Open Surveys &amp; Offers (/surveys)</option>
                  <option value="/dashboard">Open Dashboard (/dashboard)</option>
                  <option value="/inbox">Open User Inbox (/inbox)</option>
                </select>
              </div>
              <textarea
                rows={3}
                placeholder="Push notification message body..."
                value={pushBody}
                onChange={(e) => setPushBody(e.target.value)}
                className="w-full rounded-xl border border-input bg-background p-3 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={pushSending || !pushTitle.trim() || !pushBody.trim()}
                  onClick={handleSendAdminPushBroadcast}
                  className="font-extrabold text-xs gap-1.5 px-5 h-9"
                >
                  <BellRing size={14} /> {pushSending ? "Broadcasting Push..." : "Send Push Broadcast Now"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {tab === "socials" && (
          <AdminSocialVerifications />
        )}

        {/* ── REPORTS & SAFETY MODERATION TAB ── */}
        {tab === "reports" && (
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-3xl p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldAlert size={20} className="text-destructive" />
                    <h2 className="text-xl font-black">User & Content Reports</h2>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-destructive/15 text-destructive border border-destructive/30 font-bold">
                      {pendingReportsCount} Pending
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Moderation queue for user complaints, spam, scams, abusive content, and cheating.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetchReports()}
                  disabled={reportsLoading}
                  className="gap-1.5 text-xs font-bold"
                >
                  <RefreshCw size={13} className={reportsLoading ? "animate-spin" : ""} /> Refresh Reports
                </Button>
              </div>

              {/* Auto-flagged banner if any user has 5+ reports */}
              {reportsData.some((r: any) => Number(r.totalReportsOnUser || 0) >= 5) && (
                <div className="mt-4 p-4 rounded-2xl bg-destructive/15 border border-destructive/40 text-destructive flex items-center gap-3">
                  <ShieldAlert size={22} className="shrink-0" />
                  <div>
                    <h4 className="font-black text-sm">Critical Safety Alert: High-Risk Users Detected</h4>
                    <p className="text-xs opacity-90 mt-0.5">
                      One or more accounts have received 5+ independent reports and were auto-flagged for priority review and suspension.
                    </p>
                  </div>
                </div>
              )}

              {/* Reports list */}
              <div className="mt-6">
                {reportsLoading ? (
                  <div className="py-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin text-primary" /> Loading moderation reports...
                  </div>
                ) : reportsData.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground space-y-2">
                    <ShieldCheck size={32} className="mx-auto text-emerald-400 opacity-60" />
                    <p className="font-semibold text-sm text-foreground">Clean Moderation Queue</p>
                    <p className="text-xs">There are no user or post reports in the system.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {reportsData.map((r: any) => {
                      const isHighRisk = Number(r.totalReportsOnUser || 0) >= 5;
                      const isPending = r.status === "pending";
                      return (
                        <div
                          key={r.id}
                          className={`rounded-2xl border p-4 transition-all ${
                            isHighRisk
                              ? "bg-destructive/5 border-destructive/40"
                              : "bg-background/60 border-border"
                          }`}
                        >
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  isPending ? "bg-amber-500/15 text-amber-400 border border-amber-500/30" : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                }`}>
                                  {r.status}
                                </span>

                                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-muted border border-border text-foreground">
                                  {r.reason}
                                </span>

                                {isHighRisk && (
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-destructive text-destructive-foreground animate-pulse">
                                    🚨 AUTO-FLAGGED ({r.totalReportsOnUser} reports)
                                  </span>
                                )}

                                {r.postTitle && (
                                  <span className="text-xs text-muted-foreground">
                                    Target: <span className="text-foreground font-semibold">"{r.postTitle}"</span> ({r.postItemType || "Task"})
                                  </span>
                                )}
                              </div>

                              <p className="text-sm text-foreground">
                                <span className="font-semibold text-muted-foreground">Reporter:</span> {r.reporterEmail || `User #${r.reporterId}`} →{" "}
                                <span className="font-semibold text-muted-foreground">Reported:</span>{" "}
                                <span className="font-bold text-destructive">{r.reportedEmail || `User #${r.reportedUserId}`}</span>
                              </p>

                              {r.details && (
                                <p className="text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-xl border border-border/50">
                                  "{r.details}"
                                </p>
                              )}

                              <p className="text-[11px] text-muted-foreground">
                                Reported on {new Date(r.createdAt).toLocaleString()} {r.actionTaken ? `· Action taken: ${r.actionTaken}` : ""}
                              </p>
                            </div>

                            {/* Moderation Actions */}
                            {isPending && (
                              <div className="flex items-center gap-2 flex-wrap shrink-0">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleReportAction(r.id, "warn")}
                                  className="text-xs font-bold border-amber-500/40 text-amber-400 hover:bg-amber-500/10 cursor-pointer"
                                >
                                  Warn User
                                </Button>
                                {r.reportedPostId && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleReportAction(r.id, "delete_post")}
                                    className="text-xs font-bold border-destructive/40 text-destructive hover:bg-destructive/10 cursor-pointer"
                                  >
                                    Delete Post
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  onClick={() => handleReportAction(r.id, "ban_user")}
                                  className="text-xs font-bold bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                                >
                                  Ban User
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleReportAction(r.id, "dismiss")}
                                  className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  Dismiss
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── TAB: Ad Videos & Studio (100+ Downloadable PayGigs Promo Ads + Add Video) ── */}
        {tab === "videos" && (() => {
          const allVideos: any[] = adminVideosData?.videos || [];
          const counts = adminVideosData?.counts || { total: 0, tenSec: 0, twentySec: 0, thirtySec: 0, custom: 0 };
          const filteredVideos = allVideos.filter((v) => {
            if (videoStyleFilter === "custom" && !v.isCustom) return false;
            if (videoStyleFilter !== "all" && videoStyleFilter !== "custom" && v.style !== videoStyleFilter) return false;
            if (videoTopicFilter !== "all" && v.topic !== videoTopicFilter) return false;
            if (videoSearch.trim()) {
              const q = videoSearch.trim().toLowerCase();
              if (
                !String(v.title || "").toLowerCase().includes(q) &&
                !String(v.topic || "").toLowerCase().includes(q) &&
                !String(v.headline || "").toLowerCase().includes(q) &&
                !String(v.presenter || "").toLowerCase().includes(q)
              ) {
                return false;
              }
            }
            return true;
          });
          const visibleVideos = filteredVideos.slice(0, videoDisplayLimit);
          const uniqueTopics = Array.from(new Set(allVideos.map((v) => String(v.topic || "")).filter(Boolean)));

          return (
            <div className="space-y-6">
              {/* Top Stats & Add Video CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border rounded-2xl p-5">
                <div>
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Film size={20} className="text-primary" />
                    PayGigs Promo Ad Video Studio
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Preview and download 100 ready-made PayGigs ad videos (40× 10s Virtual, 30× 20s Still, 30× 30s Full Story) or add your own custom ad videos.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => setShowAddVideoForm((prev) => !prev)}
                  className="bg-primary text-primary-foreground font-bold text-xs gap-1.5 shrink-0"
                >
                  <Plus size={15} />
                  {showAddVideoForm ? "Close Add Video" : "Add Video"}
                </Button>
              </div>

              {/* Summary Counts */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="bg-card border border-border rounded-xl p-3.5">
                  <p className="text-muted-foreground">Total Videos</p>
                  <p className="text-2xl font-black text-foreground mt-1">{counts.total}</p>
                </div>
                <div className="bg-card border border-border rounded-xl p-3.5">
                  <p className="text-muted-foreground">10s Virtual Ads</p>
                  <p className="text-2xl font-black text-primary mt-1">{counts.tenSec}</p>
                </div>
                <div className="bg-card border border-border rounded-xl p-3.5">
                  <p className="text-muted-foreground">20s Still Ads</p>
                  <p className="text-2xl font-black text-amber-400 mt-1">{counts.twentySec}</p>
                </div>
                <div className="bg-card border border-border rounded-xl p-3.5">
                  <p className="text-muted-foreground">30s Story Ads</p>
                  <p className="text-2xl font-black text-cyan-400 mt-1">{counts.thirtySec}</p>
                </div>
                <div className="bg-card border border-border rounded-xl p-3.5 col-span-2 sm:col-span-1">
                  <p className="text-muted-foreground">Custom Added</p>
                  <p className="text-2xl font-black text-purple-400 mt-1">{counts.custom}</p>
                </div>
              </div>

              {/* Add Video Panel */}
              {showAddVideoForm && (
                <div className="bg-card border border-primary/40 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-base">Add New Promo Video</h3>
                    <div className="inline-flex rounded-xl bg-background border border-border p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setAddVideoMode("generate")}
                        className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                          addVideoMode === "generate" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                        }`}
                      >
                        Generate PayGigs MP4
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddVideoMode("link")}
                        className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                          addVideoMode === "link" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                        }`}
                      >
                        Add Video URL
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Video Title</label>
                      <Input
                        placeholder="e.g. PayGigs Instant Sign Up Ad"
                        value={newVidTitle}
                        onChange={(e) => setNewVidTitle(e.target.value)}
                        className="text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Topic</label>
                      <Select value={newVidTopic} onValueChange={setNewVidTopic}>
                        <SelectTrigger className="text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PayGigs Sign Up">PayGigs Sign Up</SelectItem>
                          <SelectItem value="GoldMailer Sign Up">GoldMailer Sign Up</SelectItem>
                          <SelectItem value="Withdraw & Deposit">Withdraw &amp; Deposit</SelectItem>
                          <SelectItem value="Surveys & Tasks">Surveys &amp; Tasks</SelectItem>
                          <SelectItem value="Post Tasks & Jobs">Post Tasks &amp; Jobs</SelectItem>
                          <SelectItem value="AI Multi-Task Post">AI Multi-Task Post</SelectItem>
                          <SelectItem value="PayGigs Ecosystem">PayGigs Ecosystem</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Duration</label>
                      <Select value={newVidDuration} onValueChange={setNewVidDuration}>
                        <SelectTrigger className="text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10 Seconds (Virtual Ad)</SelectItem>
                          <SelectItem value="20">20 Seconds (Still Ad)</SelectItem>
                          <SelectItem value="30">30 Seconds (Story Ad)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {addVideoMode === "generate" ? (
                    <div className="grid sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">Headline</label>
                        <Input
                          placeholder="EARN DAILY ON PAYGIGS"
                          value={newVidHeadline}
                          onChange={(e) => setNewVidHeadline(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">Subheadline</label>
                        <Input
                          placeholder="Tasks, Surveys & Instant Payouts"
                          value={newVidSubline}
                          onChange={(e) => setNewVidSubline(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">CTA Footer</label>
                        <Input
                          placeholder="Join Now - paygigs.online"
                          value={newVidCta}
                          onChange={(e) => setNewVidCta(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Video MP4 URL</label>
                      <Input
                        type="url"
                        placeholder="https://..."
                        value={newVidUrl}
                        onChange={(e) => setNewVidUrl(e.target.value)}
                        className="text-xs font-mono"
                      />
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowAddVideoForm(false)}
                      className="text-xs"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={handleAddPromoVideo}
                      disabled={submittingVideo}
                      className="bg-primary text-primary-foreground font-bold text-xs"
                    >
                      {submittingVideo
                        ? addVideoMode === "generate"
                          ? "Rendering MP4..."
                          : "Saving..."
                        : addVideoMode === "generate"
                          ? "Render & Save Video"
                          : "Save Video Link"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Filters */}
              <div className="bg-card border border-border rounded-2xl p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: "all", label: `All (${counts.total})` },
                    { key: "10s-virtual", label: `10s Virtual (${counts.tenSec})` },
                    { key: "20s-still", label: `20s Still (${counts.twentySec})` },
                    { key: "30s-story", label: `30s Story (${counts.thirtySec})` },
                    { key: "custom", label: `Custom (${counts.custom})` },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => {
                        setVideoStyleFilter(f.key as any);
                        setVideoDisplayLimit(24);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        videoStyleFilter === f.key
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={videoTopicFilter}
                    onChange={(e) => {
                      setVideoTopicFilter(e.target.value);
                      setVideoDisplayLimit(24);
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">All Topics</option>
                    {uniqueTopics.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                  <Input
                    placeholder="Search videos..."
                    value={videoSearch}
                    onChange={(e) => setVideoSearch(e.target.value)}
                    className="h-9 w-48 text-xs"
                  />
                </div>
              </div>

              {/* Video Grid */}
              {loadingAdminVideos ? (
                <div className="py-12 text-center text-sm text-muted-foreground">Loading promo video library...</div>
              ) : visibleVideos.length === 0 ? (
                <div className="py-12 text-center bg-card border border-border rounded-2xl text-sm text-muted-foreground">
                  No videos match your filter.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {visibleVideos.map((vid) => (
                      <div
                        key={vid.id}
                        className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col justify-between"
                      >
                        <div className="bg-black aspect-[9/16] max-h-80 w-full relative">
                          <video
                            src={vid.url}
                            controls
                            preload="metadata"
                            playsInline
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
                              {vid.durationSeconds}s
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground">
                              {vid.styleLabel}
                            </span>
                            {vid.presenter && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                {vid.presenter}
                              </span>
                            )}
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-300">
                              {vid.topic}
                            </span>
                          </div>
                          <div>
                            <p className="font-bold text-xs text-foreground line-clamp-2">{vid.title}</p>
                            {vid.sizeBytes > 0 && (
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                MP4 · {(vid.sizeBytes / 1024).toFixed(0)} KB
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 pt-1">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleDownloadPromoVideo(vid)}
                              disabled={downloadingVideoId === vid.id}
                              className="flex-1 bg-primary text-primary-foreground font-bold text-xs h-8 gap-1"
                            >
                              <Download size={13} />
                              {downloadingVideoId === vid.id ? "Downloading..." : "Download MP4"}
                            </Button>
                            {vid.isCustom && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleDeleteCustomVideo(vid.id)}
                                className="h-8 px-2.5 text-destructive border-destructive/40"
                                title="Delete custom video"
                              >
                                <Trash2 size={13} />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {filteredVideos.length > visibleVideos.length && (
                    <div className="flex justify-center pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setVideoDisplayLimit((n) => n + 24)}
                        className="text-xs font-bold"
                      >
                        Load More Videos ({filteredVideos.length - visibleVideos.length} remaining)
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })()}
        {tab === "paygigs" && <AdminPayGigsTab />}
        </AdminErrorBoundary>
      </main>

      {/* Admin Confirmation Popup Modal */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          onClick={() => !dangerActionLoading && setConfirmModal(null)}
        >
          <div
            className="bg-card border border-red-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                <ShieldAlert size={22} />
              </div>
              <div>
                <h3 className="font-black text-base text-foreground">
                  {confirmModal.type === "delete-balances"
                    ? "DELETE ALL BALANCES"
                    : confirmModal.type === "clear-transactions"
                      ? "CLEAR ALL TRANSACTIONS"
                      : "Delete Single Transaction"}
                </h3>
                <p className="text-xs text-red-300 font-semibold">Admin Confirmation Required</p>
              </div>
            </div>

            <p className="text-sm text-foreground leading-relaxed">
              {confirmModal.type === "delete-balances"
                ? "Are you sure? This will wipe all balances to ₦0"
                : confirmModal.type === "clear-transactions"
                  ? "Are you sure you want to permanently delete all deposit and withdrawal transactions history completely? This cannot be undone."
                  : `Are you sure you want to delete ${confirmModal.txType.toUpperCase()} transaction #${confirmModal.id} (${fmt(confirmModal.amount)})? This cannot be undone.`}
            </p>

            {confirmModal.type === "delete-balances" && (
              <ul className="text-xs text-zinc-400 bg-black/40 border border-border rounded-xl p-3 space-y-1 list-disc pl-6">
                <li>All user wallet &amp; advertising wallet balances → ₦0</li>
                <li>Admin balance &amp; Admin commission balance → ₦0</li>
                <li>Deposit, withdraw &amp; transaction balances → ₦0</li>
              </ul>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={dangerActionLoading}
                onClick={() => setConfirmModal(null)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={dangerActionLoading}
                onClick={executeConfirmedDangerAction}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                {dangerActionLoading
                  ? "Processing..."
                  : confirmModal.type === "delete-balances"
                    ? "Yes, Wipe All to ₦0"
                    : confirmModal.type === "clear-transactions"
                      ? "Yes, Clear All History"
                      : "Yes, Delete Transaction"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
