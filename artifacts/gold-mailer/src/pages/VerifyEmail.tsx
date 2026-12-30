import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Mail,
  ShieldCheck,
  RefreshCw,
  Pencil,
  Check,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export default function VerifyEmail() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { login, refreshUser } = useAuth();

  const searchParams = new URLSearchParams(window.location.search);
  const initialEmail =
    searchParams.get("email") ||
    sessionStorage.getItem("verify_email") ||
    sessionStorage.getItem("verifyEmail") ||
    "";

  const [email, setEmail] = useState(initialEmail);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [editEmailVal, setEditEmailVal] = useState(initialEmail);

  // Email OTP state
  const [emailCode, setEmailCode] = useState<string[]>(Array(6).fill(""));
  const emailInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const [emailCooldown, setEmailCooldown] = useState(60);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isEmailResending, setIsEmailResending] = useState(false);

  // Cooldown countdown timer
  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = setInterval(() => {
      setEmailCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailCooldown]);

  // Handle OTP inputs
  const handleEmailCodeChange = (idx: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const next = [...emailCode];
    next[idx] = val.slice(-1);
    setEmailCode(next);
    if (val && idx < 5) emailInputsRef.current[idx + 1]?.focus();
  };

  const handleEmailKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !emailCode[idx] && idx > 0) {
      emailInputsRef.current[idx - 1]?.focus();
    }
  };

  const handleEmailPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    const next = Array(6).fill("").map((_, i) => text[i] || "");
    setEmailCode(next);
    emailInputsRef.current[Math.min(text.length, 5)]?.focus();
  };

  // Submit Email OTP
  const handleVerifyEmail = async () => {
    const fullCode = emailCode.join("");
    if (fullCode.length !== 6) {
      toast({ title: "Enter the complete 6-digit code", variant: "destructive" });
      return;
    }
    const targetEmail = (email || editEmailVal).trim().toLowerCase();
    if (!targetEmail) {
      toast({ title: "Email is missing", description: "Please enter your email", variant: "destructive" });
      return;
    }

    setIsEmailLoading(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: targetEmail, code: fullCode, accountType: sessionStorage.getItem("pendingAccountType") || localStorage.getItem("pendingAccountType") || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to verify email.");
      }

      toast({
        title: "Account Activated!",
        description: "Your email is verified successfully.",
      });

      if (data.user) {
        login(data.user, data.token);
      } else {
        if (data.token) localStorage.setItem("token", data.token);
        await refreshUser?.();
      }
      sessionStorage.removeItem("verify_email");
      sessionStorage.removeItem("verifyEmail");
      const savedType = data?.user?.accountType || sessionStorage.getItem("pendingAccountType") || localStorage.getItem("pendingAccountType");
      if (savedType === "freelancer") {
        setLocation("/freelancer/setup", { replace: true });
      } else {
        setLocation("/setup-profile", { replace: true });
      }
    } catch (err: any) {
      toast({
        title: "Verification Failed",
        description: err.message || "Invalid or expired code. Please request a new code.",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  // Resend Email OTP
  const handleResendEmail = async () => {
    const targetEmail = (email || editEmailVal).trim().toLowerCase();
    if (!targetEmail) return;
    setIsEmailResending(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: targetEmail, type: "email" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resend");
      setEmailCooldown(60);
      toast({
        title: "Code Dispatched",
        description: data.message || "A new 6-digit code was sent to your email.",
      });
    } catch (err: any) {
      toast({
        title: "Could not resend",
        description: err.message || "Please wait before requesting another code.",
        variant: "destructive",
      });
    } finally {
      setIsEmailResending(false);
    }
  };

  const handleSaveEmail = () => {
    if (!editEmailVal.trim() || !editEmailVal.includes("@")) {
      toast({ title: "Enter a valid email", variant: "destructive" });
      return;
    }
    setEmail(editEmailVal.trim().toLowerCase());
    setIsEditingEmail(false);
    sessionStorage.setItem("verify_email", editEmailVal.trim().toLowerCase());
    handleResendEmail();
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <Link href="/">
            <div className="flex items-center justify-center gap-2 cursor-pointer">
              <img src="/favicon.svg?v=paygigs2" alt="PayGigs" className="w-8 h-8 rounded-lg" />
              <span className="text-foreground font-black text-2xl tracking-wide">
                Pay<span className="text-primary">Gigs</span>
              </span>
            </div>
          </Link>
        </div>

        {/* Main Card */}
        <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-primary/20 text-primary flex items-center justify-center mx-auto">
              <Mail size={24} />
            </div>
            <h1 className="text-xl font-bold text-foreground">Verify Your Email</h1>
            <p className="text-xs text-muted-foreground">
              We sent a 6-digit verification code to activate your account.
            </p>
          </div>

          {/* Email badge / edit */}
          <div className="bg-muted/40 border border-border rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Mail size={16} className="text-muted-foreground shrink-0" />
              {isEditingEmail ? (
                <Input
                  value={editEmailVal}
                  onChange={(e) => setEditEmailVal(e.target.value)}
                  className="h-7 text-xs font-mono"
                  placeholder="Enter email"
                  autoFocus
                />
              ) : (
                <span className="text-xs font-mono text-foreground truncate">
                  {email || "No email specified"}
                </span>
              )}
            </div>
            {isEditingEmail ? (
              <Button size="sm" className="h-7 px-2.5 text-xs font-bold" onClick={handleSaveEmail}>
                <Check size={14} className="mr-1" /> Save
              </Button>
            ) : (
              <button
                onClick={() => {
                  setEditEmailVal(email);
                  setIsEditingEmail(true);
                }}
                className="text-xs text-primary hover:underline flex items-center gap-1 font-medium shrink-0"
              >
                <Pencil size={12} /> Edit
              </button>
            )}
          </div>

          {/* 6-Digit OTP inputs */}
          <div className="space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block text-center">
              Enter 6-Digit Code
            </label>
            <div className="flex justify-between gap-2">
              {emailCode.map((val, idx) => (
                <input
                  key={idx}
                  ref={(el) => (emailInputsRef.current[idx] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={val}
                  onChange={(e) => handleEmailCodeChange(idx, e.target.value)}
                  onKeyDown={(e) => handleEmailKeyDown(idx, e)}
                  onPaste={handleEmailPaste}
                  className="w-12 h-14 text-center text-xl font-mono font-bold bg-background border-2 border-border rounded-xl focus:border-primary focus:outline-none transition-colors"
                  data-testid={`input-otp-${idx}`}
                  autoFocus={idx === 0}
                />
              ))}
            </div>
          </div>

          {/* Verify button */}
          <Button
            className="w-full bg-primary text-primary-foreground hover:opacity-90 font-bold py-5"
            onClick={handleVerifyEmail}
            disabled={isEmailLoading || emailCode.join("").length !== 6}
            data-testid="button-verify-code"
          >
            {isEmailLoading ? (
              <span className="flex items-center gap-2">
                <RefreshCw size={16} className="animate-spin" /> Verifying...
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                Verify & Activate Account <ArrowRight size={16} />
              </span>
            )}
          </Button>

          {/* Resend actions */}
          <div className="pt-2 text-center text-xs text-muted-foreground space-y-2 border-t border-border">
            <p>Didn't receive the email? Check your spam/junk folder or request a new code.</p>
            <button
              onClick={handleResendEmail}
              disabled={emailCooldown > 0 || isEmailResending}
              className={`font-semibold transition-colors flex items-center justify-center gap-1.5 mx-auto ${
                emailCooldown > 0
                  ? "text-muted-foreground cursor-not-allowed"
                  : "text-primary hover:underline cursor-pointer"
              }`}
              data-testid="button-resend-code"
            >
              <RefreshCw size={12} className={isEmailResending ? "animate-spin" : ""} />
              {isEmailResending
                ? "Sending code..."
                : emailCooldown > 0
                ? `Resend available in ${emailCooldown}s`
                : "Resend Verification Code"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
