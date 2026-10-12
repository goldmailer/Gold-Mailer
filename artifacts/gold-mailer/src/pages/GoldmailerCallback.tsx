import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Mail, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GoldmailerCallback() {
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const handleAuth = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code") || "";
        const goldmailerId = params.get("goldmailer_id") || params.get("id") || "";
        const email = params.get("email") || "";
        const goldmailerEmail = params.get("goldmailer_email") || email;

        const res = await fetch("/api/auth/goldmailer/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            code,
            goldmailerId,
            email,
            goldmailerEmail,
            autoCreate: true,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.user) {
          throw new Error(data?.error || "Failed to authenticate with Goldmailer.xyz");
        }

        const token = data.token || "usr_" + Date.now();
        localStorage.setItem("token", token);
        login(data.user);

        setStatus("success");
        toast({
          title: "Connected with Goldmailer.xyz",
          description: "All notifications and security alerts are routed to your Goldmailer account.",
        });

        setTimeout(() => {
          if (!data.user.isVerified) {
            sessionStorage.setItem("verify_email", data.user.email);
            setLocation("/verify-email");
          } else if (!data.user.profileComplete) {
            setLocation("/setup-profile");
          } else {
            setLocation("/dashboard");
          }
        }, 800);
      } catch (err: any) {
        console.error("Goldmailer OAuth callback error:", err);
        setStatus("error");
        setErrorMsg(err?.message || "Authentication failed");
        toast({
          title: "Goldmailer Authentication Error",
          description: err?.message || "Could not complete authentication.",
          variant: "destructive",
        });
      }
    };

    handleAuth();
  }, [login, setLocation, toast]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl p-8 shadow-xl text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto shadow-inner">
          <Mail size={32} />
        </div>

        {status === "loading" && (
          <div className="space-y-3">
            <h1 className="text-xl font-bold text-foreground">
              Authenticating with Goldmailer.xyz
            </h1>
            <p className="text-xs text-muted-foreground">
              Verifying your credentials and linking your notification inbox...
            </p>
            <div className="flex items-center justify-center gap-2 text-xs text-amber-400 font-medium pt-2">
              <RefreshCw size={14} className="animate-spin" /> Completing secure handshake...
            </div>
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
              Redirecting you to your account dashboard...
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
              {errorMsg || "An error occurred while connecting with Goldmailer.xyz"}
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
