import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Mail, RefreshCw, CheckCircle2, AlertCircle, Briefcase, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { convertUsdToLocal, getLiveUsdToNgnRate } from "@/lib/currency";

export default function GoldmailerCallback() {
  const [, setLocation] = useLocation();
  const { user, login } = useAuth();
  const { toast } = useToast();
  const [status, setStatus] = useState<"loading" | "choose_type" | "success" | "error">("loading");
  const [savingType, setSavingType] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [needsUsername, setNeedsUsername] = useState(false);

  const routeAfterAuth = (accountType?: string, confirmUsername?: boolean) => {
    if (confirmUsername) {
      setLocation("/confirm-username", { replace: true });
      return;
    }
    setLocation(accountType === "advertiser" ? "/advertiser-dashboard" : "/earner-dashboard", { replace: true });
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
        const goldmailerId = params.get("goldmailer_id") || params.get("id") || "";
        const email = params.get("email") || "";
        const goldmailerEmail = params.get("goldmailer_email") || email;
        const firstName = params.get("first_name") || params.get("firstName") || params.get("given_name") || "";
        const lastName = params.get("last_name") || params.get("lastName") || params.get("family_name") || "";
        const name = params.get("name") || params.get("full_name") || "";
        const queryAccountType = params.get("account_type") || params.get("accountType") || "";
        const storedAccountType = sessionStorage.getItem("pendingAccountType") || "";
        const accountType =
          queryAccountType === "advertiser" || queryAccountType === "earner"
            ? queryAccountType
            : storedAccountType === "advertiser" || storedAccountType === "earner"
              ? storedAccountType
              : "";

        if (!code && !email && !goldmailerId) {
          throw new Error("No authorization code or account parameters received.");
        }

        const res = await fetch("/api/auth/goldmailer/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            code,
            goldmailerId,
            email,
            goldmailerEmail,
            firstName,
            lastName,
            name,
            accountType: accountType || undefined,
            autoCreate: true,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.user) {
          throw new Error(data?.error || "Failed to authenticate with Gold-Mailer.");
        }

        sessionStorage.removeItem("pendingAccountType");
        localStorage.setItem("session", JSON.stringify({ email: data.user.email, signup_method: "goldmailer" }));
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

        if (data.needsAccountType) {
          setNeedsUsername(Boolean(data.user?.needsUsernameConfirm));
          setStatus("choose_type");
          return;
        }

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

  const handleChooseAccountType = async (accountType: "earner" | "advertiser") => {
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
              <h1 className="text-xl font-bold text-foreground">Choose Your Account Type</h1>
              <p className="text-xs text-muted-foreground">
                {user?.email ? `Signed in as ${user.email}. ` : ""}
                Select how you want to use PayGigs (chosen once to keep dashboards separate).
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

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
                  <div className="text-sm font-bold text-foreground">Earner Account</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Complete social media tasks, surveys, and jobs to earn Diamonds and withdraw.
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={savingType}
              onClick={() => handleChooseAccountType("advertiser")}
              className="w-full rounded-xl border border-border bg-background/60 p-4 text-left transition-all hover:border-primary/60 hover:bg-secondary/50 disabled:opacity-50"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <Briefcase className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-foreground">Advertiser / Hire Account</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Post social media tasks and jobs, advertise your links, and hire freelancers.
                  </p>
                </div>
              </div>
            </button>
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
