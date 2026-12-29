import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Check, Sparkles, User, Mail, ShieldCheck, ArrowRight, Loader2, AtSign } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export default function ConfirmUsername() {
  const { user, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    if (user?.username) {
      setUsername(user.username);
    } else if (user?.firstName) {
      const clean = user.firstName.toLowerCase().replace(/[^a-z0-9]/g, "");
      setUsername(`${clean || "user"}_${Math.floor(1000 + Math.random() * 9000)}`);
    } else if (user?.email) {
      const clean = user.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      setUsername(`${clean || "user"}_${Math.floor(1000 + Math.random() * 9000)}`);
    }
  }, [user]);

  const getHeaders = () => {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("adminToken") ||
      localStorage.getItem("authToken") ||
      "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const handleUsernameChange = (val: string) => {
    const formatted = val.toLowerCase().replace(/[^a-z0-9_]/g, "");
    setUsername(formatted);
    if (formatted.length < 3) {
      setValidationError("Username must be at least 3 characters");
    } else if (formatted.length > 25) {
      setValidationError("Username cannot exceed 25 characters");
    } else {
      setValidationError("");
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || username.length < 3) {
      setValidationError("Please enter a valid username (at least 3 characters)");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/user/update-social-profile", {
        method: "POST",
        credentials: "include",
        headers: getHeaders(),
        body: JSON.stringify({
          username: username.trim(),
          bio: bio.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to confirm username");

      toast({
        title: "Profile Setup Complete!",
        description: `Welcome to PayGigs, @${username}! Your Goldmailer credentials are fully linked.`,
      });

      await refreshUser();
      setLocation(user?.accountType === "advertiser" ? "/advertiser-dashboard" : "/earner-dashboard", { replace: true });
    } catch (err: any) {
      toast({
        title: "Could not set username",
        description: err.message || "Username may already be in use.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-card border border-[#27272a] p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-400/10">
            <Sparkles size={28} />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            Confirm Your Username
          </h1>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            You've signed in with <span className="text-amber-400 font-bold">GoldMailer</span>. Choose your unique PayGigs handle to get started.
          </p>
        </div>

        {/* Goldmailer Sync Info Card */}
        <div className="bg-[#18181b] border border-[#27272a] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-[#27272a]">
            <span className="text-muted-foreground flex items-center gap-1.5 font-medium">
              <Mail size={13} className="text-amber-400" /> Synced Account
            </span>
            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-300 border border-amber-400/20">
              Goldmailer Verified
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-400 to-sky-600 p-0.5">
              <div className="w-full h-full rounded-full bg-card flex items-center justify-center font-black text-amber-300 text-sm">
                {(user?.firstName || user?.email || "U").charAt(0).toUpperCase()}
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground truncate">
                {user?.firstName ? `${user.firstName} ${user.lastName || ""}`.trim() : user?.email?.split("@")[0] || "Goldmailer User"}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
            </div>
          </div>
        </div>

        {/* Username form */}
        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center justify-between">
              <span>PayGigs Username</span>
              <span className="text-[10px] text-muted-foreground font-normal">letters, numbers, _</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                <AtSign size={15} />
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => handleUsernameChange(e.target.value)}
                placeholder="your_username"
                maxLength={25}
                required
                className="w-full bg-[#18181b] border border-[#27272a] rounded-xl pl-9 pr-3.5 py-3 text-sm text-foreground placeholder-zinc-500 focus:outline-none focus:border-primary transition-colors font-medium"
              />
            </div>
            {validationError ? (
              <p className="text-[11px] text-red-400 font-medium">{validationError}</p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Your profile will be available at paygigs.online/@{username || "username"}
              </p>
            )}
          </div>

          {/* Bio (Optional) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground">
              Short Bio (Optional)
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell others what you do or offer..."
              rows={2}
              maxLength={160}
              className="w-full bg-[#18181b] border border-[#27272a] rounded-xl p-3 text-xs text-foreground placeholder-zinc-500 focus:outline-none focus:border-primary transition-colors resize-none"
            />
          </div>

          {/* Submit button */}
          <button
            type="submit"
            disabled={submitting || Boolean(validationError) || !username}
            className="w-full bg-primary hover:bg-sky-600 disabled:opacity-50 text-primary-foreground py-3.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-primary/20"
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Setting Up...
              </>
            ) : (
              <>
                Confirm & Enter PayGigs <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={() => setLocation(user?.accountType === "advertiser" ? "/advertiser-dashboard" : "/earner-dashboard", { replace: true })}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Keep default handle and go to Dashboard &rarr;
          </button>
        </div>
      </div>
    </div>
  );
}
