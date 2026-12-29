import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageContext";
import { SUPPORTED_LANGUAGES, LANGUAGE_NAMES } from "@/i18n/LanguageContext";
import { ALL_COUNTRIES } from "@/lib/countries";
import { User, Mail, Lock, Globe, Eye, EyeOff, ShieldCheck, CheckCircle2, Clock, AlertTriangle, MessageSquare, LogOut, Share2, ExternalLink, UserX, Loader2, RefreshCw, Bell, BellRing, Send } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import {
  getBrowserPushPermission,
  getExistingPushSubscription,
  subscribeToTaskNestPush,
  unsubscribeFromTaskNestPush,
  sendTestTaskNestPush,
  isWebPushSupported,
} from "@/hooks/useNotifications";

export default function Settings() {
  const { user, login, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { language, setLanguage, t } = useLanguage();

  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    age: "",
    country: "NG",
    gender: "",
  });

  const [profileChannel] = useState<"email">("email");
  const [profileOtp, setProfileOtp] = useState("");
  const [profileOtpSent, setProfileOtpSent] = useState(false);
  const [sendingProfileOtp, setSendingProfileOtp] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [emailForm, setEmailForm] = useState({ newEmail: "" });
  const [emailChannel] = useState<"email">("email");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "" });
  const [pwChannel] = useState<"email">("email");
  const [pwOtp, setPwOtp] = useState("");
  const [pwOtpSent, setPwOtpSent] = useState(false);
  const [sendingPwOtp, setSendingPwOtp] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  // Blocked users management state
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [loadingBlocks, setLoadingBlocks] = useState(false);
  const [unblockingId, setUnblockingId] = useState<number | null>(null);

  const fetchBlockedUsers = async () => {
    setLoadingBlocks(true);
    try {
      const res = await fetch("/api/user/blocks", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setBlockedUsers(Array.isArray(data) ? data : []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingBlocks(false);
    }
  };

  // Email Notification Preferences state
  const [emailPrefs, setEmailPrefs] = useState({
    newSurveyAlert: true,
    newTaskAlert: true,
    dailyWorldNews: true,
    dailyUpdate: true,
  });
  const [loadingEmailPrefs, setLoadingEmailPrefs] = useState(false);
  const [savingEmailPrefs, setSavingEmailPrefs] = useState(false);

  const fetchEmailPrefs = async () => {
    setLoadingEmailPrefs(true);
    try {
      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        localStorage.getItem("access_token") ||
        "";
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/user/email-preferences", { credentials: "include", headers });
      if (res.ok) {
        const data = await res.json();
        setEmailPrefs({
          newSurveyAlert: data.newSurveyAlert !== false,
          newTaskAlert: data.newTaskAlert !== false,
          dailyWorldNews: data.dailyWorldNews !== false,
          dailyUpdate: data.dailyUpdate !== false,
        });
      }
    } catch {
      // ignore
    } finally {
      setLoadingEmailPrefs(false);
    }
  };

  const saveEmailPrefs = async () => {
    setSavingEmailPrefs(true);
    try {
      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        localStorage.getItem("access_token") ||
        "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch("/api/user/email-preferences", {
        method: "PUT",
        credentials: "include",
        headers,
        body: JSON.stringify(emailPrefs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: "Save failed", description: data.error || "Could not update notification preferences", variant: "destructive" });
        return;
      }
      toast({ title: "Notification preferences saved", description: "Your survey, tasks & jobs, and daily world news email alerts are updated." });
    } catch {
      toast({ title: "Network error", description: "Failed to save email preferences", variant: "destructive" });
    } finally {
      setSavingEmailPrefs(false);
    }
  };

  // Browser & App Push Notification state
  const [pushPerm, setPushPerm] = useState<string>(() => getBrowserPushPermission());
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTestSending, setPushTestSending] = useState(false);

  const refreshPushState = async () => {
    setPushPerm(getBrowserPushPermission());
    try {
      const sub = await getExistingPushSubscription();
      setPushSubscribed(Boolean(sub));
    } catch {
      setPushSubscribed(false);
    }
  };

  useEffect(() => {
    fetchBlockedUsers();
    fetchEmailPrefs();
    refreshPushState();
  }, []);

  const handleEnablePush = async () => {
    setPushBusy(true);
    const res = await subscribeToTaskNestPush(user?.id);
    setPushBusy(false);
    setPushPerm(res.permission);
    if (res.ok) {
      setPushSubscribed(true);
      toast({ title: "Push Notifications Enabled", description: "You will now receive instant alerts for new tasks, surveys, news, and account updates." });
    } else {
      toast({ title: "Could not enable push", description: res.error || "Please allow notifications in your browser settings.", variant: "destructive" });
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    await unsubscribeFromTaskNestPush();
    setPushSubscribed(false);
    setPushBusy(false);
    toast({ title: "Push Notifications Paused", description: "This device will no longer receive background push alerts." });
  };

  const handleTestPush = async () => {
    setPushTestSending(true);
    const res = await sendTestTaskNestPush();
    setPushTestSending(false);
    if (res.ok) {
      toast({ title: "Test Push Sent!", description: res.message });
    } else {
      toast({ title: "Test Push Failed", description: res.message, variant: "destructive" });
    }
  };

  const handleUnblock = async (blockedUserId: number, username: string) => {
    setUnblockingId(blockedUserId);
    try {
      const res = await fetch("/api/user/unblock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ targetUserId: blockedUserId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to unblock", description: data.error, variant: "destructive" });
        return;
      }
      toast({ title: "User Unblocked", description: `@${username} has been unblocked.` });
      setBlockedUsers((prev) => prev.filter((b) => b.blockedId !== blockedUserId));
    } catch {
      toast({ title: "Error", description: "Failed to unblock user", variant: "destructive" });
    } finally {
      setUnblockingId(null);
    }
  };

  useEffect(() => {
    if (user) {
      setProfileForm({
        firstName: user.firstName ?? "",
        lastName: user.lastName ?? "",
        age: user.age ? String(user.age) : "",
        country: user.country ?? "NG",
        gender: (user as any).gender ?? "",
      });
    }
  }, [user?.id, user?.firstName, user?.lastName, user?.age, user?.country]);

  // Check 30-day cooldown for name & age edits
  const nameAgeUpdatedAt = (user as any)?.nameAgeUpdatedAt ? new Date((user as any).nameAgeUpdatedAt).getTime() : 0;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const elapsed = Date.now() - nameAgeUpdatedAt;
  const isNameAgeLocked = nameAgeUpdatedAt > 0 && elapsed < thirtyDaysMs;
  const daysRemaining = Math.max(1, Math.ceil((thirtyDaysMs - elapsed) / (24 * 60 * 60 * 1000)));

  // Send OTP handler
  const sendOtp = async (
    targetType: "profile" | "email" | "password",
    channel: "email",
    extraData?: { newEmail?: string }
  ) => {
    try {
      const res = await fetch("/api/user/request-update-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          channel,
          targetType,
          newEmail: extraData?.newEmail,
          newPhone: (user as any)?.whatsapp || user?.phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to send code", description: data.error || "Please try again", variant: "destructive" });
        return false;
      }
      toast({
        title: "Verification Code Sent!",
        description: data.message || "Code sent to your email",
      });
      return true;
    } catch {
      toast({ title: "Network error", description: "Could not send verification code", variant: "destructive" });
      return false;
    }
  };

  const handleSendProfileOtp = async () => {
    if (!profileForm.firstName.trim() || !profileForm.lastName.trim()) {
      toast({ title: "Please enter first and last name", variant: "destructive" });
      return;
    }
    setSendingProfileOtp(true);
    const ok = await sendOtp("profile", profileChannel);
    setSendingProfileOtp(false);
    if (ok) setProfileOtpSent(true);
  };

  const handleProfileSave = async () => {
    if (!profileForm.firstName.trim() || !profileForm.lastName.trim()) {
      toast({ title: "Name required", description: "First and last name are required", variant: "destructive" });
      return;
    }
    if (!profileOtp.trim()) {
      toast({ title: "Verification code required", description: "Please enter the 6-digit code sent to your email", variant: "destructive" });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          firstName: profileForm.firstName.trim(),
          lastName: profileForm.lastName.trim(),
          age: profileForm.age ? parseInt(profileForm.age) : null,
          country: profileForm.country,
          gender: profileForm.gender,
          code: profileOtp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: data.error || "Failed to update profile", variant: "destructive" });
      } else {
        toast({ title: "Profile updated!", description: "Your profile has been saved." });
        login(data);
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        setProfileOtp("");
        setProfileOtpSent(false);
      }
    } catch {
      toast({ title: "Network error", description: "Could not save profile", variant: "destructive" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendEmailOtp = async () => {
    if (!emailForm.newEmail || !emailForm.newEmail.includes("@")) {
      toast({ title: "Enter a valid email", variant: "destructive" });
      return;
    }
    setSendingEmailOtp(true);
    const ok = await sendOtp("email", emailChannel, { newEmail: emailForm.newEmail });
    setSendingEmailOtp(false);
    if (ok) setEmailOtpSent(true);
  };

  const handleEmailSave = async () => {
    if (!emailForm.newEmail || !emailOtp.trim()) {
      toast({ title: "Missing fields", description: "Please provide new email and verification code", variant: "destructive" });
      return;
    }
    setSavingEmail(true);
    try {
      const res = await fetch("/api/user/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          newEmail: emailForm.newEmail.trim(),
          code: emailOtp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Email update failed", description: data.error, variant: "destructive" });
      } else {
        toast({ title: "Email updated successfully!", description: "Please use your new email next time you sign in." });
        if (user) login({ ...user, email: emailForm.newEmail.trim() });
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        setEmailForm({ newEmail: "" });
        setEmailOtp("");
        setEmailOtpSent(false);
      }
    } catch {
      toast({ title: "Network error", description: "Could not update email", variant: "destructive" });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSendPwOtp = async () => {
    if (!pwForm.currentPassword || !pwForm.newPassword) {
      toast({ title: "Enter current and new passwords first", variant: "destructive" });
      return;
    }
    if (pwForm.newPassword.length < 6) {
      toast({ title: "Password too short", description: "New password must be at least 6 characters", variant: "destructive" });
      return;
    }
    setSendingPwOtp(true);
    const ok = await sendOtp("password", pwChannel);
    setSendingPwOtp(false);
    if (ok) setPwOtpSent(true);
  };

  const handlePwSave = async () => {
    if (!pwForm.currentPassword || !pwForm.newPassword || !pwOtp.trim()) {
      toast({ title: "Missing fields", description: "Provide current password, new password, and verification code", variant: "destructive" });
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch("/api/user/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
          code: pwOtp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Password change failed", description: data.error, variant: "destructive" });
      } else {
        toast({ title: "Password changed successfully!", description: "Your account is secure with your new password." });
        setPwForm({ currentPassword: "", newPassword: "" });
        setPwOtp("");
        setPwOtpSent(false);
      }
    } catch {
      toast({ title: "Network error", description: "Could not change password", variant: "destructive" });
    } finally {
      setSavingPw(false);
    }
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || user.email[0].toUpperCase()
    : "?";

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="pt-20 pb-28 max-w-2xl mx-auto px-4 sm:pl-16">
        <h1 className="text-2xl font-black mb-1">{t("settings.title") || "Settings"}</h1>
        <p className="text-muted-foreground text-sm mb-6">
          {t("settings.subtitle") || "Manage your account, verification options, security and preferences"}
        </p>

        {/* Appearance / Theme */}
        <div className="bg-card border border-border rounded-2xl p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-sm text-foreground">Appearance</h2>
            <p className="text-xs text-muted-foreground">Choose Light, Dark, or follow your device System theme automatically.</p>
          </div>
          <ThemeToggle />
        </div>

        {/* User Card */}
        <div className="bg-card border border-border rounded-2xl p-5 mb-6 flex items-center gap-4">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="avatar" className="w-14 h-14 rounded-2xl object-cover ring-2 ring-primary/40" />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-primary/20 text-primary font-black text-xl flex items-center justify-center">
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-foreground">
                {user?.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : "Account"}
              </span>
              {user?.isVerified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                  <CheckCircle2 size={11} /> Verified
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            {user?.phone && (
              <p className="text-xs text-muted-foreground font-mono mt-0.5">Phone: +{user.phone}</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Language selector */}
          <div className="bg-card border border-border rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                <Globe size={18} className="text-primary" />
              </div>
              <div>
                <h2 className="font-bold">{t("settings.language") || "Language"}</h2>
                <p className="text-xs text-muted-foreground">{t("settings.languageSubtitle") || "Select interface language"}</p>
              </div>
            </div>
            <Select
              value={language}
              onValueChange={(val) => {
                setLanguage(val as any);
                toast({ title: t("settings.languageSaved") || "Language saved" });
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <SelectItem key={lang} value={lang}>
                    {LANGUAGE_NAMES[lang]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Profile details */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                <User size={18} className="text-primary" />
              </div>
              <div>
                <h2 className="font-bold">{t("settings.profileDetails") || "Profile Details"}</h2>
                <p className="text-xs text-muted-foreground">{t("settings.profileSubtitle") || "Name, age, country and personal information"}</p>
              </div>
            </div>

            {/* Rule Notice */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-primary">
                <ShieldCheck size={16} />
                <span>Security Notice & Monthly Limit</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                • <strong>Monthly Limit:</strong> You can only edit your name and age <strong>once every month (30 days)</strong>.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                • <strong>Bank Match:</strong> Your registered profile name <strong>must match your bank withdrawal account name</strong> exactly.
              </p>
              {isNameAgeLocked && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 font-bold text-xs">
                  <Clock size={13} />
                  <span>Name & Age locked for next {daysRemaining} day(s)</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">
                  First Name {isNameAgeLocked && <span className="text-amber-400">(Locked 30d)</span>}
                </label>
                <Input
                  value={profileForm.firstName}
                  disabled={isNameAgeLocked}
                  onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })}
                  placeholder="First name"
                />
              </div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">
                  Last Name {isNameAgeLocked && <span className="text-amber-400">(Locked 30d)</span>}
                </label>
                <Input
                  value={profileForm.lastName}
                  disabled={isNameAgeLocked}
                  onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })}
                  placeholder="Last name"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">
                  Age {isNameAgeLocked && <span className="text-amber-400">(Locked 30d)</span>}
                </label>
                <Input
                  type="number"
                  min="13"
                  max="120"
                  value={profileForm.age}
                  disabled={isNameAgeLocked}
                  onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
                  placeholder="e.g. 24"
                />
              </div>
              <div>
                <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">Gender</label>
                <Select
                  value={profileForm.gender || "prefer_not_to_say"}
                  onValueChange={(val) => setProfileForm({ ...profileForm, gender: val })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                    <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">Country</label>
              <Select
                value={profileForm.country}
                onValueChange={(val) => setProfileForm({ ...profileForm, country: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select country" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {ALL_COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* OTP Verification Method Selector */}
            <div className="pt-2 border-t border-border space-y-3">
              <label className="text-xs font-bold text-foreground block">
                Receive Verification Code via:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setProfileChannel("email")}
                  className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    profileChannel === "email"
                      ? "bg-primary/15 border-primary text-primary"
                      : "bg-muted/40 border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mail size={14} /> Gmail (Email)
                </button>

              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSendProfileOtp}
                  disabled={sendingProfileOtp}
                  className="flex-1 font-bold border-border"
                >
                  {sendingProfileOtp ? "Sending Code..." : profileOtpSent ? "Resend 6-Digit Code" : "Send Verification Code"}
                </Button>
              </div>

              {profileOtpSent && (
                <div className="space-y-2 animate-in fade-in">
                  <Input
                    type="text"
                    maxLength={6}
                    value={profileOtp}
                    onChange={(e) => setProfileOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="font-mono text-center tracking-widest text-lg font-bold"
                  />
                  <p className="text-[11px] text-muted-foreground text-center">
                    Check your email (and PayGigs inbox) for the verification code.
                  </p>
                </div>
              )}

              <Button
                className="w-full bg-[#00ff88] text-black hover:bg-[#00dd77] font-black h-11 rounded-xl shadow-lg cursor-pointer"
                onClick={handleProfileSave}
                disabled={savingProfile || !profileOtpSent || profileOtp.length < 6}
              >
                {savingProfile ? "Verifying & Saving..." : "Verify & Save Profile"}
              </Button>
            </div>
          </div>

          {/* Link Social Media Card */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                  <Share2 size={18} />
                </div>
                <div>
                  <h2 className="font-bold flex items-center gap-2">
                    Link Social Media
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30">
                      PayGigs
                    </span>
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Connect Instagram, TikTok, YouTube, Twitter/X, Telegram, and 10+ platforms with automated bio code verification
                  </p>
                </div>
              </div>

              <Link
                href="/profile"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold text-xs shadow-md transition-all shrink-0 cursor-pointer"
              >
                Manage Social Accounts <ExternalLink size={13} />
              </Link>
            </div>
          </div>

          {/* Push Notifications (Device & App Alerts) Card */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                  <BellRing size={18} />
                </div>
                <div>
                  <h2 className="font-bold flex items-center gap-2">
                    PayGigs Push Notifications
                    {pushPerm === "granted" && pushSubscribed ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30">
                        Active on Device
                      </span>
                    ) : pushPerm === "denied" ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                        Blocked in Browser
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                        Not Enabled
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Instant background device alerts for new tasks, microjobs, live surveys, world news &amp; wallet updates
                  </p>
                </div>
              </div>
            </div>

            {pushPerm === "unsupported" ? (
              <p className="text-xs text-muted-foreground rounded-xl border border-border bg-muted/30 p-3">
                Push notifications are not supported by this browser. Try opening PayGigs in Chrome, Edge, Safari (installed PWA), or the Android app.
              </p>
            ) : pushPerm === "denied" ? (
              <p className="text-xs text-amber-400 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                Browser notifications are blocked for this site. Enable Notifications in your browser site settings and refresh to activate PayGigs push alerts.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!pushSubscribed || pushPerm !== "granted" ? (
                  <Button
                    type="button"
                    disabled={pushBusy || !isWebPushSupported()}
                    onClick={handleEnablePush}
                    className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-9 px-5 rounded-xl cursor-pointer gap-1.5"
                  >
                    <BellRing size={14} /> {pushBusy ? "Enabling..." : "Enable Push Notifications"}
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      disabled={pushTestSending}
                      onClick={handleTestPush}
                      className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-9 px-4 rounded-xl cursor-pointer gap-1.5"
                    >
                      <Send size={13} /> {pushTestSending ? "Sending Test..." : "Send Test Push"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pushBusy}
                      onClick={handleDisablePush}
                      className="border-border text-xs font-bold h-9 px-4 rounded-xl cursor-pointer"
                    >
                      {pushBusy ? "Updating..." : "Disable on This Device"}
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Email Notifications & Daily Digest Card */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                <Bell size={18} />
              </div>
              <div>
                <h2 className="font-bold">Email Notifications & Daily Digest</h2>
                <p className="text-xs text-muted-foreground">
                  Choose which alerts PayGigs sends to {user?.email}
                </p>
              </div>
            </div>

            {loadingEmailPrefs ? (
              <div className="py-4 text-xs text-muted-foreground flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-primary" /> Loading email preferences...
              </div>
            ) : (
              <div className="space-y-3">
                {[
                  {
                    key: "newSurveyAlert" as const,
                    title: "New Survey Notifications",
                    desc: "Get notified by email whenever high-paying surveys from CPX Research or Prime Surveys go live.",
                  },
                  {
                    key: "newTaskAlert" as const,
                    title: "Tasks & Microjobs Notifications",
                    desc: "Receive instant alerts when new paid tasks or microjobs are posted on the marketplace.",
                  },
                  {
                    key: "dailyWorldNews" as const,
                    title: "Daily Random Worldwide News Digest",
                    desc: "Start your day with curated random international world news headlines plus top earning opportunities.",
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/30 p-3.5 cursor-pointer hover:border-primary/40 transition"
                  >
                    <div>
                      <p className="text-sm font-bold text-foreground">{opt.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={emailPrefs[opt.key]}
                      onChange={(e) =>
                        setEmailPrefs((prev) => ({
                          ...prev,
                          [opt.key]: e.target.checked,
                          dailyUpdate: opt.key === "dailyWorldNews" ? e.target.checked : prev.dailyUpdate,
                        }))
                      }
                      className="mt-1 h-4 w-4 accent-[#00ff88] cursor-pointer shrink-0"
                    />
                  </label>
                ))}

                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    disabled={savingEmailPrefs}
                    onClick={saveEmailPrefs}
                    className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-9 px-5 rounded-xl cursor-pointer"
                  >
                    {savingEmailPrefs ? "Saving..." : "Save Email Preferences"}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Change email */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                <Mail size={18} className="text-primary" />
              </div>
              <div>
                <h2 className="font-bold">{t("settings.changeEmail") || "Change Email"}</h2>
                <p className="text-xs text-muted-foreground">Current: {user?.email}</p>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">New Email Address</label>
              <Input
                type="email"
                value={emailForm.newEmail}
                onChange={(e) => setEmailForm({ newEmail: e.target.value })}
                placeholder="newemail@example.com"
              />
            </div>

            {/* OTP Channel Selector */}
            <div className="pt-2 border-t border-border space-y-3">
              <label className="text-xs font-bold text-foreground block">
                Receive Verification Code via:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEmailChannel("email")}
                  className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    emailChannel === "email"
                      ? "bg-primary/15 border-primary text-primary"
                      : "bg-muted/40 border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mail size={14} /> Gmail (Email)
                </button>

              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSendEmailOtp}
                disabled={sendingEmailOtp || !emailForm.newEmail}
                className="w-full font-bold border-border"
              >
                {sendingEmailOtp ? "Sending Code..." : emailOtpSent ? "Resend Verification Code" : "Send Verification Code"}
              </Button>

              {emailOtpSent && (
                <div className="space-y-2 animate-in fade-in">
                  <Input
                    type="text"
                    maxLength={6}
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="font-mono text-center tracking-widest text-lg font-bold"
                  />
                  <p className="text-[11px] text-muted-foreground text-center">
                    Verification code sent to your email.
                  </p>
                </div>
              )}

              <Button
                className="w-full bg-primary text-primary-foreground hover:opacity-90 font-bold h-10 rounded-xl"
                onClick={handleEmailSave}
                disabled={savingEmail || !emailOtpSent || emailOtp.length < 6}
              >
                {savingEmail ? "Updating Email..." : "Verify & Update Email"}
              </Button>
            </div>
          </div>

          {/* Change password */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                <Lock size={18} className="text-primary" />
              </div>
              <div>
                <h2 className="font-bold">{t("settings.changePassword") || "Change Password"}</h2>
                <p className="text-xs text-muted-foreground">Keep your account secure with a strong password</p>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">Current Password</label>
              <div className="relative">
                <Input
                  type={showCurrent ? "text" : "password"}
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  placeholder="Enter current password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold mb-1.5 block text-muted-foreground">New Password</label>
              <div className="relative">
                <Input
                  type={showNew ? "text" : "password"}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  placeholder="Enter at least 6 characters"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Password OTP Channel Selector */}
            <div className="pt-2 border-t border-border space-y-3">
              <label className="text-xs font-bold text-foreground block">
                Receive Verification Code via:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPwChannel("email")}
                  className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    pwChannel === "email"
                      ? "bg-primary/15 border-primary text-primary"
                      : "bg-muted/40 border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mail size={14} /> Gmail (Email)
                </button>

              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSendPwOtp}
                disabled={sendingPwOtp || !pwForm.currentPassword || !pwForm.newPassword}
                className="w-full font-bold border-border"
              >
                {sendingPwOtp ? "Sending Code..." : pwOtpSent ? "Resend Verification Code" : "Send Verification Code"}
              </Button>

              {pwOtpSent && (
                <div className="space-y-2 animate-in fade-in">
                  <Input
                    type="text"
                    maxLength={6}
                    value={pwOtp}
                    onChange={(e) => setPwOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="font-mono text-center tracking-widest text-lg font-bold"
                  />
                  <p className="text-[11px] text-muted-foreground text-center">
                    Verification code sent to your email.
                  </p>
                </div>
              )}

              <Button
                className="w-full bg-primary text-primary-foreground hover:opacity-90 font-bold h-10 rounded-xl"
                onClick={handlePwSave}
                disabled={savingPw || !pwOtpSent || pwOtp.length < 6}
              >
                {savingPw ? "Updating Password..." : "Verify & Update Password"}
              </Button>
            </div>
          </div>

          {/* Blocked Accounts Card */}
          <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-destructive/15 flex items-center justify-center text-destructive">
                  <UserX size={18} />
                </div>
                <div>
                  <h2 className="font-bold">Blocked Accounts</h2>
                  <p className="text-xs text-muted-foreground">
                    Users you block will not see your posts or profile, and their posts won't appear on your feeds.
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={fetchBlockedUsers}
                disabled={loadingBlocks}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                <RefreshCw size={14} className={loadingBlocks ? "animate-spin" : ""} />
              </Button>
            </div>

            {loadingBlocks ? (
              <div className="py-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin text-primary" /> Loading blocked accounts...
              </div>
            ) : blockedUsers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                You have not blocked any users.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {blockedUsers.map((b) => {
                  const displayName = [b.firstName, b.lastName].filter(Boolean).join(" ") || b.username || `User #${b.blockedId}`;
                  const isUnblocking = unblockingId === b.blockedId;
                  return (
                    <div key={b.id || b.blockedId} className="flex items-center justify-between py-3 gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {b.avatarUrl ? (
                          <img src={b.avatarUrl} alt={displayName} className="w-9 h-9 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center font-bold text-xs text-muted-foreground shrink-0">
                            {displayName[0]?.toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate text-foreground">{displayName}</p>
                          {b.username && <p className="text-xs text-muted-foreground truncate">@{b.username}</p>}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleUnblock(b.blockedId, b.username || displayName)}
                        disabled={isUnblocking}
                        className="text-xs font-bold border-border shrink-0 cursor-pointer hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30"
                      >
                        {isUnblocking ? "Unblocking..." : "Unblock"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dedicated Logout Card */}
          <div className="bg-card border border-border rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-red-400">Account Session</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Sign out of your PayGigs account on this device.
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                logout();
                window.location.href = "/";
              }}
              className="font-bold gap-2 shrink-0 cursor-pointer"
            >
              <LogOut size={16} /> Log Out
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
