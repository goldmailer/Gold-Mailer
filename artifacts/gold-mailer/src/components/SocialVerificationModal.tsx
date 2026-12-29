import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  X,
  ShieldCheck,
  Sparkles,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface VerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  platform: string;
  platformName: string;
  username: string;
  code: string;
  profileUrl?: string;
  placementNote?: string;
  verificationId?: number;
  onVerified: (data: any) => void;
}

export function SocialVerificationModal({
  isOpen,
  onClose,
  platform,
  platformName,
  username,
  code,
  profileUrl,
  placementNote = "Put in Bio",
  verificationId,
  onVerified,
}: VerificationModalProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [loadingStatusText, setLoadingStatusText] = useState("");
  const [statusResult, setStatusResult] = useState<{
    type: "verified" | "manual" | "not_found" | null;
    message?: string;
    bioSnippet?: string;
  }>({ type: null });

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    toast({ title: "Code Copied!", description: `${code} copied to clipboard` });
    setTimeout(() => setCopied(false), 2500);
  };

  const handleConfirm = async () => {
    setIsVerifying(true);
    setStatusResult({ type: null });
    const cleanUser = username.replace(/^@/, "");
    const targetUrl = profileUrl || (platform === "instagram" ? `https://www.instagram.com/${cleanUser}/` : `https://${platform}.com/${cleanUser}`);
    const loadingMsg = `Loading public page ${targetUrl}...`;
    setLoadingStatusText(loadingMsg);
    toast({
      title: "Verifying Bio...",
      description: loadingMsg,
    });
    try {
      const res = await fetch("/api/verify-social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          platform,
          username: cleanUser,
          code,
          verificationId,
          customUrl: profileUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.verified) {
        setStatusResult({
          type: "verified",
          message: data.message || `Code verified successfully! Your ${platformName} account is now linked.`,
          bioSnippet: data.bioSnippet || data.bio,
        });
        toast({
          title: "Account Verified! ✅",
          description: `Your ${platformName} account @${cleanUser} has been verified.`,
        });
        onVerified(data);
      } else if (data.manualCheckNeeded) {
        setStatusResult({
          type: "manual",
          message: data.message || "Verification submitted - We will check manually within 2 hours",
        });
        toast({
          title: "Verification Submitted ⏳",
          description: "We will check your profile manually within 2 hours.",
        });
        onVerified(data);
      } else {
        const loadedBio = data.bio || data.bioSnippet || "";
        const failMessage = data.message || (loadedBio ? `We loaded bio: '${loadedBio}' - but didn't find code. Make sure you saved?` : `Could not read public bio for @${cleanUser} on ${platformName}. Make sure your profile is public and bio is saved.`);
        setStatusResult({
          type: "not_found",
          message: failMessage,
          bioSnippet: data.bioSnippet || data.bio,
        });
        toast({
          title: "Code not found",
          description: failMessage,
          variant: "destructive",
        });
      }
    } catch (err: any) {
      setStatusResult({
        type: "not_found",
        message:
          "Network error while checking bio. Please check your internet connection and retry.",
      });
    } finally {
      setIsVerifying(false);
      setLoadingStatusText("");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-8 text-foreground shadow-2xl">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground hover:bg-zinc-800 hover:text-foreground transition-colors"
        >
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
            <ShieldCheck size={26} />
          </div>
          <div>
            <h3 className="text-xl font-black text-foreground">
              Verify {platformName} Account
            </h3>
            <p className="text-xs text-muted-foreground font-mono">
              @{username.replace(/^@/, "")}
            </p>
          </div>
        </div>

        {/* Status alert message if confirmed */}
        {statusResult.type === "verified" && (
          <div className="mb-6 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 animate-in zoom-in-95">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={24} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-emerald-300 text-sm">{statusResult.message}</p>
                {statusResult.bioSnippet && (
                  <p className="mt-2 text-xs text-emerald-200/80 bg-black/40 p-2.5 rounded-xl border border-emerald-500/20 font-mono">
                    Bio snippet: "{statusResult.bioSnippet}"
                  </p>
                )}
              </div>
            </div>
            <Button
              onClick={onClose}
              className="w-full mt-4 bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold h-10 rounded-xl"
            >
              Done & Continue
            </Button>
          </div>
        )}

        {statusResult.type === "manual" && (
          <div className="mb-6 rounded-2xl border border-yellow-500/40 bg-yellow-500/10 p-5 animate-in zoom-in-95">
            <div className="flex items-start gap-3">
              <Clock size={24} className="text-yellow-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-yellow-300 text-sm">
                  {statusResult.message}
                </p>
                <p className="mt-1 text-xs text-yellow-200/80">
                  Your verification has been recorded with status: Pending Verification. An admin will inspect your public account shortly.
                </p>
              </div>
            </div>
            <Button
              onClick={onClose}
              className="w-full mt-4 bg-yellow-500 hover:bg-yellow-400 text-black font-extrabold h-10 rounded-xl"
            >
              Understood
            </Button>
          </div>
        )}

        {statusResult.type === "not_found" && (
          <div className="mb-6 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 animate-in shake">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-red-300 text-xs leading-relaxed">
                  {statusResult.message}
                </p>
              </div>
            </div>
          </div>
        )}

        {statusResult.type !== "verified" && (
          <>
            {/* Step instructions */}
            <div className="space-y-4 mb-6">
              <p className="text-sm font-semibold text-foreground">
                To verify you own <span className="text-primary">{platformName}</span> @{username.replace(/^@/, "")}:
              </p>

              <ol className="space-y-2.5 text-xs text-foreground pl-1">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-zinc-800 text-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    1
                  </span>
                  <span>Open your <strong>{platformName}</strong> app or website</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-zinc-800 text-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    2
                  </span>
                  <span>Go to <strong>Edit Profile</strong></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-zinc-800 text-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Paste this code anywhere in your <strong>{placementNote}</strong>:
                  </span>
                </li>
              </ol>

              {/* Code Box with Copy */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-black border border-emerald-500/40 shadow-inner">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-primary" />
                  <span className="font-mono text-base font-black tracking-wider text-primary select-all">
                    {code}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopy}
                  className="h-8 gap-1.5 border-zinc-700 bg-zinc-900 text-xs font-bold text-white hover:bg-zinc-800"
                >
                  {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                  {copied ? "Copied!" : "Copy"}
                </Button>
              </div>

              <ol start={4} className="space-y-2.5 text-xs text-foreground pl-1">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-zinc-800 text-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    4
                  </span>
                  <span><strong>Save</strong> your profile changes</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-zinc-800 text-foreground flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                    5
                  </span>
                  <span>Come back to PayGigs and tap <strong>CONFIRM</strong></span>
                </li>
              </ol>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Clock size={13} className="text-yellow-400" />
                  <span>Code expires in 24 hours</span>
                </div>
                {profileUrl && (
                  <a
                    href={profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    Open {platformName} <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </div>

            {/* Confirm Button */}
            <div className="flex gap-3 pt-2 border-t border-zinc-800">
              <Button
                variant="outline"
                onClick={onClose}
                className="flex-1 border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-foreground font-bold h-11 rounded-xl"
              >
                Close
              </Button>
              <Button
                onClick={handleConfirm}
                disabled={isVerifying}
                className="flex-2 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold h-11 rounded-xl gap-2 cursor-pointer shadow-lg shadow-primary/20"
              >
                {isVerifying ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Checking bio with AI...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    I Added Code - Confirm Now
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
