import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { MessageCircle, X, Send, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const SUPPORT_EMAIL = "1xemailsupportbox@gmail.com";

type SupportMessage = {
  id: number;
  message: string;
  sender: "user" | "admin";
  createdAt: string;
};

export function SupportChat() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevAdminCount = useRef(0);

  const fetchMessages = async () => {
    try {
      const res = await fetch("/api/support/messages", { credentials: "include" });
      if (!res.ok) return;
      const data: SupportMessage[] = await res.json();
      setMessages(data);
      const adminCount = data.filter(m => m.sender === "admin").length;
      if (!open && adminCount > prevAdminCount.current) {
        setUnread(prev => prev + (adminCount - prevAdminCount.current));
      }
      prevAdminCount.current = adminCount;
    } catch {}
  };

  useEffect(() => {
    if (!user) return;
    fetchMessages();
    const iv = setInterval(fetchMessages, 5000);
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
  }, [open, messages.length]);

  const sendMessage = async () => {
    if (!input.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/support/messages", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input.trim() }),
      });
      if (res.ok) {
        setInput("");
        await fetchMessages();
      }
    } finally {
      setSending(false);
    }
  };

  if (!user) {
    if (!open) {
      return (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-4 right-4 z-[90] w-13 h-13 rounded-full bg-[#00ff88] text-black shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer"
          style={{ width: 52, height: 52 }}
          aria-label="Open support chat"
        >
          <MessageCircle size={22} />
        </button>
      );
    }
    return (
      <div className="fixed bottom-20 right-4 z-[90] w-[calc(100vw-2rem)] sm:w-96 bg-[#141414] border border-[#262626] rounded-2xl shadow-2xl p-5 text-white">
        <div className="flex items-center justify-between border-b border-[#262626] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff88]"></span>
            </span>
            <p className="font-bold text-sm">Task Nest Live Support</p>
          </div>
          <button onClick={() => setOpen(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-zinc-300 leading-relaxed mb-4">
          Welcome to Task Nest! Our live support team is available 24/7. Sign in to your account for live in-app messaging, or email our direct support desk.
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
            Sign In to Chat
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[100] bg-[#090a0f] flex flex-col animate-in fade-in zoom-in-95 duration-150">
          {/* Top Browser / App Tab Bar */}
          <div className="border-b border-white/10 bg-[#10121a] px-4 py-3 flex items-center justify-between shrink-0 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#00ff88]/30 via-emerald-500/20 to-teal-500/10 border border-[#00ff88]/40 flex items-center justify-center text-[#00ff88] shadow-inner">
                <MessageCircle size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-black text-white text-base tracking-wide flex items-center gap-2">
                    TaskNest Live Support
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Live AI
                    </span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 flex items-center gap-2">
                  <span>Gemini 3.8 Flash Powered</span>
                  <span>•</span>
                  <span className="text-zinc-500">{SUPPORT_EMAIL}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/5 transition flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                title="Minimize / Close tab"
              >
                <X size={18} />
                <span className="hidden sm:inline">Close Tab</span>
              </button>
            </div>
          </div>

          {/* Quick FAQ / Topics Pills */}
          <div className="border-b border-white/5 bg-[#0d0f16] px-4 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider shrink-0 mr-1">
              Ask about:
            </span>
            {[
              "🪙 How do I earn coins?",
              "🚀 Discover coins boost",
              "💸 How to withdraw earnings",
              "📋 Screenshot proof rules",
              "📊 TheoremReach surveys",
              "👥 Referral commission",
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setInput(q.replace(/^[^\w]+/, "").trim());
                }}
                className="px-3 py-1 rounded-full bg-white/5 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 text-xs text-zinc-300 hover:text-emerald-300 whitespace-nowrap transition cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-w-4xl w-full mx-auto">
            {messages.length === 0 ? (
              <div className="text-center py-16 space-y-4 max-w-md mx-auto">
                <div className="w-16 h-16 rounded-3xl bg-[#00ff88]/10 border border-[#00ff88]/20 text-[#00ff88] flex items-center justify-center mx-auto shadow-lg shadow-[#00ff88]/10">
                  <MessageCircle size={32} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">How can we assist you today?</h3>
                  <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                    Ask anything about earning coins, Discover link boosting, TheoremReach surveys, task submissions, or wallet withdrawals. We respond instantly!
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 text-xs text-zinc-400 font-mono">
                  Direct Email: <span className="text-[#00ff88] font-bold">{SUPPORT_EMAIL}</span>
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.sender === "user";
                return (
                  <div
                    key={m.id}
                    className={`flex items-end gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-[#00ff88] flex items-center justify-center shrink-0 text-xs font-black">
                        AI
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-md ${
                        isUser
                          ? "bg-[#00ff88] text-black font-medium rounded-br-xs shadow-[#00ff88]/10"
                          : "bg-[#161822] text-zinc-100 rounded-bl-xs border border-white/10"
                      }`}
                    >
                      {!isUser && (
                        <p className="text-[11px] font-black uppercase text-emerald-400 mb-1 tracking-wider">
                          TaskNest Support AI
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{m.message}</p>
                      <p
                        className={`text-[10px] mt-1.5 font-mono ${
                          isUser ? "text-black/60 text-right" : "text-zinc-500"
                        }`}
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
                TaskNest Support AI is typing...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Chat Input Bar */}
          <div className="border-t border-white/10 bg-[#10121a] p-3 sm:p-4 shrink-0 shadow-2xl">
            <div className="max-w-4xl mx-auto flex items-center gap-2 sm:gap-3">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Type your message to TaskNest Support AI..."
                className="flex-1 bg-[#161822] border-white/10 text-white placeholder:text-zinc-500 rounded-2xl px-4 py-3 text-sm focus:border-[#00ff88] focus:ring-1 focus:ring-[#00ff88]"
              />
              <Button
                onClick={sendMessage}
                disabled={!input.trim() || sending}
                className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-black rounded-2xl h-11 px-5 shadow-lg shadow-[#00ff88]/20 disabled:opacity-40 transition cursor-pointer flex items-center gap-2"
              >
                <span>Send</span>
                <Send size={15} />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Floating toggle button */}
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-4 right-4 z-[90] w-14 h-14 rounded-full bg-[#00ff88] text-black shadow-2xl flex items-center justify-center hover:scale-105 transition-all active:scale-95 cursor-pointer border border-[#00ff88]/50"
        aria-label="Open live support chat"
      >
        {open ? <ChevronDown size={24} /> : <MessageCircle size={24} />}
        {!open && unread > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-[11px] flex items-center justify-center font-bold shadow">
            {Math.min(unread, 9)}{unread > 9 ? "+" : ""}
          </span>
        )}
      </button>
    </>
  );
}
