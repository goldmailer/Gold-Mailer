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
  Phone,
  MessageSquare,
  ArrowRight,
  ChevronLeft,
} from "lucide-react";
import { CountryCodeSelect } from "@/components/CountryCodeSelect";
import { CountryDialInfo, ALL_COUNTRY_DIAL_CODES } from "@/lib/countryCodes";
import { useAuth } from "@/contexts/AuthContext";

type VerificationStep = "email_code" | "phone_input" | "phone_code";

export default function VerifyEmail() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { refreshUser } = useAuth();

  // Search parameters for initial email or step
  const searchParams = new URLSearchParams(window.location.search);
  const initialEmail = searchParams.get("email") || sessionStorage.getItem("verify_email") || "";
  const initialStep = (searchParams.get("step") as VerificationStep) || "email_code";

  const [step, setStep] = useState<VerificationStep>(initialStep);
  const [email, setEmail] = useState(initialEmail);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [editEmailVal, setEditEmailVal] = useState(initialEmail);

  // Email OTP state
  const [emailCode, setEmailCode] = useState<string[]>(Array(6).fill(""));
  const emailInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const [emailCooldown, setEmailCooldown] = useState(60);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isEmailResending, setIsEmailResending] = useState(false);

  // Phone state
  const [selectedCountry, setSelectedCountry] = useState<CountryDialInfo>(
    ALL_COUNTRY_DIAL_CODES.find((c) => c.code === "US") || ALL_COUNTRY_DIAL_CODES[0]
  );
  const [phoneNumber, setPhoneNumber] = useState("");
  const [fullPhoneFormatted, setFullPhoneFormatted] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false);

  // Phone OTP state
  const [phoneCode, setPhoneCode] = useState<string[]>(Array(6).fill(""));
  const phoneInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const [phoneCooldown, setPhoneCooldown] = useState(60);
  const [isPhoneLoading, setIsPhoneLoading] = useState(false);
  const [isPhoneResending, setIsPhoneResending] = useState(false);

  // Cooldown timers
  useEffect(() => {
    if (emailCooldown <= 0) return;
    const t = setInterval(() => setEmailCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [emailCooldown]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const t = setInterval(() => setPhoneCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [phoneCooldown]);

  // Handle Email OTP input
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
    const targetEmail = (email || editEmailVal).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes("@")) {
      toast({
        title: "Email Required",
        description: "Please specify your registered email address.",
        variant: "destructive",
      });
      setIsEditingEmail(true);
      return;
    }

    const fullCode = emailCode.join("");
    if (fullCode.length !== 6) {
      toast({ title: "Enter the complete 6-digit code", variant: "destructive" });
      return;
    }

    setIsEmailLoading(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: targetEmail, code: fullCode }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to verify email.");
      }

      toast({
        title: "Email Verified!",
        description: "Please verify your WhatsApp phone number to complete human verification.",
      });

      // Transition smoothly to Step 2: Phone number verification
      setStep("phone_input");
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
        title: "Resend Failed",
        description: err.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsEmailResending(false);
    }
  };

  // Send WhatsApp Phone OTP
  const handleSendPhoneOtp = async () => {
    const cleanedNumber = phoneNumber.trim().replace(/[^\d]/g, "");
    if (!cleanedNumber || cleanedNumber.length < 6) {
      toast({
        title: "Valid Phone Number Required",
        description: "Please enter your WhatsApp phone number.",
        variant: "destructive",
      });
      return;
    }

    setIsSendingPhoneOtp(true);
    try {
      const res = await fetch("/api/auth/send-phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          phone: phoneNumber.trim(),
          country: selectedCountry.code,
          dialCode: selectedCountry.dialCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send WhatsApp verification code.");
      }

      setFullPhoneFormatted(data.phone || phoneNumber);
      setMaskedPhone(data.maskedPhone || `${selectedCountry.dialCode} ${phoneNumber}`);
      setPhoneCooldown(60);
      setStep("phone_code");

      toast({
        title: "WhatsApp Code Sent!",
        description: data.message || "Check your WhatsApp for the 6-digit verification code.",
      });
    } catch (err: any) {
      toast({
        title: "Delivery Error",
        description: err.message || "Could not dispatch WhatsApp OTP. Check phone number.",
        variant: "destructive",
      });
    } finally {
      setIsSendingPhoneOtp(false);
    }
  };

  // Handle Phone OTP input
  const handlePhoneCodeChange = (idx: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const next = [...phoneCode];
    next[idx] = val.slice(-1);
    setPhoneCode(next);
    if (val && idx < 5) phoneInputsRef.current[idx + 1]?.focus();
  };

  const handlePhoneKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !phoneCode[idx] && idx > 0) {
      phoneInputsRef.current[idx - 1]?.focus();
    }
  };

  const handlePhonePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    const next = Array(6).fill("").map((_, i) => text[i] || "");
    setPhoneCode(next);
    phoneInputsRef.current[Math.min(text.length, 5)]?.focus();
  };

  // Submit Phone OTP
  const handleVerifyPhone = async () => {
    const fullCode = phoneCode.join("");
    if (fullCode.length !== 6) {
      toast({ title: "Enter the complete 6-digit code", variant: "destructive" });
      return;
    }

    setIsPhoneLoading(true);
    try {
      const res = await fetch("/api/auth/verify-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          phone: fullPhoneFormatted || phoneNumber,
          code: fullCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to verify phone OTP.");
      }

      toast({
        title: "Account Activated!",
        description: "Your email and WhatsApp phone number are verified.",
      });

      await refreshUser();
      sessionStorage.removeItem("verify_email");
      setLocation("/setup-profile");
    } catch (err: any) {
      toast({
        title: "Verification Failed",
        description: err.message || "Invalid or expired WhatsApp OTP code.",
        variant: "destructive",
      });
    } finally {
      setIsPhoneLoading(false);
    }
  };

  // Resend Phone OTP
  const handleResendPhoneOtp = async () => {
    setIsPhoneResending(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          type: "whatsapp",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resend WhatsApp code.");

      setPhoneCooldown(60);
      toast({
        title: "WhatsApp Code Resent",
        description: data.message || "A new 6-digit code was sent to your WhatsApp.",
      });
    } catch (err: any) {
      toast({
        title: "Resend Failed",
        description: err.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsPhoneResending(false);
    }
  };

  const saveEditedEmail = () => {
    const cleaned = editEmailVal.trim().toLowerCase();
    if (cleaned && cleaned.includes("@")) {
      setEmail(cleaned);
      sessionStorage.setItem("verify_email", cleaned);
      setIsEditingEmail(false);
      toast({ title: "Email Updated", description: `Codes will be sent to ${cleaned}` });
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <Link href="/">
            <div className="flex items-center justify-center gap-2.5 cursor-pointer">
              <img src="/favicon.svg" alt="Task Nest" className="w-8 h-8 rounded-lg" />
              <span className="text-white font-black text-2xl tracking-wide">
                Task <span className="text-primary">Nest</span>
              </span>
            </div>
          </Link>
        </div>

        {/* Step Progress Bar */}
        <div className="flex items-center justify-between mb-4 px-2 text-xs font-semibold">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step === "email_code"
                  ? "bg-primary text-primary-foreground"
                  : "bg-emerald-500 text-white"
              }`}
            >
              {step === "email_code" ? "1" : <Check size={14} />}
            </span>
            <span className={step === "email_code" ? "text-foreground" : "text-muted-foreground"}>
              Verify Email
            </span>
          </div>

          <div className="w-12 h-0.5 bg-border rounded-full" />

          <div className="flex items-center gap-1.5">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step !== "email_code"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              2
            </span>
            <span className={step !== "email_code" ? "text-foreground" : "text-muted-foreground"}>
              Verify WhatsApp
            </span>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-xl text-center">
          {/* ═══════════════════════════════════════════════════════ */}
          {/* STEP 1: EMAIL VERIFICATION */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === "email_code" && (
            <div className="space-y-4 animate-in fade-in-0 slide-in-from-right-2 duration-200">
              <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto text-primary">
                <Mail size={28} />
              </div>

              <div>
                <h1 className="text-xl font-bold">Verify Your Email</h1>
                <p className="text-muted-foreground text-xs mt-1">
                  Step 1 of 2: We sent a 6-digit confirmation code to:
                </p>
              </div>

              {/* Target Email Banner */}
              <div className="bg-muted/40 border border-border rounded-xl p-3 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-foreground truncate max-w-[240px]">
                  {email || "your.email@example.com"}
                </span>
                {!isEditingEmail ? (
                  <button
                    onClick={() => setIsEditingEmail(true)}
                    className="text-muted-foreground hover:text-foreground p-1 text-xs flex items-center gap-1"
                    title="Change email"
                  >
                    <Pencil size={12} /> Edit
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <Input
                      type="email"
                      value={editEmailVal}
                      onChange={(e) => setEditEmailVal(e.target.value)}
                      className="text-xs h-7 w-36"
                    />
                    <Button size="sm" onClick={saveEditedEmail} className="h-7 px-2 text-xs">
                      <Check size={12} />
                    </Button>
                  </div>
                )}
              </div>

              {/* 6-Digit OTP inputs */}
              <div className="flex gap-2 justify-center py-2" onPaste={handleEmailPaste}>
                {emailCode.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      emailInputsRef.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleEmailCodeChange(idx, e.target.value)}
                    onKeyDown={(e) => handleEmailKeyDown(idx, e)}
                    data-testid={`input-email-otp-${idx}`}
                    className="w-11 h-13 text-center text-2xl font-bold bg-background border-2 border-input rounded-xl focus:border-primary focus:outline-none transition-colors"
                  />
                ))}
              </div>

              <p className="text-xs text-muted-foreground">
                Code expires in <span className="text-primary font-semibold">10 minutes</span>
              </p>

              <Button
                className="w-full bg-primary text-primary-foreground hover:opacity-90 py-5 font-bold"
                onClick={handleVerifyEmail}
                disabled={isEmailLoading || emailCode.join("").length !== 6}
                data-testid="button-verify-email-submit"
              >
                {isEmailLoading ? "Verifying Email..." : "Verify Email & Continue"}
              </Button>

              <button
                type="button"
                onClick={handleResendEmail}
                disabled={isEmailResending || emailCooldown > 0}
                data-testid="button-resend-email-code"
                className={`flex items-center gap-1.5 text-xs transition-colors mx-auto font-medium ${
                  emailCooldown > 0
                    ? "text-muted-foreground cursor-not-allowed"
                    : "text-muted-foreground hover:text-primary cursor-pointer"
                }`}
              >
                <RefreshCw size={13} className={isEmailResending ? "animate-spin" : ""} />
                <span>
                  {isEmailResending
                    ? "Resending..."
                    : emailCooldown > 0
                    ? `Resend code in ${emailCooldown}s`
                    : "Resend Email Code"}
                </span>
              </button>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* STEP 2A: PHONE NUMBER INPUT WITH COUNTRY DROPDOWN */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === "phone_input" && (
            <div className="space-y-4 animate-in fade-in-0 slide-in-from-right-2 duration-200 text-left">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
                <MessageSquare size={28} />
              </div>

              <div className="text-center">
                <div className="inline-flex items-center gap-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-1.5">
                  <ShieldCheck size={12} /> Step 2: Anti-Spam Human Verification
                </div>
                <h1 className="text-xl font-bold text-foreground">Verify WhatsApp Phone</h1>
                <p className="text-muted-foreground text-xs mt-1">
                  Select your country and enter your WhatsApp phone number to receive your 6-digit verification code.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                  <span>Country & WhatsApp Number</span>
                  <span className="text-[11px] text-muted-foreground">e.g. 08012345678</span>
                </label>

                {/* Country Code Dropdown + Phone Input */}
                <div className="flex items-center gap-2">
                  <CountryCodeSelect
                    value={selectedCountry.code}
                    onChange={(c) => setSelectedCountry(c)}
                  />

                  <div className="relative flex-1">
                    <Phone
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder={selectedCountry.placeholder || "0801 234 5678"}
                      data-testid="input-whatsapp-phone"
                      className="pl-9 font-medium text-sm h-11"
                      autoFocus
                    />
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                  We will send a 6-digit code via WhatsApp from TaskNest (powered by Whisper360).
                </p>
              </div>

              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-5 mt-2"
                onClick={handleSendPhoneOtp}
                disabled={isSendingPhoneOtp || !phoneNumber.trim()}
                data-testid="button-send-whatsapp-code"
              >
                {isSendingPhoneOtp ? (
                  <span className="flex items-center gap-2">
                    <RefreshCw size={15} className="animate-spin" />
                    Sending WhatsApp Code...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Send WhatsApp Verification Code <ArrowRight size={16} />
                  </span>
                )}
              </Button>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* STEP 2B: WHATSAPP OTP ENTRY */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === "phone_code" && (
            <div className="space-y-4 animate-in fade-in-0 slide-in-from-right-2 duration-200">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
                <MessageSquare size={28} />
              </div>

              <div>
                <h1 className="text-xl font-bold">Enter WhatsApp Code</h1>
                <p className="text-muted-foreground text-xs mt-1">
                  We sent a 6-digit security verification code to your WhatsApp:
                </p>
              </div>

              {/* Masked Phone Badge */}
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 flex items-center justify-between text-xs">
                <span className="font-mono font-bold text-foreground">
                  {maskedPhone || phoneNumber}
                </span>
                <button
                  type="button"
                  onClick={() => setStep("phone_input")}
                  className="text-emerald-400 hover:underline flex items-center gap-1 font-medium"
                >
                  <Pencil size={11} /> Change
                </button>
              </div>

              {/* 6-Digit WhatsApp OTP inputs */}
              <div className="flex gap-2 justify-center py-2" onPaste={handlePhonePaste}>
                {phoneCode.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      phoneInputsRef.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handlePhoneCodeChange(idx, e.target.value)}
                    onKeyDown={(e) => handlePhoneKeyDown(idx, e)}
                    data-testid={`input-whatsapp-otp-${idx}`}
                    className="w-11 h-13 text-center text-2xl font-bold bg-background border-2 border-emerald-500/50 focus:border-emerald-500 focus:outline-none transition-colors"
                  />
                ))}
              </div>

              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-5"
                onClick={handleVerifyPhone}
                disabled={isPhoneLoading || phoneCode.join("").length !== 6}
                data-testid="button-verify-phone-submit"
              >
                {isPhoneLoading ? "Activating Account..." : "Verify WhatsApp & Activate"}
              </Button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setStep("phone_input")}
                  className="text-muted-foreground hover:text-foreground flex items-center gap-1"
                >
                  <ChevronLeft size={13} /> Re-enter Phone
                </button>

                <button
                  type="button"
                  onClick={handleResendPhoneOtp}
                  disabled={isPhoneResending || phoneCooldown > 0}
                  data-testid="button-resend-whatsapp-code"
                  className={`flex items-center gap-1.5 font-medium ${
                    phoneCooldown > 0
                      ? "text-muted-foreground cursor-not-allowed"
                      : "text-emerald-400 hover:underline cursor-pointer"
                  }`}
                >
                  <RefreshCw size={13} className={isPhoneResending ? "animate-spin" : ""} />
                  <span>
                    {isPhoneResending
                      ? "Resending..."
                      : phoneCooldown > 0
                      ? `Resend in ${phoneCooldown}s`
                      : "Resend WhatsApp Code"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
