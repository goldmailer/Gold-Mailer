import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { MessageCircle, X, Send, ChevronDown, Trash2, Sparkles, Image as ImageIcon } from "lucide-react";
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

export function SupportChat() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const [clearing, setClearing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevAdminCount = useRef(0);

  const fetchMessages = async () => {
    try {
      const res = await fetch("/api/support/messages", { credentials: "include" });
      if (!res.ok) return;
      const data: SupportMessage[] = await res.json();
      setMessages(data);
      const adminCount = data.filter((m) => m.sender === "admin").length;
      if (!open && adminCount > prevAdminCount.current) {
        setUnread((prev) => prev + (adminCount - prevAdminCount.current));
      }
      prevAdminCount.current = adminCount;
    } catch {}
  };

  useEffect(() => {
    if (!user) return;
    fetchMessages();
    const iv = setInterval(fetchMessages, 4000);
    return () => clearInterval(iv);
  }, [user]);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener("open-support-chat", handleOpen);
    return () => window.removeEventListener("open-support-chat", handleOpen);
  }, []);

  useEffect(() => {
    if (open) {
      setUnread(0);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    }
  }, [open, messages.length, sending]);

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

    // Optimistically show user message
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
        setUnread(0);
        prevAdminCount.current = 0;
      }
    } catch {} finally {
      setClearing(false);
    }
  };

  if (!user) {
    if (!open) {
      return (
        <button
          onClick={() => setOpen(true)}
          className="fixed top-[80px] right-4 sm:right-5 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141620] hover:bg-[#1a1d2c] border border-[#00ff88]/40 text-[#00ff88] text-xs font-bold shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer group"
          aria-label="Open support chat"
        >
          <span className="w-5 h-5 rounded-full bg-[#00ff88]/20 flex items-center justify-center text-[11px] font-black text-[#00ff88]">?</span>
          <span className="hidden sm:inline">Support</span>
        </button>
      );
    }
    return (
      <div className="fixed top-[80px] right-4 sm:right-5 z-[100] w-[calc(100vw-2rem)] sm:w-[350px] max-h-[70vh] bg-[#141414] border border-[#262626] rounded-2xl shadow-2xl p-5 text-white flex flex-col overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#262626] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff88]"></span>
            </span>
            <p className="font-bold text-sm">Task Nest Live Support</p>
          </div>
          <button onClick={() => setOpen(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-zinc-300 leading-relaxed mb-4">
          Welcome to Task Nest! Our secure live support AI is available 24/7. Sign in to your account for live in-app messaging and photo proof assistance, or email our direct support desk.
        </p>
        <div className="p-3 bg-[#0a0a0a] rounded-xl border border-[#262626] mb-4 space-y-1">
          <p className="text-[11px] text-zinc-400">Direct Support Email</p>
          <p className="text-xs font-mono font-bold text-[#00ff88]">{SUPPORT_EMAIL}</p>
        </div>
        <div className="flex gap-2">
          <a
            href="mailto:1xemailsupportbox@gmail.com?subject=Task%20Nest%20Support%20Inquiry"
            className="flex-1 text-center py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs border border-white/10 transition"
          >
            Email Support
          </a>
          <a
            href="/login"
            className="flex-1 text-center py-2.5 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold text-xs transition"
          >
            Sign In
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {open && (
        <div className="fixed top-[80px] right-4 sm:right-5 z-[100] w-[calc(100vw-2rem)] sm:w-[350px] max-h-[70vh] h-[580px] bg-[#0a0b10] border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white animate-in fade-in slide-in-from-top-2">
          {/* Header */}
          <div className="bg-[#10121a] border-b border-white/10 p-4 flex items-center justify-between shrink-0 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#00ff88]/30 via-emerald-500/20 to-teal-500/10 border border-[#00ff88]/40 flex items-center justify-center text-[#00ff88] shadow-inner">
                <MessageCircle size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-black text-white text-base tracking-wide flex items-center gap-2">
                    TaskNest Live Support
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Secure AI
                    </span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 flex items-center gap-2">
                  <span>Photo & Vision Enabled</span>
                  <span>•</span>
                  <span className="text-zinc-500">{SUPPORT_EMAIL}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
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
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/5 transition flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                title="Minimize / Close tab"
              >
                <X size={18} />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
          </div>

          {/* Quick FAQ / Topics Pills */}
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

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 max-w-4xl w-full mx-auto">
            {messages.length === 0 ? (
              <div className="text-center py-10 space-y-4 max-w-md mx-auto">
                <div className="w-16 h-16 rounded-3xl bg-[#00ff88]/10 border border-[#00ff88]/20 text-[#00ff88] flex items-center justify-center mx-auto shadow-lg shadow-[#00ff88]/10">
                  <Sparkles size={30} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">TaskNest Secure Assistant</h3>
                  <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                    Ask questions, verify your account safely, or upload photo screenshots of tasks and receipts for instant AI review.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 justify-center pt-2">
                  {[
                    "🔒 Verify account to check balance",
                    "🪙 How can I earn coins today?",
                    "📸 Upload task screenshot proof",
                    "💸 What is the minimum withdrawal?",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => sendText(preset)}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-[#00ff88]/15 border border-white/10 hover:border-[#00ff88]/40 text-xs text-zinc-300 hover:text-[#00ff88] transition text-left cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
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
                          ? "bg-[#00ff88] text-black font-medium rounded-br-xs shadow-[#00ff88]/10"
                          : "bg-[#161822] text-zinc-100 rounded-bl-xs border border-white/10")
                      }
                    >
                      {!isUser && (
                        <p className="text-[11px] font-black uppercase text-emerald-400 mb-1 tracking-wider flex items-center gap-1.5">
                          <span>TaskNest Secure Support AI</span>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        </p>
                      )}

                      {/* Attached Photo */}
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

                      {/* Interactive Options Pill Buttons based on user query */}
                      {!isUser && parsed.options.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap gap-1.5">
                          {parsed.options.map((option, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => sendText(option)}
                              className="px-2.5 py-1 rounded-lg bg-[#00ff88]/15 hover:bg-[#00ff88]/30 border border-[#00ff88]/40 text-xs font-bold text-[#00ff88] transition-all hover:scale-102 active:scale-98 cursor-pointer shadow-sm"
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
                TaskNest Support AI is typing a live reply...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Photo Preview Attachment Bar */}
          {photoPreview && (
            <div className="bg-[#141620] px-4 py-2 border-t border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src={photoPreview} alt="Upload preview" className="w-10 h-10 rounded-lg object-cover border border-white/20" />
                <span className="text-xs text-zinc-300 font-medium">Photo attached for AI inspection</span>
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

          {/* Bottom Chat Input Bar */}
          <div className="border-t border-white/10 bg-[#10121a] p-3 sm:p-4 shrink-0 shadow-2xl">
            <div className="max-w-4xl mx-auto flex items-center gap-2 sm:gap-3">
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
                className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-black rounded-2xl h-11 px-5 shadow-lg shadow-[#00ff88]/20 disabled:opacity-40 transition cursor-pointer flex items-center gap-2"
              >
                <span>Send</span>
                <Send size={15} />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Floating collapsible bubble at top-right */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed top-[80px] right-4 sm:right-5 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141620] hover:bg-[#1a1d2c] border border-[#00ff88]/40 text-[#00ff88] text-xs font-bold shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer group"
          aria-label="Open live support chat"
        >
          <span className="w-5 h-5 rounded-full bg-[#00ff88]/20 flex items-center justify-center text-[11px] font-black text-[#00ff88]">?</span>
          <span className="hidden sm:inline">Support</span>
          {unread > 0 && (
            <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center font-bold">
              {Math.min(unread, 9)}{unread > 9 ? "+" : ""}
            </span>
          )}
        </button>
      )}
    </>
  );
}
