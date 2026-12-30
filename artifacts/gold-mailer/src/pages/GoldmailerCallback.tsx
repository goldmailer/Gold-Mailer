import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth, getDashboardPath, type AccountType } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Mail, RefreshCw, CheckCircle2, AlertCircle, Briefcase, Coins, Megaphone, Users, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { convertUsdToLocal, getLiveUsdToNgnRate } from "@/lib/currency";

export default function GoldmailerCallback() {
  const [, setLocation] = useLocation();
  const { user, login } = useAuth();
  const { toast } = useToast();
  const [status, setStatus] = useState<"loading" | "choose_type" | "success" | "error">("loading");
  const [showHireOptions, setShowHireOptions] = useState(false);
  const [savingType, setSavingType] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [needsUsername, setNeedsUsername] = useState(false);

  const routeAfterAuth = (accountType?: string, confirmUsername?: boolean) => {
    if (confirmUsername) {
      setLocation("/confirm-username", { replace: true });
      return;
    }
    if (accountType === "freelancer" && !user?.hasFreelancerProfile) { setLocation("/freelancer/setup", { replace: true }); return; }
    setLocation(getDashboardPath(accountType), { replace: true });
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("choose_account_type") === "1") {
      setStatus("choose_type");
      return;
    }

    const handleAuth = async () => {
      try {
        const code = params.get("code") || "";
        const state = params.get("state") || "";
        const queryAccountType = params.get("account_type") || params.get("accountType") || "";
        const storedAccountType = sessionStorage.getItem("pendingAccountType") || localStorage.getItem("pendingAccountType") || "";
        const candidate = queryAccountType || storedAccountType;
        const accountType: AccountType | "" =
          candidate === "advertiser" || candidate === "hirer" || candidate === "earner" || candidate === "freelancer"
            ? candidate
            : "";

        if (!code) {
          throw new Error("No authorization code was received from Gold-Mailer.");
        }

        const res = await fetch("/api/auth/goldmailer/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            code,
            state: state || undefined,
            accountType: accountType || undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.user) {
          throw new Error(data?.error || "Failed to authenticate with Gold-Mailer.");
        }

        // keep pendingAccountType until setup finishes unless dashboard redirect
        login(data.user, data.token);

        const ngnRate = getLiveUsdToNgnRate() || 1328.78;
        const bonusConv = convertUsdToLocal(50 / (ngnRate > 10 ? ngnRate : 1328.78), data.user?.country);
        const bonusText = `${bonusConv.symbol}${bonusConv.formatted}`;

        toast({
          title: data.bonusCredited ? `Connected! +${bonusText} Bonus Credited` : "Connected with Gold-Mailer",
          description: data.bonusCredited
            ? `You received a ${bonusText} Gold-Mailer registration bonus! All notifications and security alerts are routed to your Gold-Mailer account.`
            : "Signed in securely with your Gold-Mailer account.",
        });

        if (data.needsAccountType && !accountType) {
          setNeedsUsername(Boolean(data.user?.needsUsernameConfirm));
          setStatus("choose_type");
          return;
        }
        try { sessionStorage.removeItem("pendingAccountType"); localStorage.removeItem("pendingAccountType"); } catch {}

        setStatus("success");
        setTimeout(() => {
          routeAfterAuth(data.user?.accountType, Boolean(data.user?.needsUsernameConfirm));
        }, 400);
      } catch (err: any) {
        console.error("Goldmailer OAuth callback error:", err);
        setStatus("error");
        setErrorMsg(err?.message || "Authentication failed");
        toast({
          title: "Gold-Mailer Authentication Error",
          description: err?.message || "Could not complete authentication.",
          variant: "destructive",
        });
      }
    };

    handleAuth();
  }, [login, setLocation, toast]);

  const handleChooseAccountType = async (accountType: AccountType) => {
    setSavingType(true);
    setErrorMsg("");
    try {
      const token = localStorage.getItem("token") || "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/auth/choose-account-type", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ accountType }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not save your account type.");
      }
      if (data.user) {
        login(data.user);
      }
      setStatus("success");
      setTimeout(() => {
        routeAfterAuth(data.user?.accountType || accountType, needsUsername);
      }, 300);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to save account type. Please try again.");
    } finally {
      setSavingType(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-xl text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto shadow-inner">
          <Mail size={28} />
        </div>

        {status === "loading" && (
          <div className="space-y-3">
            <h1 className="text-xl font-bold text-foreground">
              Authenticating with Gold-Mailer
            </h1>
            <p className="text-xs text-muted-foreground">
              Verifying credentials and setting up your PayGigs session...
            </p>
            <div className="flex items-center justify-center gap-2 text-xs text-amber-400 font-medium pt-2">
              <RefreshCw size={14} className="animate-spin" /> Completing secure sign in...
            </div>
          </div>
        )}

        {status === "choose_type" && (
          <div className="space-y-4 text-left">
            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-foreground">
                {showHireOptions ? "Choose Hiring Account" : "Choose Earn or Hire"}
              </h1>
              <p className="text-xs text-muted-foreground">
                {user?.email ? `Signed in as ${user.email}. ` : ""}
                Your account type is saved permanently so dashboards stay completely separate.
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            {!showHireOptions ? (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={savingType}
                  onClick={() => handleChooseAccountType("earner")}
                  className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50 disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Coins className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Earn</div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Create an Earner account to complete social media tasks, surveys, and jobs.
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={savingType}
                  onClick={() => handleChooseAccountType("freelancer")}
                  className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50 disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Briefcase className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Freelancer</div>
                      <p className="mt-0.5 text-xs text-muted-foreground">Bid on projects, deliver client work, and get paid.</p>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={savingType}
                  onClick={() => setShowHireOptions(true)}
                  className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50 disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Briefcase className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Hire</div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Choose Advertiser Account (social tasks &amp; jobs) or Freelancer Hiring Account.
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setShowHireOptions(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>

                <button
                  type="button"
                  disabled={savingType}
                  onClick={() => handleChooseAccountType("advertiser")}
                  className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50 disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Megaphone className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Create Advertiser Account</div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        For posting social tasks and jobs for earners.
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={savingType}
                  onClick={() => handleChooseAccountType("hirer")}
                  className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50 disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Users className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Create Freelancer Hiring Account</div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        For browsing, hiring, and messaging freelancers.
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        )}

        {status === "success" && (
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} />
            </div>
            <h1 className="text-xl font-bold text-emerald-400">
              Authentication Complete!
            </h1>
            <p className="text-xs text-muted-foreground">
              Redirecting to your PayGigs dashboard...
            </p>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-4">
            <div className="w-10 h-10 rounded-full bg-destructive/20 text-destructive flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <h1 className="text-xl font-bold text-destructive">
              Authentication Failed
            </h1>
            <p className="text-xs text-muted-foreground">
              {errorMsg || "An error occurred while connecting with Gold-Mailer."}
            </p>
            <Button
              className="w-full bg-primary text-primary-foreground font-bold"
              onClick={() => setLocation("/login")}
            >
              Return to Login
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
