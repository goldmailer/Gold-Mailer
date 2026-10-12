import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLogin } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, Eye, EyeOff, RefreshCw } from "lucide-react";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type FormData = z.infer<typeof schema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [isGoldmailerLoading, setIsGoldmailerLoading] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useLogin({
    mutation: {
      onSuccess: (data: any) => {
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

  const handleGoldmailerLogin = async () => {
    setIsGoldmailerLoading(true);
    try {
      const res = await fetch("/api/auth/goldmailer/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ autoCreate: true }),
      });
      const data = await res.json();
      if (!res.ok || !data?.user) {
        throw new Error(data?.error || "Failed to authenticate with Goldmailer.xyz");
      }
      const token = data.token || "usr_" + Date.now();
      localStorage.setItem("token", token);
      login(data.user);
      toast({
        title: "Connected with Goldmailer.xyz",
        description: "Welcome back! Successfully logged in via Goldmailer.",
      });
      setLocation("/dashboard");
    } catch {
      setLocation("/auth/goldmailer/authorize");
    } finally {
      setIsGoldmailerLoading(false);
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
            {t("auth.welcomeBack")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t("auth.signInToAccount")}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-8 shadow-xl">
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
                className="w-full bg-primary text-primary-foreground hover:opacity-90 py-5 font-bold cursor-pointer"
                disabled={loginMutation.isPending}
                data-testid="button-login-submit"
              >
                {loginMutation.isPending ? t("auth.signingIn") : t("auth.signIn")}
              </Button>
            </form>
          </Form>

          {/* OR Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase font-bold tracking-wider">
              <span className="bg-card px-3 text-muted-foreground">Or continue with</span>
            </div>
          </div>

          {/* Goldmailer Button — Bold & Thick at the Bottom */}
          <Button
            type="button"
            onClick={handleGoldmailerLogin}
            disabled={isGoldmailerLoading}
            className="w-full h-14 font-black text-sm tracking-wider uppercase bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 hover:from-amber-400 hover:via-amber-300 hover:to-yellow-400 text-black border-2 border-amber-300 rounded-xl flex items-center justify-center gap-3 transition-all duration-200 shadow-lg shadow-amber-500/25 active:scale-[0.99] cursor-pointer"
            data-testid="button-goldmailer-oauth"
          >
            {isGoldmailerLoading ? (
              <span className="flex items-center gap-2 text-black font-black">
                <RefreshCw size={18} className="animate-spin" /> Connecting to Goldmailer...
              </span>
            ) : (
              <>
                <Mail className="w-5 h-5 text-black stroke-[2.5]" />
                <span className="font-black text-black">Continue with Goldmailer.xyz</span>
              </>
            )}
          </Button>

          <p className="text-center text-sm text-muted-foreground mt-6">
            {t("auth.noAccount")}{" "}
            <Link href="/register">
              <span className="text-primary hover:underline cursor-pointer font-bold">
                {t("auth.createAccount")}
              </span>
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
