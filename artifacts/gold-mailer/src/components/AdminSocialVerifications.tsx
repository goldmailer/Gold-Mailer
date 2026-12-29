import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Search,
  Check,
  X,
  Sparkles,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { getPlatformMeta } from "@/components/LinkedSocialAccounts";

export function AdminSocialVerifications() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | "pending_verification" | "pending" | "verified">("all");
  const [search, setSearch] = useState("");
  const [actionId, setActionId] = useState<number | null>(null);
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [isCheckingAll, setIsCheckingAll] = useState(false);

  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        localStorage.getItem("adminToken")
      : null;

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin-social-verifications", filter],
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const url = filter === "all" ? "/api/admin/social-verifications" : `/api/admin/social-verifications?status=${filter}`;
      const res = await fetch(url, { credentials: "include", headers });
      if (!res.ok) throw new Error("Failed to fetch social verifications");
      return res.json();
    },
    refetchInterval: 15000,
  });

  const list: any[] = data?.verifications || [];

  const handleApprove = async (id: number) => {
    setActionId(id);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/social-verifications/${id}/approve`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Approval failed");
      toast({ title: "Account Verified! ✅", description: resData.message || "Marked as verified" });
      refetch();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (id: number) => {
    const reason = prompt("Enter reason for rejection:", "Code not found in bio upon manual inspection");
    if (!reason) return;

    setActionId(id);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/social-verifications/${id}/reject`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ reason }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Rejection failed");
      toast({ title: "Verification Rejected", description: "Account status updated to failed" });
      refetch();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    } finally {
      setActionId(null);
    }
  };

  const handleCheckBio = async (id: number) => {
    setCheckingId(id);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/social-verifications/${id}/check-bio`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      const resData = await res.json();
      if (res.ok && resData.verified) {
        toast({ title: "Verified! ✅", description: resData.message || "Code found in bio!" });
      } else {
        toast({
          title: "Code not found in bio",
          description: resData.message || "PayGigs code was not found in the public profile bio.",
          variant: "destructive",
        });
      }
      refetch();
    } catch (err: any) {
      toast({ title: "Check failed", description: err.message, variant: "destructive" });
    } finally {
      setCheckingId(null);
    }
  };

  const handleCheckAllBios = async () => {
    setIsCheckingAll(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/admin/social-verifications/check-all`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Batch check failed");
      toast({
        title: "Bio Check Complete",
        description: `Checked ${resData.processed || 0} accounts. ${resData.verified || 0} verified automatically.`,
      });
      refetch();
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsCheckingAll(false);
    }
  };

  const filteredList = list.filter((item) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      item.username?.toLowerCase().includes(q) ||
      item.platform?.toLowerCase().includes(q) ||
      item.code?.toLowerCase().includes(q) ||
      item.userEmail?.toLowerCase().includes(q)
    );
  });

  const manualCount = list.filter((item) => item.status === "pending_verification" || item.manualCheckNeeded).length;

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-card border border-border">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 text-foreground">
            <Share2 className="text-primary" size={20} />
            Social Bio Code Verifications
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            PayGigs automated & manual account ownership verification review
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleCheckAllBios}
            disabled={isCheckingAll}
            className="gap-1.5 text-xs font-bold bg-primary hover:bg-sky-600 text-primary-foreground"
          >
            <Sparkles size={13} className={isCheckingAll ? "animate-spin" : ""} />
            {isCheckingAll ? "Checking All..." : "Check All Pending Bios"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="gap-1.5 text-xs font-bold"
          >
            <RefreshCw size={13} className={isFetching ? "animate-spin text-primary" : ""} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filter === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            All Accounts ({list.length})
          </button>
          <button
            onClick={() => setFilter("pending_verification")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              filter === "pending_verification"
                ? "bg-yellow-500 text-black"
                : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/30 hover:bg-yellow-500/20"
            }`}
          >
            <Clock size={12} />
            Manual Check Needed ({manualCount})
          </button>
          <button
            onClick={() => setFilter("verified")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filter === "verified"
                ? "bg-emerald-500 text-black"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Verified Only
          </button>
        </div>

        <div className="relative w-full md:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search username, email, code..."
            className="pl-8 h-9 text-xs"
          />
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="p-12 text-center text-muted-foreground text-sm">
          Loading social verifications...
        </div>
      ) : filteredList.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-border bg-card/40">
          <ShieldCheck className="mx-auto mb-2 text-muted-foreground" size={32} />
          <p className="text-sm font-semibold text-foreground">No verifications found</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {search ? "Try adjusting your search criteria" : "No submissions for this filter"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((item) => {
            const meta = getPlatformMeta(item.platform, item.customPlatformName);
            const Icon = meta.icon;
            const isVerified = item.verified || item.status === "verified";
            const isManual = item.status === "pending_verification" || item.manualCheckNeeded;
            const isProcessing = actionId === item.id;

            return (
              <div
                key={item.id}
                className="p-5 rounded-2xl border border-border bg-card flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:border-primary/40"
              >
                {/* Platform & Account Info */}
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${meta.bg}`}
                  >
                    <Icon size={22} className={meta.color} />
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-foreground">
                        {meta.name}
                      </span>
                      <span className="text-xs font-mono text-primary font-bold">
                        @{item.username?.replace(/^@/, "")}
                      </span>
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 size={10} /> Verified
                        </span>
                      ) : isManual ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-yellow-500/15 border border-yellow-500/30 px-2 py-0.5 text-[10px] font-bold text-yellow-400">
                          <Clock size={10} /> Manual Check Needed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {item.status?.toUpperCase() || "PENDING"}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
                      <span>User: {item.userEmail || `User #${item.userId}`}</span>
                      <span>·</span>
                      <span className="font-mono text-zinc-300">Code: {item.code}</span>
                      {item.profileUrl && (
                        <>
                          <span>·</span>
                          <a
                            href={item.profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                          >
                            Open Profile <ExternalLink size={10} />
                          </a>
                        </>
                      )}
                    </div>

                    {/* Bio snippet or note */}
                    {item.bioSnippet && (
                      <p className="text-[11px] text-zinc-400 bg-background/80 p-2 rounded-lg border border-border/60 font-mono mt-2 line-clamp-2">
                        Bio: "{item.bioSnippet}"
                      </p>
                    )}
                    {item.failureReason && (
                      <p className="text-[11px] text-amber-400 mt-1">
                        Reason: {item.failureReason}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {!isVerified && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCheckBio(item.id)}
                      disabled={isProcessing || checkingId === item.id}
                      className="border-primary/50 text-primary hover:bg-primary/10 font-bold text-xs h-9 px-3 rounded-xl gap-1.5"
                    >
                      <Sparkles size={13} className={checkingId === item.id ? "animate-spin" : ""} />
                      {checkingId === item.id ? "Checking Bio..." : "Check Bio Now"}
                    </Button>
                  )}
                  {!isVerified && (
                    <Button
                      size="sm"
                      onClick={() => handleApprove(item.id)}
                      disabled={isProcessing}
                      className="bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs h-9 px-3 rounded-xl gap-1.5"
                    >
                      <Check size={14} /> Approve & Verify
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleReject(item.id)}
                    disabled={isProcessing}
                    className="font-bold text-xs h-9 px-3 rounded-xl gap-1.5"
                  >
                    <X size={14} /> Reject
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
