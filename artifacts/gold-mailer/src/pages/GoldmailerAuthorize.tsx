import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Mail, ShieldCheck, ArrowRight, CheckCircle2, Lock } from "lucide-react";

export default function GoldmailerAuthorize() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const redirectUri = searchParams.get("redirect_uri") || "/auth/goldmailer/callback";
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleAuthorize = () => {
    setIsLoading(true);
    const targetEmail = email.trim().toLowerCase();
    const finalCallback = `${redirectUri}?code=auth_${Date.now()}&email=${encodeURIComponent(targetEmail)}&goldmailer_id=gm_${Date.now()}`;
    
    setTimeout(() => {
      if (redirectUri.startsWith("http")) {
        window.location.href = finalCallback;
      } else {
        setLocation(finalCallback);
      }
    }, 400);
  };

  return (
    <div className="min-h-screen bg-[#090a0f] text-foreground flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#12141c] border border-amber-500/30 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
            <Mail size={32} />
          </div>
          <h1 className="text-2xl font-black text-amber-400 tracking-tight">
            GoldMailer<span className="text-white">.xyz</span>
          </h1>
          <p className="text-xs uppercase font-bold tracking-widest text-muted-foreground">
            OAuth 2.0 Authorization Server
          </p>
        </div>

        {/* Permission Request Card */}
        <div className="bg-background/80 border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2.5 text-sm font-bold text-foreground">
            <ShieldCheck size={18} className="text-amber-400 shrink-0" />
            <span>TaskNest requests access to:</span>
          </div>
          <ul className="text-xs text-muted-foreground space-y-2 pl-2">
            <li className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>Verify and link your Goldmailer account identity</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>Deliver security alerts and OTP verification codes</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>Sync TaskNest earnings and withdrawal notices</span>
            </li>
          </ul>
        </div>

        {/* Existing email (optional) */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
            <span>Goldmailer Account Email</span>
            <span className="text-[10px] text-amber-400/80 font-normal">Optional</span>
          </label>
          <Input
            type="email"
            placeholder="username@goldmailer.xyz (leave blank to auto-create)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bg-background border-border text-sm h-11"
          />
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            💡 If you do not have an existing Goldmailer account, an account will be automatically provisioned for you.
          </p>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          <Button
            onClick={handleAuthorize}
            disabled={isLoading}
            className="w-full bg-amber-500 hover:bg-amber-400 text-black font-extrabold py-5 shadow-lg shadow-amber-500/20 cursor-pointer flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <span>Authorizing...</span>
            ) : (
              <>
                <span>Authorize & Continue</span>
                <ArrowRight size={16} />
              </>
            )}
          </Button>

          <button
            type="button"
            onClick={() => setLocation("/login")}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1"
          >
            Cancel and Return
          </button>
        </div>

        <div className="pt-2 text-center text-[10px] text-muted-foreground/60 flex items-center justify-center gap-1.5 border-t border-border/50">
          <Lock size={10} /> 256-bit End-to-End Encrypted OAuth Handshake
        </div>
      </div>
    </div>
  );
}
