import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { MessageCircle, X, Send, Trash2, Sparkles, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const SUPPORT_EMAIL = "1xemailsupportbox@gmail.com";

export type SupportMessage = {
  id: number;
  message: string;
  imageUrl?: string | null;
  sender: "user" | "admin";
  createdAt: string;
};

function parseMessageOptions(rawText: string) {
  const match = rawText.match(/\[Options:\s*([^\]]+)\]/i);
  if (match) {
    const cleanText = rawText.replace(/\[Options:\s*[^\]]+\]/i, "").trim();
    const options = match[1]
      .split("|")
      .map((opt) => opt.trim())
      .filter(Boolean);
    return { text: cleanText, options };
  }
  return { text: rawText, options: [] };
}

/**
 * Inline Support Assistant panel rendered inside the in-app Support Center page.
 */
export function SupportChatInline() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchMessages = async () => {
    try {
      const res = await fetch("/api/support/messages", { credentials: "include" });
      if (!res.ok) return;
      const data: SupportMessage[] = await res.json();
      setMessages(data);
    } catch {}
  };

  useEffect(() => {
    if (!user) return;
    fetchMessages();
    const iv = setInterval(fetchMessages, 5000);
    return () => clearInterval(iv);
  }, [user]);

  useEffect(() => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
  }, [messages.length, sending]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setPhotoPreview(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const sendText = async (textToSend: string, imageToSend?: string | null) => {
    const clean = textToSend.trim();
    const img = imageToSend ?? photoPreview;
    if ((!clean && !img) || sending) return;

    const tempUserMsg: SupportMessage = {
      id: Date.now(),
      message: clean || "Sent a photo",
      imageUrl: img,
      sender: "user",
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setInput("");
    setPhotoPreview(null);
    setSending(true);

    try {
      const res = await fetch("/api/support/messages", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, imageUrl: img }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.aiReply) {
          setMessages((prev) => {
            const filtered = prev.filter((m) => m.id !== tempUserMsg.id);
            return [...filtered, data, data.aiReply];
          });
        } else {
          await fetchMessages();
        }
      } else {
        await fetchMessages();
      }
    } catch {
      await fetchMessages();
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (clearing || messages.length === 0) return;
    if (!window.confirm("Are you sure you want to clear your chat history?")) return;
    setClearing(true);
    try {
      const res = await fetch("/api/support/messages", {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setMessages([]);
      }
    } catch {} finally {
      setClearing(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-[#0f1016] border border-[#242424] rounded-2xl p-6 text-white space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
            <MessageCircle size={18} />
          </div>
          <div>
            <h3 className="font-bold text-base">TaskNest Account & Screenshot Assistant</h3>
            <p className="text-xs text-zinc-400">Sign in to check your balance or pre-verify task screenshots.</p>
          </div>
        </div>
        <div className="p-3.5 bg-[#0a0a0a] rounded-xl border border-[#242424] flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-zinc-400">Direct Support Email</p>
            <p className="text-xs font-mono font-bold text-[#00ff88]">{SUPPORT_EMAIL}</p>
          </div>
          <div className="flex gap-2">
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=TaskNest%20Support%20Inquiry`}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs border border-white/10 transition"
            >
              Email Support
            </a>
            <button
              type="button"
              onClick={() => setLocation("/login")}
              className="px-4 py-2 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold text-xs transition cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#0a0b10] border border-white/15 rounded-2xl shadow-xl flex flex-col overflow-hidden text-white h-[620px]">
      {/* Header */}
      <div className="bg-[#10121a] border-b border-white/10 p-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#00ff88]/30 via-emerald-500/20 to-teal-500/10 border border-[#00ff88]/40 flex items-center justify-center text-[#00ff88]">
            <MessageCircle size={20} />
          </div>
          <div>
            <h2 className="font-black text-white text-sm sm:text-base flex items-center gap-2">
              TaskNest AI & Screenshot Helper
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Online
              </span>
            </h2>
            <p className="text-xs text-zinc-400">
              Instant account & screenshot verification • {SUPPORT_EMAIL}
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearChat}
            disabled={clearing}
            className="p-2 rounded-xl text-zinc-400 hover:text-red-400 bg-white/5 hover:bg-white/10 border border-white/5 transition flex items-center gap-1 text-xs font-semibold cursor-pointer"
            title="Clear conversation history"
          >
            <Trash2 size={15} />
            <span className="hidden sm:inline">Clear</span>
          </button>
        )}
      </div>

      {/* Quick FAQ Bar */}
      <div className="border-b border-white/5 bg-[#0d0f16] px-4 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
        <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider shrink-0 mr-1">
          Quick:
        </span>
        {[
          "🔒 Verify My Account",
          "🪙 How do I earn coins?",
          "🚀 Discover coins boost",
          "💸 How to withdraw earnings",
          "📋 Screenshot proof rules",
          "📊 TheoremReach surveys",
        ].map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => sendText(q)}
            className="px-3 py-1 rounded-full bg-white/5 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 text-xs text-zinc-300 hover:text-emerald-300 whitespace-nowrap transition cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="text-center py-10 space-y-4 max-w-md mx-auto">
            <div className="w-16 h-16 rounded-3xl bg-[#00ff88]/10 border border-[#00ff88]/20 text-[#00ff88] flex items-center justify-center mx-auto">
              <Sparkles size={30} />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">TaskNest Assistant</h3>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                Verify your account, check payout requirements, or upload task screenshots for instant feedback.
              </p>
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.sender === "user";
            const parsed = parseMessageOptions(m.message);
            return (
              <div
                key={m.id}
                className={"flex items-end gap-2.5 " + (isUser ? "justify-end" : "justify-start")}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-[#00ff88] flex items-center justify-center shrink-0 text-xs font-black">
                    AI
                  </div>
                )}
                <div
                  className={
                    "max-w-[88%] sm:max-w-[75%] px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-md " +
                    (isUser
                      ? "bg-[#00ff88] text-black font-medium rounded-br-xs"
                      : "bg-[#161822] text-zinc-100 rounded-bl-xs border border-white/10")
                  }
                >
                  {m.imageUrl && (
                    <div className="mb-2 rounded-xl overflow-hidden border border-white/10 bg-black/40">
                      <img
                        src={m.imageUrl}
                        alt="Attached support proof"
                        className="max-h-48 max-w-full rounded-xl object-contain mx-auto"
                      />
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words">{parsed.text}</p>
                  {!isUser && parsed.options.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap gap-1.5">
                      {parsed.options.map((option, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => sendText(option)}
                          className="px-2.5 py-1 rounded-lg bg-[#00ff88]/15 hover:bg-[#00ff88]/30 border border-[#00ff88]/40 text-xs font-bold text-[#00ff88] transition cursor-pointer"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                  <p
                    className={
                      "text-[10px] mt-1.5 font-mono " +
                      (isUser ? "text-black/60 text-right" : "text-zinc-500")
                    }
                  >
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex items-center gap-2 text-zinc-400 text-xs py-2 pl-9 animate-pulse font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            TaskNest Support is typing a reply...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {photoPreview && (
        <div className="bg-[#141620] px-4 py-2 border-t border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={photoPreview} alt="Upload preview" className="w-10 h-10 rounded-lg object-cover border border-white/20" />
            <span className="text-xs text-zinc-300 font-medium">Photo attached for inspection</span>
          </div>
          <button
            type="button"
            onClick={() => setPhotoPreview(null)}
            className="text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Input */}
      <div className="border-t border-white/10 bg-[#10121a] p-3 sm:p-4 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoSelect}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 rounded-xl bg-[#161822] hover:bg-white/10 text-zinc-400 hover:text-[#00ff88] border border-white/10 transition cursor-pointer"
            title="Attach photo screenshot or proof"
          >
            <ImageIcon size={18} />
          </button>

          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendText(input);
              }
            }}
            placeholder="Type a message or verify account..."
            className="flex-1 bg-[#161822] border-white/10 text-white placeholder:text-zinc-500 rounded-2xl px-4 py-3 text-sm focus:border-[#00ff88] focus:ring-1 focus:ring-[#00ff88]"
          />

          <Button
            onClick={() => sendText(input)}
            disabled={(!input.trim() && !photoPreview) || sending}
            className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-black rounded-2xl h-11 px-5 disabled:opacity-40 transition cursor-pointer flex items-center gap-2"
          >
            <span>Send</span>
            <Send size={15} />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Navigation listener: any legacy `open-support-chat` event navigates in-app to `/support`
 * instead of spawning a floating popup on the screen.
 */
export function SupportChat() {
  const [, setLocation] = useLocation();

  useEffect(() => {
    const handleOpen = () => setLocation("/support");
    window.addEventListener("open-support-chat", handleOpen);
    return () => window.removeEventListener("open-support-chat", handleOpen);
  }, [setLocation]);

  return null;
}
