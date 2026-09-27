import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLogin } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { Eye, EyeOff, Mail, Lock, ShieldCheck, ArrowLeft, RefreshCw, MessageSquare } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});
type FormData = z.infer<typeof schema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { login } = useAuth();
  const { t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);

  // WhatsApp OTP verification step states
  const [step, setStep] = useState<"credentials" | "whatsapp_otp">("credentials");
  const [otpCode, setOtpCode] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [pendingCredentials, setPendingCredentials] = useState<{ email: string; password: string } | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  // Cooldown countdown for OTP resend
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const loginMutation = useLogin({
    mutation: {
      onSuccess: (data: any) => {
        // If server requires WhatsApp OTP
        if (data?.requiresWhatsAppOtp) {
          const creds = form.getValues();
          setPendingCredentials({ email: creds.email, password: creds.password });
          setMaskedPhone(data.maskedPhone || "your WhatsApp phone");
          setStep("whatsapp_otp");
          setResendCooldown(30);
          toast({
            title: "WhatsApp Security Code Sent",
            description: data.message || "A 6-digit WhatsApp OTP has been sent to your number.",
          });
          return;
        }

        // Standard or completed login
        if (data?.user) {
          const token = data?.token || data?.authToken || data?.accessToken || "token_" + Date.now();
          localStorage.setItem("token", token);
          login(data.user);
          toast({ title: "Welcome back!", description: "Successfully logged in." });

          if (!data.user.isVerified) {
            sessionStorage.setItem("verify_email", data.user.email);
            setLocation("/verify-email");
          } else if (!data.user.profileComplete) {
            setLocation("/setup-profile");
          } else {
            setLocation("/dashboard");
          }
        }
      },
      onError: (err: any) => {
        toast({
          title: "Login failed",
          description: err?.data?.error || err?.message || "Invalid credentials",
          variant: "destructive",
        });
      },
    },
  });

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.trim().length !== 6) {
      toast({
        title: "Invalid Code",
        description: "Please enter the complete 6-digit code received on WhatsApp.",
        variant: "destructive",
      });
      return;
    }
    if (!pendingCredentials) {
      setStep("credentials");
      return;
    }

    loginMutation.mutate({
      data: {
        email: pendingCredentials.email,
        password: pendingCredentials.password,
        otp: otpCode.trim(),
      } as any,
    });
  };

  const handleResendWhatsAppOtp = async () => {
    if (resendCooldown > 0 || !pendingCredentials || isResending) return;
    setIsResending(true);
    try {
      const res = await fetch("/api/auth/login/resend-whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pendingCredentials),
      });
      const data = await res.json();
      if (res.ok) {
        setResendCooldown(45);
        toast({
          title: "Code Resent",
          description: data.message || "A fresh WhatsApp OTP code has been sent.",
        });
      } else {
        toast({
          title: "Resend Failed",
          description: data.error || "Could not resend code. Please try again shortly.",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Network Error",
        description: "Failed to communicate with server.",
        variant: "destructive",
      });
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/">
            <div className="flex items-center justify-center gap-2 cursor-pointer">
              <img src="/favicon.svg" alt="Task Nest" className="w-8 h-8 rounded-lg" />
              <span className="text-white font-black text-2xl tracking-wide">
                Task <span className="text-primary">Nest</span>
              </span>
            </div>
          </Link>
          <h1 className="text-2xl font-bold mt-4 mb-1">
            {step === "whatsapp_otp" ? "WhatsApp Verification" : t("auth.welcomeBack")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {step === "whatsapp_otp"
              ? "Confirm your identity via WhatsApp OTP"
              : t("auth.signInToAccount")}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-8 shadow-xl">
          {step === "credentials" ? (
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit((data) => loginMutation.mutate({ data }))}
                className="space-y-5"
              >
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("auth.emailAddress")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail
                            size={16}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                          />
                          <Input
                            {...field}
                            type="email"
                            placeholder="you@example.com"
                            data-testid="input-email"
                            className="pl-9"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("auth.password")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Lock
                            size={16}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                          />
                          <Input
                            {...field}
                            type={showPassword ? "text" : "password"}
                            placeholder={t("auth.password")}
                            data-testid="input-password"
                            className="pl-9 pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex justify-end">
                  <Link href="/forgot-password">
                    <span className="text-sm text-primary hover:underline cursor-pointer">
                      {t("auth.forgotPassword")}
                    </span>
                  </Link>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-primary text-primary-foreground hover:opacity-90 py-5 font-bold"
                  disabled={loginMutation.isPending}
                  data-testid="button-login-submit"
                >
                  {loginMutation.isPending ? t("auth.signingIn") : t("auth.signIn")}
                </Button>
              </form>
            </Form>
          ) : (
            /* WhatsApp OTP Verification Step */
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-2">
                  <MessageSquare size={24} />
                </div>
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-1">
                  <ShieldCheck size={14} /> Whisper360 WhatsApp 2FA
                </div>
                <p className="text-xs text-muted-foreground">
                  A 6-digit verification code has been dispatched to:
                </p>
                <p className="font-mono font-bold text-sm text-foreground mt-0.5">
                  {maskedPhone}
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                  6-Digit WhatsApp OTP
                </label>
                <Input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  autoFocus
                  className="text-center font-mono text-2xl tracking-[0.5em] font-black h-12 bg-background border-border"
                />
                <p className="text-[11px] text-muted-foreground mt-1.5 text-center">
                  Check your WhatsApp messages for the code from GoldMailer.
                </p>
              </div>

              <Button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-5"
                disabled={otpCode.length !== 6 || loginMutation.isPending}
              >
                {loginMutation.isPending ? "Verifying..." : "Verify & Sign In"}
              </Button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep("credentials");
                    setOtpCode("");
                  }}
                  className="text-muted-foreground hover:text-foreground flex items-center gap-1"
                >
                  <ArrowLeft size={12} /> Back to Password
                </button>

                <button
                  type="button"
                  onClick={handleResendWhatsAppOtp}
                  disabled={resendCooldown > 0 || isResending}
                  className={`flex items-center gap-1 font-medium ${
                    resendCooldown > 0
                      ? "text-muted-foreground cursor-not-allowed"
                      : "text-primary hover:underline cursor-pointer"
                  }`}
                >
                  <RefreshCw size={12} className={isResending ? "animate-spin" : ""} />
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend Code"}
                </button>
              </div>
            </form>
          )}

          {step === "credentials" && (
            <p className="text-center text-sm text-muted-foreground mt-6">
              {t("auth.noAccount")}{" "}
              <Link href="/register">
                <span className="text-primary hover:underline cursor-pointer font-medium">
                  {t("auth.createAccount")}
                </span>
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
